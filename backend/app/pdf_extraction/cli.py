"""CLI для локального запуска извлечения структуры PDF через PyMuPDF."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .extractor import extract_pdf_structure


def main() -> None:
    parser = argparse.ArgumentParser(description="BOOK-TO-APP Factory M1.1 PDF Extraction CLI (PyMuPDF)")
    parser.add_argument("pdf", help="Путь к исходному PDF-файлу")
    parser.add_argument("--out-dir", default="storage/extractions/cli", help="Каталог для JSON и assets/")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    result = extract_pdf_structure(args.pdf, output_dir=out_dir)
    out_file = out_dir / "extraction-result.json"
    out_file.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"OK: {result['page_count']} pages extracted -> {out_file}")


if __name__ == "__main__":
    main()
