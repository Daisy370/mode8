import asyncio
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import BackgroundTasks


BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from api.workflow import (
    InterviewPrepRequest,
    execute_interview_prep_run,
    get_run,
    list_run_nodes,
    list_runs,
    run_interview_prep,
)
from models.database import SyncSession, WorkflowNodeRun, WorkflowRun, init_db
from workflow.definitions import create_interview_prep_workflow
from workflow.engine import WorkflowRunner
from workflow import nodes


class WorkflowFailureTests(unittest.TestCase):
    def test_optional_generation_json_failures_do_not_fail_entire_workflow(self):
        async def fake_chat_json(messages, model=None):
            content = messages[0]["content"]
            if "JD内容" in content:
                return '{"skills":[{"skill":"Java","importance":"required","category":"编程语言"}]}'
            if "覆盖度分析" in content:
                return '{"covered":[],"weak":[{"skill":"Java","detail":"1 chunk found"}],"missing":[]}'
            return "not json"

        def fake_retrieve(query, top_k=3):
            return [{
                "text": "Java note",
                "score": 0.9,
                "doc_title": "java",
                "doc_id": "doc1",
                "chunk_index": 0,
            }]

        with patch.object(nodes, "chat_json", fake_chat_json), patch.object(nodes, "retrieve", fake_retrieve):
            result = asyncio.run(WorkflowRunner(create_interview_prep_workflow()).run({
                "jd_text": "岗位要求：熟悉 Java、Spring Boot、MySQL，负责后端服务开发和接口设计。"
            }))

        self.assertIn("generate_study_plan", result)
        self.assertIn("generate_mock_questions", result)
        self.assertNotIn("error", result["generate_study_plan"])
        self.assertNotIn("error", result["generate_mock_questions"])

    def test_api_returns_failed_status_instead_of_raising_500(self):
        init_db()

        async def failing_run(self, input_data):
            raise RuntimeError("boom")

        with patch.object(WorkflowRunner, "run", failing_run):
            start_result = asyncio.run(run_interview_prep(InterviewPrepRequest(
                jd_text="岗位要求：熟悉 Java、Spring Boot、MySQL，负责后端服务开发和接口设计。"
            ), BackgroundTasks()))
            result = asyncio.run(execute_interview_prep_run(start_result["run_id"], "JD text for failure test"))

        self.assertEqual(result["status"], "failed")
        self.assertIn("boom", result["error"])
        self.assertTrue(result["run_id"])

    def test_workflow_node_runs_are_persisted_with_real_statuses(self):
        init_db()
        run_id = None
        with SyncSession() as session:
            run = WorkflowRun(
                workflow_type="interview_prep",
                input_data='{"jd_text":"Java backend role"}',
                status="running",
                label="Java backend role",
            )
            session.add(run)
            session.commit()
            run_id = run.id

        async def fake_run(self, input_data):
            return {
                "parse_jd": {"skills": [{"skill": "Java", "importance": "required", "category": "language"}]},
                "rag_search_skills": {"matches": []},
                "analyze_coverage": {"covered": [], "weak": [], "missing": []},
                "generate_study_plan": {"plan": []},
                "generate_mock_questions": {"questions": []},
            }

        try:
            with patch.object(WorkflowRunner, "run", fake_run):
                result = asyncio.run(execute_interview_prep_run(run_id, "Java backend role"))

            self.assertEqual(result["status"], "done")
            nodes_detail = asyncio.run(list_run_nodes(run_id))
            self.assertEqual(len(nodes_detail["nodes"]), 5)
            self.assertTrue(all(node["status"] == "done" for node in nodes_detail["nodes"]))
            self.assertEqual(nodes_detail["nodes"][0]["node_id"], "parse_jd")
        finally:
            with SyncSession() as session:
                for node_run in session.query(WorkflowNodeRun).filter(WorkflowNodeRun.run_id == run_id).all():
                    session.delete(node_run)
                run = session.get(WorkflowRun, run_id)
                if run:
                    session.delete(run)
                session.commit()

    def test_start_response_marks_first_workflow_node_running(self):
        init_db()

        result = asyncio.run(run_interview_prep(InterviewPrepRequest(
            jd_text="Java backend role with Spring Boot, MySQL, Redis, message queue, system design, testing, and troubleshooting."
        ), BackgroundTasks()))

        run_id = result["run_id"]
        try:
            self.assertEqual(result["status"], "running")
            self.assertEqual(result["nodes"][0]["node_id"], "parse_jd")
            self.assertEqual(result["nodes"][0]["status"], "running")
            self.assertTrue(all(node["status"] == "pending" for node in result["nodes"][1:]))
        finally:
            with SyncSession() as session:
                for node_run in session.query(WorkflowNodeRun).filter(WorkflowNodeRun.run_id == run_id).all():
                    session.delete(node_run)
                run = session.get(WorkflowRun, run_id)
                if run:
                    session.delete(run)
                session.commit()

    def test_history_list_includes_result_and_error_summary(self):
        init_db()
        run_id = None
        with SyncSession() as session:
            run = WorkflowRun(
                workflow_type="interview_prep",
                input_data='{"jd_text":"岗位要求：Java 后端"}',
                status="failed",
                label="Java 后端",
                error="LLM failed",
            )
            session.add(run)
            session.commit()
            run_id = run.id

        try:
            history = asyncio.run(list_runs())
            item = next(r for r in history["runs"] if r["id"] == run_id)
            detail = asyncio.run(get_run(run_id))

            self.assertFalse(item["has_result"])
            self.assertIn("LLM failed", item["error"])
            self.assertEqual(detail["status"], "failed")
            self.assertIn("Java 后端", detail["input_data"])
        finally:
            with SyncSession() as session:
                run = session.get(WorkflowRun, run_id)
                if run:
                    session.delete(run)
                    session.commit()


if __name__ == "__main__":
    unittest.main()
