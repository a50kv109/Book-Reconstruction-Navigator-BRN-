"""Минимальный каркас FastAPI backend для BOOK-TO-APP Factory (Bootstrap)."""

from dataclasses import asdict
import os
from pathlib import Path
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .pdf_intake import MAX_PDF_SIZE_BYTES, validate_and_inspect_pdf

app = FastAPI(
    title="BOOK-TO-APP Factory API",
    version="0.1.0-bootstrap",
    description="Каркас backend: проверка доступности и базовый приём PDF.",
)

allowed_origins = os.getenv("CORS_ALLOW_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins if origin.strip()],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

STORAGE_DIR = Path(os.getenv("UPLOAD_STORAGE_DIR", "data/uploads")).resolve()
MAX_SIZE_MB = int(os.getenv("MAX_PDF_SIZE_MB", "25"))
MAX_SIZE_BYTES = min(MAX_SIZE_MB * 1024 * 1024, MAX_PDF_SIZE_BYTES)


@app.get("/api/health")
def health_check() -> dict[str, object]:
    """Проверка доступности backend."""
    return {
        "status": "ok",
        "service": "book-to-app-factory-fastapi",
        "version": "0.1.0-bootstrap",
        "max_pdf_size_mb": MAX_SIZE_MB,
        "external_ai_enabled": os.getenv("FACTORY_EXTERNAL_AI_ENABLED", "false").lower() == "true",
    }


@app.post("/api/intake/upload")
async def upload_pdf(file: UploadFile = File(...)) -> dict[str, object]:
    """Приём PDF-файла с базовой проверкой типа, размера и вычислением SHA-256."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Допускаются только файлы с расширением .pdf.")

    content = await file.read(MAX_SIZE_BYTES + 1)
    try:
        summary = validate_and_inspect_pdf(file.filename, content, max_size_bytes=MAX_SIZE_BYTES)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    target = (STORAGE_DIR / f"{summary.book_id}.pdf").resolve()
    if not str(target).startswith(str(STORAGE_DIR) + os.sep):
        raise HTTPException(status_code=400, detail="Недопустимый путь сохранения файла.")

    if not target.exists():
        target.write_bytes(content)

    return {
        "accepted": True,
        "document": asdict(summary),
    }
