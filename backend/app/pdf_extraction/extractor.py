"""Модуль структурного извлечения PDF на базе PyMuPDF (fitz) — этап M1.1.

Содержит ту же семикомпонентную архитектуру, что и Node.js движок (pdfjs-dist),
для воспроизводимого запуска в локальном Python/FastAPI окружении:
- PdfDocumentReader
- PdfMetadataExtractor
- PageExtractor
- TextBlockExtractor
- ImageExtractor
- CoordinateNormalizer
- ExtractionResultBuilder
"""

from __future__ import annotations

import hashlib
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from ..interfaces import PageTextProvider, PageTextResult

try:
    import fitz  # type: ignore[import-untyped]
except ImportError as exc:  # pragma: no cover - depends on runtime environment
    fitz = None  # type: ignore[assignment]
    _FITZ_IMPORT_ERROR: Exception | None = exc
else:
    _FITZ_IMPORT_ERROR = None


def require_pymupdf() -> Any:
    """Проверяет доступность PyMuPDF без подмены или имитации."""
    if fitz is None:
        raise RuntimeError(
            "PyMuPDF (fitz) не установлен в текущем окружении. "
            "Установите зависимости: pip install -r backend/requirements.txt"
        ) from _FITZ_IMPORT_ERROR
    return fitz


class CoordinateNormalizer:
    """Нормализация координат PDF в диапазон [0..1] относительно размеров страницы."""

    def normalize(
        self, bbox: tuple[float, float, float, float], width: float, height: float
    ) -> list[float]:
        if width <= 0 or height <= 0:
            return [0.0, 0.0, 0.0, 0.0]
        x0, y0, x1, y1 = bbox
        return [
            round(max(0.0, min(1.0, x0 / width)), 4),
            round(max(0.0, min(1.0, y0 / height)), 4),
            round(max(0.0, min(1.0, x1 / width)), 4),
            round(max(0.0, min(1.0, y1 / height)), 4),
        ]

    def is_within_bounds(
        self, bbox: tuple[float, float, float, float], width: float, height: float
    ) -> bool:
        x0, y0, x1, y1 = bbox
        eps = 0.5
        return (
            x0 >= -eps
            and y0 >= -eps
            and x1 <= width + eps
            and y1 <= height + eps
            and x1 > x0
            and y1 > y0
        )


class PyMuPdfTextProvider(PageTextProvider):
    """Реализация PageTextProvider для нативного текстового слоя PDF."""

    def extract_page_text(self, pdf_path: str, page_index: int) -> PageTextResult:
        pdf = require_pymupdf()
        with pdf.open(pdf_path) as doc:
            page = doc[page_index]
            text = page.get_text("text")
            return PageTextResult(
                page_index=page_index,
                text=text,
                source="native_pdf_text",
                confidence=1.0 if text.strip() else None,
            )


class PdfDocumentReader:
    """Открывает исходный PDF в режиме read-only."""

    def open(self, pdf_path: str | Path) -> Any:
        pdf = require_pymupdf()
        return pdf.open(str(pdf_path))


class PdfMetadataExtractor:
    """Извлекает реальные метаданные PDF из словаря документа."""

    def extract(self, doc: Any) -> dict[str, Any]:
        meta = doc.metadata or {}
        return {
            "title": meta.get("title") or None,
            "author": meta.get("author") or None,
            "subject": meta.get("subject") or None,
            "keywords": meta.get("keywords") or None,
            "creator": meta.get("creator") or None,
            "producer": meta.get("producer") or None,
            "creation_date": meta.get("creationDate") or None,
            "mod_date": meta.get("modDate") or None,
            "is_encrypted": bool(doc.is_encrypted),
        }


class TextBlockExtractor:
    """Извлекает текстовые блоки, координаты, порядок чтения и шрифты."""

    def __init__(self, normalizer: CoordinateNormalizer) -> None:
        self.normalizer = normalizer

    def extract(self, page: Any, page_index: int) -> list[dict[str, Any]]:
        width = float(page.rect.width)
        height = float(page.rect.height)
        page_dict = page.get_text("dict")
        blocks: list[dict[str, Any]] = []
        order = 0

        for raw in page_dict.get("blocks", []):
            if raw.get("type") != 0:
                continue
            lines = raw.get("lines", [])
            text_lines: list[str] = []
            dominant_font = {"name": "Unknown", "size": 10.0, "is_bold": False, "is_italic": False}
            max_chars = -1

            for line in lines:
                spans_text: list[str] = []
                for span in line.get("spans", []):
                    s_text = span.get("text", "")
                    if s_text:
                        spans_text.append(s_text)
                        if len(s_text.strip()) > max_chars:
                            max_chars = len(s_text.strip())
                            flags = int(span.get("flags", 0))
                            dominant_font = {
                                "name": span.get("font", "Unknown"),
                                "size": round(float(span.get("size", 10.0)), 1),
                                "is_bold": bool(flags & 16),
                                "is_italic": bool(flags & 2),
                            }
                line_str = "".join(spans_text).strip()
                if line_str:
                    text_lines.append(line_str)

            full_text = "\n".join(text_lines).strip()
            if not full_text:
                continue

            bbox = tuple(round(float(v), 2) for v in raw["bbox"])
            norm_bbox = self.normalizer.normalize(bbox, width, height)  # type: ignore[arg-type]
            valid_bounds = self.normalizer.is_within_bounds(bbox, width, height)  # type: ignore[arg-type]
            block_id = f"p{page_index}_b{order}"
            quote_hash = hashlib.sha256(full_text.encode("utf-8")).hexdigest()[:32]

            blocks.append(
                {
                    "block_id": block_id,
                    "page_index": page_index,
                    "text": full_text,
                    "bbox": list(bbox),
                    "normalized_bbox": norm_bbox,
                    "reading_order": order,
                    "extraction_method": "native_pdf_text",
                    "font_information": dominant_font,
                    "verification_status": "unverified",
                    "anchor_check": "passed" if valid_bounds else "failed",
                    "anchors": [
                        {"anchor_type": "page_anchor", "page_index": page_index, "printed_label": str(page_index + 1)},
                        {"anchor_type": "region_anchor", "page_index": page_index, "bbox": norm_bbox},
                        {
                            "anchor_type": "text_anchor",
                            "page_index": page_index,
                            "block_id": block_id,
                            "char_start": 0,
                            "char_end": len(full_text),
                            "quote_hash": quote_hash,
                        },
                    ],
                }
            )
            order += 1

        return blocks


class ImageExtractor:
    """Обнаруживает и при необходимости извлекает встроенные изображения с bbox."""

    def __init__(self, normalizer: CoordinateNormalizer) -> None:
        self.normalizer = normalizer

    def extract(
        self, doc: Any, page: Any, page_index: int, output_dir: Path | None = None
    ) -> list[dict[str, Any]]:
        width = float(page.rect.width)
        height = float(page.rect.height)
        results: list[dict[str, Any]] = []

        for idx, img_info in enumerate(page.get_images(full=True)):
            xref = img_info[0]
            rects = page.get_image_rects(xref)
            if not rects:
                continue
            rect = rects[0]
            bbox = (round(rect.x0, 2), round(rect.y0, 2), round(rect.x1, 2), round(rect.y1, 2))
            norm_bbox = self.normalizer.normalize(bbox, width, height)
            extracted = doc.extract_image(xref)
            img_bytes: bytes = extracted["image"]
            img_ext: str = extracted.get("ext", "png")
            sha256 = hashlib.sha256(img_bytes).hexdigest()

            asset_path: str | None = None
            if output_dir is not None:
                assets_dir = output_dir / "assets"
                assets_dir.mkdir(parents=True, exist_ok=True)
                file_name = f"page_{page_index + 1:03d}_img_{idx}.{img_ext}"
                (assets_dir / file_name).write_bytes(img_bytes)
                asset_path = f"assets/{file_name}"

            results.append(
                {
                    "image_id": f"p{page_index}_img{idx}",
                    "page_index": page_index,
                    "bbox": list(bbox),
                    "normalized_bbox": norm_bbox,
                    "width": extracted.get("width"),
                    "height": extracted.get("height"),
                    "format": img_ext,
                    "extracted_asset_path": asset_path,
                    "sha256": sha256,
                    "anchors": [
                        {"anchor_type": "page_anchor", "page_index": page_index},
                        {"anchor_type": "region_anchor", "page_index": page_index, "bbox": norm_bbox},
                    ],
                }
            )
        return results


class PageExtractor:
    """Извлекает одну страницу целиком: геометрию, текстовые блоки и изображения."""

    def __init__(self, text_extractor: TextBlockExtractor, image_extractor: ImageExtractor) -> None:
        self.text_extractor = text_extractor
        self.image_extractor = image_extractor

    def extract(
        self, doc: Any, page_index: int, output_dir: Path | None = None
    ) -> dict[str, Any]:
        page = doc[page_index]
        blocks = self.text_extractor.extract(page, page_index)
        images = self.image_extractor.extract(doc, page, page_index, output_dir=output_dir)
        return {
            "page_index": page_index,
            "page_width": round(float(page.rect.width), 2),
            "page_height": round(float(page.rect.height), 2),
            "rotation": int(page.rotation or 0),
            "has_text_layer": len(blocks) > 0,
            "text_provider": "native_pdf_text",
            "text_blocks": blocks,
            "images": images,
        }


class ExtractionResultBuilder:
    """Собирает итоговый проверяемый документ extraction-result.json."""

    def build(
        self,
        pdf_path: Path,
        metadata: dict[str, Any],
        pages: list[dict[str, Any]],
    ) -> dict[str, Any]:
        pdf = require_pymupdf()
        sha256 = hashlib.sha256(pdf_path.read_bytes()).hexdigest()
        return {
            "extraction_version": "1.1.0",
            "document_id": f"doc_{sha256[:16]}",
            "book_id": f"book_{sha256[:16]}",
            "source_file_name": pdf_path.name,
            "source_sha256": sha256,
            "page_count": len(pages),
            "metadata": metadata,
            "engine": "pymupdf",
            "engine_version": f"PyMuPDF {getattr(pdf, '__version__', 'unknown')}",
            "extracted_at": datetime.now(timezone.utc).isoformat(),
            "pages": pages,
        }


def extract_pdf_structure(pdf_path: str | Path, output_dir: str | Path | None = None) -> dict[str, Any]:
    """Точка входа M1.1 для локального Python/PyMuPDF запуска."""
    path = Path(pdf_path)
    out = Path(output_dir) if output_dir else None
    normalizer = CoordinateNormalizer()
    reader = PdfDocumentReader()
    meta_extractor = PdfMetadataExtractor()
    page_extractor = PageExtractor(
        TextBlockExtractor(normalizer),
        ImageExtractor(normalizer),
    )
    builder = ExtractionResultBuilder()

    with reader.open(path) as doc:
        metadata = meta_extractor.extract(doc)
        pages = [page_extractor.extract(doc, idx, output_dir=out) for idx in range(len(doc))]

    return builder.build(path, metadata, pages)
