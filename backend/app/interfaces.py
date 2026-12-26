"""Абстрактные интерфейсы конвейера обработки PDF (подготовка к M1)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class PageTextResult:
    """Результат извлечения текста одной страницы."""

    page_index: int
    text: str
    source: str  # "pdf_text_layer" | "ocr"
    confidence: float | None = None


class PageTextProvider(ABC):
    """Абстракция провайдера текста (цифровой слой PyMuPDF или будущий OCR)."""

    @abstractmethod
    def extract_page_text(self, pdf_path: str, page_index: int) -> PageTextResult:
        """Возвращает текст для страницы page_index (0-based)."""
