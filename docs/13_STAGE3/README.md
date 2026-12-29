# BRN — Stage 3: Стабилизация, документация и подготовка к интеграции с ABB

Набор технической документации, описывающий **фактическое** состояние Book Reconstruction Navigator (BRN, Станок №1) после Этапа 3.

## Содержание комплекта

1. [`ARCHITECTURE_AND_USAGE.md`](ARCHITECTURE_AND_USAGE.md) — текущая архитектура, запуск BRN, обработка PDF.
2. [`BPKG_V1_CONTRACT.md`](BPKG_V1_CONTRACT.md) — спецификация минимального `BPKG v1` (`production_lite + minimal`), схема `search.db` v1.2.0, контракт BRN ↔ ABB и предложения по совместимости.
3. [`VERIFICATION_OCR_AND_LIMITATIONS.md`](VERIFICATION_OCR_AND_LIMITATIONS.md) — проверка `.bpkg` (включая `Ajv2020`), оценка `PageTextProvider`/`OcrFallbackProvider` и минимальное предложение по OCR, известные ограничения.
4. [`STAGE3_CHANGELOG.md`](STAGE3_CHANGELOG.md) — журнал изменений Этапа 3.

## Сводная матрица фактической готовности

| Область | Статус | Фактическое основание |
| :--- | :---: | :--- |
| Приём PDF (`source.pdf`, SHA-256, дедупликация, лимит 50 МБ) | `IMPLEMENTED` | Работает через API и UI, оригинал не изменяется |
| Извлечение цифрового текста и структуры (`pdfjs-dist`) | `IMPLEMENTED` | Проверено на 24-стр. фикстуре `intro_mechanics_test_book.pdf` |
| Двусторонняя синхронизация, `bbox`, `normalized_bbox` | `IMPLEMENTED` | Подтверждено тестами и сборкой `.bpkg` |
| Предпросмотры страниц и PNG-кропы (`Ghostscript 9.55.0`) | `IMPLEMENTED` | Работает при наличии `gs` в `PATH` |
| Обнаружение иллюстраций и оригинальной обложки (`ORIGINAL_COVER`) | `IMPLEMENTED` | `7/7` PNG в архиве тестовой книги, `caption_node_id` проверяется |
| Классификация страниц (`textCoverageRouter.ts`) | `IMPLEMENTED` | Выявляет `digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page` |
| Поиск SQLite FTS5 (`search.db` v1.2.0, `search_fts`, `ё→е`) | `IMPLEMENTED` | Проверяется `node:sqlite` и независимым Python `sqlite3` |
| Сборка `BPKG v1` (`production_lite + minimal`, `source.pdf` `STORE`) | `IMPLEMENTED` | `package-integrity.json`, `never_truncate`, 64-hex `quote_hash` |
| Проверка M0.2 собственным валидатором + **Ajv2020** (Draft 2020-12) | `IMPLEMENTED` | Все 6 замороженных схем `schemas/bookpackage/*.schema.json` |
| Производственный валидатор и кросс-ссылки (`caption_node_id`, `asset_path`) | `IMPLEMENTED` | `src/lib/bpkg/productionValidator.ts` |
| Продуктовый запуск `node server.ts` (Node.js 22 strip-only ESM) | `IMPLEMENTED` | Исправлено и проверено `GET /` + `GET /api/health` |
| Распознавание сканов (OCR: `Tesseract` / `OCRmyPDF`) | `ABSENT` | Бинарники отсутствуют в контейнере; `OcrFallbackProvider.isAvailable() === false` |
| Парсинг таблиц в полноценную сетку (строки/колонки) | `PARTIAL` | На тестовой книге `1/38` `header_detected: true`, `37/38` `unparsed_lines` |
| Семантическая верификация формул и LaTeX | `PARTIAL` | Есть эвристический `latex_hint` (`5/6`), `is_verified: false` всегда |
| Автоматическая детекция пропущенных страниц | `ABSENT` | `missing_page_detection_supported: false` |
| Реальный конвейер `production_full + full` (Этап 2) | `ABSENT` | Явно отклоняется сборщиком до реализации Этапа 2 |
| Реальное чтение `.bpkg` и сборка APK на стороне ABB | `ABSENT` | На стороне ABB (`ab1ecfb`) пока React-прототип над статическим `DEMO_BOOK` |
| Нативный `.deb` на физическом Linux Mint 22.3 Cinnamon | `PARTIAL` | Сборка описана ранее, физическая установка не проверялась |
