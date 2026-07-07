"""Knowledge base API routes."""
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pydantic import BaseModel

from services.document import parse_file
from services.knowledge import (
    list_documents,
    get_document,
    create_document,
    delete_document,
)

router = APIRouter()


class ManualEntry(BaseModel):
    title: str
    content: str


@router.get("")
async def list_knowledge():
    """List all knowledge documents."""
    docs = list_documents()
    return {"documents": docs, "total": len(docs)}


@router.get("/{doc_id}")
async def get_knowledge(doc_id: str):
    """Get document detail including chunks."""
    doc = get_document(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".md", ".txt", ".pdf", ".docx"}


@router.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """Upload a document file (MD/TXT/PDF/DOCX). Max 10MB."""
    # Validate extension
    ext = ("." + file.filename.rsplit(".", 1)[-1].lower()) if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}")

    # Read with size check
    file_bytes = await file.read()
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail=f"File too large (max {MAX_UPLOAD_BYTES // 1024 // 1024}MB)")

    try:
        content = parse_file(file_bytes, file.filename)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to parse file")

    file_type = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else "txt"
    title = file.filename.rsplit(".", 1)[0] if "." in file.filename else file.filename
    doc_id = create_document(title=title, content=content, source_type="upload", file_type=file_type)

    return {"id": doc_id, "title": title, "status": "indexed"}


@router.post("/manual")
async def manual_entry(entry: ManualEntry):
    """Create a manual knowledge entry."""
    doc_id = create_document(
        title=entry.title,
        content=entry.content,
        source_type="manual",
        file_type="manual",
    )
    return {"id": doc_id, "title": entry.title, "status": "indexed"}


@router.delete("/{doc_id}")
async def delete_knowledge(doc_id: str):
    """Delete a document and its chunks."""
    success = delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"status": "deleted", "id": doc_id}
