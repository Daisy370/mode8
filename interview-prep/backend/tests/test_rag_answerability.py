import asyncio
import sys
import unittest
from pathlib import Path
from unittest.mock import patch


BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from services import rag


class RagAnswerabilityTests(unittest.TestCase):
    def test_filter_relevant_removes_chunks_missing_query_technical_terms(self):
        chunks = [
            {
                "text": "HashMap 为什么线程不安全：JDK 7 可能形成环，JDK 8 可能数据覆盖。",
                "score": 0.45,
                "doc_title": "algorithms",
                "doc_id": "doc1",
                "chunk_index": 0,
            },
            {
                "text": "安全审计报告模板，列出文件路径、严重等级、修复建议。",
                "score": 0.44,
                "doc_title": "尚硅谷AI Coding教程",
                "doc_id": "doc2",
                "chunk_index": 3,
            },
        ]

        result = rag._filter_relevant(chunks, "hashmap线程安全吗")

        self.assertEqual([c["doc_id"] for c in result], ["doc1"])

    def test_answer_from_rag_returns_none_when_context_cannot_answer(self):
        async def fake_chat_json(messages, model=None):
            return '{"answerable": false, "reason": "Only mentions thread safety, not HashMap internals."}'

        async def fake_chat(messages, model=None, temperature=0.3):
            raise AssertionError("chat should not be called when context cannot answer")

        chunks = [
            {
                "text": "HashMap 为什么线程不安全：JDK 7 可能形成环，JDK 8 可能数据覆盖。",
                "score": 0.45,
                "doc_title": "algorithms",
                "doc_id": "doc1",
                "chunk_index": 0,
            }
        ]

        with patch.object(rag, "chat_json", fake_chat_json), patch.object(rag, "chat", fake_chat):
            result = asyncio.run(rag._answer_from_rag("HashMap 的工作原理是什么", chunks))

        self.assertIsNone(result)


if __name__ == "__main__":
    unittest.main()
