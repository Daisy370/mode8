# SmartPrep — 基于RAG的智能面试准备平台

> Python / FastAPI / LlamaIndex / ChromaDB / BGE Embedding / DAG Workflow Engine

## 简介

SmartPrep 将个人技术笔记（刷题记录、八股文、面经）构建为可检索的 RAG 知识库，粘贴目标岗位 JD 后自动生成：
- 📋 技能要求提取
- 📊 知识覆盖度报告（已覆盖 / 薄弱 / 缺失）
- 📅 7天复习计划
- 🎯 模拟面试题 + 参考答案

## 快速开始

### 1. 安装依赖

```bash
cd backend
pip install -r requirements.txt
```

### 2. 配置 LLM API Key

仓库中提供了 `.env.example` 作为配置模板，但真实 API Key 不应写入代码或提交到 GitHub。当前项目默认从系统环境变量读取配置：

```bash
# Linux/Mac
export LLM_API_KEY="你的DeepSeek API Key"

# Windows PowerShell
$env:LLM_API_KEY="你的DeepSeek API Key"
```

默认使用 DeepSeek API（国内直连），也可在 `backend/config.py` 中切换到任何 OpenAI 兼容接口。

如果要长期保存本机环境变量，Windows PowerShell 可以使用：

```powershell
setx LLM_API_KEY "你的DeepSeek API Key"
```

执行后需要重新打开终端窗口。

### 3. 启动服务

```bash
cd backend
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

### 4. 打开界面

浏览器访问 `http://localhost:8000`，三个页面：
- **知识库**：上传/录入文档，查看分块
- **智能问答**：基于知识库的 RAG 问答
- **面试工作流**：粘贴 JD → 一站式生成准备计划

### 5. 导入示例数据

```bash
# 通过 API 导入
curl -X POST http://localhost:8000/api/v1/knowledge/upload \
  -F "file=@../sample_data/algorithms.md"

curl -X POST http://localhost:8000/api/v1/knowledge/upload \
  -F "file=@../sample_data/java-interview.md"

curl -X POST http://localhost:8000/api/v1/knowledge/upload \
  -F "file=@../sample_data/system-design.md"
```

或在界面中直接上传/手动录入。

## 上传 GitHub 前注意事项

- 不要提交真实 API Key、`.env`、证书或 token。
- 不要提交 `data/` 目录；其中包含本地 SQLite 数据库、Chroma 向量索引、问答/工作流历史等运行时数据。
- `.env.example` 只放占位符，用来说明需要哪些环境变量。
- clone 项目后需要重新设置 `LLM_API_KEY`，并重新导入本地知识库文档。
- 提交前可以运行 `git grep -n "sk-" HEAD` 检查历史提交中是否存在明显的 API Key。

## 技术栈

| 层 | 技术 | 说明 |
|----|------|------|
| 后端框架 | FastAPI | 异步、自动 API 文档 |
| RAG 编排 | LlamaIndex | 文档解析、索引、检索 |
| 向量数据库 | ChromaDB | 本地运行、零配置 |
| Embedding | BAAI/bge-small-zh-v1.5 | 中文优化、本地运行 |
| LLM | DeepSeek API (兼容 OpenAI) | 国内直连、便宜 |
| 数据库 | SQLite + SQLAlchemy | 元数据存储 |
| 工作流 | 自研轻量 DAG 引擎 | 拓扑排序 + 并行执行 |
| 前端 | Vanilla JS + Tailwind CSS CDN | 无构建工具 |

## API 文档

启动后访问 `http://localhost:8000/docs` 查看 Swagger UI。

### 知识库

```
POST   /api/v1/knowledge/upload     # 上传文件
POST   /api/v1/knowledge/manual     # 手动录入
GET    /api/v1/knowledge            # 知识列表
GET    /api/v1/knowledge/{id}       # 详情（含chunks）
DELETE /api/v1/knowledge/{id}       # 删除
```

### 问答

```
POST /api/v1/qa/ask         # RAG 问答（检索+生成）
POST /api/v1/qa/retrieve    # 仅检索（不生成）
```

### 工作流

```
POST /api/v1/workflow/interview-prep   # 执行面试准备工作流
GET  /api/v1/workflow/runs             # 运行历史
GET  /api/v1/workflow/runs/{id}        # 运行详情
```

## 项目结构

```
interview-prep/
├── backend/
│   ├── main.py              # FastAPI 入口
│   ├── config.py            # 配置文件
│   ├── models/database.py   # SQLAlchemy 模型
│   ├── services/
│   │   ├── knowledge.py     # 知识库服务
│   │   ├── rag.py           # RAG 服务
│   │   ├── llm.py           # LLM 调用封装
│   │   └── document.py      # 文档解析
│   ├── workflow/
│   │   ├── engine.py        # DAG 引擎
│   │   ├── nodes.py         # 工作流节点
│   │   └── definitions.py   # 工作流定义
│   └── api/                 # API 路由
├── frontend/                # SPA 前端
├── sample_data/             # 示例数据
├── .env.example             # 环境变量模板（不包含真实密钥）
├── data/                    # 运行时数据（SQLite + ChromaDB）
├── ARCHITECTURE.md          # 架构设计文档
└── README.md
```
