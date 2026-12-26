# Отчёт о проверке M1.2 — Dual Representation Architecture & Linux Desktop Foundation

**Эталонная книга (fixture, не изменялась):** `examples/fixtures/intro_mechanics_test_book.pdf`  
**Размер эталона:** `4 644 777` байт (`4.430 МБ`), 24 страницы  
**SHA-256 эталона (подтверждён до и после M1.2):** `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`  
**Идентификатор книги:** `book_15d6c47d88431813`  
**Режим выполнения:** Детерминированный локальный конвейер (`FACTORY_EXTERNAL_AI_ENABLED=false`)

---

## 1. Фактические результаты автоматических проверок

### 1.1. Модульные и security-тесты (`node:test` через `npx --yes tsx --test`)
- Запущены файлы: `pdfInspector.test.ts`, `bookPackageValidator.test.ts`, `testBookGenerator.test.ts`, `pdfExtractionEngine.test.ts`, `m1_2.test.ts`.
- **Результат:** `23 / 23` пройдено (`0` ошибок, `0` пропусков).
- Подтверждённые негативные сценарии безопасности `.bpkg` / ZIP:
  - `ZIP_SLIP` (`../evil.txt` и `assets\..\evil.txt`) — отклонено.
  - `DUPLICATE_ENTRY` (`manifest.json` дважды) — отклонено.
  - `SYMLINK_FORBIDDEN` (UNIX `S_IFLNK`) — отклонено.
  - `COMPRESSION_RATIO_EXCEEDED` (аномальный коэффициент сжатия / ZIP-бомба) — отклонено.
  - `SELF_HASH_FORBIDDEN` и `SHA256_MISMATCH` в `package-integrity.json` — отклонено.

### 1.2. Сборка и статическая проверка типов
- `npm run build` (`vite build`) — **успешно**.
- `npm run lint` (`tsc --noEmit`) — **успешно (0 ошибок)**.

### 1.3. Сквозной API E2E-тест на эталонном fixture
- `GET /api/reader/book_15d6c47d88431813` — `HTTP 200`: 24 страницы, `243` структурированных блока (после группировки табличных строк и исключения колонтитулов), `11` корневых пунктов оглавления, источники `['pdf_bookmark', 'printed_toc', 'heading']`, честно помечены `10` спорных записей оглавления (ссылки закладок PDFKit указывают на `obj:150:0` / стр. 24) и `3` предупреждения о кодировке (`\u0000`).
- `GET /api/reader/book_15d6c47d88431813/search`:
  - кириллица (`Ньютона`): `29` совпадений;
  - матсимволы / греческий (`Δv`): `2` совпадения;
  - латиница (`sin`): `5` совпадений.
- Межсредовая совместимость `search.db`: база SQLite FTS5, созданная Node.js (`node:sqlite`), успешно прочитана стандартным `sqlite3` в Python 3.11.2 (совпадающие результаты `MATCH`).
- `POST /api/bpkg/build/book_15d6c47d88431813` — `HTTP 201`:
  - файл: `book_15d6c47d88431813.bpkg` (`9 459 718` байт, `15` записей);
  - `package_profile: "full"`;
  - `source_pdf_sha256`: `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6` (точное совпадение с эталоном);
  - `search.db`: `243` проиндексированных записи;
  - `assets/*.png`: `7` изображений;
  - `relations.json`: `0` записей (фиктивные связи не создаются);
  - `integrity_verified: true`, `schema_valid: true`, `strict_schema_passed: true`, `0` ошибок и `0` предупреждений.
- `POST /api/bpkg/verify/book_15d6c47d88431813` — `valid: true`, `zip_security_passed: true`, `integrity_passed: true`, `source_pdf_hash_matched: true`, `schemas_valid: true`, `search_db_valid: true`, `0` замечаний.
- `GET /api/bpkg/download/book_15d6c47d88431813` → `POST /api/bpkg/import` — `HTTP 201`, `X-Content-Type-Options: nosniff`, `valid: true`.
- Негативные проверки API: path traversal в `book_id` → `HTTP 400`; загрузка повреждённого не-ZIP `.bpkg` → `HTTP 400`.

### 1.4. Проверка в реальном браузере (`playwright-cli`, `1440×900`)
- Раздел **«Чтение (2 панели)»** загружается с 2 панелями: LEFT — PNG-превью оригинала PDF + кликабельные SVG `bbox`, RIGHT — читательская версия со шрифтовой настройкой, перетекающим текстом абзацев, формулами, таблицами и встроенными рисунками.
- **Reader → Original:** клик по `4. Основы кинематики` в оглавлении переключил левую панель на страницу `8` с подсветкой `bbox`.
- **Original → Reader:** клик по `rect[data-node-id="p7_b4"]` слева подсветил соответствующий блок `p7_b4` справа.
- **Поиск FTS5:** запрос `Ньютона` отобразил фрагменты с безопасной JSX-подсветкой (без `dangerouslySetInnerHTML`), номером страницы PDF и `anchor:passed`.
- **Проверка `.bpkg` в UI:** показан статус `Проверка .bpkg: ПРОЙДЕНА · ZIP-защита: OK · SHA-256: OK · source.pdf: OK · Схемы M0.2: OK · FTS5: 243 зап. · 15 файлов (9.27 МБ)`.
- **Независимое оформление:** переключение темы «Сепия» изменило только правую панель, не затронув оригинал PDF, и сохранило позицию прокрутки на активном блоке.
- **Консоль браузера:** `Errors: 0, Warnings: 0`.

---

## 2. Строгая классификация статусов M1.2

### IMPLEMENTED
- Типы двойного представления, пакета `.bpkg`, поиска и Book Project (`src/types/dualRepresentation.ts`).
- Извлечение реальных PDF-закладок (`src/lib/reader/pdfOutlineExtractor.ts`).
- Детерминированный построитель **Reader Representation** с многоисточниковым TOC, группировкой таблиц, сохранением формул и флагами `\u0000` (`src/lib/reader/readerBuilder.ts`).
- Портативный индекс **SQLite FTS5 (`search.db`)** на встроенном `node:sqlite` (`unicode61`) с безопасным экранированием и fallback для матсимволов (`src/lib/bpkg/searchIndexBuilder.ts`).
- Защищённый ZIP-движок (`src/lib/bpkg/safeZip.ts`), сборщик **BookPackage `.bpkg`** (`src/lib/bpkg/bpkgBuilder.ts`) и верификатор/импортёр (`src/lib/bpkg/bpkgReader.ts`).
- Изолированное хранилище **Book Project & User Data** (`src/lib/project/bookProjectStore.ts`).
- API-маршруты `/api/reader/*`, `/api/bpkg/*`, `/api/projects/*` в `server.ts`.
- **Dual-Pane Linux-First Reader UI** (`src/components/DualReaderView.tsx`) и интеграция в `App.tsx` / `OverviewView.tsx`.

### TESTED
- Все перечисленные модули проверены через `23/23` unit/security-теста (`node:test`).
- Сборка `vite build` и проверка типов `tsc --noEmit`.
- Сквозной REST API E2E-цикл (`build → verify → download → import → FTS5 search → negative checks`).
- Межсредовая совместимость `search.db` (Node.js `node:sqlite` → Python 3.11 `sqlite3`).
- Двусторонняя синхронизация, поиск, тема «Сепия» и верификация `.bpkg` в headless Chromium (`1440×900`).

### PARTIALLY IMPLEMENTED
- Парсер таблиц группирует последовательные `table_row`, но для таблиц, разделённых одиночными пробелами в PDF без явных разделителей, сохраняет строку единой ячейкой (без выдумывания колонок); точная разметка сеток остаётся на будущее.
- При импорте `.bpkg` для книги, которой ещё нет в локальном `storage/extractions/`, архив сохраняется, проверяется и извлекает `source.pdf` + `search.db`, однако полный рендер PNG-превью страниц требует запуска M1.1 извлечения по извлечённому `source.pdf`.
- `latex_hint` для формул строит безопасную замену очевидных Unicode-операторов, но не является полноценным MathML/LaTeX OCR-парсером.

### DOCUMENTED ONLY
- Архитектура `docs/08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md` и предложения расширений схемы BookPackage 1.1.0 (сами 6 файлов в `schemas/bookpackage/` намеренно не изменены).
- План реализации `docs/05_VERIFICATION/M1_2_IMPLEMENTATION_PLAN.md`.
- Контракт выделения `user_data` в отдельную БД для будущего Android Runtime (M3).

### NOT IMPLEMENTED
- Android Runtime (Kotlin/Compose) и APK Builder.
- Windows Installer / Electron / Tauri оболочка.
- Исполняемые языковые ядра AAM, агентные системы, внешние AI-вызовы и машинный перевод.
- PyMuPDF-рантайм внутри контейнера AI Studio (отсутствуют `pip`/`fitz`; код готов в `backend/app/pdf_extraction/` для локального запуска).
- OCR-движок (`ocr_fallback` зарезервирован интерфейсом `PageTextProvider`).
