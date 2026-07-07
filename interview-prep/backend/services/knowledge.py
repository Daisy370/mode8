"""Knowledge base service — CRUD, chunking, embedding, indexing."""
import asyncio
import json
import re
import uuid
from datetime import datetime

from sqlalchemy import create_engine, select, delete
from sqlalchemy.orm import Session

from config import (
    BASE_DIR, CHROMA_PERSIST_DIR, EMBEDDING_MODEL,
    CHUNK_SIZE, CHUNK_OVERLAP, RETRIEVAL_TOP_K, SIMILARITY_THRESHOLD,
)
from models.database import Document, SyncSession


# --- LlamaIndex components (lazy init for fast import) ---

_index = None
_embed_model = None


def _get_embed_model():
    global _embed_model
    if _embed_model is None:
        from llama_index.embeddings.huggingface import HuggingFaceEmbedding
        _embed_model = HuggingFaceEmbedding(
            model_name=EMBEDDING_MODEL,
            embed_batch_size=8,
        )
    return _embed_model


def _get_index():
    """Get or create the ChromaDB-backed vector index."""
    global _index
    if _index is not None:
        return _index

    import chromadb
    from llama_index.vector_stores.chroma import ChromaVectorStore
    from llama_index.core import VectorStoreIndex, StorageContext

    chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    chroma_collection = chroma_client.get_or_create_collection("knowledge_base")
    vector_store = ChromaVectorStore(chroma_collection=chroma_collection)
    storage_context = StorageContext.from_defaults(vector_store=vector_store)

    # If collection has data, build index from existing vectors
    if chroma_collection.count() > 0:
        from llama_index.core import VectorStoreIndex
        _index = VectorStoreIndex.from_vector_store(
            vector_store, embed_model=_get_embed_model()
        )
    else:
        _index = VectorStoreIndex(
            [], storage_context=storage_context, embed_model=_get_embed_model()
        )

    return _index


def _reset_index():
    """Reset the global index (used after deletion)."""
    global _index
    _index = None


QUESTION_STOP_PHRASES = (
    "分别是什么",
    "包括哪些",
    "有哪些",
    "是什么",
    "有什么",
    "请问",
    "说一下",
    "讲一下",
    "介绍一下",
    "包括",
    "哪些",
    "什么",
    "如何",
    "怎么",
    "为什么",
)


def _normalize_lexical_text(text: str) -> str:
    """Normalize text for simple exact phrase matching."""
    normalized = text.lower()
    normalized = re.sub(r"[\s`*_#\-:：,，。？?！!（）()\[\]【】、/]+", "", normalized)
    return normalized.replace("的", "")


def _extract_lexical_terms(query: str) -> list[str]:
    """Extract exact-match terms from short interview questions."""
    terms = []

    for term in re.findall(r"[A-Za-z][A-Za-z0-9_+#.-]*", query):
        normalized = term.lower()
        if len(normalized) >= 2:
            terms.append(normalized)

    chinese_topic = _normalize_lexical_text(query)
    for phrase in QUESTION_STOP_PHRASES:
        chinese_topic = chinese_topic.replace(phrase, "")

    if len(chinese_topic) >= 2 and re.search(r"[\u4e00-\u9fff]", chinese_topic):
        terms.append(chinese_topic)

    for sequence in re.findall(r"[\u4e00-\u9fff]+", chinese_topic):
        if len(sequence) >= 2:
            terms.append(sequence)
        for size in range(min(8, len(sequence)), 2, -1):
            for start in range(0, len(sequence) - size + 1):
                terms.append(sequence[start:start + size])
        if len(sequence) == 2:
            terms.append(sequence)

    seen = set()
    unique_terms = []
    for term in terms:
        if term not in seen:
            seen.add(term)
            unique_terms.append(term)
    return unique_terms


def _rank_lexical_records(query: str, records: list[dict], top_k: int) -> list[dict]:
    """Rank Chroma records that contain exact query terms."""
    terms = _extract_lexical_terms(query)
    if not terms:
        return []

    matches = []
    for record in records:
        text = record.get("text", "")
        metadata = record.get("metadata") or {}
        title = metadata.get("doc_title", "")
        haystack = _normalize_lexical_text(f"{title}\n{text}")

        raw_score = 0
        for term in terms:
            normalized_term = _normalize_lexical_text(term)
            if normalized_term and normalized_term in haystack:
                raw_score += len(normalized_term)

        if raw_score <= 0:
            continue

        matches.append({
            "text": text,
            "score": round(min(1.0, 0.5 + raw_score / 40), 4),
            "doc_title": title,
            "doc_id": metadata.get("doc_id", ""),
            "chunk_index": metadata.get("chunk_index", 0),
        })

    matches.sort(key=lambda item: (-item["score"], item["chunk_index"]))
    return matches[:top_k]


def _merge_retrieval_results(lexical: list[dict], vector: list[dict], top_k: int) -> list[dict]:
    """Merge lexical and vector results, preferring exact lexical matches."""
    merged = []
    seen = set()
    for item in lexical + vector:
        key = (item.get("doc_id"), item.get("chunk_index"))
        if key in seen:
            continue
        seen.add(key)
        merged.append(item)
        if len(merged) >= top_k:
            break
    return merged


# --- Document CRUD ---

def list_documents() -> list[dict]:
    """List all documents in the knowledge base."""
    with SyncSession() as session:
        stmt = select(Document).order_by(Document.created_at.desc())
        docs = session.execute(stmt).scalars().all()
        return [
            {
                "id": d.id,
                "title": d.title,
                "source_type": d.source_type,
                "file_type": d.file_type,
                "chunk_count": d.chunk_count,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in docs
        ]


def get_document(doc_id: str) -> dict | None:
    """Get a single document with its chunks."""
    import chromadb

    with SyncSession() as session:
        doc = session.get(Document, doc_id)
        if not doc:
            return None

    # Fetch chunks from ChromaDB
    chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    collection = chroma_client.get_or_create_collection("knowledge_base")
    result = collection.get(where={"doc_id": doc_id})

    chunks = []
    if result["ids"]:
        for i, chunk_id in enumerate(result["ids"]):
            meta = result["metadatas"][i] if result["metadatas"] else {}
            chunks.append({
                "id": chunk_id,
                "text": result["documents"][i] if result["documents"] else "",
                "chunk_index": meta.get("chunk_index", i),
            })

    return {
        "id": doc.id,
        "title": doc.title,
        "source_type": doc.source_type,
        "file_type": doc.file_type,
        "content": doc.content,
        "chunk_count": doc.chunk_count,
        "chunks": chunks,
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
    }


def create_document(title: str, content: str, source_type: str, file_type: str = "manual") -> str:
    """Create a document, chunk it, and index into ChromaDB. Returns doc_id."""
    from llama_index.core.node_parser import SentenceSplitter
    from llama_index.core import Document as LlamaDocument

    doc_id = str(uuid.uuid4())[:8]

    # Chunk the content
    splitter = SentenceSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        paragraph_separator="\n\n",
    )
    nodes = splitter.get_nodes_from_documents([
        LlamaDocument(text=content, doc_id=doc_id)
    ])

    # Set metadata on nodes
    for i, node in enumerate(nodes):
        node.metadata = {
            "doc_id": doc_id,
            "doc_title": title,
            "chunk_index": i,
        }

    # Save to SQLite first
    with SyncSession() as session:
        doc = Document(
            id=doc_id,
            title=title,
            source_type=source_type,
            file_type=file_type,
            content=content,
            chunk_count=len(nodes),
        )
        session.add(doc)
        session.commit()

    # Then insert into ChromaDB — if this fails, clean up SQLite
    if nodes:
        try:
            index = _get_index()
            index.insert_nodes(nodes)
        except Exception:
            with SyncSession() as session:
                doc = session.get(Document, doc_id)
                if doc:
                    session.delete(doc)
                    session.commit()
            raise

    return doc_id


def delete_document(doc_id: str) -> bool:
    """Delete a document from SQLite and its chunks from ChromaDB."""
    import chromadb

    with SyncSession() as session:
        doc = session.get(Document, doc_id)
        if not doc:
            return False

    # Delete from ChromaDB first — if this fails, SQLite data stays intact
    chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    collection = chroma_client.get_or_create_collection("knowledge_base")
    collection.delete(where={"doc_id": doc_id})

    # Then delete from SQLite
    with SyncSession() as session:
        doc = session.get(Document, doc_id)
        session.delete(doc)
        session.commit()

    _reset_index()
    return True


# --- Retrieval ---

def retrieve(query: str, top_k: int = RETRIEVAL_TOP_K) -> list[dict]:
    """Search the knowledge base and return relevant chunks."""
    vector_results = _retrieve_by_vector(query, top_k=top_k)
    lexical_results = _retrieve_by_lexical(query, top_k=top_k)
    return _merge_retrieval_results(lexical_results, vector_results, top_k=top_k)


def _retrieve_by_vector(query: str, top_k: int) -> list[dict]:
    """Search the vector index and return relevant chunks."""
    index = _get_index()
    retriever = index.as_retriever(similarity_top_k=top_k)
    nodes = retriever.retrieve(query)

    results = []
    for node in nodes:
        if node.score is not None and node.score < SIMILARITY_THRESHOLD:
            continue
        results.append({
            "text": node.text,
            "score": round(node.score, 4) if node.score else None,
            "doc_title": node.metadata.get("doc_title", ""),
            "doc_id": node.metadata.get("doc_id", ""),
            "chunk_index": node.metadata.get("chunk_index", 0),
        })

    return results


def _retrieve_by_lexical(query: str, top_k: int) -> list[dict]:
    """Search all stored chunks by exact query terms."""
    import chromadb

    chroma_client = chromadb.PersistentClient(path=CHROMA_PERSIST_DIR)
    collection = chroma_client.get_or_create_collection("knowledge_base")
    result = collection.get(include=["documents", "metadatas"])

    records = []
    documents = result.get("documents") or []
    metadatas = result.get("metadatas") or []
    ids = result.get("ids") or []
    for i, text in enumerate(documents):
        records.append({
            "id": ids[i] if i < len(ids) else "",
            "text": text,
            "metadata": metadatas[i] if i < len(metadatas) else {},
        })

    return _rank_lexical_records(query, records, top_k=top_k)
