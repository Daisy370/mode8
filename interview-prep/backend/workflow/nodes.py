"""Workflow node implementations for interview preparation."""
import json
import re

from services.llm import chat, chat_json
from services.knowledge import retrieve


# ─── Node 1: Parse JD ────────────────────────────────────────────

JD_PARSE_PROMPT = """你是一位技术面试专家。分析以下职位描述(JD)，提取所有技术技能要求。

输出严格 JSON 数组，每项包含：
- skill: 技能名称
- importance: "required" 或 "preferred"
- category: 编程语言/框架/数据库/中间件/系统设计/工具/软技能

JD内容：
{jd_text}"""


async def parse_jd(input_data: dict, outputs: dict) -> dict:
    """Extract structured skill requirements from JD text."""
    jd_text = input_data.get("jd_text", "")
    if not jd_text:
        return {"error": "JD text is empty"}

    response = await chat_json([
        {"role": "user", "content": JD_PARSE_PROMPT.format(jd_text=jd_text[:3000])}
    ])

    try:
        # Strip markdown code fences if present
        cleaned = re.sub(r'^```(?:json)?\s*', '', response.strip())
        cleaned = re.sub(r'```\s*$', '', cleaned)
        skills = json.loads(cleaned)
        if isinstance(skills, dict):
            skills = skills.get("skills", skills.get("data", []))
        return {"skills": skills}
    except json.JSONDecodeError:
        return {"skills": [], "raw": response, "error": "Failed to parse JSON"}


# ─── Node 2: RAG search per skill ─────────────────────────────────

async def rag_search_skills(input_data: dict, outputs: dict) -> dict:
    """For each extracted skill, search the knowledge base."""
    parsed = outputs.get("parse_jd", {})
    skills = parsed.get("skills", [])

    if not skills:
        return {"matches": []}

    matches = []
    for skill_item in skills:
        skill_name = skill_item.get("skill", "")
        chunks = retrieve(skill_name, top_k=3)
        matches.append({
            "skill": skill_name,
            "importance": skill_item.get("importance", "required"),
            "category": skill_item.get("category", ""),
            "results": chunks,
            "has_match": len(chunks) > 0,
        })

    return {"matches": matches}


# ─── Node 3: Coverage analysis ────────────────────────────────────

COVERAGE_PROMPT = """分析以下职位技能匹配情况，对每项技能判断掌握程度。

候选人对各技能的检索结果（有相关文档=有准备，无=缺失）：

{matches_summary}

请输出严格 JSON：
{{
  "covered": [{{"skill": "...", "detail": "已有系统学习笔记"}}],
  "weak": [{{"skill": "...", "detail": "有文档但不够深入"}}],
  "missing": [{{"skill": "...", "detail": "完全缺失"}}]
}}

规则：
- covered: 检索到 ≥3 个相关 chunk → 准备充分
- weak: 检索到 1-2 个相关 chunk → 有涉猎但不深入
- missing: 0 个相关 chunk → 完全缺失
"""


async def analyze_coverage(input_data: dict, outputs: dict) -> dict:
    """Analyze which skills are covered vs missing."""
    search_result = outputs.get("rag_search_skills", {})
    matches = search_result.get("matches", [])

    if not matches:
        return {"covered": [], "weak": [], "missing": []}

    # Build summary for LLM
    summary_lines = []
    for m in matches:
        count = len(m.get("results", []))
        summary_lines.append(f"- {m['skill']} ({m['importance']}): {count} 个相关chunk")
    summary = "\n".join(summary_lines)

    response = await chat_json([
        {"role": "user", "content": COVERAGE_PROMPT.format(matches_summary=summary)}
    ])

    try:
        cleaned = re.sub(r'^```(?:json)?\s*', '', response.strip())
        cleaned = re.sub(r'```\s*$', '', cleaned)
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # Fallback: simple rule-based classification
        covered, weak, missing = [], [], []
        for m in matches:
            count = len(m.get("results", []))
            entry = {"skill": m["skill"], "importance": m["importance"], "detail": f"{count} chunks found"}
            if count >= 3:
                covered.append(entry)
            elif count >= 1:
                weak.append(entry)
            else:
                missing.append(entry)
        return {"covered": covered, "weak": weak, "missing": missing}


def _compact_text(text: str, limit: int = 1600) -> str:
    """Keep prompt context compact while preserving JD wording."""
    normalized = re.sub(r"\s+", " ", text or "").strip()
    return normalized[:limit]


def _summarize_skill_requirements(skills: list[dict]) -> list[dict]:
    """Keep structured skill metadata for downstream generation."""
    summary = []
    for item in skills:
        summary.append({
            "skill": item.get("skill", ""),
            "importance": item.get("importance", "required"),
            "category": item.get("category", ""),
        })
    return summary


def _summarize_matches(matches: list[dict]) -> list[dict]:
    """Summarize retrieval evidence for prompt grounding."""
    summary = []
    for match in matches:
        sources = []
        for chunk in match.get("results", [])[:2]:
            sources.append({
                "doc_title": chunk.get("doc_title", ""),
                "text_preview": _compact_text(chunk.get("text", ""), 180),
            })
        summary.append({
            "skill": match.get("skill", ""),
            "importance": match.get("importance", "required"),
            "category": match.get("category", ""),
            "hit_count": len(match.get("results", [])),
            "sources": sources,
        })
    return summary


# ─── Node 4: Generate study plan ──────────────────────────────────

STUDY_PLAN_PROMPT = """基于以下岗位 JD、技能覆盖度和知识库检索证据，生成一个 7 天的面试准备计划。

岗位 JD 摘要：
{jd_context}

JD 技能要求：
{skills}

覆盖度分析：
- 已覆盖：{covered}
- 薄弱：{weak}
- 缺失：{missing}

知识库检索证据：
{matches}

要求：
1. 必须紧扣岗位 JD 中的职责、技术栈和业务场景，不要生成通用学习清单。
2. 优先安排 required 技能、JD 高频职责、薄弱项和缺失项。
3. 每天安排 2-3 个任务，任务要写成可执行动作，并尽量关联岗位场景。
4. 如果知识库有命中文档，任务中应体现如何复习这些文档；没有命中时说明需要补齐。

输出 JSON：
{{
  "plan": [
    {{"day": 1, "focus": "...", "tasks": ["...", "..."]}},
    ...
  ]
}}
"""


async def generate_study_plan(input_data: dict, outputs: dict) -> dict:
    """Generate a 7-day study plan based on coverage analysis."""
    parsed = outputs.get("parse_jd", {})
    search_result = outputs.get("rag_search_skills", {})
    coverage = outputs.get("analyze_coverage", {})
    covered = json.dumps(coverage.get("covered", []), ensure_ascii=False)
    weak = json.dumps(coverage.get("weak", []), ensure_ascii=False)
    missing = json.dumps(coverage.get("missing", []), ensure_ascii=False)
    skills = json.dumps(_summarize_skill_requirements(parsed.get("skills", [])), ensure_ascii=False)
    matches = json.dumps(_summarize_matches(search_result.get("matches", [])), ensure_ascii=False)

    plan_prompt = STUDY_PLAN_PROMPT.format(
        jd_context=_compact_text(input_data.get("jd_text", "")),
        skills=skills,
        covered=covered,
        weak=weak,
        missing=missing,
        matches=matches,
    )

    response = await chat_json([{"role": "user", "content": plan_prompt}])

    try:
        cleaned = re.sub(r'^```(?:json)?\s*', '', response.strip())
        cleaned = re.sub(r'```\s*$', '', cleaned)
        return json.loads(cleaned)
    except json.JSONDecodeError:
        return {"plan": [], "warning": "Failed to generate plan"}


# ─── Node 5: Generate mock interview questions ────────────────────

MOCK_PROMPT = """基于以下岗位 JD、技能要求、知识覆盖情况和检索证据，生成 5 道模拟面试题及参考答案。

岗位 JD 摘要：
{jd_context}

JD 技能要求：
{skills}

候选人已覆盖的技能（可问深入）：{covered}
候选人薄弱的技能（建议回避深度提问）：{weak}
候选人缺失的技能（不要问）：{missing}

知识库检索证据：
{matches}

要求：
1. 每道题都要贴合岗位 JD 中的职责、技术栈或业务场景。
2. 至少 2 道题考察岗位中的项目/业务场景，例如系统开发、性能优化、缓存、数据库或接口设计。
3. 优先围绕 required 技能和薄弱项追问；缺失项可以作为补强建议，但不要假设候选人已经掌握。
4. reference_answer 要能指导候选人组织回答，避免泛泛而谈。
5. knowledge_source 应写明参考了哪些知识库文档；没有命中时写“知识库暂无相关文档”。

输出 JSON：
{{
  "questions": [
    {{
      "question": "面试题",
      "type": "基础/项目/设计/行为",
      "difficulty": "easy/medium/hard",
      "reference_answer": "参考答案",
      "knowledge_source": "基于知识库中哪些文档"
    }}
  ]
}}
"""


async def generate_mock_questions(input_data: dict, outputs: dict) -> dict:
    """Generate mock interview questions based on JD and coverage."""
    parsed = outputs.get("parse_jd", {})
    search_result = outputs.get("rag_search_skills", {})
    coverage = outputs.get("analyze_coverage", {})

    skills = json.dumps(_summarize_skill_requirements(parsed.get("skills", [])), ensure_ascii=False)
    covered = json.dumps(coverage.get("covered", []), ensure_ascii=False)
    weak = json.dumps(coverage.get("weak", []), ensure_ascii=False)
    missing = json.dumps(coverage.get("missing", []), ensure_ascii=False)
    matches = json.dumps(_summarize_matches(search_result.get("matches", [])), ensure_ascii=False)

    prompt = MOCK_PROMPT.format(
        jd_context=_compact_text(input_data.get("jd_text", "")),
        skills=skills,
        covered=covered,
        weak=weak,
        missing=missing,
        matches=matches,
    )

    response = await chat_json([{"role": "user", "content": prompt}])

    try:
        cleaned = re.sub(r'^```(?:json)?\s*', '', response.strip())
        cleaned = re.sub(r'```\s*$', '', cleaned)
        return json.loads(cleaned)
    except json.JSONDecodeError:
        return {"questions": [], "warning": "Failed to generate questions"}
