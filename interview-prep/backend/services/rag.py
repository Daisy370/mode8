"""RAG service — always runs both knowledge base and LLM generation in parallel."""
import asyncio as _asyncio
import json
import re
from services.knowledge import retrieve
from services.llm import chat, chat_json

SYSTEM_PROMPT_RAG = """你是一个技术面试助手。请严格基于下面提供的参考知识来回答问题。

规则：
1. 只使用参考知识中的信息回答，不要编造
2. 如果参考知识不足以回答，诚实说明"我的知识库中暂无相关信息"
3. 回答要结构清晰，使用中文
4. 适当使用代码示例来说明

参考知识：
{context}"""

SYSTEM_PROMPT_WEB = """你是一个技术面试助手。请根据你自身的知识来回答问题。

规则：
1. 回答要准确、结构清晰，使用中文
2. 适当使用代码示例来说明
3. 如果涉及最新版本或近期变更，说明你了解的信息可能有时间限制"""

K_MIN_SCORE = 0.33   # chunk score threshold — keep >=0.33, discard lower
BEST_GAP = 0.08      # max allowed gap between best and this chunk

ANSWERABILITY_PROMPT = """Decide whether the reference context directly answers the user's question.
Return strict JSON only:
{{"answerable": true}}
or
{{"answerable": false, "reason": "short reason"}}

Rules:
1. answerable is true only when the context contains enough information to answer the exact question.
2. Keyword overlap alone is not enough.
3. If the context is only tangentially related, answerable must be false.

Question:
{question}

Reference context:
{context}"""


async def rag_ask(question: str, top_k: int = 5) -> dict:
    """Always run both RAG and web generation in parallel, return as two separate results."""
    chunks = retrieve(question, top_k=top_k)

    relevant = _filter_relevant(chunks, question)

    rag_task = _answer_from_rag(question, relevant) if relevant else None
    web_task = _answer_from_web(question)

    if rag_task:
        results = await _asyncio.gather(rag_task, web_task)
        rag_result, web_result = results[0], results[1]
    else:
        rag_result = None
        web_result = await web_task

    return {
        "question": question,
        "rag_answer": rag_result,
        "web_answer": web_result,
    }


def _filter_relevant(chunks: list[dict], query: str = "") -> list[dict]:
    """Keep chunks that are genuinely about the topic.
    Strategy: keep chunks above the floor threshold AND not too far below the best chunk.
    """
    if not chunks:
        return []

    best_score = chunks[0].get("score", 0)

    relevant = []
    for c in chunks:
        score = c.get("score", 0)
        # Must be above absolute floor
        if score < K_MIN_SCORE:
            continue
        # Must not be too far below the best match
        if best_score - score > BEST_GAP:
            continue
        relevant.append(c)

    terms = _extract_query_terms(query)
    if terms:
        relevant = [c for c in relevant if _chunk_matches_terms(c, terms)]

    return relevant


def _extract_query_terms(query: str) -> list[str]:
    """Extract explicit technical tokens from the user query."""
    terms = []
    for term in re.findall(r"[A-Za-z][A-Za-z0-9_+#.-]*", query):
        normalized = term.lower()
        if len(normalized) >= 3:
            terms.append(normalized)
    return terms


def _chunk_matches_terms(chunk: dict, terms: list[str]) -> bool:
    """Return True when a chunk mentions at least one explicit query term."""
    haystack = f"{chunk.get('doc_title', '')}\n{chunk.get('text', '')}".lower()
    return any(term in haystack for term in terms)


async def _answer_from_rag(question: str, relevant: list[dict]) -> dict | None:
    """Generate answer using knowledge base chunks."""
    if not relevant:
        return None

    context_parts = []
    for i, c in enumerate(relevant):
        context_parts.append(f"[来源{i+1}] 来自文档《{c['doc_title']}》：\n{c['text']}")
    context = "\n\n---\n\n".join(context_parts)

    if not await _context_can_answer(question, context):
        return None

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT_RAG.format(context=context)},
        {"role": "user", "content": question},
    ]
    answer = await chat(messages)

    sources = [
        {
            "doc_title": c["doc_title"],
            "doc_id": c["doc_id"],
            "chunk_index": c["chunk_index"],
            "text_preview": c["text"][:200],
        }
        for c in relevant
    ]

    return {
        "answer": answer,
        "sources": sources,
    }


async def _context_can_answer(question: str, context: str) -> bool:
    """Return True only when retrieved context directly answers the question."""
    response = await chat_json([
        {
            "role": "user",
            "content": ANSWERABILITY_PROMPT.format(
                question=question[:1000],
                context=context[:4000],
            ),
        }
    ])

    cleaned = response.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```json").removeprefix("```").strip()
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3].strip()

    try:
        result = json.loads(cleaned)
    except json.JSONDecodeError:
        return False

    return result.get("answerable") is True


async def _answer_from_web(question: str) -> dict:
    """Generate answer from LLM's built-in knowledge."""
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT_WEB},
        {"role": "user", "content": question},
    ]
    answer = await chat(messages, temperature=0.5)

    return {
        "answer": answer,
    }
