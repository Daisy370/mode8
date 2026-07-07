"""Application configuration."""
import os
from pathlib import Path

# Project root
BASE_DIR = Path(__file__).resolve().parent.parent

# Database
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite+aiosqlite:///{BASE_DIR / 'data' / 'app.db'}")

# ChromaDB
CHROMA_PERSIST_DIR = str(BASE_DIR / "data" / "chroma")

# LLM (OpenAI-compatible API)
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://api.deepseek.com")
LLM_MODEL = os.getenv("LLM_MODEL", "deepseek-v4-flash")

# Embedding (local model)
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-zh-v1.5")

# Chunking
CHUNK_SIZE = 512
CHUNK_OVERLAP = 50

# Retrieval
RETRIEVAL_TOP_K = 5
SIMILARITY_THRESHOLD = 0.30

# Server
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8000"))
