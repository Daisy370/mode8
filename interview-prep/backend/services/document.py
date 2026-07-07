"""Document parsing utilities for various file types."""
import io
from pathlib import Path


def parse_file(file_bytes: bytes, filename: str) -> str:
    """Parse uploaded file bytes into plain text based on extension."""
    ext = Path(filename).suffix.lower()

    if ext == ".txt":
        return _parse_txt(file_bytes)
    elif ext == ".md":
        return _parse_txt(file_bytes)  # Markdown is plaintext
    elif ext == ".pdf":
        return _parse_pdf(file_bytes)
    elif ext == ".docx":
        return _parse_docx(file_bytes)
    else:
        raise ValueError(f"Unsupported file type: {ext}")


def _parse_txt(file_bytes: bytes) -> str:
    """Parse plain text / Markdown."""
    for encoding in ("utf-8", "gbk", "gb2312", "latin-1"):
        try:
            return file_bytes.decode(encoding)
        except (UnicodeDecodeError, LookupError):
            continue
    return file_bytes.decode("utf-8", errors="replace")


def _parse_pdf(file_bytes: bytes) -> str:
    """Extract text from PDF."""
    from PyPDF2 import PdfReader

    reader = PdfReader(io.BytesIO(file_bytes))
    texts = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            texts.append(text)
    return "\n\n".join(texts)


def _parse_docx(file_bytes: bytes) -> str:
    """Extract text from DOCX."""
    from docx import Document

    doc = Document(io.BytesIO(file_bytes))
    texts = []
    for para in doc.paragraphs:
        if para.text.strip():
            texts.append(para.text)
    return "\n".join(texts)
