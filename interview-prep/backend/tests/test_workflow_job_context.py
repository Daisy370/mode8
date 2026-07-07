import asyncio
import sys
import unittest
from pathlib import Path
from unittest.mock import patch


BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from workflow import nodes


class WorkflowJobContextTests(unittest.TestCase):
    def setUp(self):
        self.input_data = {
            "jd_text": "岗位职责：负责高并发订单系统后端开发，参与库存扣减、支付回调和接口性能优化。岗位要求：熟悉 Java、Spring Boot、MySQL、Redis。"
        }
        self.outputs = {
            "parse_jd": {
                "skills": [
                    {"skill": "Java", "importance": "required", "category": "编程语言"},
                    {"skill": "Redis", "importance": "required", "category": "中间件"},
                ]
            },
            "rag_search_skills": {
                "matches": [
                    {
                        "skill": "Redis",
                        "importance": "required",
                        "category": "中间件",
                        "results": [
                            {
                                "doc_title": "redis-interview",
                                "text": "Redis 常用于缓存热点数据、分布式锁和库存扣减场景。",
                                "score": 0.91,
                            }
                        ],
                    }
                ]
            },
            "analyze_coverage": {
                "covered": [{"skill": "Java", "detail": "基础已覆盖"}],
                "weak": [{"skill": "Redis", "detail": "命中 1 个相关片段"}],
                "missing": [{"skill": "支付回调", "detail": "知识库未覆盖"}],
            },
        }

    def test_study_plan_prompt_contains_job_context_and_retrieval_evidence(self):
        captured = {}

        async def fake_chat_json(messages, model=None):
            captured["prompt"] = messages[0]["content"]
            return '{"plan":[]}'

        with patch.object(nodes, "chat_json", fake_chat_json):
            asyncio.run(nodes.generate_study_plan(self.input_data, self.outputs))

        prompt = captured["prompt"]
        self.assertIn("高并发订单系统", prompt)
        self.assertIn("库存扣减", prompt)
        self.assertIn("Redis", prompt)
        self.assertIn("redis-interview", prompt)
        self.assertIn("required", prompt)

    def test_mock_questions_prompt_contains_job_context_and_retrieval_evidence(self):
        captured = {}

        async def fake_chat_json(messages, model=None):
            captured["prompt"] = messages[0]["content"]
            return '{"questions":[]}'

        with patch.object(nodes, "chat_json", fake_chat_json):
            asyncio.run(nodes.generate_mock_questions(self.input_data, self.outputs))

        prompt = captured["prompt"]
        self.assertIn("高并发订单系统", prompt)
        self.assertIn("支付回调", prompt)
        self.assertIn("Redis", prompt)
        self.assertIn("redis-interview", prompt)
        self.assertIn("required", prompt)


if __name__ == "__main__":
    unittest.main()
