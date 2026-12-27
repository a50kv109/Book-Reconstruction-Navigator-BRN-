# BRN — Аудит соответствия стратегической концепции («станок реконструкции книги») и текущей кодовой базы

**Дата:** 27 декабря 2026 г.  
**Версия проекта на диске:** `0.1.0-m1.5` (`package.json`)  
**Режим работы:** только анализ и документирование (код, `schemas/bookpackage/*.schema.json`, `source.pdf` и конфигурация сборки **не изменялись**).  
**Связанные документы проверки:** `docs/05_VERIFICATION/ANTIGRAVITY_ENGINEERING_AUDIT.md`, `docs/05_VERIFICATION/BRN_ENGINEERING_RECOVERY_M2.md`.

> **Правило статусов:**  
> - `VERIFIED` — реализовано в коде и подтверждено тестами / smoke / отчётом фактического прогона.  
> - `IMPLEMENTED` — код присутствует и подключён, но полная внешняя проверка (GUI / физический Linux Mint / реальные сканы) не завершена.  
> - `PARTIAL` — реализована только часть концепции или эвристическая/базовая версия с существенными ограничениями.  
> - `DOCUMENTED` / `PROPOSED` — описано в спецификациях/планах без рабочего кода.  
> - `NOT IMPLEMENTED` — отсутствует в кодовой базе.  
> - `NOT VERIFIED` — нельзя считать подтверждённым в текущем окружении.

---

## 1. Краткий вывод

Текущий BRN (`0.1.0-m1.5`) — это **качественно работающий вертикальный срез базового конвейера**:
`PDF Intake → PDF Extraction (pdfjs-dist + Ghostscript) → Reader Representation (эвристическая нормализация + multi-source TOC + SQLite FTS5) → BookPackage M0.2 (.bpkg full/compact) → Dual Reader UI`.

Однако до целевой концепции **универсального станка реконструкции книги** (`PDF → Extraction → Reconstruction → Book Source Model → Markdown → Reader / Derived Products`) **отсутствуют ключевые слои**:
1. **Единая каноническая Book Source Model** (сейчас данные расщеплены между `extraction-result.json`, `reader-doc.json`, `nodes.json` с обрезанным `text_excerpt` ≤ 320 символов, `search.db`, `reconstruction-report.json` и `project.json`).
2. **Очередь решений и слой человеческой верификации/правок** с историей изменений (`CONFIRMED`, `PROPOSED`, `UNRESOLVED`, `HUMAN_VERIFIED`).
3. **Настоящий генератор Markdown** как производной текстовой проекции книги (сейчас `MarkdownViewer.tsx` отображает только проектную документацию из `docs/`).
4. **Реальный OCR-конвейер**, глубокая реконструкция таблиц (CSV/XLSX export, confidence по ячейкам) и формул (связка кроп-изображения + редактируемый LaTeX).
5. **Менеджер изданий и качества нескольких копий книги (Multi-Source)** и **Export & Evict** («Архивировать с проверкой SHA-256 → освободить место → Импорт из ZIP для продолжения работы»).

Переписывать приложение с нуля **не требуется**: существующее ядро (Node.js/Express + TypeScript + `pdfjs-dist` + `safeZip` + `node:sqlite` FTS5 + `jobProgressStore` + `bookProjectStore` + `DualReaderView`) хорошо модулировано и пригодно как фундамент.

---

## 2. Карта подсистем: концепция vs фактическая реализация

### 2.1. Одиннадцать подсистем основного станка

| № | Подсистема концепции | Статус | Фактические модули / API / типы | Что реально работает vs чего не хватает | Зависимости / риски |
| :-: | :--- | :---: | :--- | :--- | :--- |
| 1 | **Book Intake** (приём, валидация, дедупликация) | `VERIFIED` (одиночный PDF) / `PARTIAL` (многоисточниковый) | `server.ts` (`/api/intake/upload`, `/api/intake/files`, `DELETE /api/intake/files/:id`), `src/lib/pdfInspector.ts`, `src/components/AddBookModal.tsx`, `src/components/PdfIntakeView.tsx` | **Есть:** валидация PDF, SHA-256, `book_id = book_<sha16>`, лимит 50 МБ (конфигурируется до 200 МБ), защита от дублей. **Нет:** объединения нескольких PDF как копий/изданий одного произведения; `multer.memoryStorage()` держит файл целиком в RAM (`BRN-A14`). | Нужна миграция от `1 PDF = 1 book_id` к связке `work_id → edition_id → source_copy_id`. |
| 2 | **Book Passport** (паспорт книги) | `PARTIAL` | `src/types/extraction.ts` (`ExtractionDocumentMetadata`), `src/types/library.ts` (`LibraryBook`), `schemas/bookpackage/manifest.schema.json`, `src/lib/bpkg/bpkgBuilder.ts` | **Есть:** автоматическое чтение PDF metadata (`title`, `author`, `subject`, `keywords`, `creator`, `producer`, `creation_date`, `pdf_format_version`, `is_encrypted`), языковые подсказки, `page_count`, `source_pdf_sha256`. **Нет:** отдельного редактируемого паспорта (`passport/`), полей библиографической верификации, ISBN/издательства/переводчика/издания/связи с произведением. | Важно не ломать M0.2 `manifest.json` (`additionalProperties: true` позволяет аккуратное расширение, но лучше держать расширенный паспорт отдельно). |
| 3 | **Book Content Extraction** | `VERIFIED` (digital PDF) / `PARTIAL` (сканы) | `src/lib/extraction/pdfExtractionEngine.ts` (`EXTRACTION_VERSION = '1.1.1'`), `coordinateNormalizer.ts`, `anchorService.ts`, `structureClassifier.ts`, `languageDetector.ts`, `pngEncoder.ts`, `src/lib/reader/pdfOutlineExtractor.ts`, `/api/extraction/analyze/:fileId` | **Есть:** `pdfjs-dist` + Ghostscript PNG-превью, учёт `/Rotate` (0/90/180/270) и ненулевого `MediaBox` (`BRN-A02`), извлечение текстовых блоков, шрифтов, XObject-изображений и закладок PDF, проверка `bbox`/якорей. **Нет:** PyMuPDF в активном конвейере (`backend/` — неактивный каркас), многоколоночной геометрии и полноценного layout analysis. | Риск качества чтения сложной вёрстки (2–3 колонки, врезки, сноски). |
| 4 | **OCR & Text Reconstruction** (с сохранением оригинала, истории и 4 статусов) | `PARTIAL` (роутинг + отчёт) / `NOT IMPLEMENTED` (OCR + правки) | `src/lib/extraction/textCoverageRouter.ts`, `src/lib/reader/textNormalizer.ts`, `src/lib/reader/runningHeaderDetector.ts`, `src/lib/reconstruction/reconstructionReport.ts`, `/api/reader/:bookId/coverage`, `/api/reconstruction/:bookId/report` | **Есть:** классификация страниц (`digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`, `unknown`), неразрушающая дегифенация (`raw_text` сохранён, смещения записаны), неразрушающая маркировка колонтитулов/номеров страниц, честный `ProgressiveReconstructionReport` (`observed`, `extracted`, `structured`, `checked`, `ambiguous`, `not_processed`, `rejected`). **Нет:** запуска реального OCR (`ocrFallbackImplemented: false`), модели `CONFIRMED`/`PROPOSED`/`UNRESOLVED`/`HUMAN_VERIFIED`, UI-редактирования текста реконструкции и журнала истории правок (diff/undo/author). | **Критическая разница статусов:** текущие статусы (`verified`/`unverified`/`ambiguous` и 7 состояний отчёта) отражают *автоматическую* проверку, а не *решения человека*. |
| 5 | **Table Reconstruction** (каталог, cell confidence, XLSX/CSV) | `PARTIAL` (эвристика строк) / `NOT IMPLEMENTED` (экспорт и confidence ячеек) | `src/lib/reader/readerBuilder.ts` (`splitTableCells`, группировка `table_row` в `ReaderTableBlock`), `src/types/dualRepresentation.ts` (`ReaderTableBlock`, `ReaderTableRow`) | **Есть:** склейка подряд идущих `table_row` (зазор ≤ 36 pt), разбиение по `|`, `\t` или `2+` пробелам (честный fallback в 1 колонку), обязательный статус `ambiguous`, привязка `bbox` к оригиналу. **Нет:** определения границ ячеек/объединений (`rowspan`/`colspan`), многостраничных таблиц, confidence по каждой ячейке, отдельного каталога таблиц, экспорта в **CSV / XLSX**. | Нужна отдельная сущность таблицы в Book Source Model (с сырым текстом, сеткой ячеек и ссылкой на PNG-кроп). |
| 6 | **Formula Reconstruction** (кроп + LaTeX) | `PARTIAL` (базовая эвристика) | `src/lib/reader/readerBuilder.ts` (`looksLikePrintedFormula`, `buildSafeLatexHint`), `src/lib/reader/cropService.ts` (`/api/extraction/results/:bookId/pages/:pageIndex/crop`) | **Есть:** выделение формул, простая подстановка базовых Unicode-символов (`·`, `×`, `Δ`, `²`, `₀`…) в `latex_hint`, серверный кроп PNG по `normalized_bbox`. **Нет:** настоящего LaTeX-распознавания (Mathpix/Texify/Pix2Tex/OCR), хранения кропов формул как постоянных ассетов, KaTeX/MathJax рендера, ручного редактирования LaTeX с сохранением статуса проверки. | Без рендера и сохранения кропов сложные дроби/интегралы/матрицы будут теряться. |
| 7 | **Book Asset Catalog** | `PARTIAL` | `src/lib/extraction/pdfExtractionEngine.ts` (`ImageExtractor`), `/api/extraction/results/:bookId/assets/:assetFile`, `src/lib/bpkg/bpkgBuilder.ts` (`assets/page_NNN_img_M.png`) | **Есть:** извлечение встроенных растровых XObject в PNG с SHA-256, размерами и `bbox`, упаковка в `assets/` внутри `.bpkg`, `caption_hint`. **Нет:** единого `assets/catalog.json`, включающего не только растровые картинки, но и кропы таблиц, формул, векторных схем и графиков, а также ручной привязки подписей/статусов. | Простой `ASSET_FILE_RE` сейчас ограничен шаблоном `page_\d{3,5}_img_\d+\.png`. |
| 8 | **Book Source Model** (единый источник истины) | `PARTIAL` (расщеплён) | `extraction-result.json`, `reader-doc.json`, `nodes.json` (в `.bpkg`), `toc.json`, `search.db`, `reconstruction-report.json`, `project.json` | **Проблема:** единого канонического источника истины **нет**. `nodes.json` в `.bpkg` хранит только `text_excerpt` (до 320 символов) и `relations: []`. При импорте `.bpkg` полный текст книги приходится **переизвлекать заново** из встроенного `source.pdf` (`readerRecovery.ts`). | **Главный архитектурный разрыв** относительно концепции «станка». |
| 9 | **Markdown Generation** (текстовая проекция книги) | `NOT IMPLEMENTED` | — (`src/components/MarkdownViewer.tsx` используется **только** в `DocsView.tsx` для рендера `docs/*.md`) | **Есть:** ничего для генерации Markdown из книги. **Нет:** генератора `.md` по главам/всей книге с сохранением якорей, ссылок на ассеты, таблиц, LaTeX-формул, метаданных (frontmatter) и пометок о непроверенных фрагментах. | Зависит от консолидации Book Source Model (иначе придётся генерировать из нестабильного `reader-doc.json`). |
| 10 | **Book Reader** | `IMPLEMENTED` / `VERIFIED` (API) / `NOT VERIFIED` (живой GUI) | `src/components/DualReaderView.tsx`, `ReaderTocPanel.tsx`, `ReaderStylePanel.tsx`, `BookWorkspaceView.tsx`, `/api/reader/:bookId`, `/api/reader/:bookId/search`, `/api/reader/:bookId/source.pdf`, `/api/projects/:bookId` | **Есть:** двухпанельный режим (Original PDF / PNG-превью с fallback на `iframe` `source.pdf#page=N` ↔ Reflow Reader), multi-source TOC, настройка шрифтов (оффлайн Literata), темы (light/sepia/dark), скрытие колонтитулов, поиск FTS5 (`ё→е`, `bm25`, фильтр `node_type`), закладки, заметки, правки названий TOC и позиция чтения в отдельном `project.json`. **Нет:** живого прогона GUI в Cinnamon/браузере (блокировка в sandbox), редактирования текста/формул/таблиц прямо в Reader, отображения очередей спорных мест. | Известные недочёты FTS5 (`BRN-A15`): фразы в кавычках разбиваются на AND-токены; регистрозависимый кириллический `LIKE`-fallback; `snippet()` возвращает `ё→е`. |
| 11 | **Book Renderer** (производные продукты: PDF/EPUB/HTML/large-print/print) | `NOT IMPLEMENTED` | — | **Есть:** только сборка `.bpkg` (M0.2) и скачивание исходного PDF / JSON извлечения. **Нет:** рендерера EPUB, HTML, large-print PDF, печатного PDF. | Логично делать **после** Book Source Model и Markdown-генерации. |

### 2.2. Сквозные и дополнительные столпы концепции

| Направление | Статус | Фактическое состояние в коде | Что отсутствует |
| :--- | :---: | :--- | :--- |
| **Мультиязычность** (язык оригинала → связанные переводы с сохранением ID/ссылок) | `PARTIAL` (определение языка) / `NOT IMPLEMENTED` (переводы) | `languageDetector.ts` (эвристика по письменности/алфавиту), `manifest.language` и `manifest.languages` (BCP-47, `'und'` в `bpkgBuilder.ts`). | Модель параллельных языковых слоёв (`languages/<lang>/`), привязанных по стабильным `node_id`, хранение оригинала и переводов без потери ссылок/якорей. |
| **Концептуальный BookPackage** (`manifest`, `original/`, `passport/`, `reconstruction/`, `assets/`, `exports/`, `languages/`, `reports/`) | `PARTIAL` (M0.2) | `schemas/bookpackage/*.schema.json` (6 схем M0.2), `bpkgBuilder.ts`, `bpkgReader.ts`, `safeZip.ts` (`full`/`compact`/`extended` — фактически реализованы `compact` и `full`). | Полной структуры цифрового исходника (`passport/`, `reconstruction/`, `exports/`, `languages/`, `reports/`, `assets/catalog.json`, `project.json` пользователя). Подробное сравнение — в Разделе 5. |
| **Multi-Source Book Quality & Edition Manager** (несколько копий PDF, разные издания, отчёт качества на 3 уровнях, сравнение страниц, выбор основного источника, составной источник) | `NOT IMPLEMENTED` | `book_id` вычисляется строго от SHA-256 одного PDF; дедупликация в `/api/intake/upload` работает только по точному совпадению SHA-256. `textCoverageRouter.ts` даёт качество текстового слоя **только для одного файла**. | Сущности `Work` / `Edition` / `SourceCopy`, классификация «другая копия того же издания» vs «другое издание», многокомпонентный Quality Report (книга / страница / объект), выравнивание сдвинутой пагинации, сборка составного источника с provenance. |
| **Library & Reconstruction Progress Manager** (активная рабочая зона с лимитом, раздельный прогресс извлечения / верификации / качества, очередь решений, автосохранение, список оставшихся задач) | `PARTIAL` | `src/lib/libraryCatalog.ts`, `src/components/LibraryView.tsx` (коллекции, фильтры, сортировка, статус `uploaded`/`extracted`/`bpkg_ready`/`imported_bpkg`, прогресс **чтения**), `src/lib/jobs/jobProgressStore.ts` (checkpoint по чанкам 10–25 стр.), `src/lib/project/bookProjectStore.ts` (атомарное сохранение настроек/закладок/заметок), `reconstructionReport.ts`. | Настраиваемый лимит активной полки (например, 10 книг), **раздельные** метрики (% извлечения vs % ручной верификации vs качество), очередь решений (`CONFIRMED`/`PROPOSED`/`UNRESOLVED`/`HUMAN_VERIFIED`), список оставшихся задач, UI отображения `ProgressiveReconstructionReport` (сейчас API `/api/reconstruction/:bookId/report` есть, но отдельного экрана очереди реконструкции нет). |
| **Export & Evict** («Архивировать и освободить место» + «Импорт из ZIP для продолжения») | `PARTIAL` (только `.bpkg` сборка/импорт) / `NOT IMPLEMENTED` (полный архив работы + безопасное удаление) | `POST /api/bpkg/build/:bookId`, `GET /api/bpkg/download/:bookId`, `POST /api/bpkg/import` (проверка SHA-256, `409` при конфликте хэша, восстановление Reader cache + PNG-превью). `DELETE /api/intake/files/:id` удаляет **только** PDF из `uploads/`. | Единого **Workspace Archive ZIP**, содержащего PDF + паспорт + реконструкцию + ассеты + правки (`project.json`) + `progress.json` + отчёты + манифест; верификации записанного архива с последующей **безопасной очисткой всех локальных папок книги** (`uploads/`, `extractions/`, `reader-cache/`, `jobs/`, `packages/`, `projects/`); обратного импорта с восстановлением `project.json` и `progress.json`. |
| **AIA 0.1 / CLI / Agent API / MCP** (интеграция с ИИ-агентами) | `DOCUMENTED` / `PROPOSED` | 8 спецификаций в `docs/12_AGENT_INTEGRATION/`. | Нет `bin/brn-cli.mjs`, нет MCP-сервера, нет выделенных Agent API маршрутов с provenance/scopes. |

---

## 3. Трассировка центральной цепочки данных

```text
[1. PDF]
   uploads/<stored>.pdf   (или packages/<book_id>.source.pdf при импорте .bpkg)
      │  POST /api/intake/upload  → pdfInspector.ts → SHA-256 → book_<16 hex>
      ▼
[2. Extraction]
   storage/extractions/<book_id>/extraction-result.json  (EXTRACTION_VERSION = 1.1.1)
   storage/extractions/<book_id>/pages/page_NNN.png      (Ghostscript preview)
   storage/extractions/<book_id>/assets/page_NNN_img_M.png
      │  POST /api/extraction/analyze/:fileId → pdfExtractionEngine.ts
      │  POST /api/jobs/:bookId/run → jobProgressStore.ts (chunked checkpoint progress.json)
      ▼
[3. Reconstruction (частично)]
   ├─ textCoverageRouter.ts        → digital_text / scanned_page / corrupted_text_layer / mixed_page
   ├─ runningHeaderDetector.ts     → role_tag: running_header | page_number (неразрушающий)
   ├─ textNormalizer.ts            → normalized_text + dehyphenation_edits (raw_text нетронут)
   ├─ reconstructionReport.ts      → ProgressiveReconstructionReport (GET /api/reconstruction/:bookId/report)
   └─ [ОТСУТСТВУЕТ]                → OCR, ручные правки, очередь решений, журнал изменений, cell-level таблицы, LaTeX-формулы
      ▼
[4. Book Source Model (РАСЩЕПЛЕНА!)]
   Нет единого канонического файла. Состояние разбросано по:
   ├─ extraction-result.json       (полный сырой текст, блоки, bbox, изображения)
   ├─ reader-doc.json              (производные ReaderBlock, multi-source TOC, coverage)
   ├─ nodes.json внутри .bpkg      (ТОЛЬКО text_excerpt ≤ 320 симв., relations: [])
   ├─ toc.json / classification.json внутри .bpkg
   ├─ search.db (SQLite FTS5)      (нормализованный поисковый индекс)
   ├─ projects/<book_id>/project.json  (настройки, закладки, заметки, toc_overrides)
   └─ jobs/<book_id>/progress.json (прогресс постраничного извлечения)
      ▼
[5. Markdown Generation]
   [ОТСУТСТВУЕТ]
   (MarkdownViewer.tsx читает только docs/*.md)
      ▼
[6. Reader]
   GET /api/reader/:bookId         → DualReaderView.tsx (Original PDF/PNG ↔ Reflow Reader)
   GET /api/reader/:bookId/search  → FTS5 search.db
   PUT /api/projects/:bookId       → изолированное сохранение пользовательского состояния
```

### Ключевые разрывы цепочки
1. **Потеря полноты при переходе в `.bpkg`:** при упаковке в `.bpkg` полный текст не сохраняется (только `text_excerpt` ≤ 320 символов в `nodes.json` и индекс в `search.db`). Поэтому `readerRecovery.ts` вынужден повторно запускать `extractPdfStructure()` по `source.pdf`, а для `compact` `.bpkg` без `source.pdf` восстановление Reader невозможно (`status: 'incomplete'`).
2. **Нет слоя поверх извлечения для человеческих правок:** если пользователь захочет исправить распознанный текст, формулу, таблицу или заголовок, сейчас сохранять некуда (в `project.json` есть только `toc_overrides` — переименование пунктов оглавления, а не правка содержимого книги).
3. **Нет проекции в Markdown:** отсутствует экспорт книги в переносимый структурированный Markdown с привязкой к `node_id` и `assets/`.

---

## 4. Архитектурные противоречия, дублирование и расхождения в документации

### 4.1. Код и архитектура
1. **Два разных fallback-языка при отсутствии определения:**
   - В `src/lib/bpkg/bpkgBuilder.ts:199` (исправлено в M1.5): `detectedLanguages[0] ?? 'und'`.
   - В `src/lib/extraction/bookPackageMapper.ts:35` (предпросмотр извлечения): всё ещё `languages[0] ?? 'ru'`. При загрузке книги без определяемого языка preview и итоговый `.bpkg` расходятся.
2. **Два разных стека backend:** активный рабочий сервер — Node.js/Express (`server.ts`, `node:sqlite`, `pdfjs-dist`, Ghostscript), при этом в репозитории лежит неактивный каркас `backend/` (Python/FastAPI + PyMuPDF) с лимитом 25 МБ. Если его не использовать для OCR/Docling/Marker в явном виде как отдельный воркер, возникает путаница в архитектуре.
3. **Три несогласованные системы статусов проверки:**
   - `VerificationStatus` (`verified` / `unverified` / `ambiguous`) в `extraction.ts` и M0.2;
   - `SemanticReviewStatus` (`human_confirmed` / `llm_proposed` / `heuristic` / `not_reviewed`) в `extraction.ts` и `nodes.schema.json`;
   - `ReconstructionConfidenceState` (`observed` / `extracted` / `structured` / `checked` / `ambiguous` / `not_processed` / `rejected`) в `reconstructionReport.ts`;
   - Концепция требует понятные пользователю решения: `CONFIRMED` / `PROPOSED` / `UNRESOLVED` / `HUMAN_VERIFIED`. Нужно **единое табличное соответствие (mapping)** без ломки M0.2.
4. **Два уровня UI (текущий продуктовый и legacy-инженерный):** `LibraryView` + `BookWorkspaceView` + `DualReaderView` (основной UX) сосуществуют с перенесёнными в `ProcessingView`/`DiagnosticsView` более ранними экранами `PdfIntakeView`, `PdfStructureView`, `OverviewView`, `SchemasView`, `DocsView`, `BacklogView`. Это не ломает работу, но создаёт дублирование понятий (например, два представления о состоянии книги: `LibraryBook.processingState` и `PdfStructureView`).
5. **Хранилище и RAM-лимиты (`BRN-A14`):** `multer.memoryStorage()` хранит загружаемый PDF (до 200 МБ) и `.bpkg` (до 160 МБ) целиком в памяти Node.js, а `bpkgBuilder.ts` и `safeZip.ts` собирают/читают архивы целиком в `Buffer`. Для толстых сканов и больших архивов Export & Evict это станет узким местом.
6. **Неполное удаление и смешение ролей `source.pdf`:** `server.ts` хранит оригиналы одновременно в `uploads/` (при intake) и в `packages/<book_id>.source.pdf` (при импорте `.bpkg`). `DELETE /api/intake/files/:id` очищает только `uploads/`, оставляя кэш, `projects/`, `jobs/` и `packages/`.
7. **Предопределённый `book_id = book_<sha16>` от одного файла:** хорошо подходит для неизменяемой идентификации *конкретной цифровой копии*, но **не подходит** как идентификатор *произведения* или *издания* в Multi-Source Edition Manager.

### 4.2. Расхождения документации с реальным состоянием (аудит документации)
1. **Linux `.deb` зависимости и сборка:**
   - В `scripts/packaging/build-linux-packages.mjs:206` и `README.md:47` (и `ANTIGRAVITY_ENGINEERING_AUDIT.md`) указано: автономный `.deb` `0.1.0-m1.5` (~59.8 МБ) со **встроенным `runtime/node` `v22.23.2`** и `Depends: ghostscript`.
   - В `docs/05_VERIFICATION/BRN_ENGINEERING_RECOVERY_M2.md:100` всё ещё указано `зависимости nodejs (>= 22.14.0), ghostscript` (устаревший снимок до встраивания `runtime/node`).
   - В `docs/05_VERIFICATION/BRN_LINUX_MINT_22_3_INSTALLATION_ACCEPTANCE.md:33` и `BRN_TERMINAL_ACCEPTANCE.md:28` зафиксирован отказ старого пакета `BRN-0.1.0-m1.4-amd64.deb` из-за системного Node 18.19.1. Эти документы требуют явной пометки «исторический прогон M1.4» и повторной приёмки нового автономного `.deb` M1.5 на физической машине Linux Mint 22.3.
2. **Количество тестов:** фактически в `src/` **53** теста (`grep` по `*.test.ts`), `README.md` и `ANTIGRAVITY_ENGINEERING_AUDIT.md` актуальны (`53/53`).
3. **Неподтверждённые внешние проверки:** физическая установка `.deb` через `apt`/`dpkg` на Linux Mint 22.3, живой визуальный GUI-проход (Chrome/Cinnamon) и запуск Python/FastAPI/OCR остаются `NOT VERIFIED` / `BLOCKED`.
4. **AIA 0.1 документы (`docs/12_AGENT_INTEGRATION/`):** все 8 файлов являются **спецификациями**, рабочего CLI/MCP/Agent API пока нет.

---

## 5. Что можно переиспользовать без переписывания

Следующие модули уже спроектированы чисто, покрыты тестами и готовы служить ядром дальнейшей разработки:

1. `src/lib/bpkg/safeZip.ts` — детерминированный ZIP-упаковщик и безопасный парсер (защита от ZIP Slip, symlinks, zip-bomb, EOCD-подмен). **Прямой фундамент для Export & Evict ZIP**, только потребуется переход к streaming для файлов > 150 МБ.
2. `src/lib/bpkg/bpkgBuilder.ts` и `bpkgReader.ts` — строгая сборка, SHA-256 манифест без self-hash, самопроверка round-trip и однопроходный разбор.
3. `src/lib/bpkg/searchIndexBuilder.ts` — готовый переносимый SQLite FTS5 (`node:sqlite`, совместим с Python `sqlite3`, `unicode61`, `ё→е`, `bm25`).
4. `src/lib/extraction/pdfExtractionEngine.ts`, `coordinateNormalizer.ts`, `anchorService.ts` — стабильное извлечение PDF с учётом `/Rotate` и проверкой якорей.
5. `src/lib/extraction/textCoverageRouter.ts` — готовый детектор сканов / повреждённого слоя / смешанных страниц (прямой вход для Quality Report и будущего OCR-оркестратора).
6. `src/lib/reader/textNormalizer.ts` и `runningHeaderDetector.ts` — неразрушающий принцип («оригинал не перезаписывается, изменения пишутся отдельно со смещениями»).
7. `src/lib/reader/readerBuilder.ts` и `pdfOutlineExtractor.ts` — многоисточниковое сведение TOC (закладки + печатное оглавление + заголовки) с пометкой неоднозначностей.
8. `src/lib/reader/cropService.ts` — серверный PNG-кроп по `normalized_bbox` (готовый механизм для визуальной сверки таблиц, формул и спорных блоков).
9. `src/lib/jobs/jobProgressStore.ts` — атомарный checkpoint по чанкам 10–25 страниц с защитой от смены SHA-256 и версии обработчика.
10. `src/lib/project/bookProjectStore.ts` — изолированное атомарное хранение пользовательского слоя отдельно от `source.pdf` и `.bpkg`.
11. `src/components/DualReaderView.tsx` и `LibraryView.tsx` — рабочая оболочка чтения и библиотеки с оффлайн-шрифтами.
12. `src/lib/runtime/desktopPaths.ts`, `desktop/launcher/brn-desktop.mjs`, `scripts/packaging/build-linux-packages.mjs` — автономная Linux-упаковка со встроенным Node.js `v22.23.2`.

---

## 6. Соответствие текущего BookPackage (M0.2) концептуальному пакету

**Текущий M0.2 (`.bpkg`, замороженные схемы `schemas/bookpackage/*.schema.json`):**
```text
manifest.json
classification.json
toc.json
nodes.json              # text_excerpt ≤ 320 симв., anchor_check, semantic_review, anchors
relations.json          # всегда [] в M1.5
search.db               # SQLite FTS5
assets/page_NNN_img_M.png
source.pdf              # только для full / extended
package-integrity.json  # SHA-256 всех файлов кроме себя
```

**Концептуальный цифровой исходник (из задания):**
```text
manifest.json
original/               # неизменяемый source.pdf (+ копии источников в будущем)
passport/               # редактируемый расширенный паспорт книги и издания
reconstruction/         # Book Source Model, слои правок, история, очередь решений, таблицы, формулы
assets/                 # каталог всех ассетов (рисунки + кропы таблиц/формул/схем)
exports/                # Markdown, HTML, EPUB, CSV/XLSX таблиц, large-print/print PDF
languages/              # оригинал + связанные переводы по стабильным ID
reports/                # ProgressiveReconstructionReport, Quality Report (3 уровня)
```

### Сравнение и стратегия совместимости
| Аспект | M0.2 (сейчас) | Концепция | Как развивать без поломки M0.2 |
| :--- | :--- | :--- | :--- |
| Неизменяемость оригинала | `source.pdf` + `source_pdf_sha256` | `original/` | Оставить `source.pdf` в корне для `M0.2`; дополнительные копии и составные источники вынести в отдельный расширенный слой/профиль `extended` или `BookPackage v1.1 / Workspace Archive`. |
| Полнота текста и структуры | `nodes.json` хранит только `text_excerpt` (≤ 320) | Полная Book Source Model (`reconstruction/`) | Добавить в будущей версии/архиве `reconstruction/book-source.json` + `reconstruction/corrections.jsonl` (не трогая `nodes.json` формата M0.2!). |
| Контроль целостности | `package-integrity.json` без self-hash | Чексуммы всех файлов | **Полностью совместимо!** Механизм `package-integrity.json` поддерживает любые относительные пути без `..` и `\`. |
| Обратная совместимость | `schemas/bookpackage/*.schema.json` имеют `additionalProperties: true` на корневых объектах `manifest`, `classification`, `node` | Новые секции и статусы | **Не ломать M0.2.** На первом шаге вводить расширенные файлы **в отдельном слое рабочего пространства** (`storage/source-model/`, `storage/corrections/`, `storage/reports/`) и упаковывать их в **Workspace Archive (`.brn-work.zip` или профиль `extended`)**, сохраняя строгую валидацию M0.2 для `.bpkg`. |

> **Вывод:** M0.2 **уже идеально подходит как стабильный формат распространяемого пакета книги (read/search/verify)**, но **недостаточен** как единственный формат хранения рабочей реконструкции (нет полного текста, правок, истории решений, паспорта, таблиц/CSV, LaTeX-формул, переводов и пользовательских данных). Разводить эти два назначения (транспортный/читательский M0.2 `.bpkg` vs полный рабочий исходник реконструкции) архитектурно чище и безопаснее, чем ломать замороженные схемы M0.2.

---

## 7. Приоритизированный список критических разрывов

| Приоритет | Разрыв | Почему это критично для концепции «станка» |
| :-: | :--- | :--- |
| **P0** | **Нет единой Book Source Model** (полный структурированный исходник с неизменными `node_id`, привязкой к оригиналу и слоем реконструкции) | Без неё Markdown-генератор, правки, переводы, экспорт таблиц/формул и Export & Evict будут завязаны на временный кэш `extraction-result.json`. |
| **P0** | **Нет слоя решений/правок человека с историей** (`CONFIRMED` / `PROPOSED` / `UNRESOLVED` / `HUMAN_VERIFIED`, без потери `raw_text`) | Реконструкция не может считаться «станком», если пользователь не может подтверждать/править спорные блоки и видеть, что проверено вручную, а что — эвристикой. |
| **P0** | **Нет безопасного Export & Evict + Import ZIP** (с включением PDF, исходника, правок, `project.json`, `progress.json`, отчётов, проверкой SHA-256 и удалением только после верификации) | Без него активная библиотека ограничена диском и нет гарантированной сохранности работы между сессиями/машинами. |
| **P1** | **Нет генератора Markdown** (производная текстовая проекция из Book Source Model с сохранением якорей, таблиц, формул и ссылок на ассеты) | Первая осязаемая форма «цифрового исходника», пригодная для человека, Git, Obsidian и ИИ-агентов. |
| **P1** | **Нет видимого в UI менеджера прогресса реконструкции и очереди спорных мест** (раздельные метрики: *извлечение* ≠ *верификация человеком* ≠ *качество*) | `ProgressiveReconstructionReport` уже строится на backend, но пользователю он недоступен как рабочая очередь задач. |
| **P1** | **Нет реального OCR-адаптера** (Tesseract / OCRmyPDF как подключаемый внешний провайдер для страниц `scanned_page` и `corrupted_text_layer`) | Сканированные книги и книги с битым текстовым слоем сейчас только диагностируются, но не реконструируются. |
| **P2** | **Нет полноценного каталога ассетов, таблиц (CSV/XLSX, cell confidence) и формул (LaTeX + постоянные кропы)** | Для научно-технической и учебной литературы таблицы и формулы критичны. |
| **P2** | **Нет Multi-Source Edition Manager** (`Work → Edition → SourceCopy`, сравнение копий со сдвигом пагинации, выбор основного/составного источника) | Позволяет выбирать лучшую копию, но требует новой доменной модели идентификаторов поверх `book_<sha16>`. |
| **P2** | **Узкие места памяти (`multer.memoryStorage`, in-memory ZIP)** и мелкие расхождения (`bookPackageMapper.ts` `'ru'` vs `'und'`, FTS5 фразы в кавычках, устаревшие строки в M1.4/M2 отчётах) | Снижает надёжность при работе с реальными книгами 200–500+ стр. |
| **P3** | **Мультиязычные слои переводов (`languages/`) и Book Renderer (EPUB/HTML/large-print/print PDF)** | Ценно, но логично строить поверх зрелой Book Source Model и Markdown. |
| **P3** | **Реализация AIA 0.2 (CLI / MCP Server)** и внешние проверки Linux Mint 22.3 + живой GUI | Требует стабильного контракта Book Source Model (и параллельной физической приёмки `.deb`). |

---

## 8. Последовательный план реализации (дорожная карта)

### Этап 0 — Выравнивание базы и документации (малый, без риска)
- Синхронизировать `bookPackageMapper.ts` (`'und'` вместо `'ru'`).
- Пометить старые приёмочные документы M1.4 как исторические, синхронизировать описание `Depends: ghostscript` + встроенного `runtime/node` в `BRN_ENGINEERING_RECOVERY_M2.md`.
- Зафиксировать маппинг текущих статусов (`verified`/`unverified`/`ambiguous`, 7 состояний `reconstructionReport.ts`) к целевым решениям (`CONFIRMED`/`PROPOSED`/`UNRESOLVED`/`HUMAN_VERIFIED`).
- Провести владельцем ручную установку `.deb` `0.1.0-m1.5` на Linux Mint 22.3 и живой GUI-проход.

### Этап 1 — Минимальный рабочий станок: Book Source Model v1 + Редактор решений + Markdown-экспорт (**рекомендуемый первый этап кода**)
Подробно описан в Разделе 9.

### Этап 2 — Прогресс реконструкции в UI + Export & Evict / Import ZIP
- Экран рабочей очереди (`Library & Reconstruction Progress Manager`): настраиваемый лимит активной полки (например, 10 книг), **раздельные** шкалы: извлечено (%) / проверено человеком (%) / качество текстового слоя (%), фильтр «Осталось проверить».
- Полный **Workspace Archive ZIP** (включает `source.pdf`, паспорт, Book Source Model, `corrections.jsonl`, `assets/`, `reports/`, `project.json`, `progress.json`, `package-integrity.json`).
- Транзакционный **Export & Evict**: сборка → запись на диск → повторная полная проверка SHA-256 → подтверждение пользователем → удаление всех локальных папок книги (`uploads/`, `extractions/`, `reader-cache/`, `jobs/`, `projects/`, `packages/`).
- Симметричный **Import from Workspace Archive ZIP** с полным восстановлением состояния, включая `project.json` и `progress.json`.

### Этап 3 — Потоковая работа с большими книгами + OCR-адаптер
- Потоковая загрузка/запись на диск вместо `multer.memoryStorage()` и оптимизация памяти ZIP (или внешняя утилита/streaming).
- Подключаемый адаптер OCR (`OCRmyPDF` / `Tesseract`) с явным статусом доступности, сохранением **оба** слоёв (исходный текст PDF vs результат OCR) и маршрутизацией **только** для `scanned_page` и `corrupted_text_layer`.

### Этап 4 — Глубокая реконструкция объектов (паспорт, таблицы, формулы, каталог ассетов)
- Редактируемый **Book Passport**.
- Постоянный `assets/catalog.json` (рисунки + кропы таблиц, формул и схем).
- Таблицы: структура строк/колонок, confidence по ячейкам, ручная правка, экспорт в **CSV / XLSX**.
- Формулы: сохранение PNG-кропа, редактируемый LaTeX, локальный рендер превью (без облачной зависимости).

### Этап 5 — Multi-Source Book Quality & Edition Manager
- Новая модель идентификации: `Work → Edition → SourceCopy` (при сохранении `book_<sha16>` как `source_copy_id`).
- Загрузка нескольких PDF к одному произведению/изданию, трёхуровневый **Quality Report** (книга / страница / объект).
- Постраничное сопоставление копий с учётом сдвигов пагинации, выбор основного источника и задел под составной источник с provenance.

### Этап 6 — Производные продукты, мультиязычность и агентский интерфейс (AIA 0.2)
- Генераторы **HTML / EPUB / large-print PDF / print PDF** из Book Source Model + Markdown.
- Параллельные языковые слои (`languages/<lang>/`) с сохранением `node_id` и перекрёстных ссылок.
- CLI (`brn-cli.mjs`) и MCP-сервер поверх тех же контрактов Book Source Model, Reconstruction Queue и Export/Import.

---

## 9. Предложение для первого минимального рабочего этапа (MVP «станка»)

**Цель:** без переписывания приложения и без изменения M0.2-схем замкнуть сквозную цепочку:
`PDF → Extraction → Reconstruction Report & Decisions → Book Source Model v1 → Markdown Export → Dual Reader`.

### Что входит в первый этап
1. **Схема и модуль `Book Source Model v1`** (`src/lib/sourceModel/`):
   - Хранится отдельно от M0.2 `.bpkg` и `source.pdf`: `storage/source-model/<book_id>/source-model.json` и журнал правок `corrections.jsonl` (append-only, с `timestamp`, `node_id`, `before`, `after`, `status`, `note`).
   - Собирается детерминированно из существующих `extraction-result.json` + `reader-doc.json` + `reconstructionReport.ts`.
   - Чётко разделяет **оригинал** (`raw_text`, `bbox`, `source_sha256`) и **рабочий слой реконструкции** (`effective_text`, `latex_hint`, `review_state`).
   - Вводит канонические состояния решения: `PROPOSED` (автоэвристика), `CONFIRMED` (автоматически чисто проверено), `UNRESOLVED` (скан/битый слой/сбой якоря/неоднозначная таблица или формула), `HUMAN_VERIFIED` (явно подтверждено или исправлено человеком).
2. **Минимальный API правок и очереди решений** (`server.ts`):
   - `GET /api/source-model/:bookId` — полная модель + сводка прогресса (раздельно: извлечено / автопроверено / проверено человеком / требует решения).
   - `PATCH /api/source-model/:bookId/nodes/:nodeId` — подтвердить / пометить спорным / исправить текст блока или LaTeX-подсказку формулы (не затрагивая `raw_text` и `source.pdf`, с записью в `corrections.jsonl`).
   - `GET /api/source-model/:bookId/queue` — отфильтрованная очередь `UNRESOLVED` / `PROPOSED` элементов.
3. **Генератор Markdown** (`src/lib/export/markdownExporter.ts`):
   - `GET /api/export/:bookId/markdown` — чистый детерминированный экспорт книги в `.md` (с YAML frontmatter: название, автор, язык, `source_sha256`, статистика качества/верификации; заголовки по уровням; параграфы с учётом `HUMAN_VERIFIED`-правок и дегифенации; таблицы в GFM; формулы как `$$...$$` с пометкой если не верифицировано; ссылки на рисунки; комментарии/якоря `<!-- brn:node_id page=N -->` по опции).
4. **Лёгкая интеграция в существующий `DualReaderView.tsx`:**
   - Вкладка/панель «Реконструкция» (счётчики `UNRESOLVED` / `PROPOSED` / `HUMAN_VERIFIED`, переход к спорному блоку со сверкой по кропу слева, кнопки «Подтвердить» / «Исправить» / «Оставить спорным»).
   - Кнопка «Экспорт в Markdown (`.md`)» в верхней панели книги.
5. **Автотесты (`node:test`):**
   - Неизменность `raw_text` и `source.pdf` при правках; append-only журнал `corrections.jsonl`.
   - Сохранение человеческих правок при повторном открытии/пересборке производного слоя.
   - Детерминированный экспорт Markdown (включая кириллицу, таблицы, формулы, статусы верификации).
   - Совместимость: все существующие **53** теста и M0.2-схемы остаются нетронутыми.

### Что сознательно НЕ входит в первый этап
- Пересмотр `schemas/bookpackage/*.schema.json` (M0.2).
- Реальный OCR, XLSX-экспорт, EPUB/PDF-рендеринг, мультиязычные переводы.
- Multi-Source Edition Manager (`Work → Edition → SourceCopy`).
- Полное удаление рабочей копии (Export & Evict) — это следующий шаг (Этап 2), опирающийся на готовую `source-model.json` и `corrections.jsonl`.

### Критерий готовности первого этапа
На эталонной книге (`intro_mechanics_test_book.pdf`, 24 стр.) и на реальном пользовательском PDF:
1. Открывается очередь спорных мест и раздельный прогресс (извлечение vs верификация человеком).
2. Исправление/подтверждение 1–2 блоков сохраняется на диске в `corrections.jsonl`, переживает перезапуск сервера и не меняет `raw_text` / `source.pdf`.
3. Экспорт в `.md` выдаёт читаемый структурированный файл с применёнными правками, таблицами, формулами и метаданными паспорта.
4. Все 53 существующих + новые модульные тесты проходят, `npm run lint` и `npm run build` без ошибок.

---

**Статус:** ожидает согласования владельцем проекта перед началом каких-либо изменений в коде.
