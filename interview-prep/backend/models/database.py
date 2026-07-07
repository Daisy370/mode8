"""SQLite database models using SQLAlchemy."""
import uuid
from datetime import datetime

from sqlalchemy import Column, String, Text, Integer, DateTime, ForeignKey, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from config import BASE_DIR, DATABASE_URL


class Base(DeclarativeBase):
    pass


class Document(Base):
    __tablename__ = "documents"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4())[:8])
    title = Column(String, nullable=False)
    source_type = Column(String, nullable=False)  # 'upload', 'manual'
    file_type = Column(String)  # 'md', 'txt', 'pdf', 'manual'
    content = Column(Text, nullable=False)
    chunk_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4())[:8])
    workflow_type = Column(String, nullable=False)
    input_data = Column(Text, nullable=False)
    status = Column(String, default="pending")  # pending, running, done, failed
    result = Column(Text)  # JSON
    error = Column(Text)
    label = Column(String, nullable=True)  # human-readable name e.g. "Java后端 — 阿里"
    created_at = Column(DateTime, default=datetime.utcnow)
    finished_at = Column(DateTime, nullable=True)


class WorkflowNodeRun(Base):
    __tablename__ = "workflow_node_runs"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4())[:8])
    run_id = Column(String, ForeignKey("workflow_runs.id"), nullable=False)
    node_id = Column(String, nullable=False)
    node_name = Column(String, nullable=False)
    status = Column(String, default="pending")
    input = Column(Text)
    output = Column(Text)
    error = Column(Text)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)


# Synchronous engine for table creation
_sync_url = DATABASE_URL.replace("sqlite+aiosqlite:///", "sqlite:///")
sync_engine = create_engine(_sync_url, echo=False)
SyncSession = sessionmaker(bind=sync_engine)


def init_db():
    """Create all tables."""
    Base.metadata.create_all(sync_engine)
