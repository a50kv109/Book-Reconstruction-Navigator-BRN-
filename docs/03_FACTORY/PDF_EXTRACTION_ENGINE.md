# PDF Extraction Engine (M1.1)

**Статус:** Реализовано (рабочий контур `pdfjs-dist` + Ghostscript в Google AI Studio; готовый PyMuPDF-модуль для локального запуска).

## 1. Назначение

Движок структурного извлечения переводит исходный PDF-файл в проверяемую объектную модель документа с привязкой каждого текстового блока и изображения к исходной странице (`page_index`, 0-based), координатам `bbox` (PDF points, начало координат сверху слева) и нормализованным координатам `[x0, y0, x1, y1]` в диапазоне `[0..1]`.

## 2. Семикомпонентная архитектура

Одинаковая архитектура реализована в двух контурах:

| Компонент | Node.js (`src/lib/extraction/`) | Python/PyMuPDF (`backend/app/pdf_extraction/`) |
|---|---|---|
| `PdfDocumentReader` | `pdfExtractionEngine.ts` (read-only `pdfjs-dist`) | `extractor.py` (`fitz.open`) |
| `PdfMetadataExtractor` | `pdfExtractionEngine.ts` (`doc.getMetadata()`) | `extractor.py` (`doc.metadata`) |
| `PageExtractor` | `pdfExtractionEngine.ts` (размеры, поворот, рендер) | `extractor.py` (`page.rect`, `rotation`) |
| `TextBlockExtractor` | `pdfExtractionEngine.ts` (строки → блоки, шрифты, порядок) | `extractor.py` (`page.get_text("dict")`) |
| `ImageExtractor` | `pdfExtractionEngine.ts` (CTM + экспорт PNG) | `extractor.py` (`get_images` + `extract_image`) |
| `CoordinateNormalizer` | `coordinateNormalizer.ts` | `extractor.py` |
| `ExtractionResultBuilder` | `pdfExtractionEngine.ts` (+ `bookPackageMapper.ts`) | `extractor.py` |

## 3. Ограничение среды Google AI Studio (PyMuPDF)

В контейнере Google AI Studio установлены `Python 3.11.2`, `Ghostscript 9.55.0` и `Node.js v22.24.0`, но **отсутствуют `pip` и пакет `PyMuPDF` (`fitz`)**. В соответствии с принципом честной реализации:

- Имитация PyMuPDF не создавалась.
- В живом приложении для реального извлечения структуры используется **Mozilla `pdfjs-dist` (`6.5.438`)**, а для рендеринга PNG-предпросмотров страниц — **`Ghostscript`** (`-dSAFER -sDEVICE=png16m -r100`).
- Полноценный модуль на **PyMuPDF** размещён в `backend/app/pdf_extraction/` (зависимость `PyMuPDF==1.25.5` добавлена в `backend/requirements.txt`).
- `GET /api/extraction/capabilities` явно сообщает `pymupdfAvailable: false` и активный движок.

### Локальный запуск PyMuPDF

```bash
pip install -r backend/requirements.txt
python3 -m app.pdf_extraction.cli examples/fixtures/intro_mechanics_test_book.pdf --out-dir storage/extractions/pymupdf_check
pytest backend/tests/test_pymupdf_extraction.py
```

## 4. Провайдер текста (`PageTextProvider`)

Предусмотрен единый интерфейс `src/lib/extraction/pageTextProvider.ts` (и `backend/app/interfaces.py`):

- `native_pdf_text` — реализован (нативный текстовый слой PDF).
- `ocr_fallback` — зарезервированный контракт (Tesseract/PaddleOCR на будущих этапах; при вызове явно возвращает ошибку, имитация отсутствует).

## 5. Якоря BookPackage и проверка

В `src/lib/extraction/anchorService.ts` реализована техническая (детерминированная) сборка и проверка трёх типов якорей, совместимых с `schemas/bookpackage/nodes.schema.json`:

- `page_anchor` — существование `page_index` в пределах `[0, page_count - 1]`.
- `region_anchor` — нормализованный `bbox` в `[0..1]`, `x1 > x0`, `y1 > y0`, проверка исходного `bbox` по границам страницы.
- `text_anchor` — связь с `block_id`, корректность `char_start..char_end`, совпадение `quote_hash` (SHA-256) с исходным текстом блока.
- `semantic_anchor` — **намеренно не генерируется** автоматически на этапе M1.1 (отложен до M2).

## 6. Предварительное обнаружение структуры

Модуль `structureClassifier.ts` определяет физический/геометрический тип блока (`heading`, `paragraph`, `list_item`, `numbered_item`, `table_row`, `caption`, `formula`, `header_footer`) и выставляет статус `verified`, `unverified` или `ambiguous` с текстовым пояснением `classification_reason`. Заголовок с крупным шрифтом **не** объявляется подтверждённой главой автоматически (получает `ambiguous` и `semantic_review: "heuristic"`).

## 7. Совместимость с AAM Language Kernels

- Оригинальный текст извлекаемых блоков сохраняется без перевода, нормализации и синтетических разделителей.
- Модуль `languageDetector.ts` формирует только неинвазивную языковую подсказку BCP-47 (`ru`/`en`/`und`), список письменностей (`Cyrl`, `Latn`, `Digits`, `Math`), уверенность и флаг `aam_layer_ready: true` для будущего слоя `AAM-Language-Kernels`.

## 8. Предварительный маппинг в BookPackage M0.2

Модуль `bookPackageMapper.ts` формирует совместимое представление `manifest`, `toc`, `nodes`, `relations` внутри `extraction-result.json` **без изменения** `schemas/bookpackage/*.schema.json`. Поле `relations` остаётся пустым (`[]`) — фиктивные смысловые связи не создаются. Все четыре структуры проверяются валидатором `validateBookPackagePayload`.
