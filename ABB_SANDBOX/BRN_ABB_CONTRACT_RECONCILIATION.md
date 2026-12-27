# Согласование производственного контракта BRN ↔ ABB (`.bpkg` v1.0)

**Дата:** 2026-12-27  
**Статус документа:** `CONTRACT RECONCILIATION PROPOSAL` (для утверждения владельцем)  
**База сопоставления:**
- **BRN Stage 1 (`production_lite + minimal`):** `src/lib/bpkg/productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts`, `bpkgBuilder.ts`, `searchIndexBuilder.ts`, `src/lib/extraction/pdfExtractionEngine.ts`, замороженные схемы M0.2 (`schemas/bookpackage/*.schema.json`).
- **ABB (`4c4f97e7bec30d3b806a464e74c8ee30e93fef07`):** 13 схем `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/*.schema.json` (`Draft rev. 2`), спецификации `17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md`, `18_SPECIFICATION_CONSISTENCY_REVIEW.md`, `19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md`.
- **Результаты испытания в песочнице:** `ABB_SANDBOX/SANDBOX_COMPATIBILITY_REPORT.md`.

**Режим:** код, схемы и `.bpkg` пакеты на данном шаге **не изменялись**; Этап 2 BRN **не запускался**.

---

## Легенда статусов решений

- **`RECOMMENDED`** — технически однозначное решение, не противоречащее принципам проекта и не требующее политического выбора (предлагается принять по умолчанию).
- **`NEEDS_OWNER_DECISION`** — принципиальный или контрактный выбор между несколькими валидными вариантами (требует явного «да/нет/выбор» владельца перед правкой кода и схем).
- **`DEFERRED`** — относится к Этапу 2+ (`production_full` / `extended`) или к будущему рантайму ABB; в согласование `Stage 1 ↔ minimal` не блокирует, фиксируется только как совместимый задел.

---

## 1. Главный вывод согласования

Анализ кода BRN Stage 1 и схем ABB `draft rev. 2` показывает, что **между станками нет фундаментального конфликта по смыслу данных**:
- BRN Stage 1 уже соблюдает все ключевые содержательные инварианты: обязательный неизменённый `source.pdf` (`STORE`), `package-integrity.json` без self-hash, полный текст без обрезки 320 симв., полный 64-hex SHA-256 `quote_hash` по UTF-8 `raw_text`, строгий запрет автоматического `confirmed`, 7 групп метрик без единого взвешенного `%`, сохранение M0.2-совместимости (включая массив `relations.json`).
- Расхождения распадаются на три неравные группы:
  1. **Синтаксическое расхождение (≈75% ошибок Ajv):** BRN Stage 1 был реализован по ранним внутренним типам Этапа 0/1, а ABB позже в `draft rev. 2` переименовал часть ключей (`format_version` vs `schema_version`, `normalized_text` vs `effective_text`, `kind: "region"` vs `"region_anchor"`, `bibliography` vs `bibliographic`, `primary_original` vs `primary_pdf`) и включил строгий `additionalProperties: false`.
  2. **Места, где реализация BRN или решение владельца сильнее/точнее текущего черновика ABB:**
     - ортогональное разделение `package_variant` (`production_lite`/`production_full`) и `completeness_tier` (`minimal`/`full`/`extended`) — в ABB сведено в опциональный nullable `brn_variant_compat`;
     - политика 64-hex UTF-8 `quote_hash` от точного `raw_text` (`D-04 / Q1`) с явным `quote_hash_algorithm` и `source_block_id` — в ABB `textAnchor` эти поля вырезаны;
     - невозможность гарантировать непустой `media_box` при работе через `pdfjs-dist` (`media_box: null` при наличии `crop_box`) — схема ABB запрещает `null` для `media_box`, подталкивая к фиктивному копированию `crop_box` в `media_box`;
     - допустимость `publication_types: []` при отсутствии классификации (схема ABB требует `minItems: 1`, что вынуждает ставить заглушку `"unknown"`);
     - явный `basis_source_id` в `human_verification` и `quote_hash_policy` / `source_pdf_sha256` для быстрой проверки `Fail Closed`.
  3. **Места, где модель ABB `draft rev. 2` объективно полнее и лучше защищает потребителя:**
     - явный `reliability_status` (`RECOGNIZED | CHECKED | RECONSTRUCTED | UNCERTAIN | LOST`) в `StatusEnvelope` (в BRN сейчас автоматическая реконструкция и сомнительность не имеют отдельного верхнеуровневого поля);
     - явное разделение `effective_text` (для чтения) и `raw_text` (оригинальный слой до правок);
     - запрет хрупких порядковых `node_id` вида `p{page}_b{idx}` и устойчивый контракт `id-aliases.json` (`Stage 2`);
     - структурированные `consumer_warnings[]` (`code`, `severity`, `message`, `affected_count`) и `missing_capabilities[]` в `readiness-report.json`;
     - разделение понятий «готовность к приёму ABB» (`production` / `working`) и «состояние OCR/качества текста» (`ocr_required`, метрики и предупреждения).

---

## 2. Сводная таблица расхождений контракта (BRN Stage 1 vs ABB `draft rev. 2`)

| № | Область / Поле | Сейчас в BRN Stage 1 | Сейчас в ABB `draft rev. 2` | Характер расхождения | Статус решения | Куда вносить правку |
| :-: | :--- | :--- | :--- | :--- | :---: | :--- |
| **1** | **Версия контракта и файла** (`format_version` vs `schema_version`) | `format_version: "1.0.0"` во всех 6 новых файлах | `format_version` в `package-meta.json`; `schema_version` в остальных 5 файлах | Имена ключей | `RECOMMENDED` | BRN (оставить `format_version` в `package-meta`, перейти на `schema_version` в контент/мета-файлах) |
| **2** | **`package_variant` vs `completeness_tier`** | Обязательны оба: `package_variant` + `completeness_tier` (`productionTypes.ts:31-45`) | Обязателен `completeness_tier`; `brn_variant_compat: enum \| null` | Концепция (равные оси vs совместимость) | `NEEDS_OWNER_DECISION` | Схема ABB (`package-meta.schema.json`) и/или BRN |
| **3** | **`production_readiness`** | `"ready" \| "working" \| "ocr_required" \| "incomplete"` | `"production" \| "working"` | Смешение «приёмка ABB» и «качество/OCR» | `NEEDS_OWNER_DECISION` | Оба станка: разделить статус допуска в ABB и статус полноты/OCR |
| **4** | **`capabilities[]` и `paths{}`** | `["source_pdf", "full_text", "page_map", "passport", "provenance", "readiness_report", "search_db?"]`; `paths` нет | Обязательны `["source_pdf", "full_text", "toc", "page_map"]`; `"search_fts5"` вместо `"search_db"`; запрещены `"passport"`, `"provenance"`, `"readiness_report"`; опц. `paths` | Состав enum и обязательный `"toc"` | `RECOMMENDED` | BRN (добавить `"toc"`, использовать `"search_fts5"`) + ABB (уточнить enum) |
| **5** | **Служебные поля `package-meta.json`** (`source_pdf_sha256`, `relations_format`, `quote_hash_policy` и др.) | В корне `package-meta.json` (`productionTypes.ts:242-253`) | Запрещены (`additionalProperties: false`) | Строгость схемы ABB vs самопроверка мета-паспорта | `RECOMMENDED` | Схема ABB (разрешить ключевые `integrity`/`policy` поля или вынести в `x_brn_*`) |
| **6** | **Текст блока (`book-source.json`)**: `raw_text`, `normalized_text`, `effective_text` | `raw_text` обяз., `normalized_text` nullable, `normalized_text_sha256` | `effective_text` обяз. nullable, `raw_text` опц. (обяз. при правке), `dehyphenation_edits` | Разные имена и первичность слоя | `RECOMMENDED` | Оба: `effective_text` (основной) + `raw_text` (обяз. или когда есть/отличается); `normalized_text_sha256` перенести в `x_brn_*` или согласовать |
| **7** | **Облегчённые поля блока в `minimal`** (`table_summary`, `formula_summary`, `figure_summary`, `page_index`, `source_block_ids`) | Вложены прямо в `BookSourceBlock` (`productionExporter.ts:251-285`) | Запрещены (`additionalProperties: false`); заменены на `structure_ref` и `asset_refs` | Потеря summary в `minimal` при жёстком запрете vs дублирование в `full` | `NEEDS_OWNER_DECISION` | Либо через `structure_ref` + `asset_refs` + `x_brn_summary`, либо разрешить опц. summary в `MIN` |
| **8** | **`role_tag` в `book-source.json`** | `'running_header' \| 'page_number' \| null` (`237` блоков `null`) | Обязательный non-null enum (`"body"`, `"running_header"`, `"object"`, ...) | Семантика `body` vs `null` | `RECOMMENDED` | BRN: явно проставлять `"body"` / `"object"` / `"front_matter"` вместо `null` |
| **9** | **`StatusEnvelope`** | `{ processing_state (lower), auto_check {geometry,...}, human_verification {..., reviewer, basis_source_id} }` | `{ reliability_status, processing_state (UPPER), auto_check {status, checks, checked_at}, human_verification {..., reviewer_role} }` | Отсутствие `reliability_status` в BRN vs потеря `basis_source_id` / `geometry` в ABB | `RECOMMENDED` | Оба: принять 4-частную модель ABB + сохранить `basis_source_id` и `geometry`/`encoding_warning` |
| **10** | **`anchors[]` (имена `kind` и поля `text_anchor`)** | `kind: "page" \| "region" \| "text"`; `text` хранит `quote_hash` exact UTF-8, `quote_hash_algorithm`, `source_block_id`, `segment_index`, `printed_page_label` | `kind: "page_anchor" \| "region_anchor" \| "text_anchor"`; у `page_anchor` и `text_anchor` жёстко урезаны поля (`additionalProperties: false`) | Расхождение `D-04 / Q1` (BRN) и урезанной схемы ABB | `NEEDS_OWNER_DECISION` | BRN (`*_anchor` как в M0.2!) + ABB (вернуть `quote_hash_algorithm` и опц. `source_block_id`/`segment_index` в `textAnchor`) |
| **11** | **`node_id` и устойчивые идентификаторы** | Последовательные `p{page}_b{idx}` на всех `283` блоках | Политикой запрещены `p12_b3`, требуются устойчивые `blk_*`, `sec_*`, `tbl_*`, `frm_*`, `fig_*` + `id-aliases.json` (`Stage 2`) | Хрупкость ID при повторной обработке | `RECOMMENDED` | BRN (детерминированные content/position ID уже в Stage 1; алиасы — `DEFERRED` до Stage 2) |
| **12** | **`navigation/page-map.json`: `media_box`, `crop_box`, `coverage_class`** | `media_box: null`, `crop_box: [...]`; `coverage_class` (`digital_text`, `scanned_page`, ...); лишние `recommended_action`, `has_text_layer`, `has_encoding_warning` | `media_box` строго `[4 числа]` (`null` запрещён!); `coverage_class` (`text_layer`, `ocr_layer`, `hybrid`, `image_only`, `blank`, `unprocessed`) | Ограничение `pdfjs-dist` (`media_box`) + несовпадение enum `coverage_class` | `RECOMMENDED` | ABB: разрешить `media_box: pdfBox \| null` при непустом `crop_box`; BRN: перейти на enum `coverage_class` ABB |
| **13** | **`passport/metadata.json`** | `bibliography` (`language`), `classification: { publication_types: [], ... }`, `reconstruction_disclaimer` | `missing_fields_policy`, `bibliographic` (`original_language`), корневые `publication_types` (`minItems: 1`, объекты), `subject_domains` (объекты), `reconstruction_passport` | Структура и конфликт `minItems: 1` с правилом «не выдумывать» | `RECOMMENDED` | BRN → структура ABB; ABB → разрешить `publication_types: []` (или явный default `unverified`) |
| **14** | **`provenance/sources.json`** | Нет `primary_source_id`; `role: "primary_original"`; `file_name`, `archive_path`, `included_in_archive` | Есть `primary_source_id`; `role: "primary_pdf"`; `file_path`, `embedded`, `description` | Имена ключей и ролей | `RECOMMENDED` | BRN → принять структуру `sources.schema.json` ABB |
| **15** | **`reports/readiness-report.json`** | `metrics.{...}`, `warnings: string[]`, `errors: string[]`; имена 2 групп отличаются (`text_coverage` vs `text_completeness` и т.д.) | `metrics_groups` (`{status, counts, notes}`), `completeness_tier`, `consumer_warnings[]`, `missing_capabilities[]` | Структура 7 групп и машиночитаемость предупреждений | `RECOMMENDED` | BRN → структура ABB с сохранением конкретных счётчиков BRN внутри `counts` |
| **16** | **`search.db`** | Строится по умолчанию (`includeSearchDb = true`, SQLite FTS5 `v1.1.0`: `metadata`, `documents`, `search_fts`), но допускается `false` | `OPT` (`OD-03`), но без описанной SQL-схемы; в `capabilities` имя `"search_fts5"` | Незафиксированное решение `OD-03` и отсутствие спецификации таблиц `search.db` | `NEEDS_OWNER_DECISION` | Зафиксировать `OD-03` (опциональность в `.bpkg`) + при наличии `search.db` ссылаться на схему FTS5 M0.2 |
| **17** | **Совместимость M0.2 и `relations.json`** | Корневые `manifest`, `classification`, `toc`, `nodes`, `relations` (`[]`), `package-integrity` строго валидны по M0.2 (`D-06`) | В `17_` M0.2 совместим, но существует черновик `relations-ext.schema.json` (обёртка `{ schema_version, relations }`) | Опасность случайной поломки M0.2 через `relations-ext` | `RECOMMENDED` / `DEFERRED` | Для v1.0 **сохранить** корневой `relations.json` как массив M0.2 (`D-06`); `relations-ext` отложить (`DEFERRED`) |
| **18** | **Политика `x_*` и `MINOR`-совместимость (`SD-03`)** | BRN `productionValidator.ts` игнорирует неизвестные опциональные поля | В ABB `additionalProperties: false` везде, а `^x_` добавлен только на корень/верхний массив (дефект в `18_` §7) | Риск поломки `MINOR`-обновлений при `additionalProperties: false` | `NEEDS_OWNER_DECISION` | ABB `draft-2`: добавить `^x_` на вложенные объекты + 3-режимная проверка SemVer из `18_` §8.1 |
| **19** | **Файлы Stage 2 (`FULL`)**: `tables.json`, `formulas.json`, `assets/catalog.json`, `source-mapping.json`, `id-aliases.json` | Ещё не реализованы (Этап 2) | Определены в 5 схемах `Draft rev. 2` (`structures/*`, `assets/catalog`, `provenance/source-mapping`, `navigation/id-aliases`) | Готовность Stage 2 не входит в текущий `minimal`-тест | `DEFERRED` | Заморозить как целевой контракт Этапа 2 после утверждения общих типов (`StatusEnvelope`, `anchors`, `node_id`) |

---

## 3. Подробный разбор всех ключевых объектов и полей

### 3.1. `package-meta.json`
1. **Как сейчас в BRN (`productionTypes.ts:233-254`, `productionExporter.ts:370-398`):** содержит `format_version`, `book_id`, `package_kind: "production"`, `package_variant`, `completeness_tier`, `production_readiness`, `package_revision`, `created_at`, `source_pdf_included`, `source_pdf_sha256`, `search_db_included`, `relations_format: "m02_array"`, `quote_hash_policy: "sha256_exact_utf8_64hex"`, `human_verification_enum`, `capabilities[]`, `producer { name, version, extraction_version }`.
2. **Что требует ABB (`package-meta.schema.json`):** `format_version`, `package_kind: "production"`, `completeness_tier`, опц. `brn_variant_compat`, `production_readiness` (`"production" | "working"`), `book_id`, `package_revision`, `created_at`, `producer { name, version, build_ref? }`, `capabilities[]`, опц. `paths {}`. Всё остальное отклоняется (`additionalProperties: false`).
3. **В чём смысловое различие:** BRN использует `package-meta.json` как самодостаточный паспорт проверки контейнера (чтобы ещё до чтения 5 остальных файлов проверить `source_pdf_sha256`, `relations_format`, `quote_hash_policy`, `search_db_included`). ABB стремится держать `package-meta.json` максимально кратким (пути, тир, возможности), вынося хеши в `package-integrity.json` и `sources.json`.
4. **Предпочтительное решение (`RECOMMENDED`):**
   - Сохранить `format_version` в `package-meta.json` (это версия всего пакета).
   - Обязательные поля ABB `package_kind`, `completeness_tier`, `book_id`, `package_revision`, `created_at`, `producer`, `capabilities[]`, `paths{}` принять как основу.
   - Поля-заявки BRN `source_pdf_sha256`, `relations_format`, `quote_hash_policy` либо включить в схему ABB как **опциональные стандартные поля**, либо (без усложнения ядра ABB) переместить в пространство `x_brn_*` (`x_brn_relations_format`, `x_brn_quote_hash_policy`, `x_brn_extraction_version`), а `source_pdf_included` / `search_db_included` / `human_verification_enum` не дублировать — наличие `source.pdf` обязательно по инварианту A1, наличие `search.db` выражается через `capabilities` (`"search_fts5"`) и `paths.search_db`.
   - Заполнить `paths{}` для всех присутствующих в пакете файлов — это устраняет жёсткую привязку ABB к путям.
5. **Последствия:**
   - *Для BRN:* убирает дублирующие флаги, добавляет `paths{}` и `build_ref?`.
   - *Для ABB:* приёмщик получает явную карту путей и политику `quote_hash`, не падая на неизвестных ключах.

---

### 3.2. `package_variant` (`production_variant`) vs `completeness_tier`
1. **Как сейчас в BRN:** оба поля обязательны (`package_variant: "production_lite" | "production_full"`, `completeness_tier: "minimal" | "full" | "extended"`), допустимые пары в v1 заданы жёстко: `production_lite + minimal` и `production_full + full` (`productionTypes.ts:22-45`).
2. **Что требует ABB:** обязателен только `completeness_tier`; `package_variant` превращён в опциональное поле `brn_variant_compat: "production_lite" | "production_full" | null` с примечанием не смешивать их.
3. **В чём смысловое различие:** `package_variant` описывает *технологическую комплектацию выпуска Станка № 1* (какие этапы реконструкции выполнены — базовый текстово-страничный `production_lite` или полный со структурами `production_full`), а `completeness_tier` описывает *гарантированный уровень содержимого для потребителя* (`minimal` / `full` / `extended`). Скрытие `package_variant` в `brn_variant_compat: null` теряет эту границу и затрудняет эволюцию, если в будущем появится, например, `production_lite + extended` или иной профиль.
4. **Предпочтительное решение (`NEEDS_OWNER_DECISION`):**
   - Согласно принципу *«Сохранить разделение `production_variant` и `completeness_tier`»*, сделать в `package-meta.schema.json` явное поле **`package_variant`** (или `production_variant`, но `package_variant` уже в коде BRN и не требует лишнего переименования) со значениями `"production_lite" | "production_full"` **обязательным** (или рекомендованным с чётким контрактом допустимых пар), убрав расплывчатое имя `brn_variant_compat`.
   - Зафиксировать допустимую матрицу пар: `production_lite ↔ minimal`, `production_full ↔ full | extended`.
5. **Последствия:**
   - *Для BRN:* сохраняется существующая модель `SUPPORTED_PRODUCTION_COMBINATIONS` без изменений смысла.
   - *Для ABB:* `package-meta.schema.json` заменяет `brn_variant_compat` на `package_variant` (или разрешает оба на переходный период). ABB принимает решение о возможностях UI/сборки по `completeness_tier` и `capabilities[]`, не делая допущений по имени варианта.

---

### 3.3. `production_readiness` (пригодность к приёму vs качество реконструкции)
1. **Как сейчас в BRN (`productionTypes.ts:24`, `productionExporter.ts:359-365`):** единое поле `production_readiness` со значениями `"ready" | "working" | "ocr_required" | "incomplete"`. Если на страницах есть `scanned_page` или `corrupted_text_layer`, BRN автоматически ставит `"ocr_required"`.
2. **Что требует ABB (`package-meta.schema.json:30`, `readiness-report.schema.json:24`):** `production_readiness` имеет строго два значения: `"production" | "working"` (где `"working"` блокируется по умолчанию без `--allow-working`, `OD-06`).
3. **В чём смысловое различие — критический конфликт принципов:**
   - Стакан № 1 может выпустить **официальный производственный пакет** (`minimal`) для частично отсканированной или сложной книги (с честным `source.pdf`, страницей в `page-map.json` и статусом `OCR_REQUIRED` на проблемных блоках), который **пригоден для приёма ABB** (читатель увидит текст где он есть и откроет `source.pdf` на проблемных страницах).
   - В модели BRN `"ocr_required"` подменяет собой признак приёмки, хотя сам пакет завершён. А в модели ABB, если BRN поставит `"production"`, теряется быстрый сигнал на верхнем уровне о том, что книге всё ещё требуется OCR; если же BRN поставит `"working"`, ABB по умолчанию **отклонит** пакет (`REJECT_WORKING_NOT_ALLOWED`).
4. **Предпочтительное решение (`NEEDS_OWNER_DECISION`):**
   - Чётко разделить **три разных оси** (принцип 9):
     1. **Комплектность архива:** `completeness_tier` (`minimal` | `full` | `extended`) + `package_variant`.
     2. **Пригодность пакета к производственной приёмке ABB (`package-meta.json` / `readiness-report.json`):** `production_readiness`: **`"production" | "working"`** (`"production"` = пакет допущен BRN к штатному выпуску в ABB; `"working"` = незавершённый рабочий прогон, требует `--allow-working`).
     3. **Состояние/качество реконструкции (`reports/readiness-report.json`):** отдельное поле **`reconstruction_state`** (например: `"complete_text" | "partial_ocr_pending" | "ocr_required" | "incomplete_structure"`) + 7 независимых групп метрик + `consumer_warnings[]`.
   - При этом если **0% страниц** имеют текст и не выполнен OCR (`bookSourceBlocks.length === 0`), BRN не должен маскировать пустую книгу под `"production"` (ставит `"working"` или блокирует экспорт `minimal` без текста/OCR).
5. **Последствия:**
   - *Для BRN:* разделяет логику в `productionExporter.ts:359-365` — `production_readiness` перестаёт перетираться наличием `ocrCandidatePages > 0`, а состояние OCR честно уходит в `reconstruction_state` + `consumer_warnings[]` + `metrics_groups.text_completeness`.
   - *Для ABB:* gatekeeper-правило становится простым и непротиворечивым (`"production"` принимается, `"working"` требует `--allow-working`, а баннер «Часть страниц требует OCR» строится из `readiness-report.json`).

---

### 3.4. `capabilities[]`
1. **Как сейчас в BRN (`productionExporter.ts:367-368`):** `["source_pdf", "full_text", "page_map", "passport", "provenance", "readiness_report"]` (+ `"search_db"` если встроен `search.db`).
2. **Что требует ABB (`package-meta.schema.json:45-84`):** массив должен обязательно содержать `["source_pdf", "full_text", "toc", "page_map"]`; все элементы ограничены закрытым enum, в котором есть `"search_fts5"`, но нет `"search_db"`, `"passport"`, `"provenance"`, `"readiness_report"`.
3. **В чём смысловое различие:**
   - Отсутствие `"toc"` в BRN — явное упущение Stage 1: `toc.json` в пакете реально присутствует и заполнен (`11` разделов), так что `"toc"` обязан присутствовать в `capabilities`.
   - Наоборот, `"passport"`, `"provenance"` и `"readiness_report"` в концепции ABB не являются опциональными «возможностями» — они обязательны в **любом** производственном пакете (`MIN`), поэтому ABB не включил их в список переключаемых capabilities.
   - Имя поисковой возможности: `"search_fts5"` (ABB) точнее технологически, чем `"search_db"` (BRN).
4. **Предпочтительное решение (`RECOMMENDED`):**
   - В `capabilities[]` BRN обязательно включает `"toc"` и базовый набор ABB (`["source_pdf", "full_text", "toc", "page_map"]`).
   - Для встроенного индекса использовать единое имя **`"search_fts5"`** (отказываясь от `"search_db"`).
   - Либо убрать базовые `MIN`-файлы (`"passport"`, `"provenance"`, `"readiness_report"`) из `capabilities` (так как они безусловно обязательны по `package_kind: "production"`), либо — если решено явно декларировать и их — добавить их в enum `package-meta.schema.json` (первый вариант чище: capabilities показывают, *что именно есть сверх или в составе активных функций*).
5. **Последствия:**
   - *Для BRN:* 3 строки правки в `productionExporter.ts:367-368` и синхронизация проверки в `productionValidator.ts`.
   - *Для ABB:* `package-meta.schema.json` проходит без ошибок, gatekeeper однозначно проверяет `capabilities ↔ реальные файлы`.

---

### 3.5. `content/book-source.json`
1. **Как сейчас в BRN (`productionTypes.ts:256-294`, `productionExporter.ts:251-288, 400-407`):**
   - Корень: `format_version`, `book_id`, `source_pdf_sha256`, `text_truncation_policy`, `quote_hash_policy`, `blocks[]`.
   - Блок: `node_id`, `kind`, `reading_order`, `page_index`, `printed_page_label`, `parent_node_id`, `heading_level`, `role_tag` (`null` для обычного текста), `language`, `raw_text`, `normalized_text`, `normalized_text_sha256`, `source_block_ids`, `anchors[]`, `status`, опциональные `table_summary` / `formula_summary` / `figure_summary`.
2. **Что требует ABB (`book-source.schema.json`):**
   - Корень: `schema_version`, `book_id`, `text_truncation_policy: "never_truncate"`, `blocks[]`.
   - Блок: `node_id`, `reading_order`, `kind` (расширенный enum: `part`, `chapter`, `section`, `subsection`, `heading`, `paragraph`, `list_item`, `numbered_item`, `quote`, `epigraph`, `footnote`, `margin_note`, `caption`, `definition`, `term`, `table`, `formula`, `figure`, `scheme`, `code`, `appendix`, `bibliography_entry`, `note`, `other`), `role_tag` (обяз., **без `null`**!), `parent_node_id`, `heading_level`, `effective_text` (nullable), опц. `raw_text`, `dehyphenation_edits`, `numbering_label`, `list_meta`, `language` (BCP 47), `writing_direction`, `anchors[]`, `semantic_title`, `semantic_description`, `structure_ref`, `asset_refs[]`, `status`.
3. **В чём смысловое различие:**
   - **Текст (`effective_text` vs `normalized_text` + `raw_text`):** в BRN первичен `raw_text`, а для чтения выделен `normalized_text`. В ABB первичен `effective_text` (готовый к показу текст, включая дефисные склейки), а `raw_text` хранится как первоисточник (обязателен при правках). Здесь ABB семантически чище для потребителя, но **принцип «не терять полный текст и provenance»** требует не выбрасывать `raw_text`, если `normalized_text !== raw_text` (а лучше допускать передачу обоих без запрета).
   - **`role_tag`:** `null` в BRN означает «основной поток текста / обычный объект», что в ABB явно выражается значениями `"body"` или `"object"`. Явный enum лучше `null`, потому что ABB скрывает `"running_header"` / `"page_number"` и рендерит `"body"` / `"object"` без двусмысленности.
   - **Специальные объекты в `minimal` (`table_summary`, `formula_summary`, `figure_summary`):** в Stage 1 (`production_lite + minimal`) нет `structures/tables.json`, `structures/formulas.json` и `assets/catalog.json`, поэтому BRN передаёт краткие превью (`headers`, `row_count`, `latex_hint`, `asset_path`, `caption`, `width`, `height`) прямо в блоке. Схема ABB их отвергает. При полном удалении без замены `minimal`-пакет потеряет `caption` у рисунков и `headers` у таблиц (и `asset_path` в виде `figure_summary.asset_path`, если не перенести его в `asset_refs[]`).
   - **Избыточные поля блока (`page_index`, `printed_page_label`, `source_block_ids`, `normalized_text_sha256`):** `page_index` и `printed_page_label` уже есть в `anchors[]` (и в `page-map.json`), но удобны на блоке для O(1)-рендера в ABB без обхода массива якорей; `source_block_ids` относятся к внутреннему трассингу BRN (уровень `provenance/source-mapping.json` в `FULL`, хотя полезны в `x_brn_source_block_ids`).
4. **Предпочтительное решение:**
   - **Корень (`RECOMMENDED`):** `schema_version`, `book_id`, `text_truncation_policy: "never_truncate"`, `blocks[]` (а `source_pdf_sha256` и `quote_hash_policy` вынести в `package-meta.json` или опциональные поля без запрета в схеме).
   - **Текст блока (`RECOMMENDED`):** в `blocks[]` писать **`effective_text`** (`= normalized_text ?? raw_text`) и **`raw_text`** (всегда или как минимум при любом отличии от `effective_text` — для гарантированной сохранности `quote_hash` по `raw_text`!).
   - **`role_tag` (`RECOMMENDED`):** в `productionExporter.ts` маппить `null` → `"object"` (для `table`/`formula`/`figure`/`scheme`), `"footnote"` → `"footnote"`, остальное → `"body"`.
   - **Вложения для `minimal` (`NEEDS_OWNER_DECISION`):**
     - `figure`: передавать картинку через **`asset_refs: [block.asset_path]`** (стандартное поле ABB!), а `caption` (если есть) — через опциональное поле `caption` на блоке `book-source.schema.json` (или `semantic_title`/`numbering_label`) — сейчас в `book-source.schema.json` нет `caption`, хотя для `figure` в `minimal` он нужен!
     - `table` / `formula` в `minimal`: проставлять **`structure_ref: { kind, ref_id: node_id, file: null, entry_present: false, parse_state: "absent" }`**, а облегчённые подсказки (`headers`, `row_count`, `latex_hint`) либо убрать в `minimal` (раз их нет в спецификации `MIN`, оставляя только `effective_text`/`raw_text` + `anchors[]`), либо разрешить в `book-source.schema.json` под префиксом `x_brn_*` (`x_brn_table_summary`, `x_brn_formula_summary`).
   - **`page_index` / `printed_page_label` / `source_block_ids` (`RECOMMENDED`):** либо убрать из корня блока BRN (беря страницу из `anchors[0].page_index` и `page-map.json`), либо перенести `source_block_ids` в `x_brn_source_block_ids`, чтобы не плодить лишних стандартных полей.
5. **Последствия:**
   - *Для BRN:* не теряется ни `raw_text`, ни `normalized_text` (`effective_text`), `caption` у `figure` не пропадает в `minimal`.
   - *Для ABB:* один канонический текст `effective_text` для Reflow + поиск + цитирование, чистый `role_tag` для фильтрации колонтитулов, валидный `structure_ref` и `asset_refs`.

---

### 3.6. `StatusEnvelope` (инварианты `A2` и `A3`, `D-05`, `Q3`)
1. **Как сейчас в BRN (`productionTypes.ts:47-202`):**
   - Нет `reliability_status`.
   - `processing_state`: lowercase `'processed' | 'ocr_required' | 'partial' | 'failed' | 'not_processed'`.
   - `auto_check`: `{ geometry: 'passed'|'failed'|'not_checked', encoding_warning: boolean, classification_source, notes: string[] }`.
   - `human_verification`: `{ status: 'not_reviewed'|'confirmed'|'reconstructed'|'uncertain'|'confirmed_lost'|'rejected', reviewer, reviewed_at, basis_source_id, note }`.
2. **Что требует ABB (`common.defs.schema.json:108-183`):**
   - `reliability_status`: `"RECOGNIZED" | "CHECKED" | "RECONSTRUCTED" | "UNCERTAIN" | "LOST"`.
   - `processing_state`: UPPERCASE `"PROCESSED" | "NOT_PROCESSED" | "EXTRACTION_ERROR" | "OCR_REQUIRED" | "OCR_ERROR" | "RECONCILIATION_ORPHANED"`.
   - `auto_check`: `{ status: "passed" | "warning" | "failed" | "not_run", checks: string[], checked_at: rfc3339 | null }`.
   - `human_verification`: `{ status: "not_reviewed" | "confirmed" | "rejected" | "needs_review", verified_at: rfc3339 | null, reviewer_role: string | null, note: string | null }`.
   - Машинные `if/then` в схеме: `CHECKED => PROCESSED + confirmed + verified_at != null`; `LOST => несовместимо с EXTRACTION_ERROR | OCR_ERROR | RECONCILIATION_ORPHANED`.
3. **В чём смысловое различие:**
   - В BRN сейчас **невозможно** честно выразить автоматическую неопределённость (`UNCERTAIN`) или автоматическую реконструкцию (`RECONSTRUCTED`) на уровне основного статуса, потому что они зашиты только в `human_verification.status` (который всегда `'not_reviewed'` до проверки человеком!).
   - В свою очередь, в ABB `auto_check` потерял структурированные булевы/перечислимые поля BRN (`geometry`, `encoding_warning`) ради массива строк `checks[]`, а `human_verification` убрал `basis_source_id` (ссылку на источник подтверждения, важную для `A7`). Кроме того, `common.defs.schema.json` запрещает `x_*` внутри вложенных `autoCheck` и `humanVerification`.
4. **Предпочтительное решение (`RECOMMENDED`):**
   - **Принять 4-компонентную модель ABB как канон** (`reliability_status` + UPPERCASE `processing_state` + `auto_check` + `human_verification`) с жёсткими `if/then`-инвариантами `A2`/`A3` прямо в схеме и в `validateStatusEnvelope` BRN:
     - при `processing_state == "OCR_REQUIRED"` или `encoding_warning` / `geometry == "failed"` BRN автоматически ставит `reliability_status: "UNCERTAIN"` (никогда не `"CHECKED"` и не `"LOST"`!);
     - при нормальном извлечении без предупреждений — `reliability_status: "RECOGNIZED"`, `processing_state: "PROCESSED"`, `human_verification.status: "not_reviewed"`.
   - **Уточнить `auto_check` и `human_verification` в схеме ABB:**
     - в `auto_check` формировать детерминированные `checks` (напр. `["geometry:passed", "encoding:clean", "classification:heuristic"]`), а также разрешить `basis_source_id: nodeId | null` и `x_*` в `humanVerification` и `autoCheck` (устраняет дефект из `18_` §7 и сохраняет трассировку `A7` без раскрытия ФИО/email — используя `reviewer_role`!).
5. **Последствия:**
   - *Для BRN:* обновляет `StatusEnvelope` в `productionTypes.ts` / `productionExporter.ts` / `productionValidator.ts`; закрывает пробел с выражением `UNCERTAIN`/`RECONSTRUCTED` при автоматической обработке.
   - *Для ABB:* приёмка и UI статуса («Проверено человеком» / «Распознано автоматически» / «Требует проверки» / «Утрачено в оригинале») работают напрямую без эвристического угадывания.

---

### 3.7. `anchors[]` и политика хеширования `D-04` (`Q1`)
1. **Как сейчас в BRN (`productionTypes.ts:206-231`, `productionExporter.ts:102-137`):**
   - `kind`: `'page' | 'region' | 'text'`.
   - `page`: `{ kind: 'page', page_index, printed_page_label, segment_index }`.
   - `region`: `{ kind: 'region', page_index, printed_page_label, coordinate_space: 'display_normalized_top_left', bbox, segment_index }`.
   - `text`: `{ kind: 'text', page_index, printed_page_label, source_block_id, char_start, char_end, quote_hash (64-hex SHA-256 от raw_text), quote_hash_algorithm: 'sha256_exact_utf8', segment_index }`.
2. **Что требует ABB (`common.defs.schema.json:54-97`):**
   - `kind`: `"page_anchor" | "region_anchor" | "text_anchor"` (совпадает со стилем имён M0.2 `anchor_type`!).
   - `pageAnchor`: разрешает только `kind`, `page_index`, `printed_page_label` (**без `segment_index`**).
   - `regionAnchor`: `kind`, `page_index`, `segment_index` (default `0`), `coordinate_space`, `bbox`, `printed_page_label`.
   - `textAnchor`: разрешает **только** `kind`, `page_index`, `char_start`, `char_end`, `quote_hash` (отрезая `source_block_id`, `quote_hash_algorithm`, `segment_index`, `printed_page_label`). К тому же текст док. `17_` §4.2 ошибочно писал про «SHA-256 от нормализованного фрагмента», что противоречит принятому решению владельца **D-04 / Q1 Option A** (точный UTF-8 `raw_text`).
3. **В чём смысловое различие:**
   - По именам типов (`*_anchor`) ABB последовательнее и ближе к M0.2.
   - По содержимому `text_anchor` **BRN точнее и безопаснее**: без `quote_hash_algorithm` и без явного договора «от `raw_text` vs от `effective_text`» приёмщик ABB **не сможет воспроизводимо проверить `quote_hash`** (`PROD_QUOTE_HASH_MISMATCH`), особенно если `effective_text` прошёл дефисную склейку (`dehyphenation`), а `raw_text` опущен!
4. **Предпочтительное решение (`NEEDS_OWNER_DECISION` / часть `RECOMMENDED`):**
   - **`RECOMMENDED` (имена типов):** унифицировать `anchors[].kind` на `"page_anchor" | "region_anchor" | "text_anchor"`; в `page_anchor` не класть лишний `segment_index` (сегментация имеет смысл у `region_anchor` и `text_anchor`).
   - **`NEEDS_OWNER_DECISION` (алгоритм и поля `text_anchor`, `D-04`):** подтвердить, что в каноне v1.0 `text_anchor`:
     1) хэширует **точный UTF-8 `raw_text.slice(char_start, char_end)`** без нормализации (`quote_hash_algorithm: "sha256_exact_utf8"`), либо `effective_text` с другим явным значением алгоритма;
     2) в `common.defs.schema.json#/$defs/textAnchor` **разрешить** опциональные поля `quote_hash_algorithm`, `source_block_id` (`nodeId`), `segment_index`, `printed_page_label`.
     *(Иначе если `raw_text` не обязателен в `book-source.json`, ABB не от чего будет проверять `quote_hash` при склеенном тексте — значит при наличии `text_anchor` по `raw_text`, поле `raw_text` на этом блоке должно быть непустым!)*
5. **Последствия:**
   - *Для BRN:* смена строк `"page"|"region"|"text"` → `"page_anchor"|"region_anchor"|"text_anchor"`, убирает `segment_index` из `page_anchor`, сохраняет `D-04`.
   - *Для ABB:* обновляет `textAnchor` в `common.defs.schema.json` и §4.2 в док. `17_`, получая детерминированную проверку `quote_hash`.

---

### 3.8. `node_id` и устойчивые идентификаторы
1. **Как сейчас в BRN (`pdfExtractionEngine.ts`, `productionExporter.ts:73-75`):** все `283` блока имеют последовательные порядковые ID `p{page}_b{idx}` (`p2_b2`, `p2_b3`, ...), сгенерированные при извлечении и сквозно используемые в `nodes.json`, `toc.json`, `search.db` и `book-source.json`.
2. **Что требует ABB (`common.defs.schema.json:19-23`, `17_` §3, `18_` §5):** regex `^[A-Za-z0-9._:-]{1,128}$`; политикой **запрещены** хрупкие порядковые ID вида `p12_b3` / `p12_img0` для `production`-пакетов v1.0+; рекомендуются префиксы `sec_`, `blk_`, `tbl_`, `frm_`, `fig_`, `sch_`, `src_` + таблица `navigation/id-aliases.json` в `FULL` при `package_revision > 1`.
3. **В чём смысловое различие:** порядковый индекс абзаца на странице меняется при малейшем изменении сегментации или повторном OCR: закладки и заметки читателя в ABB (`Room`) «перепрыгивают» на чужие абзацы. Даже если в Stage 1 (`rev = 1`) ещё нет 5-проходного сопоставления между ревизиями (`id-aliases.json`), генерировать ID изначально по устойчивому ключу лучше, чем выпускать v1.0 на `p2_b2`.
4. **Предпочтительное решение (`RECOMMENDED`):**
   - Уже при формировании ID (в `readerBuilder.ts` или единой функции присвоения ID перед сборкой M0.2 + Production + `search.db`, чтобы **все файлы пакета** ссылались на один `node_id`) генерировать детерминированные ID на базе префикса (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`) и короткого хеша `(kind + page_index + quantized_bbox + prefix_text_hash + occurrence_salt)`, например `blk_0002_a9f4c1e2` или `sec_1_8b2d4f01`.
   - Это: (а) полностью совместимо с regex M0.2 `^[A-Za-z0-9._:-]{1,128}$`, (б) не сдвигается при правке соседних блоков на странице, (в) не ломает `nodes.json`/`toc.json`/`search.db`, (г) готовит почву к `id-aliases.json` на Этапе 2 (`DEFERRED`).
   - В `ABB` оставить `WARN_LEGACY_SEQUENTIAL_IDS` только для M0.2 и `REJECT` для новых `production`-пакетов с `format_version >= 1.0.0`.
5. **Последствия:**
   - *Для BRN:* потребуется обновить генерацию ID до сквозного детерминированного вида и переснять `stage0/stage1` тесты (при этом M0.2 схемы и поиск продолжают работать без изменений).
   - *Для ABB:* безопасная опора для закладок, заметок и будущих обновлений книг (`package_revision > 1`).

---

### 3.9. `navigation/page-map.json`, `media_box` и `crop_box`
1. **Как сейчас в BRN (`pdfExtractionEngine.ts:675-698`, `productionExporter.ts:294-338`):**
   - Корень: `format_version`, `book_id`, `page_count`, `pages[]`.
   - Страница: `page_index`, `printed_page_label`, `width_pt`, `height_pt`, `rotation_deg`, `media_box: null` (`pdfjs-dist` `PDFPageProxy` отдаёт только эффективный `view/CropBox`), `crop_box: [x0, y0, x1, y1]`, `coordinate_space: 'display_normalized_top_left'`, `coverage_class` (`'digital_text' | 'scanned_page' | 'corrupted_text_layer' | 'mixed_page' | 'unknown'`), `recommended_action`, `has_text_layer`, `has_encoding_warning`, `node_ids[]`.
2. **Что требует ABB (`page-map.schema.json`):**
   - Корень: `schema_version`, `book_id`, `page_count`, `pages[]`.
   - Страница (`additionalProperties: false`): `page_index`, `printed_page_label`, `width_pt`, `height_pt`, `rotation_deg` (`0|90|180|270`), `media_box` (строго `[4 числа]`, **`null` запрещён**), `crop_box` (`[4 числа] | null`), `coordinate_space: "display_normalized_top_left"`, `coverage_class` (`"text_layer" | "ocr_layer" | "hybrid" | "image_only" | "blank" | "unprocessed"`), `node_ids[]`. Лишние поля `recommended_action`, `has_text_layer`, `has_encoding_warning` запрещены.
3. **В чём смысловое различие (особенно по `media_box`):**
   - **По `media_box`:** BRN честно ставит `null`, потому что `pdfjs-dist` в текущей архитектуре извлекает только `page.view` (`crop_box`). Если заставить BRN копировать `crop_box` в `media_box` ради схемы ABB, **мы сфабрикуем `/MediaBox`**, когда реальный PDF имеет обрезанные поля (`MediaBox != CropBox`), что прямо нарушает принцип *«Не вводить фиктивные значения вместо неизвестных»*! С другой стороны, для `PdfRenderer` и расчёта `bbox` по `display_normalized_top_left` достаточно наличия **хотя бы одного** из двух (`crop_box` или `media_box`), плюс `width_pt`/`height_pt` и `rotation_deg`.
   - **По `coverage_class`:** значения BRN и ABB отражают практически один и тот же смысл под разными именами (`digital_text` ↔ `text_layer`, `mixed_page` ↔ `hybrid`, `scanned_page` ↔ `image_only`, `unknown` ↔ `unprocessed`, `corrupted_text_layer` ↔ `image_only`/`ocr_layer` + `encoding_warning`).
   - **По `recommended_action`, `has_text_layer`, `has_encoding_warning`:** они полезны для внутренней диагностики BRN, но в ABB избыточны: статус и предупреждения есть на блоках и в `readiness-report.json`.
4. **Предпочтительное решение (`RECOMMENDED`):**
   - **Для `media_box`:** в `page-map.schema.json` разрешить `media_box: oneOf: [pdfBox, null]` (и добавить правило валидатора/схемы: хотя бы один из `media_box` или `crop_box` обязан быть `[4 числа]`, **не `null` одновременно**!). При появлении в будущем доступа к сырому PDF-дереву BRN сможет заполнять и точный `media_box`, не выдумывая его сейчас.
   - **Для `coverage_class`:** BRN маппит внутренний классификатор на канонический enum ABB (`digital_text` → `text_layer`, `mixed_page` → `hybrid`, `scanned_page` → `image_only`, `blank` → `blank`, `unknown` → `unprocessed`; при `corrupted_text_layer` — `image_only` или `hybrid` с отражением факта сбоя кодировки в `readiness-report.json` и `processing_state: "OCR_REQUIRED"`).
   - **Для лишних полей:** `recommended_action`, `has_text_layer`, `has_encoding_warning` не включать в `page-map.json` (при необходимости диагностики в BRN переносить их под `x_brn_*` или агрегировать в `readiness-report.json`).
5. **Последствия:**
   - *Для BRN:* не требует переписывания `pdfjs-dist` парсера на Stage 1 и не фабрикует `/MediaBox`; приводит `coverage_class` и ключи к единому словарю.
   - *Для ABB:* `122` ошибки схемы на `page-map.json` исчезают полностью, геометрия `source.pdf` остаётся математически точной.

---

### 3.10. `passport/metadata.json`
1. **Как сейчас в BRN (`productionTypes.ts:327-348`, `productionExporter.ts:416-439`):** `{ format_version, book_id, bibliography: { title, authors, publisher, year, edition, isbn, language, languages }, classification: { publication_types: string[], subject_domains: string[], topics: string[], bibliographic_classifications[] }, source_pdf_sha256, reconstruction_disclaimer }`.
2. **Что требует ABB (`passport-metadata.schema.json`):** `{ schema_version, book_id, missing_fields_policy: "preserve_null_never_fabricate", bibliographic: { title, subtitle?, authors, translator?, editor?, year, publisher, city?, series?, volume?, edition, isbn, other_identifiers?, original_language, additional_languages?, writing_direction?, page_count?, human_verified? }, publication_types (minItems: 1, массив объектов с source & verification_status), subject_domains (массив объектов с topics[], source, verification_status), genre?, bibliographic_classifications (массив объектов с verification_status), reconstruction_passport { disclaimer, primary_source_rule, produced_at, producer_name, producer_version, methods_summary } }`.
3. **В чём смысловое различие:**
   - В модели ABB **каждая** классификационная единица (`publication_types`, `subject_domains`, `bibliographic_classifications`) несёт явный `source` и `verification_status` (`human_confirmed | auto_extracted | unverified | ambiguous`), что защищает от смешения догадок с библиографическим фактом (`A2`). В BRN же на уровне Stage 1 они пока простые строки `string[]`.
   - Единственное противоречие в схеме ABB: `publication_types` требует `minItems: 1` (вынуждая вставлять элемент `{ value: "unknown", source: "rule_based", verification_status: "unverified" }`), хотя для `subject_domains` и `bibliographic_classifications` разрешён пустой массив `[]`, а сам принцип контракта запрещает заглушки.
   - Вторая тонкость: `bibliographic.title` в ABB требует `minLength: 1` (не nullable), в BRN — `readerDoc.title || extraction.source_file_name || null` (безопасный fallback на имя файла).
4. **Предпочтительное решение (`RECOMMENDED`):**
   - BRN полностью принимает целевую структуру `passport-metadata.schema.json` ABB (`schema_version`, `missing_fields_policy`, `bibliographic`, `publication_types`, `subject_domains`, `bibliographic_classifications`, `reconstruction_passport`), а простую строку `topics[]` из `ProductionPassportOverrides` маппит в `subject_domains` только когда область/тема задана явно (иначе `[]`).
   - В схеме `passport-metadata.schema.json` **снять `minItems: 1` у `publication_types`** (разрешить `[]`, если тип издания достоверно не определён — без фиктивной записи `"unknown"`), **либо** при желании владельца сохранять `[{ value: "unknown", source: "rule_based", verification_status: "unverified" }]`. (Вариант `[]` чище по принципу «не вводить фиктивные значения»).
5. **Последствия:**
   - *Для BRN:* обновляется интерфейс `PassportMetadataDocument` и обёртка в `productionExporter.ts`; единый паспорт сохраняет всю информацию без потери.
   - *Для ABB:* корректно рендерит карточку книги, профиль классификации (ББК/УДК) и честный дисклеймер.

---

### 3.11. `provenance/sources.json`
1. **Как сейчас в BRN (`productionTypes.ts:350-365`, `productionExporter.ts:441-456`):** `{ format_version, book_id, sources: [{ source_id, role: "primary_original" | "supplementary_original", file_name, archive_path, included_in_archive, sha256, size_bytes, page_count }] }`.
2. **Что требует ABB (`sources.schema.json`):** `{ schema_version, book_id, primary_source_id, sources: [{ source_id, role: "primary_pdf" | "auxiliary_pdf" | "errata" | "external_catalog" | "manual_notes", file_path, sha256, size_bytes, page_count, description, embedded }] }` (+ правило `contains` запись с `role: "primary_pdf"`, `file_path: "source.pdf"`, `embedded: true`).
3. **В чём смысловое различие:** чистая разница в наименовании полей и более богатый enum ролей в ABB (`errata`, `external_catalog`, `manual_notes` + явный `primary_source_id` для однозначности при наличии нескольких копий).
4. **Предпочтительное решение (`RECOMMENDED`):**
   - BRN переходит на структуру `sources.schema.json` ABB (`schema_version`, `primary_source_id`, `role: "primary_pdf"`, `file_path: "source.pdf"`, `embedded: true`, `description`: имя исходного файла + примечание о первичном PDF).
5. **Последствия:**
   - *Для BRN:* минимальная правка в `productionExporter.ts` и `productionValidator.ts` (`sources.schema.json` уже полностью покрывает инвариант `A1`).
   - *Для ABB:* прямая проверка `primary_source_id` и `source.pdf` без адаптеров.

---

### 3.12. `reports/readiness-report.json`
1. **Как сейчас в BRN (`productionTypes.ts:370-427`, `productionExporter.ts:459-516`):** `{ format_version, book_id, source_pdf_sha256, generated_at, production_readiness, metrics: { source_integrity, text_coverage, structural_extraction, anchor_geometry, encoding_quality, human_review, ocr_status }, warnings: string[], errors: string[] }`.
2. **Что требует ABB (`readiness-report.schema.json`):** `{ schema_version, book_id, production_readiness ("production"|"working"), completeness_tier, generated_at, metrics_groups: { source_integrity, text_completeness, structure_and_toc, special_objects, grounding_and_links, verification_coverage, metadata_and_classification } (каждая: { status: "ok"|"partial"|"missing"|"warning", counts: {...}, notes: string[] }), consumer_warnings: [{ code, severity, message, affected_count? }], missing_capabilities: string[] }`.
3. **В чём смысловое различие:**
   - Обе стороны реализуют **инвариант A6** (7 независимых групп метрик без единого взвешенного `%`).
   - При этом модель ABB объективно лучше для машинного потребителя: каждая группа имеет явный статус (`ok|partial|missing|warning`), а предупреждения структурированы по коду и серьёзности (`code`, `severity`, `affected_count`), а не просто массивом русских строк `warnings[]`.
   - Зато конкретные именованные счётчики из `BRN` (`digital_text_pages`, `scanned_pages`, `corrupted_text_layer_pages`, `headings`, `tables`, `formulas`, `figures`, `not_reviewed`, `confirmed`, `ocr_candidate_pages` и т.д.) идеально ложатся внутрь ABB `metrics_groups.<group>.counts`!
4. **Предпочтительное решение (`RECOMMENDED`):**
   - BRN переходит на структуру `readiness-report.schema.json` (7 имён групп ABB + `completeness_tier` + `consumer_warnings[]` + `missing_capabilities[]`), помещая все свои точные счётчики в `counts` соответствующих 7 групп и сохраняя запрет на единый `%` (`overall_percent` и т.п.).
   - Опционально (по итогам п. 3.3 `NEEDS_OWNER_DECISION`) добавить в `readiness-report.schema.json` поле `reconstruction_state` (или выразить OCR-потребность через `metrics_groups.text_completeness.status = "warning"` + `consumer_warnings: [{ code: "OCR_REQUIRED_PAGES", ... }]`).
5. **Последствия:**
   - *Для BRN:* не теряется ни одна метрика, добавляются машинные коды `consumer_warnings` (проще и для UI самого BRN!).
   - *Для ABB:* единый отчёт готовности на входе сборки APK и в карточке книги.

---

### 3.13. `search.db`
1. **Как сейчас в BRN (`searchIndexBuilder.ts:116-160`, `bpkgBuilder.ts:190, 275-293`):**
   - Управляется опцией `includeSearchDb` (`default: true`, но песочница подтвердила и чистый выпуск `no_search.bpkg` с `includeSearchDb: false`).
   - Формат: SQLite3 + FTS5 (`schema_version: "1.1.0"` в таблице `metadata`, `documents`, `search_fts` с `unicode61 remove_diacritics 0` и `yo_folded`), записан методом `STORE` в корень архива.
2. **Что требует ABB (`17_` §8, `19_` §8, `OD-03`):**
   - Файл `search.db` помечен как `OPT` (необязательный в любом тире, включая `minimal` и `full`).
   - ABB рекомендует (`OD-03`) строить FTS5-индекс самостоятельно из `book-source.json` (+ `structures/*.json` в `full`), принимая `search.db` только как переносимый опциональный индекс.
   - В схемах ABB нет формального контракта таблиц `search.db`, зато в `package-meta.json → capabilities` для него зарезервирован ключ `"search_fts5"` и в `paths.search_db` — путь `"search.db"`.
3. **В чём смысловое различие:**
   - Пока `OD-03` открыто: если `search.db` не обязателен (принцип 8: *«Не делать `search.db` обязательным, если он не нужен для основного чтения»*), оба варианта сборки BRN (`с search.db` и `без search.db`) легитимны, а BRN обязан гарантировать наличие полного текста в `book-source.json`, чтобы ABB не зависел от `search.db`.
   - Если же `search.db` приложен в `.bpkg` и объявлен в `capabilities: ["search_fts5"]`, потребитель должен точно знать схему таблиц (`documents` + `search_fts` + `metadata`, как в M0.2 v1.1.0), иначе при проверке легко ошибиться (что и проявилось на первом запуске скрипта песочницы, ожидавшего `docs`).
4. **Предпочтительное решение (`NEEDS_OWNER_DECISION` по `OD-03` + `RECOMMENDED` по совместимости):**
   - **`RECOMMENDED`:** `search.db` **остаётся строго опциональным** в `Production BookPackage` (`minimal` и `full`), но если включён — обязан лежать по `paths.search_db` (`"search.db"`), методом `STORE`, соответствовать M0.2 FTS5 (`v1.1.0`: `metadata`, `documents`, `search_fts`), использовать те же устойчивые `node_id` и декларироваться через `"search_fts5"` в `capabilities`.
   - **`NEEDS_OWNER_DECISION` (`OD-03`):** утвердить ли на стороне ABB самостоятельное построение FTS5-индекса из `book-source.json` (с опциональным переиспользованием `search.db`, если он передан).
5. **Последствия:**
   - *Для BRN:* сохраняет режим сборки с/без `search.db` (для собственного UI BRN может включать его по умолчанию, для облегчённого экспорта в ABB — отключать).
   - *Для ABB:* чёткая точка отвязки: чтение не зависит от `search.db`, а при наличии `search.db` известна точная SQLite-схема M0.2.

---

### 3.14. Обратная совместимость M0.2, политика `x_*` и SemVer (`MINOR`)
1. **`manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json`, `package-integrity.json` (`RECOMMENDED`):**
   - Полностью сохраняются на текущих замороженных схемах BRN M0.2 (`schemas/bookpackage/*.schema.json`) и общих устойчивых `node_id`.
   - Корневой `relations.json` в v1.0 остаётся массивом M0.2 (`[]` в `minimal`, `D-06`); предложение `ABB relations-ext.schema.json` (обёртка `{ schema_version, book_id, relations }`) переводится в **`DEFERRED`** (либо для M2+ используется новый путь `content/relations-ext.json`, чтобы никогда не ломать M0.2 `relations.json`!).
2. **`x_*` и `MINOR`-обновления (`NEEDS_OWNER_DECISION` по `SD-03`):**
   - Сейчас в схемах ABB `patternProperties: { "^x_[a-z0-9_]+$": {} }` проставлен только на корневых объектах (нет на `producer`, `structure_ref`, `anchors`, `StatusEnvelope`, `bibliographic`, `metricGroup` и др.). Нужно добавить `^x_` на расширяемые вложенные объекты и зафиксировать правило SemVer из `18_` §8.1 (`pkg.MINOR > abb.MINOR` → толерантный режим без падения `additionalProperties`).

---

## 4. Итоговая сводка рекомендаций со статусами

### Решения `RECOMMENDED` (рекомендуется утвердить пакетом)
1. **Единые версии файлов:** `format_version` в `package-meta.json`; `schema_version` в `book-source`, `page-map`, `passport/metadata`, `provenance/sources`, `reports/readiness-report`.
2. **Устойчивые `node_id` во всех слоях:** отказаться от `p{page}_b{idx}` уже в Stage 1 в пользу детерминированных ID (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`), единых для M0.2 (`nodes.json`, `toc.json`), `book-source.json`, `page-map.json` и `search.db`.
3. **Канонический `StatusEnvelope` (A2/A3):** принять 4-частный формат ABB (`reliability_status`, UPPERCASE `processing_state`, `auto_check`, `human_verification` с `reviewer_role`), добавив в схему опциональный `basis_source_id` (BRN `A7`) и `^x_` расширения.
4. **Текст и роли в `content/book-source.json`:** использовать `effective_text` + сохранять `raw_text` (не теряя первоисточник); заменить `role_tag: null` на явные `"body"` / `"object"` / `"footnote"`; для `figure` передавать картинку через `asset_refs[]` и разрешить опциональный `caption` в `book-source.schema.json`.
5. **Геометрия `navigation/page-map.json`:** BRN переходит на enum `coverage_class` ABB (`text_layer`, `ocr_layer`, `hybrid`, `image_only`, `blank`, `unprocessed`) и убирает лишние поля; ABB разрешает `media_box: pdfBox | null` (при условии, что `media_box` и `crop_box` не могут быть `null` одновременно — без фабрикации `/MediaBox`).
6. **`capabilities[]`:** BRN обязательно включает `"toc"` и `"search_fts5"` (вместо `"search_db"`), убирает необъявленные в enum `"passport"`/`"provenance"`/`"readiness_report"` (либо они документируются как обязательные файлы `MIN`); BRN добавляет карту `paths{}`.
7. **`passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`:** BRN принимает целевую структуру ABB (с передачей всех 7 групп счётчиков в `metrics_groups.*.counts` и кодов `consumer_warnings[]`), а схема ABB `passport-metadata.schema.json` снимает `minItems: 1` у `publication_types` (чтобы не требовать фиктивную заглушку `"unknown"` при отсутствии данных).
8. **Обратная совместимость M0.2:** замороженные файлы M0.2 (включая массив `relations.json`, `D-06`) не меняются; обёртка `relations-ext.schema.json` не подменяет корневой `relations.json` в v1.0.

### Решения `NEEDS_OWNER_DECISION` (требуют решения владельца)
1. **`package_variant` vs `completeness_tier`:** оставить в `package-meta.json` оба поля обязательными и равноправными (`package_variant` вместо `brn_variant_compat`), либо сохранить `brn_variant_compat` как опциональное поле совместимости? *(Рекомендация: оба обязательны с явной матрицей допустимых пар).*
2. **`production_readiness` vs `reconstruction_state`:** оставить `production_readiness` строго для приёмки (`"production" | "working"`), вынеся `"ocr_required"` / `"incomplete"` в `readiness-report.json` (`reconstruction_state` + `consumer_warnings`), либо расширить enum `production_readiness` в схемах ABB? *(Рекомендация: разделять статус допуска к приёмке и статус OCR/качества).*
3. **Поля `text_anchor` и политика `quote_hash` (`D-04 / Q1`):** подтвердить, что `text_anchor.quote_hash` в каноне v1.0 считается по точному UTF-8 `raw_text` (а не `effective_text`), с возвратом `quote_hash_algorithm` и опциональных `source_block_id` / `segment_index` в `common.defs.schema.json#/$defs/textAnchor`, и поправкой текста док. `17_` §4.2. *(Рекомендация: сохранить `Q1` Option A).*
4. **Облегчённые превью таблиц/формул в `minimal` (`table_summary` / `formula_summary`):** отказаться от них в `minimal` (оставляя только `effective_text`/`raw_text`, `anchors[]` и `structure_ref` с `parse_state: "absent"`), либо разрешить их в `book-source.schema.json` как `x_brn_*`? *(Рекомендация: `structure_ref` + при необходимости `x_brn_summary`).*
5. **`search.db` (`OD-03`):** подтвердить, что `search.db` в `.bpkg` остаётся строго опциональным, ABB индексирует `book-source.json` сам, а при наличии `search.db` опирается на схему M0.2 v1.1.0 (`documents` + `search_fts`).
6. **Расширения `x_*` и толерантность к `MINOR` (`SD-03`):** разрешить `^x_` на вложенных объектах схем ABB и утвердить 3-режимное правило SemVer из `18_` §8.1.

### Решения `DEFERRED` (отложено на Этап 2 BRN и реализацию ABB)
1. **Файлы уровня `FULL` (Этап 2):** `structures/tables.json`, `structures/formulas.json`, `assets/catalog.json`, `provenance/source-mapping.json`, `navigation/id-aliases.json` (+ 5-проходный алгоритм пересопоставления ID при `package_revision > 1`).
2. **Уровень `EXT` (M2+):** `relations-ext` (как отдельный путь или мажорное расширение), `concepts.json`, `indexes.json`, `corrections-summary.jsonl`, `quality-report.json`, `book.md`.
3. **Стек и рантайм ABB (`OD-01`, `OD-02`, `OD-04`, `OD-05`):** Kotlin/Android импортёр, `book_content.db`, `Room`, `BNE`, сборка APK.

---

## 5. Перечень изменений по файлам после утверждения

### 5.1. Какие файлы BRN потребуют изменения
| Файл BRN | Что именно изменить после утверждения |
| :--- | :--- |
| `src/lib/bpkg/productionTypes.ts` | Привести интерфейсы к согласованным полям (`schema_version`, `effective_text`, `StatusEnvelope` v2, `*_anchor`, `PageMapDocument`, `PassportMetadataDocument`, `ProvenanceSourcesDocument`, `ReadinessReportDocument`, разделение `production_readiness` и `reconstruction_state`). |
| `src/lib/bpkg/productionExporter.ts` | Перестроить генерацию 6 JSON-файлов (`paths`, `capabilities` с `"toc"` и `"search_fts5"`, `effective_text` + `raw_text`, непустой `role_tag`, `asset_refs` для рисунков, обновлённые `StatusEnvelope`, `page-map`, `passport`, `sources`, `readiness-report`). |
| `src/lib/bpkg/productionValidator.ts` | Обновить программные инварианты под согласованный контракт (вкл. `A2/A3` правила для `CHECKED`/`LOST` и `D-04` сверку `quote_hash`). |
| `src/lib/extraction/pdfExtractionEngine.ts` и/или `src/lib/reader/readerBuilder.ts` | Заменить генерацию порядковых `p{page}_b{idx}` / `p{page}_img{idx}` на устойчивые детерминированные ID (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`) до сборки M0.2, Production и `search.db`. |
| `src/lib/bpkg/stage0.test.ts`, `src/lib/bpkg/stage1.test.ts` | Обновить фикстуры и добавить прямую проверку выгружаемых 6 файлов по JSON Schema Draft 2020-12 (`Ajv2020`). |

### 5.2. Какие схемы и документы ABB (`draft-2`) потребуют уточнения
| Файл ABB | Что именно уточнить после утверждения |
| :--- | :--- |
| `schemas/.../common.defs.schema.json` | В `textAnchor` вернуть `quote_hash_algorithm` и опциональные `source_block_id`, `segment_index`, `printed_page_label`; в `humanVerification` разрешить `basis_source_id`; добавить `^x_` на вложенные объекты (`autoCheck`, `humanVerification`, `anchors`, `statusEnvelope`). |
| `schemas/.../package-meta.schema.json` | Зафиксировать явный `package_variant` (вместо `brn_variant_compat`), опц. политические поля BRN (`quote_hash_policy`, `relations_format`) или их перенос в `x_brn_*`, добавить `^x_` на `producer`. |
| `schemas/.../page-map.schema.json` | Разрешить `media_box: oneOf [pdfBox, null]` (с требованием наличия хотя бы `media_box` или `crop_box`). |
| `schemas/.../book-source.schema.json` | Разрешить опциональный `caption` для `figure` в `minimal` (и `^x_` на `list_meta`, `structure_ref`). |
| `schemas/.../passport-metadata.schema.json` | Снять `minItems: 1` у `publication_types` (разрешить `[]` при отсутствии классификации без заглушки `"unknown"`), добавить `^x_` на вложенные объекты. |
| `schemas/.../readiness-report.schema.json` | Добавить опциональное/явное поле `reconstruction_state` (если выбрано разделение с `production_readiness`) и `^x_` на вложенные объекты. |
| `docs/03_BOOKPACKAGE_CONTRACT/17_*.md`, `19_*.md` | Синхронизировать §4.2 (точный UTF-8 `raw_text` для `quote_hash`, `D-04`), описание `search.db` v1.1.0 при его наличии, правила `media_box` и `package_variant`. |

### 5.3. Какие решения и поля BRN следует сохранить
1. **Замороженные M0.2 файлы без изменений структуры:** `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (строго массив `[]`, `D-06`), `package-integrity.json` (без self-hash).
2. **Обязательный неизменённый `source.pdf`** методом `STORE` с тройной сверкой SHA-256 (`A1`).
3. **Ортогональная пара `package_variant` + `completeness_tier`** (`production_lite + minimal` / `production_full + full`).
4. **Политика 64-hex SHA-256 по точному UTF-8 `raw_text`** (`D-04`, `Q1` Option A) и обязательная сохранность полного нерезаного текста.
5. **Разделение автопроверки и человеческого подтверждения (`D-05`, `Q3`, `A2`, `A3`):** автоматические прогоны никогда не выдают `CHECKED` / `confirmed`, а `ocr_required` не смешивается с `LOST`.
6. **`basis_source_id`** в `human_verification` (задел для `A7`).
7. **Детальные счётчики 7 групп метрик** (переносятся в `metrics_groups.*.counts` без единого взвешенного `%`, `A6`).
8. **Опциональность `search.db` (`OD-03`)** и совместимый формат SQLite FTS5 `v1.1.0` (`metadata`, `documents`, `search_fts`).
9. **Честный `media_box: null`** при отсутствии сырого `/MediaBox` в `pdfjs-dist` (без выдумывания равенства с `crop_box`).

---

## 6. Минимальный план согласования и критерии повторной приёмки

### Шаг 1. Зафиксировать ответы владельца (`NEEDS_OWNER_DECISION`)
Закрыть 6 вопросов из раздела 4 (10 минут, без написания кода): `package_variant` vs `brn_variant_compat`, `production_readiness` vs `reconstruction_state`, поля `text_anchor` (`D-04`), судьба `minimal` summary-подсказок, `OD-03` по `search.db`, политика `x_*` + `MINOR` (`SD-03`).

### Шаг 2. Выпустить `Draft rev. 3` схем в ABB (и перенести в `ABB_SANDBOX/abb-upstream/`)
Обновить 6 JSON Schema в репозитории ABB под принятые решения и зафиксировать новый commit SHA в `ABB_SANDBOX/UPSTREAM_MANIFEST.json`.

### Шаг 3. Синхронизировать Stage 1 в BRN (до старта Этапа 2)
Обновить `productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts` и генерацию устойчивых `node_id`, не трогая Этап 2 (`production_full`) и не ломая тесты M0.2. Пересобрать оба тестовых пакета в `ABB_SANDBOX/inbox/`.

### Шаг 4. Критерии повторной приёмки в `ABB_SANDBOX`
Повторное испытание считается успешным (**`PASS`**), когда для **обоих** пакетов из `intro_mechanics_test_book.pdf` (с `search.db` и без `search.db`) выполняются все условия:
1. **`Ajv2020` errorCount = `0`** на всех 6 файлах `MIN`-уровня (`package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`).
2. **Валидация M0.2 (`0` ошибок)** для `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (массив `[]`), `package-integrity.json`.
3. **Устойчивые ID:** `sequentialNodeIdsCount === 0` (нет ID вида `p{page}_b{idx}`), все `node_id` едины между `book-source.json`, `page-map.json`, `toc.json`, `nodes.json` и `search.db`.
4. **Инварианты содержимого и честности:** `source.pdf` (`STORE`, `%PDF-`, тройная сверка SHA-256), `effective_text` и `raw_text` без обрезки 320 симв., `quote_hash` подтверждён по `raw_text`, `human_verification.status === "not_reviewed"`, `reliability_status !== "CHECKED"`, все `bbox` в `[0..1]`, все `24` страницы в `page-map.json`.
5. **Поиск и изоляция:** `search.db` (`STORE`) проходит проверку `documents` + `search_fts` когда включён (`"search_fts5"` в `capabilities`) и чисто отсутствует в `no_search.bpkg`; все тесты BRN (`npm test`), `tsc --noEmit` и `vite build` остаются зелёными.
