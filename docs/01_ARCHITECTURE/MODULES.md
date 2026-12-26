# Модульная структура проекта

| Каталог / модуль | Роль | Текущий статус |
|---|---|---|
| `schemas/bookpackage/` | Единый источник контрактов данных (6 JSON Schema Draft 2020-12) | Создано (M0.2, без правок) |
| `docs/` | Единая русскоязычная документация проекта | Создано (Bootstrap) |
| `server.ts` | Живой Express API (порт 3000): health, приём PDF, генератор тестовой книги (dev), структурное извлечение M1.1 (`/api/extraction/*`), отдача схем/доков, валидатор M0.2 | Реализовано (M1.1) |
| `src/lib/pdfInspector.ts` | Чистый модуль проверки PDF (`%PDF-`, MIME, структура `xref/%%EOF`, размер, SHA-256, `book_id`, UTF-16BE метаданные) | Реализовано + unit-тесты |
| `src/lib/testBookGenerator.ts` | Генератор синтетической 24-страничной книги 4–5 МБ (PDFKit + процедурные PNG-графики) | Реализовано + unit-тесты |
| `src/lib/extraction/` | Движок M1.1 (`pdfExtractionEngine`, `coordinateNormalizer`, `anchorService`, `structureClassifier`, `languageDetector`, `pageTextProvider`, `pngEncoder`, `bookPackageMapper`) | Реализовано + unit-тесты |
| `src/lib/bookPackageValidator.ts` | Детерминированный валидатор M0.2 (уровень 1 и базовый уровень 2 + правила аудита M0.2.1) | Реализовано + unit-тесты |
| `src/components/` | Интерфейс мастерской: Обзор, Приём PDF, **Структура PDF** (рендер страниц + SVG bbox overlay), Схемы M0.2, Документация, Бэклог | Реализовано (M1.1) |
| `backend/app/` | Каркас FastAPI (`main.py`, `pdf_intake.py`, `interfaces.py`) и модуль **`pdf_extraction/`** (PyMuPDF) | Реализовано (для локального запуска) |
| `backend/tests/` | Тесты каркаса FastAPI и `test_pymupdf_extraction.py` (`pytest`) | Создано (PyMuPDF не установлен в контейнере) |
| `docker/` | Dockerfile и `docker-compose.yml` для локального запуска FastAPI | Каркас создан |
| `android-runtime/` | Место для Universal Android Runtime (Kotlin/Compose) | Зарезервировано (M3) |
| `apk-builder/` | Место для сборщика APK (Gradle + Android SDK) | Зарезервировано (M4) |
| `examples/` | Постоянный регрессионный fixture `examples/fixtures/intro_mechanics_test_book.pdf` (место для `.bpkg` M0.3) | Fixture сохранён |
| `scripts/` | Место для CLI-валидатора и генераторов типов | Зарезервировано (M0.2.1–M0.3) |


---

## Модули M1.2

- `src/types/dualRepresentation.ts` — типы двойного представления, TOC, поиска, `.bpkg` и Book Project.
- `src/lib/reader/pdfOutlineExtractor.ts` — чтение реальных закладок PDF (`getOutline`).
- `src/lib/reader/readerBuilder.ts` — построитель `ReaderDocument`, многоисточникового TOC и M0.2 `toc.json`.
- `src/lib/bpkg/safeZip.ts` — защищённый ZIP-сборщик и парсер (`node:zlib`, защита от ZIP Slip, симлинков, дубликатов, ZIP-бомб).
- `src/lib/bpkg/searchIndexBuilder.ts` — генерация и параметризованный поиск по SQLite FTS5 `search.db`.
- `src/lib/bpkg/bpkgBuilder.ts` / `src/lib/bpkg/bpkgReader.ts` — сборка, проверка и безопасная распаковка `.bpkg`.
- `src/lib/project/bookProjectStore.ts` — изолированное хранение Book Project и User Data.
- `src/components/DualReaderView.tsx` — двухпанельный интерфейс Linux Desktop First.
