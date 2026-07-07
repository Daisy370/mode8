# SmartPrep 架构设计文档

## 1. 系统架构

```
┌──────────────┐     ┌──────────────────────────────┐
│  Frontend    │────▶│  FastAPI (Backend)            │
│  SPA (Vanilla│◀────│  路由层: /api/v1/*             │
│   JS + TW)   │     │                               │
└──────────────┘     │  ┌─────────────────────────┐  │
                     │  │ Knowledge Service        │  │
                     │  │  - 文档解析 (MD/PDF/TXT)   │  │
                     │  │  - SentenceSplitter 分块  │  │
                     │  │  - BGE Embedding 向量化   │  │
                     │  │  - ChromaDB 存储 & 检索    │  │
                     │  └─────────────────────────┘  │
                     │  ┌─────────────────────────┐  │
                     │  │ RAG Service              │  │
                     │  │  - 检索: top-k + 阈值过滤  │  │
                     │  │  - 生成: Prompt 模板 + LLM │  │
                     │  │  - 来源追溯               │  │
                     │  └─────────────────────────┘  │
                     │  ┌─────────────────────────┐  │
                     │  │ Workflow Engine          │  │
                     │  │  - DAG 定义 (节点+边)      │  │
                     │  │  - Kahn 拓扑分层           │  │
                     │  │  - 同层并行 (asyncio)      │  │
                     │  │  - 状态持久化 (SQLite)     │  │
                     │  └─────────────────────────┘  │
                     │  ┌─────────────────────────┐  │
                     │  │ LLM Service              │  │
                     │  │  - OpenAI-compatible API  │  │
                     │  │  - chat / chat_json       │  │
                     │  │  - 可替换任何厂商          │  │
                     │  └─────────────────────────┘  │
                     └──────────────────────────────┘
                               │
                    ┌──────────┴──────────┐
                    │                     │
               ┌────┴────┐         ┌─────┴─────┐
               │ChromaDB │         │  LLM API  │
               │(本地持久)│         │(DeepSeek)  │
               └─────────┘         └───────────┘
```

## 2. RAG 全链路

```
文档导入 → 解析(MD/PDF/TXT) → SentenceSplitter 分块(chunk_size=512, overlap=50)
    → BGE Embedding 向量化 → ChromaDB 持久化

用户提问 → BGE Embedding 向量化 → ChromaDB 相似度检索(top_k=5)
    → 阈值过滤(score<0.3 丢弃) → Prompt模板拼接知识上下文 → LLM 生成回答
```

**Chunking 策略**：
- 默认 chunk_size=512, chunk_overlap=50
- Markdown 文档按段落(`\n\n`)优先分割，保持语义完整性
- 每个 chunk 存储原始文本 + metadata(doc_id, doc_title, chunk_index)

**检索质量保证**：
- 向量相似度阈值 0.3，低于此值视为不相关
- 可扩展 BM25 + 向量混合检索（LlamaIndex HybridRetriever）
- Embedding 模型选 BAAI/bge-small-zh-v1.5，中文语义检索效果好

## 3. 工作流引擎设计

### 3.1 核心概念

- **Node**：工作流节点，包含 id、name、async 执行函数
- **Workflow**：DAG 定义，包含节点列表 + 依赖边
- **WorkflowRunner**：执行器，拓扑分层后同层并行执行

### 3.2 调度算法

1. Kahn 算法拓扑排序，将节点分为多个层级
2. 同层节点通过 `asyncio.gather` 并行执行
3. 每层等待所有节点完成后，收集输出传递给下一层
4. 节点异常不阻断整个流程，存储 `{"error": "..."}` 后继续

```
解析JD (Layer 0)
    │
RAG检索 (Layer 1)
    │
覆盖度分析 (Layer 2)
    │
┌───┴───┐
▼       ▼
复习计划  模拟面试   (Layer 3, 并行)
```

### 3.3 面试准备工作流节点

| 节点 | 处理逻辑 | LLM调用 |
|------|---------|---------|
| parse_jd | 提取 JD 中的技能要求 → 结构化 JSON | ✅ JSON mode |
| rag_search_skills | 对每项技能逐一检索知识库 | ❌ |
| analyze_coverage | 基于检索结果判断掌握程度 | ✅ JSON mode |
| generate_study_plan | 按优先级排 7 天复习计划 | ✅ JSON mode |
| generate_mock_questions | 生成预测面试题 + 参考答案 | ✅ JSON mode |

## 4. 数据流

```
用户上传文件/手动录入
    → document.parse_file() 解析文本
    → knowledge.create_document()
        → SentenceSplitter 分块
        → BGE Embedding
        → ChromaDB insert_nodes()
        → SQLite 存元数据

用户粘贴 JD
    → workflow.run()
        → parse_jd (LLM) → skills[]
        → rag_search_skills → matches[]
        → analyze_coverage (LLM) → {covered, weak, missing}
        → generate_study_plan (LLM) → plan[]
        → generate_mock_questions (LLM) → questions[]
    → 结果存入 workflow_runs 表

用户提问
    → rag.rag_ask()
        → knowledge.retrieve() → chunks[]
        → Prompt 拼接 + LLM → answer + sources
```

## 5. 技术决策

### 5.1 为什么自研 DAG 引擎？

- Prefect/Temporal 太重，不适合嵌入型项目
- 100行代码实现核心能力：拓扑排序、并行执行、状态管理
- 面试时能讲清楚调度原理，比"引用了XX框架"有说服力

### 5.2 为什么 LlamaIndex 而不是 LangChain？

- LlamaIndex 聚焦 RAG：Document → Index → QueryEngine 三步完成
- LangChain 抽象层太厚，Chain/Agent/Tool 概念复杂，这个规模用不着
- 选工具的原则：刚好够用 > 功能丰富

### 5.3 为什么本地 Embedding？

- BGE 模型本地运行，零 API 成本
- 中文语义检索效果好
- 离线可用，不依赖外部服务
- 对于个人知识库（几千条笔记），本地模型完全够用

### 5.4 为什么 SQLite + ChromaDB？

- SQLite：零配置、单文件、足够轻量
- ChromaDB：纯 Python、本地运行、API 简洁
- 都不需要独立部署服务，一个 `pip install` 搞定
- 等数据量上去了，ChromaDB 可无缝迁移到 Qdrant/Milvus

## 6. 扩展方向

- [ ] 混合检索：BM25 + 向量融合
- [ ] Rerank：用 Cross-encoder 对初检结果精排
- [ ] 更多工作流：简历分析、技术栈评估
- [ ] 知识图谱：提取知识点间的关联
- [ ] 多用户支持：用户隔离 + 权限
