"""Базовая проверка и расчёт метаданных входного PDF (без изменения оригинала)."""

import hashlib
import re
from dataclasses import dataclass


PDF_MAGIC = b"%PDF-"
MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB


@dataclass(frozen=True)
class PdfIntakeSummary:
    filename: str
    size_bytes: int
    sha256: str
    book_id: str
    pdf_version: str
    estimated_page_count: int | None
    is_encrypted: bool


def validate_and_inspect_pdf(filename: str, content: bytes, max_size_bytes: int = MAX_PDF_SIZE_BYTES) -> PdfIntakeSummary:
    """Проверяет заголовок %PDF-, размер и вычисляет неизменяемый SHA-256 и book_id."""
    if not content:
        raise ValueError("Файл пуст.")
    if len(content) > max_size_bytes:
        raise ValueError(f"Превышен максимальный размер файла ({max_size_bytes} байт).")
    if not content[:5] == PDF_MAGIC:
        raise ValueError("Файл не является корректным PDF (отсутствует заголовок %PDF-).")

    sha256 = hashlib.sha256(content).hexdigest()
    book_id = f"book_{sha256[:16]}"

    header_line = content[:32].decode("latin-1", errors="ignore")
    version_match = re.search(r"%PDF-(\d+\.\d+)", header_line)
    pdf_version = version_match.group(1) if version_match else "unknown"

    latin_text = content.decode("latin-1", errors="ignore")
    page_matches = re.findall(r"/Type\s*/Page(?!s)\b", latin_text)
    estimated_pages = len(page_matches) if page_matches else None
    is_encrypted = bool(re.search(r"/Encrypt\b", latin_text))

    safe_name = filename.replace("\\", "/").split("/")[-1] or "document.pdf"
    return PdfIntakeSummary(
        filename=safe_name,
        size_bytes=len(content),
        sha256=sha256,
        book_id=book_id,
        pdf_version=pdf_version,
        estimated_page_count=estimated_pages,
        is_encrypted=is_encrypted,
    )
