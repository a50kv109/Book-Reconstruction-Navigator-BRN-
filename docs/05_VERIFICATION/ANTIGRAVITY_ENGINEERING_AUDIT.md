# BRN — Comprehensive Engineering Audit, Bug Fixing & Functional Verification

**Дата:** 26 декабря 2026 г.  
**Репозиторий / рабочий каталог:** `/home/andrii/Общедоступные/Book-Reconstruction-Navigator-BRN--main`  
**Целевая ОС:** Linux Mint 22.3 (Zena), x86_64 (Ubuntu Noble base)  
**Рабочая ветка:** `antigravity/engineering-audit-fixes`  
**Версия проекта:** `0.1.0-m1.5`  
**Runtime для проверки:** Node.js `v22.23.2` (`~/.nvm/versions/node/v22.23.2/bin/node`), Bun `1.4.5`, Ghostscript `10.02.1`, Python `3.12.3` (без установленных `fastapi`/`PyMuPDF`)

> **Важно о статусе Git:** исходный каталог поступил как распакованный ZIP-архив GitHub (`Book-Reconstruction-Navigator-BRN--main`) без директории `.git`. Других локальных клонов репозитория на диске не обнаружено. После проверки совпадения содержимого архива с `origin/main` (`4beea1e`, нулевой diff) ветка `antigravity/engineering-audit-fixes` привязана напрямую к реальной удалённой истории `origin/main` (`4beea1e`) без force push и без изменения `main`.

---

## 1. Исходное состояние проекта

- **Архитектура:** Основной рабочий runtime — **Node.js (>=22.14.0) + Express + TypeScript (`server.ts`) + React 19 / Vite 8 frontend**, использующий `pdfjs-dist` (`6.5.438`), Ghostscript (`10.02.1`) для PNG-рендеринга страниц и встроенный `node:sqlite` (FTS5) для локального поиска.
- **Опциональный Python backend:** `backend/app/main.py` — минимальный каркас FastAPI (`0.1.0-bootstrap`, лимит 25 МБ) и модуль `backend/app/pdf_extraction/` на PyMuPDF. Зависимости Python (`fastapi`, `PyMuPDF`) в среде не установлены.
- **BookPackage M0.2:** 6 замороженных JSON Schema в `schemas/bookpackage/` (`manifest`, `classification`, `toc`, `nodes`, `relations`, `package-integrity`). Спецификация и JSON-схемы **не изменялись**.
- **Базовые проверки (до исправлений, Node.js `v22.23.2`):**
  - `bun install --frozen-lockfile`: **PASS** (196 пакетов из локального кэша, lockfile не изменён).
  - `npm run lint` (`tsc --noEmit`): **PASS**.
  - `npm test`: **PASS** (51/51; в `README.md` был устаревший бейдж `50/50`).
  - `npm run build` / `npm run build:server`: **PASS**.
  - `npm run integration:smoke`: **PASS** (24 стр., 11 TOC, 283 Reader nodes, 29 FTS5 hits, `.bpkg` 9,511,259 байт).
  - `npm run desktop:smoke`: **FAIL (скрытый отказ)** — завершался с кодом `0` и пустым выводом из-за бага сравнения `import.meta.url` с неэкранированным кириллическим путём.
  - `pytest backend/tests`: **BLOCKED** (`ModuleNotFoundError: No module named 'fastapi'`).
- **Дополнительный системный контекст:** системный `node` в `/usr/bin/node` имеет версию `v20.19.5` (ниже требуемой `>=22.14.0` для `node:sqlite`), поэтому для сборки и проверки использовался `nvm` Node.js `v22.23.2`. В автономном `.deb`-пакете `runtime/node` (`v22.23.2`) уже встроен внутрь пакета (`Depends: ghostscript`).

---

## 2. Обнаруженные дефекты и классификация по приоритетам

| ID | Приоритет | Компонент | Дефект (подтверждено кодом/пробой) | Статус |
| :--- | :---: | :--- | :--- | :---: |
| **BRN-A01** | **P0/P1** | Desktop Launcher | `desktop/launcher/brn-desktop.mjs`: проверка `import.meta.url === file://${process.argv[1]}` возвращает `false` на путях с кириллицей (`Общедоступные`) или пробелами (т.к. `import.meta.url` percent-encoded). Запуск приложения молча завершается с кодом `0` без старта сервера. | **ИСПРАВЛЕНО** |
| **BRN-A02** | **P1** | PDF Extraction / Anchors | `src/lib/extraction/pdfExtractionEngine.ts`: для страниц с `/Rotate` (90°, 180°, 270°) `page.getViewport({ scale: 1 })` возвращает повёрнутые размеры, тогда как координаты текста и image CTM оставались в неповёрнутом пространстве. Проба `/Rotate 90` дала `bbox: [50, -165.3, 131.02, -146.76]`, `normBBox: [0.0625, 0, 0.1638, 0]`, `anchorCheck: "failed"`, ошибку `cropService`. | **ИСПРАВЛЕНО** |
| **BRN-A03** | **P1** | Reconstruction Report | `src/lib/reconstruction/reconstructionReport.ts`: страницы с повреждённым текстовым слоем (`corrupted_text_layer`, `ocr_candidate: true`) получали состояние `checked` без `ambiguous`, а отчёт возвращал `status: "complete"` даже при наличии `ocr_candidates > 0`, `not_processed > 0` или `rejected > 0`. | **ИСПРАВЛЕНО** |
| **BRN-A04** | **P1** | Linux Packaging (`.deb`) | `scripts/packaging/build-linux-packages.mjs`: `fs.mkdirSync(debianDir)` зависел от `umask`; при `umask 0000` каталог `DEBIAN` получал права `0777`, и `dpkg-deb` завершался с ошибкой (`должно быть >=0755 и <=0775`). | **ИСПРАВЛЕНО** |
| **BRN-A05** | **P1** | BookPackage Import / Reader | `src/lib/bpkg/readerRecovery.ts` + `server.ts`: при восстановлении книги из `.bpkg` PNG-превью страниц не рендерились (`renderPreviews: false`), из-за чего левая панель «Оригинал PDF» показывала заглушку. В UI отсутствовал fallback на `/api/reader/:bookId/source.pdf#page=N`. | **ИСПРАВЛЕНО** |
| **BRN-A06** | **P2** | Security / Desktop Auth | `src/lib/runtime/desktopPaths.ts`: `parseCookieValue()` вызывал `decodeURIComponent()` без `try/catch`; битая cookie (`%E0%A4%A`) вызывала неперехваченный `URIError`. | **ИСПРАВЛЕНО** |
| **BRN-A07** | **P2** | Electron Security | `desktop/electron/main.cjs`: `will-navigate` проверял `navUrl.startsWith(backendUrl)`, что допускало префиксную коллизию портов (`http://127.0.0.1:1234` матчил `:12345`). | **ИСПРАВЛЕНО** |
| **BRN-A08** | **P2** | BookPackage Metadata | `src/lib/bpkg/bpkgBuilder.ts`: при отсутствии определённого языка (`detected_languages: []`) в `manifest.json` молча подставлялся `'ru'` вместо валидного BCP-47 `'und'`. Также `error_count`/`warning_count` не учитывали `verifyResult.issues`, а провал самопроверки не бросал исключение. | **ИСПРАВЛЕНО** |
| **BRN-A09** | **P2** | Safe ZIP Parsing | `src/lib/bpkg/safeZip.ts`: `findEocdOffset()` не проверял `i + 22 + commentLen === zipBuffer.length`, что позволяло поддельным байтам `PK\x05\x06` в комментарии ZIP сбить разбор. | **ИСПРАВЛЕНО** |
| **BRN-A10** | **P2** | BookPackage Performance | `src/lib/bpkg/bpkgReader.ts`: `unpackVerifiedBookPackage()` дважды полностью распаковывал и проверял весь ZIP-архив (проблема на пакетах 50–160 МБ). | **ИСПРАВЛЕНО** |
| **BRN-A11** | **P2** | Server API & Reliability | `server.ts`: (1) неизвестные `/api/*` в production отдавали SPA `index.html` с HTTP `200` вместо JSON `404`; (2) `/api/health` возвращал захардкоженную версию `'0.1.0-bootstrap'`; (3) ошибка лимита `.bpkg` сообщала `(80 МБ)` при фактическом лимите `160 МБ`; (4) фиксированные `.tmp` имена могли конфликтовать при конкурентной записи; (5) регулярное выражение ассетов поддерживало только 3 цифры номера страницы (`\d{3}` вместо `\d{3,5}`). | **ИСПРАВЛЕНО** |
| **BRN-A12** | **P2** | Frontend UX / Honesty | `src/components/DualReaderView.tsx` и `AddBookModal.tsx`: (1) `runSearch()` молча проглатывал ошибки API и показывал «совпадений не найдено»; (2) при импорте compact `.bpkg` без `source.pdf` не показывалось явное предупреждение `readerRestoration.status === 'incomplete'`; (3) `App.tsx` и `SettingsView.tsx` содержали устаревший fallback `25 МБ` вместо `50 МБ`. | **ИСПРАВЛЕНО** |
| **BRN-A13** | **P2** | Packaging / Docs | `scripts/packaging/build-linux-packages.mjs` не копировал `package.json` в payload (для чтения версии `/api/health`); `README.md` содержал устаревшие значения (`50/50 Passing`, `.deb 27.6 МБ`). | **ИСПРАВЛЕНО** |
| **BRN-A14** | **P3** | Performance / Memory | `server.ts`: `findSourcePdfPathForBook()` синхронно читает и хэширует `FIXTURE_PDF_PATH` и `TEST_BOOK_PDF_PATH` при каждом вызове; `multer.memoryStorage()` держит PDF до 200 МБ и `.bpkg` до 160 МБ в RAM. | **ОСТАВЛЕНО (backlog)** |
| **BRN-A15** | **P3** | Search / FTS5 | `src/lib/bpkg/searchIndexBuilder.ts`: (1) кавычки в запросах (`"второй закон"`) снимаются и превращаются в AND по префиксам, а не точную фразу; (2) в `LIKE`-fallback регистр кириллицы в SQLite регистрозависим (основной FTS5 `unicode61` регистронезависим); (3) `snippet()` на `search_fts` возвращает нормализованный `ё→е` текст. | **ОСТАВЛЕНО (backlog)** |
| **BRN-A16** | **P3** | Optional Python / OCR | `backend/app/main.py` — bootstrap-каркас FastAPI; OCR-движки (`Tesseract` / `OCRmyPDF` / `Docling`) в системе не установлены и не подключены (`ocrFallbackImplemented: false`). | **ОСТАВЛЕНО (планово)** |

---

## 3. Изменённые файлы

1. `desktop/launcher/brn-desktop.mjs` — фикс `pathToFileURL` для кириллических путей и путей с пробелами; удаление лишней обёртки `stopChildfully`.
2. `desktop/electron/main.cjs` — строгая проверка `origin` в `will-navigate`.
3. `src/lib/runtime/desktopPaths.ts` — безопасный `decodeURIComponent` в `parseCookieValue`.
4. `src/lib/bpkg/safeZip.ts` — проверка `commentLen` в `findEocdOffset`.
5. `src/lib/bpkg/bpkgBuilder.ts` — `'und'` по умолчанию вместо `'ru'`, поддержка `\d{3,5}` в именах PNG-ассетов, обязательная ошибка при провале самопроверки, честный подсчёт `warning_count`/`error_count` по результатам `verifyBookPackageBuffer`.
6. `src/lib/bpkg/bpkgReader.ts` — однопроходный разбор ZIP через общий `verifyZipEntries()`.
7. `src/lib/bpkg/readerRecovery.ts` — опциональные `{ renderPreviews, sourcePdfPath }` для восстановления PNG-превью при импорте `.bpkg`.
8. `src/lib/extraction/pdfExtractionEngine.ts` — `EXTRACTION_VERSION = '1.1.1'`, преобразование текстовых и image XObject bbox через `viewport.transform` для `/Rotate` 0/90/180/270 и ненулевых `MediaBox`.
9. `src/lib/reconstruction/reconstructionReport.ts` — честная маркировка `corrupted_text_layer`/`ocr_candidate` как `ambiguous` (не `checked`), предупреждение о повреждённом слое, `status: 'partial'` при необработанных/OCR-кандидатах/отклонённых страницах.
10. `src/lib/project/bookProjectStore.ts` — уникальные `.tmp` имена (`randomUUID`) при атомарной записи.
11. `src/lib/jobs/jobProgressStore.ts` — уникальные `.tmp` имена (`randomUUID`) при атомарной записи.
12. `server.ts` — `readAppVersion()`, `atomicWriteFileSync()`, `ASSET_FILE_RE` (`\d{3,5}`), JSON `404` для неизвестных `/api/*`, корректное сообщение о лимите `.bpkg`, рендеринг PNG-превью при восстановлении `.bpkg`, учёт `display space` в crop endpoint (с обратной совместимостью для `extraction_version === '1.1.0'`).
13. `src/components/DualReaderView.tsx` — отображение `searchError`, честная обработка `readerRestoration.status === 'incomplete'`, `<iframe>` fallback на `source.pdf#page=N` при отсутствии PNG-превью.
14. `src/components/AddBookModal.tsx` — честное уведомление при импорте compact `.bpkg` без `source.pdf`.
15. `src/App.tsx` и `src/components/SettingsView.tsx` — согласованный fallback `maxPdfSizeMb: 50`.
16. `scripts/packaging/build-linux-packages.mjs` — явные права `0755` для `DEBIAN`/`postinst`/`postrm` и `0644` для `control`; включение `package.json` в payload.
17. `README.md` — обновление бейджа тестов (`53/53 Passing`) и описания автономного `.deb` (`0.1.0-m1.5`, встроенный Node.js `v22.23.2`).
18. Регрессионные тесты: `src/lib/extraction/pdfExtractionEngine.test.ts`, `src/lib/bpkg/m1_2.test.ts`, `src/lib/runtime/desktopPaths.test.ts`, `scripts/verification/api-smoke.mjs`.

---

## 4. Добавленные регрессионные тесты

- `pdfExtractionEngine.test.ts`: тест повёрнутых PDF (`/Rotate` 90°, 180°, 270°) с проверкой границ `bbox`, `normalized_bbox` и `anchor_check === 'passed'`.
- `m1_2.test.ts`:
  - сохранение `'und'` в `manifest.json` при неопределённом языке документа;
  - игнорирование ложной сигнатуры EOCD (`PK\x05\x06`) внутри комментария ZIP в `safeZip`;
  - честный отчёт `buildProgressiveReconstructionReport` для `corrupted_text_layer` (`status: 'partial'`, `states` включает `ambiguous` и **не** включает `checked`).
- `desktopPaths.test.ts`: `parseCookieValue('brn_desktop_session=%E0%A4%A', ...)` возвращает `null` без исключения `URIError`.
- `api-smoke.mjs`: проверка версии `/api/health`, JSON `404` на неизвестный `/api/*`, проверка HTTP `200 image/png` превью страницы 0 **после** восстановления книги из `.bpkg` в чистом профиле.

---

## 5. Результаты проверок и сборок

| Проверка | Статус | Фактический результат |
| :--- | :---: | :--- |
| `bun install --frozen-lockfile` | **PASS** | 196 пакетов установлено из локального кэша без изменения `bun.lock`. |
| `npm run lint` (`tsc --noEmit`) | **PASS** | 0 ошибок типов. |
| `npm test` | **PASS** | **53/53** тестов пройдено (включая новые регрессионные проверки). |
| `npm run build` (frontend Vite) | **PASS** | `dist/` собран (`index-DpXc7o5a.js` 446.94 kB, `index-CIPrKhTl.css` 86.51 kB, оффлайн-шрифты Literata). |
| `npm run build:server` (esbuild) | **PASS** | `dist-server/server.mjs` (456.3 kB). |
| `npm run integration:smoke` | **PASS** | Полный цикл `PDF → Extraction → Job → Reader → FTS5 ('Ньютона': 29 hits) → Range 206 → .bpkg build (9,511,258 B) → verify → clean import → Reader (283 nodes) + PNG preview 200 → FTS5 (29 hits) → repeat import → restart persistence`. |
| `npm run desktop:smoke` (из кириллического пути, временный XDG) | **PASS** | `ok: true`, `healthStatus: "ok"`, `runtime: "Node.js v22.23.2 / Express"`, `401` без токена подтверждён. |
| Live API verification suite (non-desktop production mode) | **PASS** | `/api/health` (`0.1.0-m1.5`, `50 МБ`), 6 схем, 78 docs, `capabilities` (`pdfjs_dist_node`, Ghostscript `10.02.1`, `pymupdf: false`, `ocr: false`), JSON `404`, fixture (24 стр.), report (`partial`, `checked: 23`, `ocr_candidates: 1`), `source.pdf` HTTP `206`, search (`Ньютона`: 29, `еще`: 1, `Δv`: 2), PNG crop `200`, `.bpkg` build/verify, `PUT/GET /api/projects`, path traversal & invalid `.bpkg` → `400`. |
| `npm run pack:linux` (`.deb` + `AppDir`) | **PASS** | `dist-packages/brn_0.1.0-m1.5_amd64.deb` (**59,765,868 байт**, SHA-256 `7052f432bbbae66f5fa44e2a5fbf7236524558441518a5e89c2a52d3906312bd`), `Depends: ghostscript`, встроенный `runtime/node` `v22.23.2`; `BRN-0.1.0-x86_64.AppDir`. |
| Распакованный `.deb` + `env -i PATH=/usr/bin:/bin` (без nvm/системного Node 22) | **PASS** | `api-smoke.mjs` и `brn-desktop.mjs --smoke` полностью пройдены встроенным `runtime/node v22.23.2`. |
| `AppDir/AppRun --smoke` (`env -i PATH=/usr/bin:/bin`) | **PASS** | Запускается и отвечает `healthStatus: "ok"` встроенным `runtime/node v22.23.2` даже из пути с кириллицей. |
| Edge-case probes (blank PDF, EN PDF, `und` PDF, `/Rotate 90/180/270`, corrupted layer, malformed cookie, special FTS5 queries, filename sanitization) | **PASS** | Все выявленные проблемы устранены и покрыты тестами. |
| `pytest backend/tests` (опциональный FastAPI/PyMuPDF) | **BLOCKED** | В окружении отсутствуют `fastapi` и `PyMuPDF` (`fitz`). |
| Физическая установка `.deb` через `apt`/`dpkg` на Linux Mint 22.3 | **NOT RUN** | Требует root-прав вне sandbox; установка в ОС не выполнялась. |
| Живой GUI-проход (Chrome DevTools / Cinnamon) | **BLOCKED** | `DISPLAY` в shell-sandbox пуст; Chrome remote debugging (`DevToolsActivePort`) не запущен. GUI не подтверждался предположениями. |
| Реальный OCR engine (сканы без текстового слоя) | **NOT IMPLEMENTED** | В системе нет `tesseract` / `ocrmypdf`; `ocrFallbackImplemented: false`. |

---

## 6. Проверка BookPackage M0.2

- **Спецификация и схемы `schemas/bookpackage/*.schema.json`:** не изменялись.
- **Сборка и самопроверка:** `.bpkg` формируется с `source.pdf` (SHA-256 совпадает побайтно), `search.db` (SQLite FTS5, совместим с Python `sqlite3`), 7 PNG-ассетами, `relations.json: []` (без выдуманных связей), `package-integrity.json` (без self-hash).
- **Безопасность:** отклоняются ZIP Slip, `\\`, абсолютные пути, дубликаты, UNIX symlinks, zip-bomb (ratio/size/entries), подделанные CRC-32/SHA-256, поддельный EOCD в комментарии ZIP.
- **Импорт и восстановление:** проверен чистый профиль (без кэша), повторный идемпотентный импорт, сохранение после перезапуска backend, честное сообщение для `compact` `.bpkg` без `source.pdf`.
- **Обратная совместимость:** сохранена полностью (включая crop endpoint для старых кэшей `extraction_version === '1.1.0'`).

---

## 7. Сводная категоризация готовности

### WORKING (работает и проверено)
- PDF Intake, валидация, SHA-256 дедупликация, лимит 50 МБ (настраивается до 200 МБ).
- PDF Extraction (`pdfjs-dist` + Ghostscript PNG), в т.ч. кириллица, изображения, таблицы/формулы, пустые/scan-only PDF, повёрнутые страницы (`/Rotate` 0/90/180/270), валидация `anchors`.
- Reader Representation, многоисточниковое TOC, неразрушающее определение колонтитулов/номеров страниц, дегифенация.
- SQLite FTS5 поиск (`unicode61`, `ё→е`, дегифенация, `bm25`, фильтр `node_type`, fallback для мат. символов, совместимость с Python `sqlite3`).
- BookPackage M0.2 (`full` & `compact`): сборка, строгая валидация, SHA-256, защита ZIP, импорт, восстановление Reader (включая PNG-превью) и `source.pdf` Range `206`.
- Progressive Reconstruction Report с честным разграничением состояний (`observed`, `extracted`, `structured`, `checked`, `ambiguous`, `not_processed`, `rejected`).
- Изолированное сохранение `Book Project` (настройки, позиция чтения, закладки, заметки, правки TOC) отдельно от `.bpkg` и `source.pdf`.
- Автономная сборка Linux `.deb` и `AppDir` со встроенным Node.js `v22.23.2` и проверка запуска без системного Node.js (в т.ч. из путей с кириллицей).

### PARTIALLY WORKING (работает с ограничениями)
- **Определение текстового слоя / OCR-маршрутизация:** корректно выявляет сканы и повреждённый слой, но сам OCR не выполняется (только честное предупреждение).
- **Парсинг таблиц и формул:** эвристический (помечен `ambiguous`), рекомендуется визуальная сверка по кропу оригинала.
- **FTS5 поиск:** фразы в кавычках разбиваются на AND-токены; в `LIKE`-fallback регистр кириллицы чувствителен; `snippet()` отображает нормализованный `ё→е`.
- **Обработка больших файлов:** `multer.memoryStorage()` держит загружаемые файлы в памяти; при частых запросах `findSourcePdfPathForBook()` повторно хэширует фикстуру.

### NOT WORKING (не работает)
- Критических неработающих сценариев в основном Node.js/Express конвейере после исправлений не обнаружено.

### NOT IMPLEMENTED (ещё не реализовано)
- Интеграция реального OCR-движка (`Tesseract` / `OCRmyPDF` / `Docling`).
- AI/LLM-классификация и генерация семантических `relations` (намеренно `relations: []`).
- CLI-интерфейс `brn-cli.mjs` (AIA 0.2), Android Runtime / APK Builder (каркас README).
- Автоматическая сборка `.AppImage` в данном окружении (требуется `appimagetool`; `AppDir` собран и проверен).

### NOT VERIFIED (невозможно подтвердить в данной среде)
- Физическая установка `.deb` через `apt`/`dpkg` на реальной Linux Mint 22.3 (нет root в sandbox).
- Визуальный и интерактивный GUI-проход (Chrome DevTools `DevToolsActivePort` недоступен; в shell-sandbox нет `DISPLAY`).
- Запуск опционального FastAPI / PyMuPDF backend (`fastapi` и `PyMuPDF` не установлены).

---

## 8. Общая оценка готовности проекта

**Основное ядро BRN (Node.js/Express + React + BookPackage M0.2 + FTS5 + автономный Linux `.deb`/`AppDir`)** находится в **стабильном рабочем состоянии для beta/preview-тестирования**: все 53 модульных и регрессионных теста, TypeScript, production-сборки frontend/backend, полный сквозной API-сценарий и автономный smoke-тест извлечённого `.deb`-пакета и `AppDir` успешно пройдены. Для публичного релиза `v0.1.0` остаются две обязательные внешние проверки владельцем: физическая установка `.deb` на Linux Mint 22.3 Cinnamon и ручной/браузерный GUI-проход по основным сценариям.
