"""Workflow definitions for the application."""
from workflow.engine import Node, Workflow
from workflow.nodes import (
    parse_jd,
    rag_search_skills,
    analyze_coverage,
    generate_study_plan,
    generate_mock_questions,
)


def create_interview_prep_workflow() -> Workflow:
    """Create the interview preparation workflow DAG.

    DAG structure:
        parse_jd
           │
    rag_search_skills
           │
    analyze_coverage
           │
      ┌────┴────┐
      ▼         ▼
    study_plan  mock_questions
    """
    nodes = [
        Node("parse_jd", "解析JD", parse_jd, "提取JD中的技能要求"),
        Node("rag_search_skills", "RAG检索匹配", rag_search_skills, "逐一在知识库中检索匹配"),
        Node("analyze_coverage", "覆盖度分析", analyze_coverage, "判断每项技能的掌握程度"),
        Node("generate_study_plan", "生成复习计划", generate_study_plan, "按优先级排7天复习计划"),
        Node("generate_mock_questions", "生成模拟面试题", generate_mock_questions, "预测面试题+参考答案"),
    ]

    edges = [
        ("parse_jd", "rag_search_skills"),
        ("rag_search_skills", "analyze_coverage"),
        ("analyze_coverage", "generate_study_plan"),
        ("analyze_coverage", "generate_mock_questions"),
    ]

    return Workflow("interview_prep", nodes, edges)
