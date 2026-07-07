import sys
import unittest
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from services import knowledge


class KnowledgeLexicalRetrievalTests(unittest.TestCase):
    def test_extracts_chinese_topic_from_question(self):
        terms = knowledge._extract_lexical_terms("事务隔离级别包括哪些")

        self.assertIn("事务隔离级别", terms)
        self.assertNotIn("包括哪些", terms)

    def test_extracts_keywords_from_reworded_question(self):
        terms = knowledge._extract_lexical_terms("MySQL 中有哪些隔离级别")

        self.assertIn("mysql", terms)
        self.assertIn("隔离级别", terms)

    def test_lexical_match_finds_exact_topic_chunk(self):
        records = [
            {
                "id": "chunk-1",
                "text": "### 线程池参数\ncorePoolSize、maximumPoolSize、workQueue",
                "metadata": {
                    "doc_title": "java-interview",
                    "doc_id": "doc1",
                    "chunk_index": 0,
                },
            },
            {
                "id": "chunk-2",
                "text": "### 事务隔离级别\n- READ UNCOMMITTED：脏读\n- READ COMMITTED：不可重复读",
                "metadata": {
                    "doc_title": "java-interview",
                    "doc_id": "doc1",
                    "chunk_index": 1,
                },
            },
        ]

        matches = knowledge._rank_lexical_records("事务隔离级别包括哪些", records, top_k=3)

        self.assertEqual(matches[0]["chunk_index"], 1)
        self.assertEqual(matches[0]["doc_title"], "java-interview")

    def test_lexical_match_finds_reworded_question_chunk(self):
        records = [
            {
                "id": "chunk-1",
                "text": "### 线程池参数\ncorePoolSize、maximumPoolSize、workQueue",
                "metadata": {
                    "doc_title": "java-interview",
                    "doc_id": "doc1",
                    "chunk_index": 0,
                },
            },
            {
                "id": "chunk-2",
                "text": "## MySQL\n### 事务隔离级别\n- READ UNCOMMITTED：脏读\n- READ COMMITTED：不可重复读",
                "metadata": {
                    "doc_title": "java-interview",
                    "doc_id": "doc1",
                    "chunk_index": 1,
                },
            },
        ]

        matches = knowledge._rank_lexical_records("MySQL 中有哪些隔离级别", records, top_k=3)

        self.assertEqual(matches[0]["chunk_index"], 1)

    def test_merge_prefers_lexical_match_and_removes_duplicates(self):
        lexical = [
            {
                "text": "### 事务隔离级别",
                "score": 1.0,
                "doc_title": "java-interview",
                "doc_id": "doc1",
                "chunk_index": 1,
            }
        ]
        vector = [
            {
                "text": "### 事务隔离级别",
                "score": 0.42,
                "doc_title": "java-interview",
                "doc_id": "doc1",
                "chunk_index": 1,
            },
            {
                "text": "### 线程池参数",
                "score": 0.41,
                "doc_title": "java-interview",
                "doc_id": "doc1",
                "chunk_index": 0,
            },
        ]

        merged = knowledge._merge_retrieval_results(lexical, vector, top_k=3)

        self.assertEqual([item["chunk_index"] for item in merged], [1, 0])
        self.assertEqual(merged[0]["score"], 1.0)


if __name__ == "__main__":
    unittest.main()
