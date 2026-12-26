"""Тесты PyMuPDF-модуля извлечения (запускаются в локальном окружении с установленным PyMuPDF)."""

from pathlib import Path

import pytest

fitz = pytest.importorskip("fitz")

from app.pdf_extraction import CoordinateNormalizer, extract_pdf_structure  # noqa: E402

FIXTURE = Path(__file__).resolve().parents[2] / "examples" / "fixtures" / "intro_mechanics_test_book.pdf"


def test_coordinate_normalizer_bounds() -> None:
    norm = CoordinateNormalizer()
    assert norm.normalize((0, 0, 500, 1000), 500, 1000) == [0.0, 0.0, 1.0, 1.0]
    assert norm.is_within_bounds((10, 20, 100, 200), 595.28, 841.89) is True
    assert norm.is_within_bounds((-10, 0, 100, 200), 595.28, 841.89) is False


def test_extracts_reference_mechanics_book(tmp_path: Path) -> None:
    assert FIXTURE.exists()
    result = extract_pdf_structure(FIXTURE, output_dir=tmp_path)
    assert result["page_count"] == 24
    assert result["source_sha256"] == "15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6"
    assert result["engine"] == "pymupdf"
    assert sum(len(p["images"]) for p in result["pages"]) == 7
