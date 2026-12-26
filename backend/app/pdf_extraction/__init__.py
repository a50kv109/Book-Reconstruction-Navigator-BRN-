"""BOOK-TO-APP Factory M1.1 — PDF Structural Extraction Engine (PyMuPDF)."""

from .extractor import (
    CoordinateNormalizer,
    ExtractionResultBuilder,
    ImageExtractor,
    PageExtractor,
    PdfDocumentReader,
    PdfMetadataExtractor,
    PyMuPdfTextProvider,
    TextBlockExtractor,
    extract_pdf_structure,
)

__all__ = [
    "CoordinateNormalizer",
    "ExtractionResultBuilder",
    "ImageExtractor",
    "PageExtractor",
    "PdfDocumentReader",
    "PdfMetadataExtractor",
    "PyMuPdfTextProvider",
    "TextBlockExtractor",
    "extract_pdf_structure",
]
