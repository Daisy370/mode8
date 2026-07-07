"""Q&A API routes."""
from fastapi import APIRouter
from pydantic import BaseModel

from services.rag import rag_ask
from services.knowledge import retrieve

router = APIRouter()


class AskRequest(BaseModel):
    question: str
    top_k: int = 5


class RetrieveRequest(BaseModel):
    question: str
    top_k: int = 5


@router.post("/ask")
async def ask(req: AskRequest):
    """Ask a question, get RAG-generated answer with sources."""
    return await rag_ask(req.question, top_k=req.top_k)


@router.post("/retrieve")
async def retrieve_only(req: RetrieveRequest):
    """Retrieve relevant chunks without LLM generation."""
    chunks = retrieve(req.question, top_k=req.top_k)
    return {
        "question": req.question,
        "chunks": [{
            "text": c["text"],
            "score": c["score"],
            "doc_title": c["doc_title"],
            "doc_id": c["doc_id"],
            "chunk_index": c["chunk_index"],
        } for c in chunks],
    }
