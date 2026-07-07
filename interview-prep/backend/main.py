"""FastAPI application entry point."""
import sys
from pathlib import Path

# Ensure backend dir is on path for imports
sys.path.insert(0, str(Path(__file__).resolve().parent))

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from models.database import init_db
from api.knowledge import router as knowledge_router
from api.qa import router as qa_router
from api.workflow import router as workflow_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    # Pre-warm embedding model in background so first upload doesn't pay cold-start cost
    import asyncio as _asyncio
    _asyncio.create_task(_prewarm_embedding())
    yield


async def _prewarm_embedding():
    """Load the embedding model in the background so it's ready before first use."""
    try:
        from services.knowledge import _get_embed_model
        import asyncio
        await asyncio.to_thread(_get_embed_model)
        print("Embedding model pre-warmed and ready")
    except Exception as e:
        print(f"Embedding pre-warm skipped: {e}")


app = FastAPI(title="SmartPrep API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# All route registrations must be BEFORE the static file mount at "/"
app.include_router(knowledge_router, prefix="/api/v1/knowledge", tags=["Knowledge"])
app.include_router(qa_router, prefix="/api/v1/qa", tags=["Q&A"])
app.include_router(workflow_router, prefix="/api/v1/workflow", tags=["Workflow"])


@app.get("/api/v1/health")
async def health():
    return {"status": "ok", "service": "SmartPrep API"}


# Serve frontend — MUST be the last registration
frontend_dir = Path(__file__).resolve().parent.parent / "frontend"
if frontend_dir.exists():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")
