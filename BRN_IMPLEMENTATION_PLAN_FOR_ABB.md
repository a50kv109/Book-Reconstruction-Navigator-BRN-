# BRN_IMPLEMENTATION_PLAN_FOR_ABB.md

**Дата:** 27 декабря 2026 г.  
**База плана:** `BRN_ABB_INTEGRATION_AUDIT.md`, фактический код BRN (`0.1.0-m1.5`), утверждённые решения `A1–A9` (`docs/05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md`, §15.1).  
**Статус документа:** **план реализации на согласование владельцу.**  
**Ограничение:** **исходный код BRN, схемы M0.2, тесты, существующая документация и репозиторий ABB не изменялись. Реализация не начата.**

---

## 1. Принципы адаптации

1. **Не переписывать существующий BRN.** Ядро извлечения (`pdfExtractionEngine.ts`), сборка `ReaderDocument` (`readerBuilder.ts`), детектор покрытия (`textCoverageRouter.ts`), кроп оригинала (`cropService.ts`) и проверка ZIP (`safeZip.ts`, `bpkgReader.ts`) сохраняются.
2. **Максимально переиспользовать уже собранные данные.** Полный текст, строки таблиц `rows[]`, `normalized_text`, `role_tag`, `rotation`, `coverage` и PNG-изображения уже существуют в памяти/артефактах BRN — главная задача этапа 1 заключается в том, чтобы **перестать терять их при сборке `.bpkg`**.
3. **Сохранять обратную совместимость с M0.2 v1.0.0.** Все 6 файлов в `schemas/bookpackage/*.schema.json` остаются **без изменений**. Новые производственные файлы добавляются отдельным слоем поверх M0.2 (по решению `A4` — единый `.bpkg`, без создания конкурирующего ZIP-формата).
4. **Не дублировать функции BRN и ABB.** Поисковый индекс FTS5, мобильная база данных, компиляция APK и UI читалки — зона ответственности ABB (станок №2). BRN готовит достоверный стандартизированный полуфабрикат.
5. **Никакой избыточности.** В минимальный план не входят переводы, математическая эквивалентность формул, сложный редактор таблиц, активация резервного `backend/` (Python/FastAPI, решение `A9`) и потоковый ZIP на старте.
6. **Старт только после отдельного разрешения владельца.** Текущие **53/53** пройденных тестов подтверждают работоспособность старого контракта M0.2/M1.5, но **не** проверяют готовность нового производственного контракта BRN → ABB.

---

## 2. Предварительные решения владельца (до окончательного утверждения)

Все шесть решений ниже приняты как **рабочая основа плана** и требуют финального подтверждения владельцем перед началом кодирования. Ранее утверждённые решения `A1–A9` остаются в силе без пересмотра.

| Код | Тема | Предварительное решение | Как отражается в BRN |
| :--- | :--- | :--- | :--- |
| **D-04** | Длина `quote_hash` | **64 hex** (полный SHA-256) в новом производственном контракте | В `content/book-source.json` пишется полный 64-hex SHA-256 (`createHash('sha256')`). В legacy M0.2 `nodes.json` временно сохраняется 32-hex для обратной совместимости (см. вопрос **Q1** в §7). |
| **D-05** | Статус проверки | **`confirmed`** для человеческой проверки по оригиналу; автоматическая проверка строго отделена | Два разных поля/контура: `auto_check` (результат алгоритма/геометрии) и `human_verification.status` (`"confirmed"` ставится **только** человеком по оригиналу, правило `A2`). |
| **D-06** | Формат `relations.json` | Сохранить корневой **массив M0.2** | `relations.json` остаётся массивом `[]` по `schemas/bookpackage/relations.schema.json` (`additionalProperties: false`). Никаких объектов-обёрток `relations-ext` в корне не вводится. |
| **OD-03** | Обязательность `search.db` | **Не обязателен** в производственном `.bpkg`; ABB строит свой индекс | Существующий `searchIndexBuilder.ts` **не переделывается** и не блокирует сборку/приёмку. В `package-meta.json` фиксируется наличие/отсутствие через `capabilities[]`, а `bpkgReader.ts` не трактует отсутствие как ошибку. |
| **OD-06** | Рабочие пакеты (`working`) | **Не принимаются как производственные по умолчанию** | В `package-meta.json` явно указывается `production_readiness` (`"ready"` vs `"working"` / `"ocr_required"` и т.д.). Валидатор производственного экспорта по умолчанию отклоняет `working`, если не передан явный флаг разработчика. |
| **SD-01** | Назначение пакета vs уровень комплектности | **Разделить две ортогональные оси** (не смешивать термины) | **Ось 1 — вариант производственной упаковки (`package_variant` / `export_profile`):** `production_lite` \| `production_full` (определяет физический состав, напр. включение доп. PDF по `A7`). **Ось 2 — уровень содержимого и возможностей (`completeness_tier`):** `minimal` \| `full` \| `extended`. Для первой рабочей версии реализуются только **2 практических варианта** (см. §2.1 и вопрос **Q2** в §7). |

### 2.1. Два практических варианта упаковки для первой рабочей версии

Чтобы не плодить 2 × 3 = 6 комбинаций, для первой версии BRN → ABB фиксируются **только два рабочих сочетания**:

| Рабочий вариант экспорта | `package_kind` | `package_variant` | `completeness_tier` | Что физически входит |
| :--- | :---: | :---: | :---: | :--- |
| **Базовый производственный** (Этап 1) | `"production"` | `"production_lite"` | `"minimal"` | Обязательный `source.pdf` (`A1`) + 6 M0.2 JSON + `package-meta.json` + `content/book-source.json` (полный текст) + `navigation/page-map.json` + `passport/metadata.json` + `provenance/sources.json` (метаданные/SHA-256 без копий доп. PDF) + `reports/readiness-report.json` + имеющиеся `assets/page_*_img_*.png`. (`search.db` опционально.) |
| **Полноценный производственный** (Этап 2) | `"production"` | `"production_full"` | `"full"` | Всё из базового варианта + `structures/tables.json` (`rows[][]` + PNG-кропы) + `structures/formulas.json` (`equation_number`, `mention_node_ids[]` + PNG-кропы) + `assets/catalog.json` + стабильные ID (+ `navigation/id-aliases.json` при `rev > 1`) + `provenance/source-mapping.json` + реально использованные доп. PDF в `provenance/sources/` (`A7`). |

> Legacy-профиль M0.2 `compact` без `source.pdf` **не относится** к `Production BookPackage` (`A1`) и явно отделяется от производственного экспорта. Уровень `extended` (полная история проверок/рабочие материалы) отложен за рамки первой версии (для сохранения рабочего состояния уже предусмотрен `.brn-workspace.zip` по `A4`).

---

## 3. Детальный минимальный план по расхождениям `D-01…D-18`

Каждое расхождение из `BRN_ABB_INTEGRATION_AUDIT.md` распределено в одну из трёх групп:
- **Группа А** — обязательные изменения для **первого производственного `.bpkg`** (`production_lite` + `minimal`).
- **Группа Б** — необходимые изменения для **полноценного пакета** (`production_full` + `full`).
- **Группа В** — **отложенные улучшения** (не блокируют первую рабочую интеграцию BRN → ABB).

### Группа А — Обязательные для первого производственного `.bpkg`

| ID | 1. Что сейчас реализовано | 2. Что нужно изменить | 3. Затрагиваемые файлы BRN | 4. Переиспользование имеющихся данных | 5. Как проверить результат |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **D-01** | `bpkgBuilder.ts:141–160` режет `text_excerpt` и `raw_text` до `320` символов (`slice(0, 320)`). Полный текст в `.bpkg` попадает только в `search.db`, но не в JSON. | Оставить `nodes.json` в формате M0.2 (`≤ 320` для совместимости) и добавить экспорт **полного** текста (`never_truncate`) в `content/book-source.json` с полями `reading_order`, `kind`, `role_tag`, `parent_node_id`, `heading_level`, `language`, `normalized_text`, `anchors[]`, `status`. | Новый: `src/lib/bpkg/productionExporter.ts` (чистый маппер); правка: `src/lib/bpkg/bpkgBuilder.ts`, `src/types/dualRepresentation.ts`. | **Да, 100%:** `readerDoc.blocks[]` уже содержит полный `text` / `raw_text`, `normalized_text`, `dehyphenation_edits`, `role_tag`, `reading_order`, `source_block_ids`, `classification_reason`. | Юнит-тест на блоке длиной `> 1000` символов (и на `intro_mechanics_test_book.pdf`): длина текста в `content/book-source.json` посимвольно равна `readerDoc.blocks[i].text`, а `nodes.json` по-прежнему проходит M0.2. |
| **D-02** | `bpkgBuilder.ts:226–233` формирует только 6 M0.2 JSON (`manifest`, `classification`, `toc`, `nodes`, `relations`, `package-integrity`) + `search.db` + `source.pdf` + `assets/`. Отсутствуют `package-meta.json`, `passport/metadata.json`, `provenance/sources.json`, `navigation/page-map.json`, `reports/readiness-report.json`. | Добавить генерацию этих 5 минимальных производственных JSON и зарегистрировать все новые пути в `package-integrity.json` (без self-hash). Запретить выпуск `package_kind: "production"` без `source.pdf` (`A1`). | Новый: `src/lib/bpkg/productionExporter.ts`, `src/lib/bpkg/productionTypes.ts`; правка: `src/lib/bpkg/bpkgBuilder.ts`, `src/lib/bpkg/bpkgReader.ts`, `server.ts:1291–1297`. | **Да, частично:** `manifest`, `extraction.metadata`, `extraction.source_sha256`, `readerDoc.pages`, `ProgressiveReconstructionReport` (база для 7 групп метрик `A6`). Не хватает только обёртки сериализации. | Round-trip тест `bpkgBuilder` → `bpkgReader`: все 5 файлов присутствуют, валидный JSON, каждый зарегистрирован в `package-integrity.json` с верным SHA-256 и `size_bytes`; попытка собрать `production` без `source.pdf` завершается ошибкой. |
| **D-03** | `structureClassifier.ts:50,59,77,138` и `pdfExtractionEngine.ts:610` ставят `verification_status: 'verified'` эвристикой; `reconstructionReport.ts:95` автоматически добавляет `'checked'` только по успешной геометрии якорей (`anchors.length > 0 && failed === 0 && notChecked === 0 && !ocrCandidate`). | В `reconstructionReport.ts` переименовать геометрическое состояние `'checked'` → `'anchors_passed'` (или `'auto_checked'`), полностью исключив слово `'checked'` из автоматических выводов. В `content/book-source.json` ввести строгий `StatusEnvelope` (`processing_state`, `auto_check`, `human_verification` по умолчанию `"not_reviewed"`). В `structureClassifier.ts` убрать ложную семантику «проверено» (см. совместимость с M0.2 в **Q3**, §7). | Правка: `src/lib/reconstruction/reconstructionReport.ts:4,95,148`, `src/lib/bpkg/productionExporter.ts`; при подтверждении **Q3** — `src/lib/extraction/structureClassifier.ts` и `src/lib/extraction/pdfExtractionEngine.ts:610`. | **Да:** `anchor_check` (`passed`/`failed`/`not_checked`), `has_encoding_warning`, `coverage.classification` и `classification_reason` уже вычисляются раздельно. | Тест: при автоматическом прогоне `intro_mechanics_test_book.pdf` **0** узлов получают `human_verification.status === "confirmed"` и **0** страниц — человеческий `CHECKED`; `auto_check.geometry` отражает реальный результат проверки якорей. |
| **D-04** | `anchorService.ts:14` (`computeQuoteHash`) и `bpkgBuilder.ts:114` обрезают SHA-256 до `32` hex символов (`.slice(0, 32)`). | Добавить функцию `computeFullQuoteHash(text): string` (полный **64 hex** SHA-256 UTF-8) и использовать её во всех текстовых якорях `content/book-source.json` (проверить правило нормализации — см. **Q1**). Существующий `computeQuoteHash` (32 hex) оставить для обратной совместимости legacy `nodes.json` M0.2. | Правка: `src/lib/extraction/anchorService.ts:13–15` (добавить `computeFullQuoteHash`, не ломая старую функцию); использование в `src/lib/bpkg/productionExporter.ts`. | **Да:** исходный `rawText` блока доступен в `readerDoc.blocks[]` целиком; `node:crypto` уже импортирован. | Юнит-тест: каждый `text_anchor.quote_hash` в `content/book-source.json` соответствует `/^[a-f0-9]{64}$/` и совпадает с `sha256(target_text)`, при этом старые тесты `anchorService` / M0.2 проходят без изменений. |
| **D-05** | В черновике дорожной карты §7.1 фигурировало значение `"checked"`, тогда как в проекте ABB (`18_ §6.1`, `19_ §4`) — `"confirmed"`. В текущем коде поля `human_verification` вообще нет. | Зафиксировать единый enum в `productionTypes.ts`: `human_verification.status`: `"not_reviewed" \| "confirmed" \| "reconstructed" \| "uncertain" \| "confirmed_lost" \| "rejected"` (с отдельными `reviewer`, `reviewed_at`, `basis_source_id`, `note`). `confirmed` соответствует `CHECKED`, `confirmed_lost` — `LOST` (`A3`). | Новый: `src/lib/bpkg/productionTypes.ts`, `src/lib/bpkg/productionExporter.ts`, `src/lib/bpkg/productionValidator.ts` (проверка контракта). | **Да:** при автоматической сборке все узлы честно инициализируются `"not_reviewed"`. Поля `reconstructed`/`confirmed_lost` готовы для будущего ручного UI без смены схемы. | Негативный тест валидатора: узел с `human_verification.status: "confirmed"` без заполненного `reviewer`/`reviewed_at` или с `processing_state !== "processed"` отклоняется как ошибка контракта. Значение `"checked"` в этом поле отклоняется. |
| **D-06** | `schemas/bookpackage/relations.schema.json` — корневой массив `[...]` с `additionalProperties: false`; `bpkgBuilder.ts:220` пишет `[]`. ABB `relations-ext.schema.json` ожидает объект-обёртку. | **Не менять `relations.json` и его схему M0.2.** Оставить корневым массивом `[]`. Явно документировать это в `package-meta.json` (`format_version` / `capabilities[]`, без флага `extended_relations`). | Правка: только валидация/описание в `src/lib/bpkg/productionExporter.ts` и тест контракта. `schemas/bookpackage/relations.schema.json` и `bpkgBuilder.ts:220` не меняются. | **Да:** `relations: []` уже соответствует M0.2 и не содержит выдуманных связей. | Тест: `Array.isArray(relations) === true`, валидатор M0.2 возвращает `valid: true` и `strictPassed: true`. |
| **D-07** | Якоря M0.2 (`src/types/extraction.ts:28–47`) используют `anchor_type`, `bbox`, `printed_label`, `block_id`. В `book-source.json` ABB ожидаются `kind`, `coordinate_space`, `segment_index`, `printed_page_label`. | Не переписывать якоря в `nodes.json` M0.2. В `productionExporter.ts` реализовать чистый адаптер `toProductionAnchors(block)`, формирующий якоря `content/book-source.json` с `coordinate_space: "display_normalized_top_left"`, `segment_index: 0`, `printed_page_label` (nullable), `quote_hash` (64 hex) и едиными полями диапазона. | Новый: `src/lib/bpkg/productionExporter.ts`. `src/types/extraction.ts` и `nodes.json` остаются нетронутыми. | **Да:** `block.anchor.normalized_bbox`, `block.page_index`, `block.printed_page_label` и `block.source_block_ids` уже есть в `ReaderBlock`. | Юнит-тест адаптера: координаты `bbox` лежат строго в `[0, 1]`, `x1 > x0`, `y1 > y0`; присутствуют `kind`, `coordinate_space`, `segment_index`, `page_index`, `printed_page_label`; M0.2-якоря в `nodes.json` не изменились. |
| **D-12** | `pdfExtractionEngine.ts:647–688` использует `page.getViewport({ scale: 1 })` (display space с учётом `/Rotate` и `CropBox`), но не сохраняет исходные `media_box` и `crop_box` в `ExtractedPage`; `rotation` и `coverage` не выгружаются в `.bpkg`. | Сохранять `media_box` (`page.view` / `MediaBox`) и `crop_box` (`CropBox`, с fallback на `media_box` если не задан в PDF) в `ExtractedPage` и прокинуть в `ReaderPageSummary`. Экспортировать `navigation/page-map.json` для **всех** страниц `0..N-1` с `width_pt`, `height_pt`, `rotation_deg`, `media_box`, `crop_box`, `printed_page_label`, `coverage_class`, `recommended_action`, `node_ids[]`. | Правка: `src/types/extraction.ts:115–126`, `src/lib/extraction/pdfExtractionEngine.ts:646–689`, `src/types/dualRepresentation.ts:134–150`, `src/lib/reader/readerBuilder.ts`; экспорт в `src/lib/bpkg/productionExporter.ts`. | **Да, частично:** `page_width`, `page_height`, `rotation`, `printed_page_label`, `coverage` уже есть в `ReaderPageSummary`. Нужны только `media_box` и `crop_box` из `pdfjs-dist` (`page._pageInfo?.view` / `page.view`). | Автотесты геометрии по кейсам `T1..T9` (обычная страница, `/Rotate` 90/180/270, `CropBox != MediaBox`, отрицательные координаты, клиппинг): `page-map.json` содержит ровно `page_count` записей, сумма `bbox` в `[0..1]`, кроп `cropService.ts` не даёт двойного поворота. |
| **D-14** | `bpkgBuilder.ts:222–223` всегда строит `search.db` (FTS5 `v1.1.0`), а `bpkgReader.ts:226–233` выдаёт warning `MISSING_SEARCH_DB` при его отсутствии. | Не переписывать `searchIndexBuilder.ts`. Добавить опцию `includeSearchDb?: boolean` (по умолчанию `true` для совместимости с UI BRN, но `false` допускается без ошибок). В `bpkgReader.ts` не считать отсутствие `search.db` ошибкой и в `productionValidator.ts` проверять его наличие только если оно заявлено в `package-meta.json` (`capabilities[]`). | Правка: `src/lib/bpkg/bpkgBuilder.ts:168–174,222–233`, `src/lib/bpkg/bpkgReader.ts:210–233`. `src/lib/bpkg/searchIndexBuilder.ts` не меняем. | **Да:** генератор и валидатор `search.db` уже готовы. | Тест обоих режимов сборки (`includeSearchDb: true` и `false`): в обоих случаях пакет `production_lite` валиден, `package-integrity.json` сходится, `capabilities` честно отражает наличие `search.db`. |
| **D-15** | `bpkgBuilder.ts:173` поддерживает только M0.2-профили `'compact' \| 'full' \| 'extended'`; в `server.ts:1296` жёстко зашит `'full'`. Нет разделения `package_kind`, `package_variant` (`production_lite`/`production_full`), `completeness_tier` (`minimal`/`full`) и `production_readiness` (`ready`/`working`). | Расширить `BuildBookPackageOptions` опциями `packageKind`, `packageVariant` (`'production_lite' \| 'production_full'`), `completenessTier` (`'minimal' \| 'full'`), `allowWorking` (default `false`). Сохранить поле `manifest.package_profile: 'full' \| 'extended'` для M0.2-совместимости. В `bpkgReader.ts` / `productionValidator.ts` по умолчанию отклонять `working` без явного флага. | Правка: `src/lib/bpkg/bpkgBuilder.ts:168–190`, `src/types/dualRepresentation.ts:254–276`, `src/lib/bpkg/bpkgReader.ts`, `server.ts:1269–1308`; новый: `src/lib/bpkg/productionValidator.ts`. | **Да:** существующая проверка `source_pdf_sha256` и обязательности `source.pdf` для `full`/`extended` уже работает. | Тесты: 1) `production_lite`/`minimal` + `source.pdf` — OK; 2) `production` без `source.pdf` — ошибка; 3) `working` без `allowWorking: true` — отклонён при проверке производственной приёмки; 4) legacy M0.2 `compact` явно помечается не производственным. |
| **D-18** | `src/lib/extraction/bookPackageMapper.ts:35` подставляет fallback `'ru'` при неопределённом языке, тогда как `bpkgBuilder.ts:199` и `languageDetector.ts:39` честно ставят `'und'`. | Заменить `'ru'` на `'und'` в `bookPackageMapper.ts:35`. | Правка: `src/lib/extraction/bookPackageMapper.ts:35` (1 строка). | **Да:** `summary.detected_languages` уже содержит `'und'` или найденные коды языков. | Юнит-тест: для PDF без букв (или с `detected_languages: ['und']`) `buildBookPackagePreview` возвращает `manifest.language === 'und'` и `manifest.languages: ['und']`. |

### Группа Б — Необходимые для полноценного пакета (`production_full` / `full`)

| ID | 1. Что сейчас реализовано | 2. Что нужно изменить | 3. Затрагиваемые файлы BRN | 4. Переиспользование имеющихся данных | 5. Как проверить результат |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **D-08** | `readerBuilder.ts:321–383` группирует `table_row` в `ReaderTableBlock` с `headers` и **полным массивом `rows`**, но `bpkgBuilder.ts:149–152` выбрасывает `rows`, оставляя только `headers` и `row_count`. Кропы таблиц в `.bpkg` не кладутся. | Экспортировать `structures/tables.json` со всеми `headers[][]` и `rows[][]` (`cells[]`), `raw_text`, `source_block_ids[]`, `parse_state` (`"partial"` / `"crop_only"` — без выдуманных объединений ячеек) и **обязательным PNG-кропом** таблицы в `assets/tables/<table_id>.png` через существующий `cropService.ts`. Связать `node_id` ↔ `table_id` в `content/book-source.json`. | Новый: `src/lib/bpkg/structuresExporter.ts` (или секция в `productionExporter.ts`); правка: `src/lib/bpkg/bpkgBuilder.ts`, `server.ts` (передать путь к PNG-превью страниц для кропов). | **Да:** `ReaderTableBlock.headers`, `rows`, `raw_text`, `anchor.normalized_bbox`, готовые PNG страниц в `EXTRACTIONS_DIR/<bookId>/pages/` и `cropPngByNormalizedBBox` (`src/lib/reader/cropService.ts`). | Тест на книге с таблицами: `structures/tables.json` содержит все строки из `readerDoc` (количество строк совпадает с `row_count`), для каждой таблицы в архиве есть валидный PNG-кроп в `assets/tables/`, SHA-256 кропа сходится с `package-integrity.json`. |
| **D-09** | `readerBuilder.ts:92–116,409–436` хранит `raw_text` формулы и `latex_hint` (≤ 140 символов, ~18 Unicode-замен). `bpkgBuilder.ts:144–148` режет `raw_text` до `320` символов. Печатный номер формулы (`equation_number`), дедупликация упоминаний и PNG-кропы отсутствуют. | Экспортировать `structures/formulas.json`: отделять `formula_id` от печатного `equation_number` (регулярное выражение вида `(1.2)`, nullable — если номера нет, не выдумывать), хранить **полный** `raw_text`, `latex_heuristic` (явно помеченный как эвристика, без лимита 140 симв.), `mention_node_ids[]` (без дублирования формул при повторных ссылках), `crop_asset_path` (`assets/formulas/<formula_id>.png`) через `cropService.ts`. Математическую эквивалентность не строить. | Новый: `src/lib/bpkg/structuresExporter.ts`; правка: `src/lib/bpkg/bpkgBuilder.ts`. При необходимости — лёгкий хелпер выделения `(N.M)` в `src/lib/reader/readerBuilder.ts` или прямо в экспортёре. | **Да:** `ReaderFormulaBlock.raw_text`, `latex_hint`, `anchor.normalized_bbox`, `source_block_ids`, PNG страниц + `cropPngByNormalizedBBox` (`src/lib/reader/cropService.ts`). | Тест на `intro_mechanics_test_book.pdf`: в `structures/formulas.json` нет обрезки `raw_text`, у формул с печатным номером заполнено `equation_number` отдельно от `formula_id`, PNG-кроп каждой формулы открывается и соответствует области формулы на странице (в т.ч. при переходе от формулы к оригиналу в ABB). |
| **D-10** | `pdfExtractionEngine.ts:436,588` генерирует порядковые ID `p${pageIndex}_b${idx}` и `p${pageIndex}_img${imageIdx}`, а `readerBuilder.ts:336` берёт ID таблицы из `group[0].block_id`. При переизвлечении или OCR ID смещаются. `id-aliases.json` отсутствует. | На этапе производственного экспорта генерировать **устойчивые ID** с префиксом типа и контентно-геометрическим отпечатком (например, `blk_<hash>`, `tbl_<hash>`, `eq_<hash>`, `fig_<hash>`, с детерминированным разрешением коллизий), не ломая внутренние ID извлечения для UI. При `package_revision > 1` сохранять `navigation/id-aliases.json` (пересопоставление по `quote_hash` + `page_index` + `bbox IoU`). | Новый: `src/lib/bpkg/stableIds.ts`; правка: `src/lib/bpkg/productionExporter.ts` (использует стабильные ID во всех файлах `book-source`, `page-map`, `tables`, `formulas`, `catalog`). | **Да:** `source_block_ids`, `quote_hash` (64 hex), `page_index`, `normalized_bbox` уже доступны; `old → new` маппинг хранится явно. | Тест регрессии: при искусственной вставке/удалении лишнего блока в начале страницы ID остальных неизменённых блоков и формул сохраняются; при `rev=1 → rev=2` с изменённой разбивкой создаётся валидный `navigation/id-aliases.json` без висячих ссылок. |
| **D-11** | `bpkgBuilder.ts:20–68` кладёт в `classification.json` только `'educational'` или `'reference'` в одном плоском массиве. Во всём коде **0 упоминаний ББК/УДК/DDC/LCC**. В `manifest.json` нет `publisher`/`isbn`/`edition`/`year`. | `classification.json` оставить нетронутым для M0.2. В `passport/metadata.json` разнести **библиографию** (с `null`-политикой для неизвестных полей — ничего не выдумывать), **3 независимых уровня классификации** (`publication_types[]`, `subject_domains[]`, `bibliographic_classifications[]` с `system` + `raw_value`, пустой массив `[]` если ББК/УДК не найдены/не введены) и **дисклеймер цифровой реконструкции**. Отсутствие ББК/УДК/ISBN не блокирует сборку. | Новый: `src/lib/bpkg/productionExporter.ts` (генерация `passport/metadata.json`); опц. правка `server.ts` для приёма ручных полей паспорта, если пользователь их укажет (без автовыдумывания). | **Да, частично:** `extraction.metadata` (`title`, `author`, `subject`, `keywords`, `creation_date`), `readerDoc.authors`, `extraction.source_sha256`, `readerDoc.detected_languages`. ББК/УДК задаются только если реально присутствуют или введены пользователем. | Юнит-тест: книга без ББК/УДК/ISBN успешно собирается с `bibliographic_classifications: []`, `isbn: null`, `publisher: null`; `publication_types` и `subject_domains` лежат в разных полях; дисклеймер реконструкции присутствует. |
| **D-13** | `bpkgBuilder.ts:241` копирует только файлы по строгой маске `^page_\d{3,5}_img_\d+\.png$`. Нет `assets/catalog.json`, нет кропов таблиц/формул и нет `cover.*`. | Расширить упаковку ассетов в `bpkgBuilder.ts` (с безопасной проверкой путей) на подкаталоги `assets/images/`, `assets/tables/`, `assets/formulas/` и опциональный `assets/cover.png`. Генерировать `assets/catalog.json` для **всех** файлов в `assets/` (`asset_id`, `path`, `role`, `mime_type`, `width`, `height`, `sha256`, `size_bytes`, `node_id`, `page_index`, `bbox`). Также включить `provenance/source-mapping.json` и, для `production_full` по `A7`, физически копировать реально использованные доп. PDF в `provenance/sources/`. | Новый: `src/lib/bpkg/structuresExporter.ts`; правка: `src/lib/bpkg/bpkgBuilder.ts:235–250`, `src/lib/bpkg/bpkgReader.ts` (проверка ссылок каталога). | **Да:** `ExtractedImage` уже хранит `width`, `height`, `sha256`, `caption_hint`, `normalized_bbox` и путь PNG; `cropService.ts` отдаёт `cropRect` и `sourceSize`. | Тест: каждый файл внутри `assets/` описан в `assets/catalog.json`, каждый `path` в `catalog.json` существует в ZIP и зарегистрирован в `package-integrity.json`, `sha256` и размеры совпадают; обложка опциональна (не ломает сборку при отсутствии). |

### Группа В — Отложенные улучшения (не блокируют первую рабочую версию BRN → ABB)

| ID / Тема | 1. Что сейчас реализовано | 2. Что отложено и почему | 3. Где потребуется правка (в будущем) | 4. Переиспользование данных | 5. Критерий проверки (в будущем) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **D-16** Потоковый ZIP и большие книги | `safeZip.ts:25–30` держит весь ZIP в `Buffer` с лимитами `512` записей, `64 МБ`/файл, `128 МБ` всего, 16-битные счётчики (не ZIP64). `server.ts` использует `multer.memoryStorage()`. | **Шаг 1 (минимальный, можно сделать сразу при необходимости):** параметризовать `DEFAULT_ZIP_LIMITS` для `production_full` (большое число кропов таблиц/формул легко превысит `512` записей!) и выдавать понятную ошибку превышения. **Отложено:** настоящий потоковый ZIP/ZIP64 и дисковый `multer` — только после замеров на реальных сканах 300–800 стр. | `src/lib/bpkg/safeZip.ts`, `server.ts` (upload storage), `src/lib/bpkg/bpkgBuilder.ts`. | Текущая логика проверки путей (`assertSafeZipEntryPath`), CRC-32 и `STORE`-метода для PDF/PNG переносится напрямую. | Стресс-тест на книге > 500 записей и > 128 МБ несжатых данных без OOM. |
| **D-17** Незакрытые дефекты черновика ABB (`18_`) | В `18_SPECIFICATION_CONSISTENCY_REVIEW.md` ABB отмечены: отсутствие `x_*` на вложенных объектах, конфликт `additionalProperties: false` с `MINOR`-версиями, неоднозначность `structure_ref.available`, расхождение `relations-ext`. | **Не копировать черновые схемы ABB вслепую.** Дождаться обновления спецификации ABB (`draft-2`) после согласования `D-04`, `D-05`, `D-06`, `OD-03`, `OD-06`, `SD-01`. | Только внешний контракт / `src/lib/bpkg/productionValidator.ts` при синхронизации схем. | — | Согласованная версия JSON Schema обеих сторон без ложных падений на `MINOR`-обновлениях. |
| **OCR-адаптер (`A8`)** | Есть `textCoverageRouter.ts` и интерфейс `PageTextProvider` (`pageTextProvider.ts`), но `ocrFallbackImplemented: false`. | Реальная интеграция `OCRmyPDF + Tesseract` как сменного адаптера (для сканов и битых текстовых слоёв). Пока не готова — такие страницы честно получают `coverage_class: "scanned_page"` / `"corrupted_text_layer"` и `processing_state` ≠ `LOST` (`A3`). | Новый адаптер в `src/lib/extraction/ocr/` (реализует `PageTextProvider`). | `textCoverageRouter.ts` уже маркирует страницы-кандидаты на OCR. | Тест на реальном сканированном PDF + проверка `id-aliases.json` после OCR. |
| **Сложные таблицы и формулы** | `splitTableCells` делит по `\|`, `\t` или `≥ 2` пробелам; `buildSafeLatexHint` меняет ~18 Unicode-символов. | Парсер `rowspan`/`colspan`, многостраничных таблиц, дробей/матриц/интегралов и ручной редактор. В первой версии защита от искажений — **обязательные PNG-кропы** из оригинала. | `src/lib/reader/readerBuilder.ts`, UI редактора. | Существующие `raw_text` и кропы служат эталоном. | Сравнительный тест на наборе сложных научных PDF. |
| **Векторные схемы, переводы, `relations-ext`, `.brn-workspace.zip`, `backend/`** | `ImageExtractor` ловит только растровые XObject; `languageDetector.ts` даёт языковой хинт; `backend/` — резерв (`A9`). | Извлечение векторной графики, переводы книг, расширенный семантический граф `relations-ext`, полноценный сейв `.brn-workspace.zip`, активация Python/FastAPI (`backend/`). | Отдельные будущие этапы. | `blocks[].language` уже сохраняется в `book-source.json` как задел под будущие переводы. | Отдельные критерии при запуске соответствующих этапов. |

---

## 4. Затрагиваемые файлы и модули (сводка)

### Существующие файлы (минимальные точечные правки)
- `src/lib/extraction/bookPackageMapper.ts` — фикс `'ru'` → `'und'` (`D-18`, 1 строка).
- `src/lib/reconstruction/reconstructionReport.ts` — отказ от автостатуса `'checked'` (`D-03`).
- `src/lib/extraction/anchorService.ts` — добавить `computeFullQuoteHash` (64 hex), не меняя legacy `computeQuoteHash` (`D-04`).
- `src/types/extraction.ts` + `src/lib/extraction/pdfExtractionEngine.ts` — сохранять `media_box` и `crop_box` в `ExtractedPage` (`D-12`).
- `src/types/dualRepresentation.ts` + `src/lib/reader/readerBuilder.ts` — проброс `media_box`/`crop_box` в `ReaderPageSummary` (`D-12`), расширение `BpkgBuildSummary` (`D-15`).
- `src/lib/bpkg/bpkgBuilder.ts` — подключение производственного слоя, опций `packageVariant`/`completenessTier`/`includeSearchDb`/`allowWorking`, расширение копирования `assets/*` и запрет `production` без `source.pdf` (`D-01`, `D-02`, `D-08`, `D-09`, `D-13`, `D-14`, `D-15`).
- `src/lib/bpkg/bpkgReader.ts` — сделать отсутствие `search.db` допустимым (`D-14`), проверять новые файлы и политику `working` (`D-02`, `D-15`).
- `src/lib/bpkg/safeZip.ts` — только параметризация лимитов при переходе к `production_full` (потоковый ZIP отложен, `D-16`).
- `server.ts` — передача новых параметров сборки и пути к PNG-превью страниц для генерации кропов (`D-08`, `D-09`, `D-15`).
- **По согласованию вопроса Q3 (§7):** `src/lib/extraction/structureClassifier.ts` и `src/lib/extraction/pdfExtractionEngine.ts:610` (проверить влияние на M0.2-тесты).

### Новые небольшие модули
- `src/lib/bpkg/productionTypes.ts` — TypeScript-типы `package-meta`, `StatusEnvelope` (`confirmed`), `book-source`, `page-map`, `passport`, `sources`, `readiness-report`, `tables`, `formulas`, `assets/catalog`, `id-aliases`.
- `src/lib/bpkg/productionExporter.ts` — чистая сборка минимального производственного слоя (`production_lite` + `minimal`: `D-01`, `D-02`, `D-03`, `D-04`, `D-05`, `D-07`, `D-11`, `D-12`).
- `src/lib/bpkg/structuresExporter.ts` — сборка слоя объектов `full` (`tables.json`, `formulas.json`, PNG-кропы через `cropService.ts`, `assets/catalog.json`, `source-mapping.json`: `D-08`, `D-09`, `D-13`).
- `src/lib/bpkg/stableIds.ts` — детерминированная генерация устойчивых ID и `id-aliases.json` (`D-10`).
- `src/lib/bpkg/productionValidator.ts` — строгая проверка производственного контракта, `StatusEnvelope`, `64-hex quote_hash`, обязательного `source.pdf`, запрета `working` по умолчанию и перекрёстных ссылок.

### Файлы, которые НЕ изменяются
- `schemas/bookpackage/*.schema.json` (все 6 замороженных схем M0.2 v1.0.0 — включая `relations.schema.json`).
- `src/lib/bpkg/searchIndexBuilder.ts` (работающий FTS5-генератор).
- `src/lib/reader/cropService.ts` (уже готовый модуль кропов с защитой от двойного поворота).
- `src/lib/extraction/textCoverageRouter.ts`, `src/lib/extraction/languageDetector.ts`.
- `backend/`, `android-runtime/`, `apk-builder/` (резерв и заглушки).
- Репозиторий ABB.

---

## 5. Предлагаемая последовательность работ (соотнесение с пунктами 1–9)

Вместо выполнения всех 9 пунктов одним крупным изменением предлагаются **4 последовательных этапа** с проверкой на каждом рубеже:

### Этап 0 — Фиксация решений и точечные исправления достоверности/JSON *(пп. 2, 3)*
- Окончательно подтвердить предварительные решения (`D-04`, `D-05`, `D-06`, `OD-03`, `OD-06`, `SD-01`) и открытые вопросы §7.
- Исправить `'ru'` → `'und'` (`D-18`), убрать автовыставление `'checked'` в `reconstructionReport.ts` (`D-03`), добавить `computeFullQuoteHash` (`D-04`), создать `productionTypes.ts` с единым `StatusEnvelope` (`D-05`).
- Сохранить `relations.json` массивом M0.2 (`D-06`).

### Этап 1 — Первый рабочий производственный `.bpkg` (`production_lite` + `minimal`) *(пп. 1, 4, 6, 8)*
- Сохранять `media_box`/`crop_box` в `ExtractedPage` и `ReaderPageSummary` (`D-12`).
- Реализовать `productionExporter.ts`:
  - `content/book-source.json` — полный текст без обрезки `320` (`D-01`), производственные якоря с `64-hex quote_hash` (`D-07`), строгий `StatusEnvelope` (`D-03`, `D-05`);
  - `package-meta.json` с раздельными `package_variant` / `completeness_tier` / `production_readiness` (`D-15`);
  - `navigation/page-map.json` (`D-12`);
  - `passport/metadata.json` с `null`-политикой и 3 уровнями классификации без выдумывания ББК/УДК (`D-11`);
  - `provenance/sources.json` (основной `source.pdf` + метаданные доп. копий);
  - `reports/readiness-report.json` (7 независимых групп метрик без единого %, `A6`).
- Сделать `search.db` опциональным (`D-14`), жёстко проверять обязательность `source.pdf` (`A1`) и блокировать `working` по умолчанию (`OD-06`).
- Добавить `productionValidator.ts` и проверку целостности готового ZIP (включая `package-integrity.json` без self-hash и перекрёстные ссылки).

### Этап 2 — Полноценный производственный `.bpkg` (`production_full` + `full`) *(пп. 5, 7, 8)*
- Добавить `stableIds.ts` и `navigation/id-aliases.json` (`D-10`).
- Реализовать `structuresExporter.ts`:
  - `structures/tables.json` (все `rows[][]` + `parse_state` + PNG-кропы через `cropService.ts`, `D-08`);
  - `structures/formulas.json` (полный `raw_text`, `equation_number`, `mention_node_ids[]`, PNG-кропы через `cropService.ts`, `D-09`);
  - `assets/catalog.json` и упаковку `assets/images/`, `assets/tables/`, `assets/formulas/`, опц. `assets/cover.png` (`D-13`);
  - `provenance/source-mapping.json` и включение использованных доп. PDF в `provenance/sources/` (`A7`).
- При необходимости поднять лимиты `safeZip.ts` для числа кропов (с явной ошибкой превышения; потоковый ZIP остаётся в Этапе 4).

### Этап 3 — Сквозная тестовая сборка и совместная приёмка BRN → ABB *(п. 9)*
- Собрать 2–3 контрольных пакета (включая `intro_mechanics_test_book.pdf`, книгу с таблицами/формулами и книгу без ББК/УДК, а также проверку с нестандартными `/Rotate` и `CropBox`).
- Проверить приёмку пакета входным валидатором и сборщиком ABB.
- Пройти пользовательский сквозной сценарий: **BRN собрал `.bpkg` → ABB принял `.bpkg` → читатель открыл книгу → перешёл от формулы (и таблицы) к точному месту в оригинальном PDF.**

### Этап 4 — Отложенные улучшения (после рабочей приёмки)
- Потоковый ZIP / ZIP64 и дисковая загрузка PDF (`D-16`).
- Подключаемый OCR-адаптер `OCRmyPDF + Tesseract` (`A8`).
- Улучшение разбора сложных таблиц/формул, векторных схем и синхронизация с `draft-2` схем ABB (`D-17`).

---

## 6. Критерии приёмки

### Этап 0 и Этап 1 (`production_lite` + `minimal`)
1. Все существующие **53/53** тестов BRN продолжают проходить без регрессии.
2. Сгенерированный `.bpkg` проходит **оба** валидатора: M0.2 v1.0.0 (`bpkgReader.ts` / `bookPackageValidator.ts`) и новый `productionValidator.ts`.
3. `source.pdf` присутствует в архиве (метод `STORE`) и его SHA-256 совпадает с `manifest.source_pdf_sha256` и `provenance/sources.json`; попытка собрать `production` без `source.pdf` завершается ошибкой.
4. В `content/book-source.json` **ни один** текстовый блок, формула или таблица не обрезаны до `320` символов (сверка по длине и содержимому с `ReaderDocument`).
5. Каждый `text_anchor.quote_hash` в `content/book-source.json` — валидный **64-hex SHA-256**; `relations.json` остаётся массивом M0.2.
6. При автоматической обработке **0** элементов имеют `human_verification.status === "confirmed"`; геометрия проверяется только через `auto_check`.
7. `navigation/page-map.json` содержит все страницы `0..N-1`, `media_box`, `crop_box`, `rotation_deg`, `coverage_class`; пройдены тесты координат `T1..T9`.
8. Пакет собирается и принимается как при наличии, так и при отсутствии `search.db` (`OD-03`).
9. Пакет со статусом `production_readiness: "working"` по умолчанию отклоняется производственным валидатором (`OD-06`).
10. Книга без ББК/УДК/ISBN валидно собирается с `null` / `[]` в `passport/metadata.json` (ничего не выдумывается).
11. `package-integrity.json` описывает **каждый** файл архива (кроме себя) без self-hash и лишних незарегистрированных файлов.

### Этап 2 (`production_full` + `full`)
12. `structures/tables.json` содержит все строки `rows[][]` из `ReaderDocument` (без потери строк).
13. `structures/formulas.json` хранит полный `raw_text`, отделяет `equation_number` от `formula_id`, не дублирует формулу при повторных упоминаниях (`mention_node_ids[]`).
14. Каждая таблица и формула имеет валидный PNG-кроп в `assets/tables/` или `assets/formulas/`, зарегистрированный в `assets/catalog.json` и `package-integrity.json`.
15. Все ID в производственном слое стабильные (не зависят от сдвига порядкового номера блока); тест `rev=1 → rev=2` порождает валидный `navigation/id-aliases.json`.

### Этап 3 (главный интеграционный тест двух станков)
16. **BRN → ABB end-to-end:** `.bpkg`, собранный из `intro_mechanics_test_book.pdf` (и минимум одной дополнительной реальной книги), принят ABB без ручной правки JSON; читатель в ABB открывает книгу, строит локальный поиск (без требования обязательного `search.db`), открывает формулу и переходит точно к её области на странице оригинального `source.pdf`.

---

## 7. Вопросы, действительно требующие решения владельца перед стартом

| № | Вопрос | Варианты | Влияние |
| :-: | :--- | :--- | :--- |
| **Q1** | **Правило нормализации текста перед расчётом `64-hex quote_hash` (`D-04`)** | **(а) Рекомендация:** считать от точного `raw_text` (без удаления пробелов/переносов) + отдельно хранить при желании `normalized_text_hash`; **(б)** единая формула `norm(text)` (схлопывание пробелов + NFC), одинаково зафиксированная в BRN и ABB. | Критично для побайтового совпадения проверок между BRN и ABB. |
| **Q2** | **Подтвердить имена полей для разделения осей `SD-01`** | Подтвердить пару: `package_variant: "production_lite" \| "production_full"` и `completeness_tier: "minimal" \| "full" \| "extended"` (в первой версии реализуются только `production_lite+minimal` и `production_full+full`). | Убирает путаницу между составом упаковки и уровнем содержимого в `package-meta.json`. |
| **Q3** | **Поведение старого `verification_status: 'verified'` в `structureClassifier.ts` (`D-03`)** | **(а) Рекомендация (безопасно для M0.2):** оставить эвристический `verification_status` внутри M0.2-совместимого слоя и существующих тестов, но **никогда** не проецировать его в `human_verification.status: "confirmed"` (жёсткий барьер в `productionExporter.ts` + правка `'checked'` в `reconstructionReport.ts`); **(б)** дополнительно заменить `'verified'` → `'unverified'` в `structureClassifier.ts` и обновить существующие тесты. | Определяет, трогаем ли мы старый классификатор и его тесты на Этапе 0. |
| **Q4** | **Порог временного повышения лимитов `safeZip.ts` для `production_full` (`D-16`)** | Оставить текущие `512` записей / `128 МБ` до Этапа 4 или сразу параметризовать повышенный профиль для `production_full` (например, `4096` записей / `512 МБ` — с учётом кропов таблиц и формул)? | Если на книге > 400 формул/таблиц сработает лимит `512`, `production_full` упадёт ещё до потокового ZIP. |
| **Q5** | **Финальное утверждение 6 предварительных решений (§2) и разрешение на старт Этапа 0** | Подтвердить `D-04`, `D-05`, `D-06`, `OD-03`, `OD-06`, `SD-01` и явно разрешить переход от документации к программным изменениям Этапа 0. | Блокирующий шлюз перед первым коммитом в код BRN. |

---

**Итоговый статус:** план подготовлен на основе фактического кода BRN и проверенного аудита `BRN_ABB_INTEGRATION_AUDIT.md`. **Никакие изменения в коде, схемах M0.2, тестах, существующей документации или репозитории ABB не вносились.** Работа остановлена до отдельного разрешения владельца проекта.
