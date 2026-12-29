# Архитектура, запуск и обработка PDF (BRN — Stage 3)

## 1. Обзор текущей архитектуры

Book Reconstruction Navigator (BRN) — **Станок №1** в производственной связке:

```text
PDF (read-only)
  ──▶ Intake (валидация, SHA-256, хранение source.pdf)
  ──▶ Extraction (pdfjs-dist + Ghostscript: текст, блоки, изображения, coverage)
  ──▶ Structure (ReaderDocument: иерархия, TOC, дегифенация, формулы/таблицы/иллюстрации)
  ──▶ Search (SQLite FTS5 search.db v1.2.0, unicode61 + yo_folded)
  ──▶ BPKG v1 Builder (M0.2 + production_lite/minimal, source.pdf STORE, SHA-256)
  ──▶ Verification (Safe ZIP + package-integrity + M0.2 validator + Ajv2020 + productionValidator + SQLite check)
```

Ключевые каталоги исходного кода:

| Путь | Назначение |
| :--- | :--- |
| `server.ts` | Точка входа Express + Vite (dev) / static `dist/` (production), REST API `/api/*` |
| `src/lib/pdfInspector.ts` | Приём, проверка сигнатур, метаданные и лимиты размера PDF |
| `src/lib/extraction/pdfExtractionEngine.ts` | Извлечение текста, шрифтов, координат, изображений (`pdfjs-dist`) |
| `src/lib/extraction/textCoverageRouter.ts` | Маршрутизация страниц: `digital_text` / `scanned_page` / `corrupted_text_layer` / `mixed_page` / `unknown` |
| `src/lib/extraction/pageTextProvider.ts` | Интерфейс `PageTextProvider`, `NativePdfTextProvider`, заглушка `OcrFallbackProvider` |
| `src/lib/extraction/anchorService.ts` | Построение якорей и полный 64-hex UTF-8 SHA-256 (`computeFullQuoteHash`) |
| `src/lib/reader/` | Построение `ReaderDocument`, TOC, нормализация/дегифенация |
| `src/lib/bpkg/bpkgBuilder.ts` | Сборка `.bpkg` (M0.2 и производственный слой `production_lite + minimal`) |
| `src/lib/bpkg/productionExporter.ts` | Генерация `package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json` |
| `src/lib/bpkg/searchIndexBuilder.ts` | Сборка, проверка и FTS5-запросы к `search.db` (`v1.2.0`) |
| `src/lib/bpkg/safeZip.ts` | Безопасная работа с ZIP (без ZIP Slip, symlink, дубликатов, zip-bomb) |
| `src/lib/bpkg/bpkgReader.ts` | Полная верификация и распаковка `.bpkg` в памяти |
| `src/lib/bpkg/schemaAjvValidator.ts` | Независимая валидация 6 замороженных схем M0.2 через **Ajv2020** (`Draft 2020-12`) |
| `src/lib/bpkg/productionValidator.ts` | Проверка производственного слоя, SHA-256, `StatusEnvelope`, кросс-ссылок и запрета единого `%` |
| `schemas/bookpackage/*.schema.json` | 6 замороженных JSON Schema Draft 2020-12 (M0.2) — **не изменять** |

Статус: `IMPLEMENTED` для цифровых PDF.

## 2. Руководство по запуску BRN

### Системные требования
- **Node.js `>=22.14.0`** (встроенный `node:sqlite`, поддержка strip-only запуска `.ts` файлов; проверено на `v22.24.0`).
- **Ghostscript (`gs`)** в `PATH` для предпросмотра страниц и PNG-кропов (проверено на `9.55.0`).
- **OCR-утилиты (`tesseract`, `ocrmypdf`, `pdftoppm`)** в текущем контейнере **отсутствуют** (`ABSENT`).

### Режимы запуска

```bash
# Установка зависимостей (в CI/локально)
bun install --frozen-lockfile   # либо npm install

# Разработка (Express + Vite middleware на порту 3000)
npm run dev

# Продуктовая сборка фронтенда и сервера
npm run build
npm run build:server

# Продуктовый запуск (Node.js 22 strip-only TypeScript)
NODE_ENV=production npm start
```

### Переменные окружения

| Переменная | Назначение | Значение по умолчанию |
| :--- | :--- | :--- |
| `PORT` / `BRN_PORT` | Порт HTTP-сервера | `3000` (в desktop mode — `0`) |
| `BRN_HOST` | Адрес бинда | `0.0.0.0` (в desktop mode — `127.0.0.1`) |
| `BRN_DATA_DIR` | Изолированная директория хранения книг, извлечений и `.bpkg` | `./storage` (или XDG в desktop mode) |
| `BRN_RESOURCES_DIR` | Явный корень ресурсов (`schemas/bookpackage`, `dist`) | Автоопределение по расположению модуля |
| `UPLOAD_STORAGE_DIR` | Каталог исходных загруженных PDF | `<BRN_DATA_DIR>/uploads` |

### Команды проверки

```bash
npm test              # Модульные и интеграционные тесты (66/66)
npm run lint          # Проверка типов TypeScript (tsc --noEmit)
npm run build         # Сборка Vite (dist/)
npm run build:server  # Сборка сервера (dist-server/server.mjs)
```

## 3. Руководство по обработке PDF

1. **Приём файла:** `POST /api/upload` (multipart PDF) или загрузка встроенной фикстуры `examples/fixtures/intro_mechanics_test_book.pdf`. Оригинал сохраняется без модификации, вычисляется `source_sha256` и `book_id = book_<первый 16 hex SHA-256>`.
2. **Оценка и извлечение:** запуск извлечения структуры из PDF; `textCoverageRouter.ts` классифицирует каждую страницу:
   - `digital_text` → `use_native` (обычное извлечение текста);
   - `scanned_page` → `run_ocr` (страница отмечается как `ocr_required`, OCR пока не выполняется);
   - `corrupted_text_layer` → `redo_ocr` (страница отмечается предупреждением кодировки и `ocr_required`);
   - `mixed_page` / `unknown` → `review`.
3. **Формирование `ReaderDocument`:** объединение закладок PDF, печатного оглавления и заголовков, нормализация/дегифенация (оригинальный `raw_text` сохраняется неизменным!), расчёт `bbox` и `normalized_bbox`.
4. **Сборка `BPKG v1`:** создаётся архив `.bpkg` с профилем `full`, `package_kind: "production"`, `package_variant: "production_lite"`, `completeness_tier: "minimal"`, неизменяемым `source.pdf` (`STORE`), опциональным `search.db` и `package-integrity.json`.
5. **Самопроверка при сборке:** `bpkgBuilder.ts` **немедленно** переоткрывает собранный ZIP-буфер через `verifyBookPackageBuffer()` (ZIP-безопасность, SHA-256, собственный валидатор M0.2, `Ajv2020`, `productionValidator`, проверка `search.db`). При любой ошибке сборка падает с исключением.
