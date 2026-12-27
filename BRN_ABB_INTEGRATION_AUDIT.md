# BRN_ABB_INTEGRATION_AUDIT.md

**Дата аудита:** 27 декабря 2026 г.  
**Станок №1 (локальная кодовая база):** **BRN** (`Book Reconstruction Navigator`, `package.json`: `0.1.0-m1.5`, лицензия `Apache-2.0`)  
**Станок №2 (изученный репозиторий):** **ABB** (`Android Book Builder`, `https://github.com/a50kv109/Android-Book-Builder-ABB`, ветка `main`)  
**Режим работы:** только исследование и аудит. **Исходный код BRN, схемы M0.2, тесты, существующая документация и репозиторий ABB не изменялись.**  
**Правовой статус требований ABB:** документы ABB №17, №18, №19 и проекты схем `schemas/production-bpkg-v1.0.0-draft/` рассматриваются строго как **проектная основа (`DRAFT / PROPOSED`)**, а не как автоматически утверждённый стандарт. Ранее утверждённые владельцем решения BRN зафиксированы в `docs/05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md` (`A1–A9`).

---

## 1. Краткое описание текущего состояния BRN

По фактической проверке кода, схем и тестов (не только `README.md`):

- **Рабочий стек:** Node.js (`>=22.14.0`) + Express + TypeScript (`server.ts`) + React 19 / Vite 8. Извлечение PDF выполняется через `pdfjs-dist` (`6.5.438`) и Ghostscript (рендер превью страниц), поиск — через встроенный `node:sqlite` (FTS5).
- **Резервные / неактивные каталоги:**
  - `backend/` (Python/FastAPI + PyMuPDF) — резервный каркас (решение `A9`), не участвует в основном конвейере;
  - `android-runtime/` и `apk-builder/` — содержат только `README.md`-заглушки (реализации Android-рантайма и APK-сборки внутри BRN нет, что соответствует разделению станков BRN и ABB).
- **Фактическая проверка тестов:** команда `npm test` выполнена в ходе этого аудита — **53/53 теста прошли** (`0` ошибок, длительность ~10,2 с).
- **Тестовые данные в репозитории:** `examples/fixtures/intro_mechanics_test_book.pdf` (4,5 МБ, 24 стр., русскоязычная фикстура по механике) + `.meta.json`.
- **Что BRN реально умеет сегодня:** принимает PDF, извлекает текстовый слой и встроенные растровые изображения (`XObject`), строит внутренний `ReaderDocument` с полным текстом, дефисным сшиванием (`textNormalizer.ts`), определением колонтитулов (`runningHeaderDetector.ts`), классификацией покрытия страниц для маршрутизации OCR (`textCoverageRouter.ts`), согласованием оглавления из 3 источников (`pdf_bookmark`, `printed_toc`, `heading`), строит честный `search.db` (FTS5 `v1.1.0`), упаковывает и самопроверяет ZIP `.bpkg` по замороженным схемам **M0.2 v1.0.0**.
- **Чего в BRN реально нет:** OCR-движка (`ocrFallbackImplemented: false`), устойчивых не-порядковых ID, полноценных таблиц и формул в выходном `.bpkg`, экспорта полного текста в `.bpkg`, разделения `Production BookPackage` (`.bpkg`) и `BRN Workspace Archive` (`.brn-workspace.zip`), паспорта с ББК/УДК и трёхуровневой классификацией, потокового ZIP для больших книг.

---

## 2. Существующая архитектура и конвейер обработки книги

### 2.1. Структура ключевых модулей

```text
schemas/bookpackage/                  # 6 замороженных схем M0.2 v1.0.0 (Draft 2020-12)
src/lib/extraction/
  pdfExtractionEngine.ts              # Ядро pdfjs-dist (EXTRACTION_VERSION = '1.1.1')
  coordinateNormalizer.ts             # Клампинг и нормализация bbox в [0..1]
  structureClassifier.ts              # Геометрическая классификация блоков (heading/paragraph/table_row/formula/...)
  anchorService.ts                    # page_anchor, region_anchor, text_anchor (quote_hash = 32 hex!)
  textCoverageRouter.ts               # digital_text / scanned_page / corrupted_text_layer / mixed_page / unknown
  pageTextProvider.ts                 # NativePdfTextProvider + заглушка OcrFallbackProvider
  languageDetector.ts                 # Эвристическое определение языка блока
  bookPackageMapper.ts                # Предпросмотр M0.2 (расхождение: fallback 'ru' вместо 'und')
src/lib/reader/
  readerBuilder.ts                    # Сборка ReaderDocument (полный текст, rows таблиц, latex_hint формул, 3-source TOC)
  runningHeaderDetector.ts            # Тегирование running_header / page_number без удаления
  textNormalizer.ts                   # Склейка переносов + свёртка ё->е для поиска
  pdfOutlineExtractor.ts              # Извлечение закладок PDF
  cropService.ts                      # PNG-кроп по normalized_bbox (с защитой от двойного поворота в server.ts)
src/lib/bpkg/
  bpkgBuilder.ts                      # Сборка .bpkg M0.2 + самопроверка round-trip
  bpkgReader.ts                       # Проверка ZIP, SHA-256, M0.2-схем, source.pdf, search.db
  safeZip.ts                          # In-memory ZIP (лимиты: 512 файлов, 64 МБ/файл, 128 МБ всего, ratio 100)
  searchIndexBuilder.ts               # SQLite FTS5 v1.1.0 (unicode61 remove_diacritics 0 + LIKE fallback)
  readerRecovery.ts                   # Восстановление Reader-кэша ТОЛЬКО при наличии source.pdf
src/lib/reconstruction/
  reconstructionReport.ts             # ProgressiveReconstructionReport (API, не выгружается в .bpkg)
src/lib/bookPackageValidator.ts       # Программный валидатор M0.2 + проверки ISS-01..ISS-11
server.ts                             # Express API, вызов buildBookPackageArchive с жёстким packageProfile: 'full'
```

### 2.2. Фактический конвейер обработки исходной книги

1. **Приём PDF (`server.ts`):** загрузка через `multer.memoryStorage()`, проверка сигнатуры `%PDF-`, вычисление `source_sha256`, генерация `book_id = book_${source_sha256.slice(0, 16)}`.
2. **Извлечение (`pdfExtractionEngine.ts`, v`1.1.1`):**
   - `page.getViewport({ scale: 1 })` — уже применяет `/Rotate` и `CropBox` к `viewport.transform`!
   - `TextBlockExtractor` — группирует текстовые фрагменты (`textContent.items`) по базовой линии и отступам в визуальные строки и блоки, считает `medianBodyFontSize`, классифицирует `heading`, `paragraph`, `list_item`, `numbered_item`, `table_row`, `caption`, `formula`, `header_footer`.
   - `ImageExtractor` — извлекает `paintImageXObject` и `paintInlineImageXObject`, применяет `viewportTransform * ctm`, сохраняет PNG в `assets/page_NNN_img_M.png` (только если удалось декодировать буфер RGB/RGBA/Gray).
   - **Координаты:** `bbox` считается в **display space** (верхний левый угол, после `/Rotate` и `CropBox`), затем клампится к `[0..pageWidth] × [0..pageHeight]` и нормализуется в `[0..1]` (`round4`). Исходные `media_box` и `crop_box` в `ExtractedPage` **не сохраняются**.
   - **Идентификаторы:** порядковые (`p${pageIndex}_b${idx}` для текста, `p${pageIndex}_img${imageIdx}` для изображений).
3. **Построение `ReaderDocument` (`readerBuilder.ts`):**
   - Сохраняет **полный текст** блоков, `normalized_text`, `dehyphenation_edits`, `role_tag` (`running_header` / `page_number`).
   - Группирует подряд идущие `table_row` (зазор `≤ 36 pt`) в `ReaderTableBlock` с `headers` и **полным массивом `rows`**, но `splitTableCells` работает только по `|`, `\t` или `≥ 2` пробелам (при одиночных пробелах честно кладёт всю строку в одну ячейку). ID таблицы = `sanitizeId(group[0].block_id)`.
   - Переклассифицирует короткие формульные строки, ошибочно попавшие в `heading` (`looksLikePrintedFormula`), и строит `latex_hint` (`buildSafeLatexHint`, лимит **140 символов**, подстановка ~18 символов Unicode без дробей/матриц/интегралов). **Печатные номера формул и указатели формул не выделяются.**
   - Собирает 3-источниковое оглавление (`printed_toc` → `pdf_bookmark` → `heading`) с флагами `ambiguous`.
   - Считает `coverage` страниц (`digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`, `unknown`), но **OCR не запускает**.
4. **Сборка `.bpkg` (`bpkgBuilder.ts`):** вызывается из `server.ts:1291` с жёстким `packageProfile: 'full'`. Профиль `extended` реализован идентично `full` (`bpkgBuilder.ts:252`).
5. **Кроп оригинала (`server.ts:1141–1145` + `cropService.ts`):** при запросе API корректно учитывает, что начиная с версии `> 1.1.0` координаты уже в display space (`rotationDeg: isDisplaySpace ? 0 : rawRot`), но эти кропы формируются только по HTTP-запросу для UI и **не складываются в `.bpkg`**.

### 2.3. Важный дефект статуса в `reconstructionReport.ts`

В `src/lib/reconstruction/reconstructionReport.ts:95` строка:
```ts
if (anchors.length > 0 && failed === 0 && notChecked === 0 && !ocrCandidate) states.push('checked');
```
автоматически присваивает странице состояние `'checked'` только на основании успешной **геометрической** проверки якорей — без участия человека. При будущем экспорте отчётов это напрямую противоречит утверждённому владельцем правилу **`A2`** (`CHECKED` = исключительно проверка человеком по оригиналу).

---

## 3. Фактическая структура выходного пакета `.bpkg` (`0.1.0-m1.5`)

Реальный состав архива, формируемого `src/lib/bpkg/bpkgBuilder.ts`:

```text
<book_id>.bpkg (ZIP, STORE для source.pdf, search.db, *.png; DEFLATE level 6 для JSON)
├── manifest.json              # book_id, title, language ('und' при неопр.), languages, schema_version='1.0.0',
│                              # min_runtime_version='1.0.0', package_profile, source_pdf_sha256, created_at,
│                              # page_count, authors? (НЕТ: publisher, isbn, edition, year, cover_path)
├── classification.json        # Rule-based: categories[] (только 'educational' или 'reference'!), ui_profile[], uncertainty_flags[]
├── toc.json                   # Дерево toM02Toc(): node_id, title, printed_page_label?, children[]
├── nodes.json                 # Массив узлов M0.2:
│                              #   text_excerpt: slice(0, 320)!  (ПОЛНЫЙ ТЕКСТ ТЕРЯЕТСЯ)
│                              #   formula: raw_text.slice(0, 320) + metadata.latex_hint (<=140 симв.)
│                              #   table: raw_text.slice(0, 320) + metadata.headers + metadata.row_count (rows[] ОТБРАСЫВАЮТСЯ!)
│                              #   figure: asset_path?, caption?, width, height
│                              #   anchors[]: M0.2-формат (anchor_type, page_index, printed_label?, bbox, block_id, char_start, char_end, quote_hash 32 hex)
├── relations.json             # Всегда пустой массив []
├── search.db                  # SQLite FTS5 v1.1.0 (STORE) — ИНДЕКСИРУЕТ ПОЛНЫЙ ТЕКСТ (до обрезки!)
├── assets/
│   └── page_NNN_img_M.png     # Только извлечённые XObject-изображения (STORE). Нет cover.*, нет кропов таблиц/формул/схем
├── source.pdf                 # Неизменённый оригинал PDF (STORE) для profile='full'|'extended'; отсутствует в 'compact'
└── package-integrity.json     # algorithm='sha256', files: { relPath: { sha256, size_bytes } } без self-hash
```

**Ключевой парадокс текущей реализации:** внутри `ReaderDocument` и внутри `search.db` **уже лежит полный текст и строки таблиц**, но `nodes.json` при упаковке в `.bpkg` урезает текст до `320` символов и выбрасывает `rows[]`. Именно поэтому `readerRecovery.ts` прямо констатирует невозможность восстановить читалку без `source.pdf`.

---

## 4. Сравнение фактического состояния BRN с требованиями документа ABB №19

Легенда статусов:
- **`УЖЕ РЕАЛИЗОВАНО`** — работает в текущем коде и подтверждается тестами.
- **`РЕАЛИЗОВАНО ЧАСТИЧНО`** — база есть, но не хватает полей, файлов или точности контракта.
- **`ОТСУТСТВУЕТ`** — в коде и выходном `.bpkg` нет.
- **`ТРЕБУЕТ УТОЧНЕНИЯ`** — неоднозначность между требованиями ABB и/или решениями владельца.
- **`ТЕХНИЧЕСКИ ПРОБЛЕМАТИЧНО`** — есть жёсткое ограничение текущего стека/алгоритма.

| № | Требование (ABB док. №19) | Факт в BRN (`0.1.0-m1.5`) | Статус |
| :-: | :--- | :--- | :--- |
| 1 | **Неизменённый `source.pdf` (`STORE`) во всех производственных `.bpkg` (`A1`)** | `bpkgBuilder.ts:252–255` пишет `source.pdf` с `store: true` для `full`/`extended`; `server.ts:1296` всегда вызывает `full`. Но `compact` в API `buildBookPackageArchive` всё ещё разрешён без `source.pdf`. | **РЕАЛИЗОВАНО ЧАСТИЧНО** *(нужно явно отделить legacy `compact`)* |
| 2 | **`package-meta.json` (`format_version`, `package_kind`, `completeness_tier`, `production_readiness`, `capabilities[]`, `package_revision`)** | Файла, типа и схемы нет. Нет разделения `.bpkg` vs `.brn-workspace.zip` в коде (`A4`). | **ОТСУТСТВУЕТ** |
| 3 | **Корневые файлы M0.2 (`manifest`, `classification`, `toc`, `nodes`, `relations`, `package-integrity`)** | Все 6 файлов генерируются и валидируются. Остаются замечания `ISS-01..ISS-12` (часть ловится `bookPackageValidator.ts` как warnings) и `bookPackageMapper.ts:35` fallback `'ru'`. | **УЖЕ РЕАЛИЗОВАНО** *(с известными `ISS-01..ISS-12`)* |
| 4 | **`content/book-source.json` — полный текст (`never_truncate`), `reading_order`, `kind`, `role_tag`, `parent_node_id`, `heading_level`, `numbering_label`** | В `ReaderDocument` полный текст, `reading_order`, `role_tag`, `normalized_text` есть, но в `.bpkg` **не экспортируются** (`nodes.json` режет до `320` символов). `parent_node_id`, `numbering_label` и списочная иерархия отсутствуют. | **ОТСУТСТВУЕТ** *(база в памяти есть)* |
| 5 | **Формулы (`structures/formulas.json`): `formula_id`, отдельный `equation_number`, `mention_node_ids[]`, полный `raw_text`, `latex`/`mathml`, обязательный кроп** | Есть эвристика `formula` + `latex_hint` (≤ 140 симв., ~18 замен). Нет `equation_number`, нет дедупликации повторных упоминаний/указателей, нет кропов формул в `assets/`, нет `formulas.json`. `raw_text` в `nodes.json` режется до `320` симв. | **ОТСУТСТВУЕТ** *(есть слабая эвристика распознавания)* |
| 6 | **Таблицы (`structures/tables.json`): `headers[][]`, `rows[][]`, `row_span`/`col_span`, `notes[]`, `continued_from_table_id`, кроп** | `readerBuilder.ts` группирует `table_row` и держит `headers` + `rows` (`cells: string[]`), но `bpkgBuilder.ts:151–152` **выбрасывает `rows`**. Нет `row_span`/`col_span`, примечаний, многостраничной склейки, кропов и `tables.json`. | **РЕАЛИЗОВАНО ЧАСТИЧНО** *(внутренняя сборка строк примитивна, экспорт отсутствует)* |
| 7 | **Иллюстрации, схемы и обложка (`assets/catalog.json`, `assets/images/*`, `assets/cover.*`)** | `ImageExtractor` сохраняет `assets/page_NNN_img_M.png` (XObject) с `width`/`height`/`sha256`/`caption_hint`. Нет `assets/catalog.json`, нет `cover.*` и `manifest.cover_path`, нет выделения векторных схем и чертежей (только растровые XObject). | **РЕАЛИЗОВАНО ЧАСТИЧНО** |
| 8 | **Навигация по страницам (`navigation/page-map.json`): все страницы `0..N-1`, `rotation_deg`, `media_box`, `crop_box`, `coverage_class`, `node_ids[]`** | `rotation` и `coverage` есть в `ReaderDocument.pages`, но **не выгружаются** в `.bpkg`. `media_box` и `crop_box` вообще **не сохраняются** в `ExtractedPage` (`pdfExtractionEngine.ts:677–688`). | **ОТСУТСТВУЕТ** *(часть данных есть только в памяти)* |
| 9 | **Координаты PDF (`display_normalized_top_left`, `crop_box` + `rotation_deg` CW, клиппинг, multi-region `segment_index`)** | `pdfExtractionEngine.ts` использует `page.getViewport({ scale: 1 })` (уже с `/Rotate` и `CropBox`), климпит и нормализует в `[0..1]`, origin top-left. **Нет:** multi-region (`segment_index` для блоков через границу страниц/колонок), сохранения `media_box`/`crop_box`, и в `nodes.json` формат якоря M0.2 (`anchor_type`/`printed_label`) отличается от ABB (`kind`/`coordinate_space`/`printed_page_label`). | **РЕАЛИЗОВАНО ЧАСТИЧНО** *(проверить кейсы `T1..T9` тестами)* |
| 10 | **Стабильные не-порядковые ID + `navigation/id-aliases.json`** | `pdfExtractionEngine.ts:436,588` генерирует порядковые `p${pageIndex}_b${idx}` и `p${pageIndex}_img${imageIdx}`, а `readerBuilder.ts:336` берёт ID первой строки таблицы. Пересопоставления (node reconciliation) и `id-aliases.json` нет. | **ОТСУТСТВУЕТ** *(технический риск при переизвлечении/OCR)* |
| 11 | **Статусы достоверности `StatusEnvelope` (`A2` / `A3`)** | В M0.2 только `verification_status` (`verified`/`unverified`/`ambiguous`) + `anchor_check` + `semantic_review`. `structureClassifier.ts` ставит `verified` автоматически эвристикой, а `reconstructionReport.ts:95` ставит `'checked'` автоматически по якорям! Раздельных `reliability_status`, `processing_state`, `auto_check`, `human_verification` нет. | **ОТСУТСТВУЕТ** *(прямой конфликт с `A2`)* |
| 12 | **Паспорт книги (`passport/metadata.json`): библиография (`null`-политика), 3 уровня классификации (тип, область, ББК/УДК), дисклеймер** | В `manifest.json` не пишутся `publisher`/`isbn`/`edition`/`year` (`year` нет в схеме M0.2). `classification.json` смешивает назначение/тип и тематику в `categories[]` (и ставит только `educational`/`reference`). **0 упоминаний ББК/УДК/DDC/LCC** во всём коде BRN. Дисклеймера реконструкции в пакете нет. | **ОТСУТСТВУЕТ** |
| 13 | **`provenance/sources.json` и `provenance/source-mapping.json`** | Не формируются. Есть только `manifest.source_pdf_sha256` и внутренний `source_block_ids` в `nodes.json.metadata`. | **ОТСУТСТВУЕТ** |
| 14 | **`reports/readiness-report.json` (7 групп метрик без единого %, `A6`)** | Есть внутренний `ProgressiveReconstructionReport` (API), но в `.bpkg` не выгружается и не использует 7 групп `A6`. | **ОТСУТСТВУЕТ** |
| 15 | **OCR для сканов и битых текстовых слоёв (`A8`)** | Есть детектор `textCoverageRouter.ts` и интерфейс `PageTextProvider`, но реального адаптера `OCRmyPDF + Tesseract` нет (`ocrFallbackImplemented: false`). | **ОТСУТСТВУЕТ** *(маршрутизатор готов)* |
| 16 | **Задел под переводы (`blocks[].language`, `writing_direction`)** | `languageDetector.ts` определяет язык на уровне блока (`ExtractedTextBlock.language.code`), но не выгружается в `.bpkg`. `writing_direction` отсутствует. Переводы в BRN v1.0 не требуются. | **РЕАЛИЗОВАНО ЧАСТИЧНО** |
| 17 | **Безопасность ZIP (`STORE` для `source.pdf`/растров, пути, CRC-32, SHA-256, без self-hash)** | `safeZip.ts` реализует UTF-8, запрет `..`/`\`/симлинков/дубликатов/шифрования, методы `0`/`8`, `STORE` для `source.pdf`/`search.db`/`.png`, проверку CRC-32 и `package-integrity.json` без self-hash. | **УЖЕ РЕАЛИЗОВАНО** |
| 18 | **Потоковый ZIP для книг 300–800 стр. (`> 128 МБ` / `> 512` записей)** | `safeZip.ts:25–30` работает **целиком в `Buffer` в памяти** с жёсткими лимитами `maxEntries: 512`, `maxSingleFileBytes: 64 МБ`, `maxTotalUncompressedBytes: 128 МБ`; `server.ts` использует `multer.memoryStorage()`. Плюс `createSafeZipBuffer` пишет 16-bit счетчики (не ZIP64). | **ТЕХНИЧЕСКИ ПРОБЛЕМАТИЧНО** |
| 19 | **Поисковый индекс `search.db` (`OD-03`)** | Уже реализован (`searchIndexBuilder.ts`, FTS5 `v1.1.0`, `unicode61`, свёртка `ё→е`, `LIKE`-fallback). Но в ABB (`OD-03`) обсуждается, стоит ли строить индекс на стороне ABB из `book-source.json`. | **УЖЕ РЕАЛИЗОВАНО** *(требует решения `OD-03`)* |
| 20 | **Соответствие имен `production_lite`/`production_full` ↔ `minimal`/`full` (`SD-01`) и `relations.json`** | В дорожной карте BRN (`A4`/`A7`) — `production_lite` / `production_full` (причём `production_full` включает использованные доп. PDF). В ABB док. №19 — `minimal` / `full` (`provenance/sources/*.pdf` вынесены в `extended`). Формат `relations.json` расходится (см. §5). | **ТРЕБУЕТ УТОЧНЕНИЯ** |

---

## 5. Таблица выявленных расхождений (BRN код vs ABB draft vs M0.2)

Особая ценность прямого чтения **исходных схем** обоих репозиториев — выявлены конкретные несовместимости, которые нельзя закрыть «догадками»:

| ID | Приоритет | Суть расхождения | Где в BRN | Где в ABB (`DRAFT`) | Предлагаемое простое решение |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **D-01** | **P0** | **`text_excerpt` ≤ 320 симв.** вместо полного текста | `bpkgBuilder.ts:143–159` | `19_ §4.2` (`content/book-source.json`, `never_truncate`) | Не ломать `nodes.json` M0.2; экспортировать полный текст из `ReaderDocument` в новый `content/book-source.json`. |
| **D-02** | **P0** | **Отсутствуют контракты `package-meta`, `passport`, `sources`, `page-map`, `readiness-report`** | `bpkgBuilder.ts` пишет только 6 M0.2 JSON | `19_ §2–4`, `schemas/production-bpkg-v1.0.0-draft/` | Добавить генерацию минимального производственного слоя поверх M0.2 `extended` (не создавая конкурирующий ZIP). |
| **D-03** | **P0** | **Автоматический статус `verified` / `checked` нарушает `A2`** | `structureClassifier.ts:50,59,77,138`, `reconstructionReport.ts:95` | `19_ §4`, `18_ §6` (`CHECKED` только при `PROCESSED` + подтверждение человеком) | В `content/book-source.json` передавать строгий `StatusEnvelope` (`A2`/`A3`); в M0.2-маппинге не подменять автопроверку человеком. |
| **D-04** | **P0** | **Несовпадение длины `quote_hash`: 32 hex vs 64 hex** | `anchorService.ts:14` и `bpkgBuilder.ts:114`: `.slice(0, 32)` (128 бит) | `common.defs.schema.json`: `textAnchor.quote_hash` требует `$ref: #/$defs/sha256` (**64 hex**!) | В новом `content/book-source.json` писать полный **64-hex SHA-256** (`norm(text)`), сохранив 32-hex в legacy M0.2 `nodes.json` для обратной совместимости (либо согласовать M0.2.1). |
| **D-05** | **P0** | **Несовпадение значения `human_verification.status`: `"checked"` vs `"confirmed"`** | Дорожная карта BRN §7.1: `"not_reviewed \| checked \| reconstructed \| uncertain \| confirmed_lost \| rejected"` | ABB `19_ §4, §7.2` и `18_ §6.1`: `"confirmed"` | Зафиксировать единый enum **до реализации Этапа 1** (одна строгая договорённость, например, `"confirmed"` для `CHECKED` + отдельные поля для `confirmed_lost`/`reconstructed`). |
| **D-06** | **P0** | **Разная форма корневого `relations.json`** | M0.2 `relations.schema.json`: корневой **массив** `[...]` с `additionalProperties: false` | ABB `relations-ext.schema.json`: корневой **объект** `{ schema_version, book_id, relations: [...] }` | Оставить корневой `relations.json` массивом `[]` по M0.2 v1.0.0; расширенный граф с `evidence_anchor` вводить только когда он реально понадобится (M2+). |
| **D-07** | **P1** | **Разный формат якоря в M0.2 vs `content/book-source.json`** | M0.2: `anchor_type`, `bbox`, `printed_label`, `block_id` | ABB `common.defs.schema.json`: `kind`, `coordinate_space`, `segment_index`, `printed_page_label` (без `block_id`) | Чётко развести: M0.2-слой в `nodes.json` остаётся в старом формате, а `content/book-source.json` использует единый согласованный формат производственного слоя. |
| **D-08** | **P1** | **Таблицы без `rows[]` и без кропов** | `bpkgBuilder.ts:151–152` выбрасывает `block.rows` | `19_ §4.3` (`structures/tables.json`, `rows[][]`, кроп) | На первом шаге выгружать все собранные `rows[][]` и PNG-кропы таблиц (через уже существующий `cropService.ts`), честно помечая `parse_state: "partial"` или `"crop_only"` для сложных таблиц. |
| **D-09** | **P1** | **Формулы без `equation_number`, дедупликации упоминаний и кропов** | `readerBuilder.ts:92–116` (`latex_hint ≤ 140`), `bpkgBuilder.ts:144–148` | `19_ §5` (`formula_id` ≠ `equation_number`, `mention_node_ids[]`, кроп) | Хранить полный `raw_text`, выделять печатный номер регулярным выражением (nullable), класть PNG-кроп в `assets/formulas/`, не плодить дубли при повторных ссылках. Без мат. экспертизы! |
| **D-10** | **P1** | **Порядковые ID (`p{page}_b{idx}`, `p{page}_img{idx}`)** | `pdfExtractionEngine.ts:436,588`, `readerBuilder.ts:336` | `19_ §6` (запрет порядковых ID для новых production v1.0+, `id-aliases.json`) | Перейти на стабильные префиксные/контентно-привязанные ID при выпуске производственного пакета + `id-aliases.json` при `package_revision > 1`. |
| **D-11** | **P1** | **Смешанная классификация и полное отсутствие ББК/УДК** | `bpkgBuilder.ts:20–68`, 0 совпадений ББК/УДК | `14_BOOK_CLASSIFICATION_AND_PROFILING.md`, `19_ §4.7` | Вынести `publication_types[]`, `subject_domains[]`, `topics[]`, `bibliographic_classifications[]` (nullable / `[]`, без выдумывания) в `passport/metadata.json`. `classification.json` сохранить для M0.2. |
| **D-12** | **P1** | **Не сохраняются `media_box`/`crop_box`, не выгружаются `rotation_deg` и `coverage`** | `pdfExtractionEngine.ts:677–688`, `bpkgBuilder.ts` | `19_ §4.5` (`navigation/page-map.json`) | Считывать `page.view` / `mediaBox` / `cropBox` в `ExtractedPage` и выгружать `navigation/page-map.json` с `T1..T9` тестами. |
| **D-13** | **P1** | **Нет `assets/catalog.json` и `cover.*`** | `bpkgBuilder.ts:241` фильтрует строго `^page_\d{3,5}_img_\d+\.png$` | `19_ §4.6` (`assets/catalog.json`, `cover.*`) | Добавить реестр `assets/catalog.json` (SHA-256, размеры, `node_id`, `anchors`), включать кропы таблиц/формул и опц. обложку (`page_001` если явно подтверждена или задана). |
| **D-14** | **P2** | **Обязательность `search.db` (`OD-03`)** | BRN уже строит `search.db` (`searchIndexBuilder.ts`), но `bpkgReader.ts` даёт warning при отсутствии | `19_ §3, §8` (рекомендация: строить FTS5 в ABB из `book-source.json`) | **Не требовать** от BRN новых доработок `search.db`; пока решение `OD-03` открыто, оставить `search.db` опциональным (существующий генератор уже работает). |
| **D-15** | **P2** | **Маппинг названий `production_lite`/`production_full` ↔ `minimal`/`full` (`SD-01`) и доп. PDF (`A7`)** | В BRN `A7`: `production_full` включает использованные доп. PDF | В ABB `19_ §2–3`: `minimal`/`full`, а `provenance/sources/*.pdf` вынесены в `extended` | Сохранить обязательный `source.pdf` везде; согласовать один словарь имён комплектации (`SD-01`) до кодирования. |
| **D-16** | **P2** | **In-memory лимиты `safeZip.ts` (512 файлов / 128 МБ)** | `safeZip.ts:25–30`, `multer.memoryStorage()` | `19_ §7.1` (книги 300–800 стр.) | На первом шаге поднять/параметризовать лимиты и добавить честную ошибку превышения; потоковый ZIP делать отдельным этапом для больших сканов. |
| **D-17** | **P2** | **Мелкие дефекты внутри самого проекта ABB (`18_`)** | — | `18_ §1, §7, §8`: нет `x_*` на вложенных объектах, `additionalProperties: false` ломает `MINOR`, `relations-ext` расходится с M0.2, `structure_ref.available` неоднозначно | Не копировать черновые схемы ABB «вслепую» — дождаться `draft-2` после закрытия `18_ §11` и решений владельца. |
| **D-18** | **P2** | **Разнобой fallback-языка (`'ru'` vs `'und'`)** | `bookPackageMapper.ts:35` (`'ru'`) vs `bpkgBuilder.ts:199` (`'und'`) | `19_ §4` (не выдумывать неизвестные значения!) | Заменить `'ru'` на `'und'` в `bookPackageMapper.ts` (точечный фикс Этапа 0). |

---

## 6. Минимальный план необходимых изменений (без избыточности)

Принцип: **максимально переиспользовать то, что уже работает в BRN** (`ReaderDocument`, `cropService.ts`, `textCoverageRouter.ts`, `safeZip.ts`, `searchIndexBuilder.ts`), **не** переносить внутреннюю архитектуру ABB, **не** строить переводы, **не** добавлять математическую экспертизу формул и **не** делать обязательной переделку `search.db`.

### Что обязательно нужно для первого рабочего `BRN → ABB` контракта (`minimal` / `production_lite`)
1. **Единое согласование 4 мелких вопросов до кодирования:**
   - `quote_hash`: `64 hex` в `book-source.json` (рекомендация) vs `32 hex` (`D-04`).
   - `human_verification.status`: `"confirmed"` vs `"checked"` (`D-05`).
   - Имена профилей: `production_lite`/`production_full` vs `minimal`/`full` (`SD-01` / `D-15`).
   - `search.db` (`OD-03`): опционально (текущий генератор оставить, не блокируя им ABB) vs обязательно.
   - `relations.json`: оставить массивом `[]` (M0.2), не переводить на объект-обёртку (`D-06`).
2. **Точечная правка данных извлечения (без переписывания движка):**
   - Сохранять `media_box` и `crop_box` на `ExtractedPage` (`pdfExtractionEngine.ts`).
   - Починить fallback `'ru'` → `'und'` в `bookPackageMapper.ts:35`.
   - Запретить автоматическое выставление `'checked'` в `reconstructionReport.ts` (переименовать геометрическую проверку якорей, чтобы не путать с человеческим `CHECKED` по `A2`).
3. **Экспорт минимального производственного слоя поверх M0.2 `extended`:**
   - `package-meta.json` (`package_kind: "production"`, `format_version`, `completeness_tier`, `production_readiness`, `capabilities[]`, `package_revision`).
   - `content/book-source.json` — **полный** текст из `ReaderDocument` (без `slice(0, 320)`!), `reading_order`, `kind`, `role_tag`, `parent_node_id`, `heading_level`, `language`, `anchors[]`, `status` (`StatusEnvelope` по `A2`–`A3`), заглушки формул/таблиц.
   - `navigation/page-map.json` — все страницы `0..N-1` с `media_box`, `crop_box`, `rotation_deg`, `width_pt`, `height_pt`, `coverage_class`, `node_ids[]`.
   - `passport/metadata.json` — библиография (`null`-политика), 3 раздельных уровня классификации (`publication_types[]`, `subject_domains[]`, `bibliographic_classifications[]` с `raw_value`), дисклеймер реконструкции. (Отсутствие ББК/УДК/ISBN не блокирует выпуск!)
   - `provenance/sources.json` — подтверждение обязательного `source.pdf` + метаданные/SHA-256 доп. копий (`A7`).
   - `reports/readiness-report.json` — 7 независимых групп метрик (`A6`) без единого взвешенного %.
   - Простой отказ сборки производственного пакета без `source.pdf` (`A1`) и явное отделение legacy M0.2 `compact`.

### Что добавить на уровне `full` (`production_full`)
4. **Таблицы и формулы (практический минимум):**
   - `structures/tables.json`: выгружать **все** строки `rows[][]`, `headers[][]` (отмечая `parse_state: "partial"`/`"crop_only"`, без фейковых объединений), примечания + **обязательные PNG-кропы** через существующий `cropService.ts` в `assets/tables/`.
   - `structures/formulas.json`: отделять `formula_id` от печатного `equation_number`, хранить полный `raw_text`, `latex_heuristic` (явно помеченный, если есть), `mention_node_ids[]` (без дублей!), **обязательные PNG-кропы** в `assets/formulas/`.
5. **Иллюстрации, каталог и стабильные ID:**
   - `assets/catalog.json` для всех PNG в `assets/` (`images/`, `tables/`, `formulas/`, опц. `cover.*`) с SHA-256, размерами и привязкой к `node_id`.
   - Замена порядковых ID (`p12_b3`) на стабильные префиксные/контентно-привязанные ID + `navigation/id-aliases.json` при `package_revision > 1` (пересопоставление по `quote_hash`/`bbox IoU`).
   - `provenance/source-mapping.json` и (для `production_full` по `A7`) включение реально использованных доп. PDF в `provenance/sources/`.

### Что НЕ входит в минимальный план (сознательно отложено)
- SQLite FTS5 как *обязательное* требование (если `OD-03` закрепит сборку индекса в ABB).
- Переводы и многоязычный контент (в v1.0 достаточно `manifest.language` и `blocks[].language`).
- Математическая эквивалентность формул и экспертные системы.
- Сложный парсер объединённых ячеек и многостраничных таблиц с ручным редактором (этап 5).
- Активация `backend/` (Python/FastAPI, остаётся резервным по `A9`).
- Полноценный движок OCR (добавляется отдельным сменным адаптером `OCRmyPDF + Tesseract` по `A8`).

---

## 7. Предлагаемая последовательность реализации (после утверждения плана)

1. **Шаг 0 — Заморозка спорных мелочей контракта (документация, 0 риска):** утвердить `D-04` (`quote_hash` 64 hex), `D-05` (`human_verification.status`), `D-06` (`relations.json` массив), `OD-03` (`search.db`), `OD-06` (`working`), `SD-01` (имена профилей) и устранить `'ru'`→`'und'` в `bookPackageMapper.ts` + переименовать геометрический `'checked'` в `reconstructionReport.ts`.
2. **Шаг 1 — Минимальный производственный экспорт (`content/book-source.json` + `package-meta` + `page-map` + `passport` + `sources` + `readiness-report`):** проверить на существующей 24-страничной фикстуре `intro_mechanics_test_book.pdf` с полным текстом, `source.pdf`, `T1..T9` тестами координат и проверкой `A1`/`A2`/`A3`/`A6`.
3. **Шаг 2 — Объекты `full` (`structures/tables.json`, `structures/formulas.json`, кропы через `cropService.ts`, `assets/catalog.json`, `source-mapping.json`):** убрать потерю `rows[]`, добавить печатные номера формул и `mention_node_ids[]`, выгрузить кропы для всех не проверенных человеком таблиц и формул.
4. **Шаг 3 — Стабильные ID + `id-aliases.json` и разделение `.bpkg` vs `.brn-workspace.zip` (`A4`):** реализовать детерминированное пересопоставление узлов при `rev -> rev+1` и не смешивать экспорт для ABB с сейвом BRN.
5. **Шаг 4 — Масштабирование и OCR (отдельный этап):** потоковый ZIP (снимает потолок `128 МБ` / `512` записей) и сменный адаптер `OCRmyPDF + Tesseract` (`A8`).
6. **Шаг 5 — Совместная приёмка BRN → ABB:** собрать 2–3 реальные книги (цифровой учебник с формулами/таблицами + скан + книга без ББК/УДК) и прогнать их через входной валидатор ABB.

---

## 8. Перечень технических рисков

1. **Превышение лимитов памяти `safeZip.ts` и `multer.memoryStorage()`:** на реальных сканах 200–500 стр. (`> 128 МБ` несжатых данных или `> 512` кропов формул/таблиц/иллюстраций!) текущий in-memory ZIP упадёт по `TOO_MANY_ENTRIES` / `TOTAL_TOO_LARGE` / `ENTRY_TOO_LARGE`.
2. **Нестабильные порядковые ID (`p12_b3`):** любое переизвлечение (обновление `pdfjs-dist`, запуск OCR, исправление склейки абзацев) сдвинет ID и сломает пользовательские закладки/ссылки в ABB, если не внедрить стабильные ID и `id-aliases.json`.
3. **Ошибки координат на нестандартных PDF (`CropBox != MediaBox`, `/Rotate 90/180/270`):** сейчас `pdfExtractionEngine.ts` опирается на `viewport.transform`, но не сохраняет `media_box`/`crop_box` и не имеет полного набора регрессионных тестов `T1..T9` из док. ABB №18 §4.2.
4. **Двойное истолкование `checked` / `verified` (`A2`):** `structureClassifier.ts` и `reconstructionReport.ts:95` используют эти слова для автоматических/геометрических проверок. При неосторожном маппинге в `content/book-source.json` можно ложно показать читателю в ABB «Проверено человеком».
5. **Отсутствие реального OCR (`ocrFallbackImplemented: false`):** сканированные учебники и книги с битым текстовым слоем сейчас не могут дать полный нормализованный текст — такие пакеты смогут выходить только со статусом `OCR_REQUIRED` / `working` (не `LOST`!).
6. **Сложные таблицы и формулы без разметки:** эвристика `splitTableCells` (по пробелам/разделителям) не справляется с многострочными ячейками, `rowspan`/`colspan` и таблицами без границ; `buildSafeLatexHint` не распознаёт дроби, матрицы и интегралы. Главная защита от потери данных в ABB — **обязательные PNG-кропы** из оригинала.
7. **Векторные иллюстрации, графики и схемы:** `ImageExtractor` ловит только растровые XObject; схемы, нарисованные векторными операторами PDF, сейчас не выделяются и не попадают в `assets/`.
8. **Рассинхрон черновых схем ABB (`draft`):** в `18_SPECIFICATION_CONSISTENCY_REVIEW.md` зафиксированы открытые дефекты самих схем ABB (`x_*` на вложенных объектах, конфликт `additionalProperties: false` с `MINOR`-версиями, `relations-ext` vs M0.2, семантика `structure_ref.available`). Слепое кодирование под `draft-1` приведёт к лишним переделкам.
9. **Неподтверждённая физическая сборка/установка BRN `.deb` на Linux Mint 22.3:** по состоянию проекта остаётся `NOT VERIFIED` (не блокирует аудит контракта `.bpkg`, но важно для стабильной эксплуатации станка №1).

---

**Итог:** BRN уже имеет добротную рабочую основу (извлечение `pdfjs-dist`, нормализация текста, роутер покрытия страниц, 3-source TOC, `cropService.ts`, безопасный ZIP, `search.db`, 53/53 проходящих тестов), но текущий `.bpkg` M0.2 является **облегчённым выдержечным форматом** (`≤ 320` символов, без строк таблиц, без кропов формул/таблиц, без `package-meta`/`passport`/`page-map`/`book-source`/`readiness-report`). Главная доработка станка №1 — не переписывать ядро, а **перестать терять уже собранные данные при упаковке**, добавить минимальный производственный слой, навести порядок со статусами `A2–A3`, стабильными ID и кропами сложных объектов.

**Ограничения соблюдены:** исходный код BRN, схемы M0.2, тесты, миграции и код ABB не изменялись. Работа остановлена до согласования минимального плана с владельцем проекта.
