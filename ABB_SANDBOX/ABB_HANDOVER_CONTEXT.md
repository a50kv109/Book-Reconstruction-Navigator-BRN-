# ABB HANDOVER CONTEXT — Контекст интеграции BRN ↔ ABB (Rev. 1)

> **Статус документа:** **`PROPOSED — FOR OWNER REVIEW`** *(информационный handover-контекст для новой сессии Google AI Studio по проекту ABB; не является утверждённой спецификацией изменений до решения владельца)*  
> **Дата:** 2026-12-27  
> **Назначение:** самодостаточный вводный контекст для переноса в проект **Android Book Builder (`ABB`, Станок № 2)** без доступа к полному репозиторию **Book Reconstruction Navigator (`BRN`, Станок № 1)**.  
> **Зафиксированная база:**  
> - **BRN (текущий код и доки в рабочем пространстве):** Stage 0 + Stage 1 (`production_lite + minimal`), `PQA 0.2.1-draft` (`PROPOSED`), схемы M0.2 (`schemas/bookpackage/*.schema.json`).  
> - **ABB (`abb-upstream`):** репозиторий [`a50kv109/Android-Book-Builder-ABB`](https://github.com/a50kv109/Android-Book-Builder-ABB), ветка `main`, commit `4c4f97e7bec30d3b806a464e74c8ee30e93fef07` (`2026-12-27T11:00:40Z`, `"docs: update Production BookPackage spec to v1.0 draft rev. 2"`).

### Легенда статусов (обязательная для каждого утверждения)
- **`[APPROVED]`** — утверждено владельцем проекта (`A1–A9`, `ABB-D01..05`, `BRN-DEC-01..10`, базовые правила `D-04`/`D-05`/`D-06`). **ABB не вправе менять эти правила самостоятельно.**
- **`[IMPLEMENTED]`** — фактически реализовано и работает в текущем коде BRN (`src/`), тестах (`stage0.test.ts`, `stage1.test.ts`, `m1_2.test.ts`) или скрипте `ABB_SANDBOX/scripts/verify-production-bpkg.mjs`.
- **`[PROPOSED]`** — согласованное или архитектурное предложение (`ABB Draft rev. 2`, `doc_proposals/*`, `BRN_ABB_CONTRACT_RECONCILIATION.md`, `PQA 0.2.1-draft`, `Draft rev. 3` рекомендации). **Нельзя считать утверждённым или реализованным.**
- **`[OPEN]`** — нерешённый вопрос, требующий явного ответа владельца (`OD-01..07`, `SD-01..06`, `Q1–Q6`, `Q3a`, `PQA-OD-01..04`, `ISS-01..12`), либо отложено на будущие этапы (`DEFERRED`).

---

## 1. Назначение проекта и строгие границы BRN ↔ ABB

- **Разделение двух станков `[APPROVED: ABB-D01, ABB-D02, ABB-D05, BRN-DEC-03]`:**
  - **BRN (Станок № 1, `Book-Reconstruction-Navigator-BRN-`)** — анализирует PDF и сканы, выполняет извлечение текста/OCR, реконструкцию структуры, кропы, библиографию, provenance, проверку человеком и выпускает **`.bpkg` (`Production BookPackage`)**.
  - **ABB (Станок № 2, `Android-Book-Builder-ABB`)** — принимает `.bpkg`, проверяет его (`Fail Closed`), импортирует в собственную внутреннюю модель (`Book IR` / `book_content.db`), настраивает профиль отображения и собирает самостоятельное автономное Android-приложение конкретной книги (`Book_X.apk`).
- **Правило независимых репозиториев `[APPROVED: ABB-D02, ABB-D05]`:** BRN и ABB живут в **отдельных репозиториях** без общего монорепозитория, без прямого импорта кода/зависимостей друг друга и без права односторонне менять файлы соседа.
- **Строгие запреты для ABB `[APPROVED: ABB-D02, A4]`:**
  1. ABB взаимодействует с BRN **только** через документированный `.bpkg` и комплект передачи релиза (никакого чтения внутренних каталогов `storage/projects/`, очередей `storage/jobs/`, или внутреннего сейва `.brn-workspace.zip` / `package_kind: "workspace_archive"`).
  2. ABB **не дублирует** OCR, парсинг текстового слоя PDF, реконструкцию таблиц/формул или оглавления.
  3. ABB **никогда не модифицирует** `source.pdf` и **никогда не повышает** `reliability_status` / `human_verification.status` (включая ответы ИИ).
  4. **BRN-заметки M3/M4 (`docs/04_ANDROID_RUNTIME/`, `docs/05_APK_BUILDER/`):** в ранней документации BRN зарезервированы каталоги `android-runtime/` и `apk-builder/` (не созданы в коде); после выделения ABB вся реализация Android-приложения и APK-сборщика относится к **ABB**, а не к BRN.

---

## 2. Общая архитектура обоих станков

- **Принцип «Один источник — множество производных продуктов» `[PROPOSED: BRN_ABB_JOINT_INTEGRATION_PLAN.md, PQA 0.2.1-draft]`:**
  - Контракт `.bpkg` является **consumer-agnostic и UI-agnostic** (не привязан жёстко к Android, Jetpack Compose, `Room` или внутреннему устройству BRN). ABB — первый основной потребитель, но тот же `.bpkg` пригоден для веб-/десктоп-ридеров, инженерных справочников, тренажёров и исследовательских контуров.
  - Производителем `.bpkg` не обязан быть только BRN (важно соблюдение контракта и `producer`-метаданных).
  - *Задел (`DEFERRED`):* будущий `Book Processing Profile` на стороне потребителя может регулировать строгость приёмки ABB под категорию книги (`Profile 1..5`), **не заставляя BRN выбрасывать уже извлечённые данные**.
- **Page-Anchored Book Model `[APPROVED: BRN-DEC-02]` + `[PROPOSED: v1.0]`:**
  - Каждая сущность книги (глава, абзац, формула, таблица, рисунок) привязана к конкретной странице и области (`bbox`) неизменного `source.pdf`.
- **Четыре изолированных слоя внутри будущего приложения ABB `[PROPOSED: ABB docs 03_/05_, APPROVED преемственность BRN-DEC-04]`:**
  1. **Первоисточник (`source.pdf`, `STORE`, Read-Only)** — для режима «Оригинал PDF» и сверки спорных фрагментов.
  2. **Цифровая реконструкция (`content/book-source.json`, `toc.json`, `page-map.json`, `structures/*`, `assets/*`, Read-Only)** — импортируется в внутреннюю БД чтения ABB (`book_content.db`, `DEFERRED`).
  3. **Данные читателя (`Room`, Read-Write, только в ABB)** — закладки, заметки, позиция чтения; **никогда** не попадают в `.bpkg`.
  4. **Гипотезы / ответы внешней нейросети** — строго изолированы от текста книги (`AI Quarantine` на стороне BRN и отдельный слой в ABB UI).

---

## 3. Роль и структура `.bpkg`

- **Единый контейнер `[APPROVED: ABB-D03]`:** ZIP-архив **без** несовместимых форматов. Обязательный первичный источник `source.pdf` во всех производственных вариантах (`[APPROVED: A1]`). Legacy `M0.2 compact` (без `source.pdf`) и `.brn-workspace.zip` (`[APPROVED: A4]`) **отклоняются**.
- **Совместимость с M0.2 v1.0.0 `[APPROVED: BRN-DEC-10, D-06]` + `[IMPLEMENTED]`:**
  - Корневые файлы M0.2 сохраняются в пакете: `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (строго массив `[]` в Stage 1 / `minimal`), `package-integrity.json` (SHA-256 без self-hash), `source.pdf` (`STORE`), опционально `search.db` (`STORE`).
- **Производственные слои поверх M0.2 `[IMPLEMENTED для MIN в раннем формате Stage 1]` / `[PROPOSED для Draft rev. 2/3]`:**
  - **Уровень `MIN` (текущий фокус Stage 1):**
    - `package-meta.json` — паспорт контейнера (`package_kind`, `package_variant`, `completeness_tier`, `production_readiness`, `capabilities[]`, `paths{}`).
    - `content/book-source.json` — полный текст (`never_truncate`), иерархия, `reading_order`, `role_tag`, `anchors[]`, `StatusEnvelope`.
    - `navigation/page-map.json` — карта **всех** страниц `0..page_count-1`, `printed_page_label`, `rotation_deg`, `media_box`, `crop_box`, `coverage_class`, `node_ids[]`.
    - `passport/metadata.json` — библиография, 3-уровневая классификация (`ABB-D04`), дисклеймер реконструкции, `preserve_null_never_fabricate`.
    - `provenance/sources.json` — реестр источников (`primary_pdf` + доп. копии `A7`).
    - `reports/readiness-report.json` — **7 независимых групп метрик без единого % (`[APPROVED: A6]`)** + предупреждения.
    - Опционально: `assets/*` (прямые ссылки `asset_refs[]`) и `search.db` (`STORE`).
  - **Уровень `FULL` (`[OPEN / DEFERRED]` — Этап 2 BRN, не реализован):** `structures/tables.json`, `structures/formulas.json`, `assets/catalog.json`, `assets/cover.*`, `assets/tables/*`, `assets/formulas/*`, `assets/images/*`, `provenance/source-mapping.json` (`SOURCE + FLOW + STATE`), `navigation/id-aliases.json` (при `package_revision > 1`).
  - **Уровень `EXT` (`[OPEN / DEFERRED]`):** доп. копии `provenance/sources/*.pdf` (`A7`), `provenance/corrections-summary.jsonl`, `content/concepts.json`, `navigation/indexes.json`, `content/book.md`, `reports/quality-report.json`, а также `relations-ext` по отдельному пути (см. § 5).
- **Три ортогональные оси статуса пакета `[PROPOSED: Q1, Q2]`:**
  1. **Комплектация выпуска BRN + тир содержимого:** `package_variant` (`"production_lite" | "production_full"`) + `completeness_tier` (`"minimal" | "full" | "extended"`).
  2. **Допуск к приёмке ABB (`package-meta.json`):** `production_readiness`: `"production"` (штатный выпуск) | `"working"` (черновик/частичный выпуск, только с `--allow-working`, `[OPEN: OD-06]`).
  3. **Состояние реконструкции (`readiness-report.json`):** `reconstruction_state` (например, `"complete_text" | "ocr_required" | "incomplete_structure"` — чтобы потребность в OCR не блокировала валидный `minimal`-пакет как `"working"`).

---

## 4. Фактическое состояние: `APPROVED` vs `IMPLEMENTED` vs `PROPOSED` vs `OPEN`

Критически важно в ABB **не путать** то, что уже написано в коде BRN, с тем, что описано в проектных схемах `ABB Draft rev. 2` и `BRN_ABB_CONTRACT_RECONCILIATION.md`:

| Область | Что реально `[IMPLEMENTED]` в коде BRN (`Stage 1`) | Что в схемах ABB `Draft rev. 2` (`[PROPOSED]`) | Что предлагается в согласовании (`[PROPOSED]` / `[OPEN]`) |
| :--- | :--- | :--- | :--- |
| **Ключ версии** | `format_version: "1.0.0"` во всех 6 новых JSON | `format_version` в `package-meta.json`; `schema_version` в 5 остальных файлах | **`[PROPOSED]`** принять схему ABB (`format_version` в `package-meta`, `schema_version` в 5 остальных) |
| **`package_variant` / `completeness_tier`** | Оба обязательны (`production_lite` + `minimal`) | Обязателен `completeness_tier`; `brn_variant_compat: enum \| null` | **`[OPEN: Q1]`** заменить `brn_variant_compat` на обязательный `package_variant` |
| **`production_readiness`** | `"ready" \| "working" \| "ocr_required" \| "incomplete"` | `"production" \| "working"` | **`[OPEN: Q2 / OD-06]`** `production_readiness` строго `"production" \| "working"`, а OCR-статус перенести в `reconstruction_state` |
| **`capabilities[]` и `paths{}`** | `"source_pdf"`, `"full_text"`, `"page_map"`, `"passport"`, `"provenance"`, `"readiness_report"`, `"search_db?"`; `paths` нет | Обязательны `"source_pdf"`, `"full_text"`, `"toc"`, `"page_map"`; `"search_fts5"`; опц. `paths{}` | **`[PROPOSED]`** добавить `"toc"`, `"search_fts5"`, `paths{}`, убрать `"passport"`/`"provenance"`/`"readiness_report"` (обязательны по `MIN`) |
| **Текст блока** | `raw_text` обяз. + `normalized_text` nullable + `normalized_text_sha256` | `effective_text` обяз. nullable + `raw_text` опц. (обяз. при правке) | **`[PROPOSED]`** `effective_text` + сохранный `raw_text` + `raw_text_hash`; `normalized_text_sha256` убрать или в `x_brn_*` |
| **`role_tag`** | `'running_header' \| 'page_number' \| null` (`null` для 237 блоков) | Обязательный non-null enum (`"body"`, `"object"`, ...) | **`[PROPOSED]`** маппить `null` → `"body"` / `"object"` / `"footnote"` |
| **Сводки `table`/`formula`/`figure` в `minimal`** | Вложены `table_summary`, `formula_summary`, `figure_summary`, `page_index`, `source_block_ids` | Запрещены (`additionalProperties: false`); заменены на `structure_ref` и `asset_refs[]` | **`[OPEN: Q4]`** `structure_ref` (`parse_state: "absent"`), `asset_refs[]` + опц. `caption` для `figure`; summary — убрать или в `x_brn_*` |
| **`anchors[]` и `quote_hash`** | `kind: "page" \| "region" \| "text"`; `quote_hash` 64-hex UTF-8 `raw_text` + `quote_hash_algorithm` + `source_block_id` | `kind: "page_anchor" \| "region_anchor" \| "text_anchor"`; урезаны `quote_hash_algorithm`, `source_block_id`, `segment_index` | **`[OPEN: Q3 / Q3a]`** имена `*_anchor` (как M0.2); разделить `raw_text_hash` (блок) и `text_anchor.quote_hash` (срез) с **обязательным `target_text_layer`** |
| **`StatusEnvelope`** | Без `reliability_status`, lowercase `processing_state`, `auto_check {geometry,...}`, `human_verification {reviewer, basis_source_id}` | 4-частный: `reliability_status`, UPPERCASE `processing_state`, `auto_check {status, checks, checked_at}`, `human_verification {reviewer_role}` (без `basis_source_id`) | **`[PROPOSED]`** 4-частный `StatusEnvelope` ABB + вернуть `basis_source_id` (`A7`) + импликация `CHECKED => PROCESSED && confirmed && verified_at != null` |
| **`node_id`** | Последовательные `p{page}_b{idx}`, `p{page}_img{idx}` (283 блока) | Политикой запрещены `p12_b3`, нужны `blk_*`, `sec_*`, `tbl_*`, `frm_*`, `fig_*` | **`[PROPOSED]`** детерминированный структурно-геометрический `node_id` в Stage 1; `id-aliases.json` — `DEFERRED` (Stage 2) |
| **`page-map.json`** | `media_box: null`, `crop_box: [...]`, `coverage_class: "digital_text" \| "scanned_page" \| ...`, лишние `recommended_action`, `has_text_layer`, `has_encoding_warning` | `media_box` строго `[4 числа]` (**`null` запрещён**); `coverage_class: "text_layer" \| "ocr_layer" \| "hybrid" \| "image_only" \| "blank" \| "unprocessed"` | **`[PROPOSED]`** BRN переходит на enum ABB и убирает лишние поля; ABB разрешает `media_box: pdfBox \| null` при non-null `crop_box` (без фабрикации `/MediaBox`) |
| **`passport/metadata.json`** | `bibliography`, `classification: { ... }`, `reconstruction_disclaimer` | `missing_fields_policy`, `bibliographic`, `publication_types` (`minItems: 1`!), `subject_domains`, `bibliographic_classifications`, `reconstruction_passport` | **`[PROPOSED]`** BRN принимает структуру ABB; ABB снимает `minItems: 1` у `publication_types` (разрешить `[]` без заглушки `"unknown"`) |
| **`provenance/sources.json`** | Нет `primary_source_id`, `role: "primary_original"`, `archive_path` | Есть `primary_source_id`, `role: "primary_pdf"`, `file_path`, `embedded` | **`[PROPOSED]`** BRN переходит на схему ABB |
| **`reports/readiness-report.json`** | `metrics.{...}`, `warnings: string[]`, `errors: string[]` | `metrics_groups` (7 групп `{status, counts, notes}`), `consumer_warnings[]`, `missing_capabilities[]` | **`[PROPOSED]`** BRN принимает структуру ABB, перенося счётчики в `counts`; **`[OPEN: PQA-OD-01]`** отдельный `reports/pqa-report.json` |

---

## 5. Версии схем, обратная совместимость M0.2 и политика расширений

- **Два набора схем в репозиториях:**
  1. **`schemas/bookpackage/*.schema.json` (6 схем M0.2 v1.0.0) `[APPROVED: BRN-DEC-10, заморожены]`:** `manifest`, `classification`, `toc`, `nodes`, `relations`, `package-integrity`. Все правки `ISS-01..ISS-12` отложены до `[OPEN: M0.2.1]`.
  2. **`ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/*.schema.json` (13 схем Draft 2020-12 `rev. 2` + `README.md`) `[PROPOSED]`:** `common.defs`, `package-meta`, `book-source`, `page-map`, `passport-metadata`, `sources`, `readiness-report` (слой `MIN`), `tables`, `formulas`, `assets-catalog`, `source-mapping`, `id-aliases` (слой `FULL`), `relations-ext` (слой `EXT`/`DEFERRED`).
- **Конфликт `relations-ext.schema.json` `[APPROVED: D-06]` + `[PROPOSED: DEFERRED]`:**
  - В BRN и M0.2 корневой `relations.json` — это **JSON-массив** (`[]` в `minimal`). Черновик `relations-ext.schema.json` в ABB описывает объект-обёртку `{ schema_version, book_id, relations }`.
  - Для `v1.0` корневой `relations.json` обязан оставаться массивом M0.2; `relations-ext` переводится в `DEFERRED` (для будущего `EXT` рекомендуется отдельный путь, например `content/relations-ext.json`).
- **SemVer `MAJOR.MINOR.PATCH` и 3-режимная проверка `[PROPOSED: 18_ §8.1, BPKG_SCHEMA_VERSIONING.md]` / `[OPEN: Q6 / SD-03]`:**
  - `pkg.MAJOR != abb.supportedMajor` или `abb_runtime_version < manifest.min_runtime_version` → **`REJECT_UNSUPPORTED_VERSION`**.
  - `pkg.MAJOR == abb.supportedMajor && pkg.MINOR <= abb.supportedMinor` → **строгая** проверка JSON Schema (`additionalProperties: false` + `^x_`).
  - `pkg.MAJOR == abb.supportedMajor && pkg.MINOR > abb.supportedMinor` → **толерантный** пропуск неизвестных *необязательных* полей данных с `WARN_NEWER_MINOR_FIELD`, **но неизвестные активные `capabilities[]` всё равно дают `REJECT_UNSUPPORTED_CAPABILITY`**.
- **Политика расширений `x_*` и дефект `Draft rev. 2` `[OPEN: Q6 / SD-03]`:**
  - Расширения допустимы только под `^x_[a-z0-9_]+$` (`x_brn_*`, `x_abb_*`, `x_ext_*`, `x_vendor_*`) и не могут подменять обязательные поля контракта.
  - **Известный баг `Draft rev. 2`:** `patternProperties: { "^x_[a-z0-9_]+$": {} }` добавлен только к корневым объектам схем, а на вложенных объектах (`producer`, `paths`, `blocks[]`, `anchors[]`, `StatusEnvelope`, `bibliographic`, `metricGroup`) действует глухой `additionalProperties: false`. Перед `Draft rev. 3` его нужно добавить на расширяемые вложенные объекты.

---

## 6. Требования к импорту в ABB и валидации `Fail Closed`

Конвейер приёмки ABB обязан работать по принципу **`Fail Closed`** (`[PROPOSED: BPKG_IMPORT_VALIDATION.md, 16_, 17_]`): при любой критической ошибке сборка блокируется с явным кодом `REJECT_*`, а архив никогда не патчится «на лету»:

1. **Безопасный потоковый ZIP (`[APPROVED]` принцип + `[IMPLEMENTED]` правила в `safeZip.ts` + `[PROPOSED]` поток для масштаба `GAP-11`):**
   - Запрещены пути с `..`, ведущим `/`, `\`, `//`, `./`, завершающим `/` (для файлов), дубликаты записей, симлинки, шифрование, методы сжатия кроме `STORE (0)` и `DEFLATE (8)`, расхождение `CRC-32`, zip-bomb (`compressionRatio`).
   - **Ограничение BRN `safeZip.ts` (`GAP-11`):** текущий ZIP-читатель в BRN буферизует архив в RAM со жёсткими лимитами `maxEntries: 512`, `maxSingleFileBytes: 64 МБ`, `maxTotalUncompressedBytes: 128 МБ`. ABB **не должен** переносить этот 128 МБ RAM-лимит: с первого дня нужен **потоковый ZIP-парсер** с настраиваемыми квотами для книг на 300–800 страниц и сканов.
2. **Метод `STORE` для бинарных медиа:**
   - `source.pdf` и `search.db` (если есть) обязаны храниться методом **`STORE` (`method === 0`)** для прямого доступа Android `PdfRenderer` / `AssetFileDescriptor` / `SQLiteDatabase` (`[IMPLEMENTED]` в `bpkgBuilder.ts`; реакция на `DEFLATE` `source.pdf` уточняется в `[OPEN: SD-05]`).
3. **Отсев непрофильных архивов (`[APPROVED: A1, A4]`):**
   - Невалидный `package-meta.json` или `package_kind != "production"` → **`REJECT_WORKSPACE_ARCHIVE`**.
   - Отсутствует `source.pdf` / не `%PDF-` / M0.2 `compact` → **`REJECT_MISSING_SOURCE_PDF`** / **`REJECT_LEGACY_COMPACT`**.
4. **Целостность и тройной SHA-256 (`[APPROVED: A1]` + `[IMPLEMENTED]` в `verify-production-bpkg.mjs`):**
   - `package-integrity.json` (`algorithm: "sha256"`, **без self-hash**) обязан 1-к-1 покрывать все файлы архива по `sha256` и `size_bytes`.
   - Обязательна тройная сверка: `SHA256(source.pdf) == manifest.source_pdf_sha256 == package-integrity["source.pdf"].sha256 == provenance/sources.json[primary].sha256` → иначе **`REJECT_INTEGRITY_MISMATCH`**.
5. **Схемы, `capabilities[]`, SemVer и политика `working`:**
   - `REJECT_UNSUPPORTED_VERSION`, `REJECT_UNSUPPORTED_CAPABILITY`, `REJECT_CAPABILITY_MISMATCH`, `REJECT_SCHEMA_INVALID`, `REJECT_MISSING_REQUIRED_FILE`, `REJECT_WORKING_NOT_ALLOWED` (если `production_readiness === "working"` без `--allow-working`, `[OPEN: OD-06]`).
6. **Инварианты содержимого, геометрии, `D-04` и `StatusEnvelope`:**
   - `REJECT_TRUNCATED_TEXT`, `REJECT_DUPLICATE_OR_BROKEN_ID`, `REJECT_INVALID_BBOX` (`0 <= x0 < x1 <= 1`, `0 <= y0 < y1 <= 1`, покрытие `0..page_count-1`), `REJECT_STATUS_INVARIANT`, `REJECT_RAW_TEXT_HASH_MISMATCH`, `REJECT_QUOTE_HASH_UNVERIFIABLE`, `REJECT_QUOTE_HASH_MISMATCH`, `REJECT_MISSING_FALLBACK_CROP` (для `FULL`/`EXT`).
   - Предупреждения без блокировки: `WARN_MISSING_OPTIONAL_METADATA` (никогда не блокировать из-за отсутствия ISBN/ББК/УДК!), `WARN_UNVERIFIED_OBJECTS`, `WARN_LEGACY_SEQUENTIAL_IDS` (только M0.2), `WARN_LATEX_HEURISTIC_ONLY`, `WARN_NEWER_MINOR_FIELD`, `WARN_STATUS_CONTRADICTION`, `INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`.

---

## 7. Обработка текста, сложных объектов, изображений и навигации

- **Текст и неразрушающая нормализация `[APPROVED: BRN-DEC-08]` + `[PROPOSED: PQA §7.4]`:**
  - `text_truncation_policy` всегда `"never_truncate"` (`[IMPLEMENTED]` в Stage 1; обрезка 320 симв. остаётся только в legacy M0.2 `nodes.json → text_excerpt`).
  - `raw_text` хранит точный первичный текст и **никогда не перезаписывается** дегифенацией, реконструкцией или ИИ. `effective_text` (в текущем коде Stage 1 ещё назван `normalized_text`) несёт детерминированно подготовленный текст для чтения (`BRN-DEC-08` с аудитом смещений).
  - В PQA `0.2.1-draft` (`[PROPOSED]`) зафиксировано, что 6 текстовых понятий — **не взаимоисключающие значения одного поля**, а независимые слои и свойства: (1) слой `raw_text`, (2) слой `effective_text`, (3) происхождение `RECOGNIZED`, (4) свойство восстановления `RECONSTRUCTED` (`is_reconstructed`), (5) карантинная `ai_hypothesis` (`[AI?]`), (6) факт человеческой проверки `CHECKED` (`[✓]`).
  - `role_tag` отделяет основной поток (`"body"` / `"object"` / `"footnote"`) от колонтитулов (`"running_header"`, `"running_footer"`, `"page_number"`), чтобы ABB скрывал колонтитулы в Reflow-чтении, не удаляя их из пакета.
- **Формулы и таблицы:**
  - *В `MIN` (текущий этап):* не теряются в потоке чтения; сохраняются как блоки `kind: "formula" | "table"` со своими `node_id`, `reading_order`, `parent_node_id`, `anchors[]`, `StatusEnvelope`. При отсутствии структурных файлов ставится `structure_ref: { parse_state: "absent", entry_present: false, file: null }` + при наличии PNG-кропа `asset_refs[]` (или переход в `source.pdf`). В текущей реализации Stage 1 ещё присутствуют встроенные `table_summary` / `formula_summary` (`[OPEN: Q4]`).
  - *В `FULL` (`[PROPOSED / DEFERRED]`):* `structures/tables.json` (headers, rows, row/colspan, `column_units[]`, notes, обязательный `asset_crop_path` если не `CHECKED`) и `structures/formulas.json` (полный `raw_text`, `latex`/`mathml`, `math_format`, `equation_number`, обязательный `asset_crop_path` при `latex_heuristic` или отсутствии проверенной формулы). ABB применяет 3-уровневый fallback: нативный/KaTeX рендер (только если `CHECKED`/проверен) → PNG-кроп → переход к `source.pdf`.
- **Изображения и обложка:**
  - *В `MIN` (текущий `IMPLEMENTED` / `PROPOSED`):* в `assets/` складываются извлечённые изображения (`page_NNN_img_M.png`) и fallback-кропы формул/таблиц; в `book-source.json` блок `figure` передаёт ссылки через `asset_refs[]` и (по согласованию `Q4`) опциональный `caption`. Обложка и `assets/catalog.json` в Stage 1 ещё не формируются (`[DEFERRED: Stage 2]`, хотя `manifest.cover_path` в M0.2 существует). Миниатюры `thumbnails/` для галерей ABB генерирует сам на своей стороне.
- **Навигация и геометрия страниц:**
  - `toc.json` — иерархическое оглавление со ссылками на `node_id` и `printed_page_label?`.
  - `navigation/page-map.json` — ровно `page_count` плотных записей `page_index: 0..page_count-1`, `printed_page_label`, `width_pt`, `height_pt`, `rotation_deg` (`0 | 90 | 180 | 270`), `coordinate_space: "display_normalized_top_left"`, `media_box`, `crop_box`, `coverage_class`, `node_ids[]`.
  - **Правило геометрии `media_box` (`[PROPOSED: § 3.9]`):** в текущем `pdfjs-dist` BRN получает только `crop_box` (`media_box: null` на всех 24 страницах эталона). **Запрещено** копировать `crop_box` в `media_box` ради прохождения схемы. В согласованном предложении `media_box: pdfBox | null` допускает `null`, если `crop_box` заполнен (`media_box` и `crop_box` не могут быть `null` одновременно).

---

## 8. Provenance, якоря, `node_id`, `StatusEnvelope` и `AI Quarantine`

- **Происхождение (`provenance/*`):**
  - В `MIN`: `provenance/sources.json` (первичный `source.pdf` + доп. копии `A7` с SHA-256 и `size_bytes`).
  - В `FULL` (`[DEFERRED]`): `provenance/source-mapping.json` с триадой **`SOURCE + FLOW + STATE history`** (поле `tool_name` только информационное — ABB **запрещено** ветвить логику от имени OCR-движка).
- **Якоря и раздельное хеширование (`[APPROVED: D-04]` + `[PROPOSED / OPEN: Q3, Q3a]`):**
  - Блок хранит `raw_text_hash` (64-hex `SHA-256` точных байтов UTF-8 полного `raw_text`, `[IMPLEMENTED]` как `computeFullQuoteHash`).
  - `text_anchor` хранит `quote_hash` (64-hex `SHA-256` точных байтов UTF-8 среза `[char_start, char_end)`), `quote_hash_algorithm: "sha256_exact_utf8"` и **обязательное поле `target_text_layer: "raw_text" | "effective_text"`** (`Q3a`) без значения по умолчанию. **Тихая автоподмена слоя при проверке строго запрещена (`REJECT_QUOTE_HASH_UNVERIFIABLE`).**
  - *Оговорка M0.2:* корневой `nodes.json` сохраняет legacy `32-hex` `quote_hash` для обратной совместимости M0.2.
  - *Опечатка в `abb-upstream/docs/.../17_` § 4.2:* там сказано про хеш «нормализованного текста» — в согласовании (`Q3/Q3a`) приоритет за точным UTF-8 объявленного `target_text_layer` (`D-04`).
- **Жизненный цикл `node_id` (`[PROPOSED: PQA §10, BRN_ABB_CONTRACT_RECONCILIATION §3.4]`):**
  - **Факт сейчас `[IMPLEMENTED]`:** Stage 1 BRN всё ещё генерирует хрупкие `p{page}_b{idx}` и `p{page}_img{idx}`. В `rev 1` они должны быть заменены на детерминированный структурно-геометрический ключ `<prefix>_p<page4>_<hash8(entity_kind, page_index, quantized_bbox_3dp, structural_key)>` (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`), не зависящий от индекса соседа и только от текста.
  - **Отмена `TPASS` и 7 сценарных правил (`rev N → N+1`, `[PROPOSED]` / `[OPEN: PQA-OD-04]`):** неопределённый порог `TPASS` (`T_pass`) **отменён и запрещён к использованию**. Перепривязка описывается 7 сценариями: (1) `unchanged`, (2) `ocr_correction`, (3) `neighbor_changed`, (4) `moved`, (5) `split (1→N)` → **все фрагменты получают НОВЫЕ ID**, (6) `merge (N→1)` → **строго НОВЫЙ ID** (запрет тихого переиспользования `old_id`), (7) `ambiguous` → **безусловный запрет авто-переноса ID и закладок** (`UNCERTAIN` + `needs_review` + многофакторный fallback закладки `{ source_pdf_sha256, page_index, printed_page_label, bbox, raw_text_hash, quote_hash, text_excerpt }`).
  - **ВАЖНО про числа (`IoU >= 0.50/0.60/0.40`, `Jaccard >= 0.70/0.85`, `< 0.20`, `norm_bbox_distance <= 0.15`, `score_1 - score_2 >= 0.15`):** в `PQA 0.2.1-draft` все они имеют статус **`PROVISIONAL / UNCALIBRATED`**. До калибровки на реальном корпусе книг (категории 1–5) ABB и BRN **не имеют права** использовать их как утверждённый норматив для безусловного авто-переноса `node_id` *(примечание: в более ранних файлах `BRN_ABB_CHANGELOG.md` / `BRN_ABB_COMPATIBILITY_MATRIX.md` `0.15` ещё упоминался без этой оговорки — ориентироваться на уточнение `PQA 0.2.1-draft`)*.
- **`StatusEnvelope`, цвета `A2/A3` и `AI Quarantine` (`[APPROVED: A2, A3, D-05]` + `[PROPOSED: PQA §7–8]`):**
  - 4 поля (`Draft rev. 2`): `reliability_status` (`"RECOGNIZED" | "CHECKED" | "RECONSTRUCTED" | "UNCERTAIN" | "LOST"`), `processing_state` (`"PROCESSED" | "NOT_PROCESSED" | "EXTRACTION_ERROR" | "OCR_REQUIRED" | "OCR_ERROR" | "RECONCILIATION_ORPHANED"`), `auto_check` (`passed | warning | failed | not_run`), `human_verification` (`not_reviewed | confirmed | rejected | needs_review`, + `basis_source_id`).
  - **Односторонняя импликация:** `CHECKED => processing_state == "PROCESSED" && human_verification.status == "confirmed" && verified_at != null` (`auto_check: "passed"` **никогда** не даёт `CHECKED`).
  - **`LOST` (`A3`):** только подтверждённый дефект самого оригинала; несовместим с `EXTRACTION_ERROR` / `OCR_ERROR` / `RECONCILIATION_ORPHANED`.
  - **Неизменная цветовая легенда `A2/A3` (`[APPROVED]` основа, уточнение `[PROPOSED: PQA §7]`):**
    - `RECOGNIZED` = обычный текст; `CHECKED` = зелёный `[✓]` (только человек по оригиналу); `UNCERTAIN` = жёлтый `[?]` (в т.ч. неподтверждённый реконструированный фрагмент); `LOST` = красный `[!]`; тех. состояния = серо-оранжевый.
    - **Никакие новые цвета** (включая синий/фиолетовый для реконструкции или ИИ) **не назначаются без отдельного решения владельца (`[OPEN: PQA-OD-03]`)**. Факт реконструкции `[↺]`, пост-обработка инструментов `[⊕]` и гипотезы ИИ `[AI?]` моделируются ортогональными свойствами/слоем без подмены `CHECKED`.
  - **`AI Quarantine` (`[PROPOSED: PQA §8]` / `[OPEN: PQA-OD-02]`):** предложения ИИ хранятся отдельно (`ai_proposals[]` / временно `x_brn_ai_proposals`), никогда не переписывают `raw_text`, не попадают в `effective_text` в статусе `pending_review` и не выставляют `CHECKED`.

---

## 9. Пропущенные страницы и неполная реконструкция (`PQA 0.2.1-draft`)

- **Отсутствующие страницы (`2–4` стр. допускаются в выпуске `[PROPOSED: PQA §5–6]` / `[OPEN: PQA-OD-02]`):**
  - Физическое отсутствие 2–4 страниц в скане не является основанием браковать всю книгу.
  - **Запрещено синтезировать текст** отсутствующих страниц или вставлять догадки ИИ в `raw_text` / `effective_text`.
  - `page_index` остаётся плотным индексом физически присутствующих страниц `source.pdf` (`0..page_count-1`), а `printed_page_label` сохраняет подлинную печатную нумерацию без сдвига (например, `"45"` → `"47"`).
  - Разрывы регистрируются в `missing_page_gaps[]` (`blank_or_ornamental_gap`, `illustration_or_plate_gap`, `content_interrupting_gap`).
  - **Запрет тихой склейки:** разорванные фразы на границе пропуска не склеиваются; фиксируется явный маркер `continuity_break` (в переходе `v1.0` через `reports/pqa-report.json` / `x_brn_continuity_break`, без ломки строгих схем до `MINOR 1.1`), который ридер ABB выводит как системную плашку разрыва оригинала.
- **Неполная реконструкция и защита от «усреднённой лжи»:**
  - **`[APPROVED: A6]`:** `reports/readiness-report.json` хранит ровно **7 независимых групп метрик** (`source_integrity`, `text_completeness`, `structure_and_toc`, `special_objects`, `grounding_and_links`, `verification_coverage`, `metadata_and_classification`) и **строго запрещает** поля вроде `overall_percent` / `overall_score` (`[IMPLEMENTED]` в `productionValidator.ts:38-44`).
  - **Три оси PQA `[PROPOSED: PQA §2–4]`:** (1) Полнота исходного материала, (2) Качество реконструкции BRN (7 измерений, включая `Semantic Continuity`), (3) Пригодность под один из **5 профилей литературы**: *Простой текст*, *Художественная/публицистика*, *Научно-популярная*, *Учебная*, *Справочная/техническая/нормативная*.
  - **Защита формул и таблиц:** в профилях 3–5 дефекты формул/таблиц/единиц измерения вызывают `Hard Blocker` (`CONDITIONAL_REVIEW_REQUIRED` или `NOT_SUITABLE`), даже при 98–100% чистой прозы. Напротив, локальный шум в колонтитулах/предисловии не обнуляет всю книгу.
  - **`[OPEN: PQA-OD-01]`:** выпуск аналитики PQA через отдельный опциональный `reports/pqa-report.json` (вердикты `SUITABLE | SUITABLE_WITH_WARNINGS | CONDITIONAL_REVIEW_REQUIRED | NOT_SUITABLE` и `blockers[]`) требует утверждения владельца.

---

## 10. Работа с опциональным `search.db`

- **Статус в контракте:** строго **опциональный (`OPT`)** во всех тирах (`minimal`, `full`, `extended`) `[PROPOSED: 17_, 19_, BRN_ABB_CONTRACT_RECONCILIATION §3.13]` / `[OPEN: OD-03]`.
- **Реализация в BRN `[IMPLEMENTED]` (`src/lib/bpkg/searchIndexBuilder.ts`):**
  - Формат: SQLite3 + FTS5, `schema_version = "1.1.0"` в таблице `metadata`.
  - Таблицы: `metadata (key, value)`, `documents (node_id, title, body, yo_folded, node_type, page_index, ...)`, `search_fts` (виртуальная FTS5-таблица с `tokenize = 'unicode61 remove_diacritics 0'`, индексация с `ё → е` только в поисковом представлении по `BRN-DEC-08`).
  - В ZIP пишется методом **`STORE` (`method === 0`)** в корень как `search.db` (и должен объявляться как `"search_fts5"` в `capabilities[]` + `paths.search_db`).
- **Поведение ABB при отсутствии `search.db` (`[OPEN: OD-03]`):**
  - Если `search.db` отсутствует (и `"search_fts5"` не заявлена в `capabilities`), пакет **НЕ отклоняется**.
  - Варианты по `OD-03`: либо ABB детерминированно строит собственный FTS5-индекс из готового `content/book-source.json` (+ `structures/*.json` в `full`) — *рекомендуемый вариант*, либо отключает поиск с явным предупреждением (`INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`). В обоих случаях ABB не имеет права требовать повторного OCR.

---

## 11. Результаты реального испытания `.bpkg` в `ABB_SANDBOX`

Проверено автономным скриптом [`ABB_SANDBOX/scripts/verify-production-bpkg.mjs`](./scripts/verify-production-bpkg.mjs) на двух реальных пакетах Stage 1 из `examples/fixtures/intro_mechanics_test_book.pdf` (24 стр.) (`[IMPLEMENTED]`):
- `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.bpkg` (**`9,568,343` байт**, `21` запись в ZIP, **с `search.db`**).
- `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.no_search.bpkg` (**`9,248,712` байт**, `20` записей в ZIP, **без `search.db`**).

Итоги (подробнее в [`ABB_SANDBOX/SANDBOX_COMPATIBILITY_REPORT.md`](./SANDBOX_COMPATIBILITY_REPORT.md)):
1. **Функциональная приёмка и данные — `PASS` (оба пакета):** безопасный ZIP (`STORE`/`DEFLATE`), `package-integrity.json` без self-hash (`0` ошибок), `source.pdf` в `STORE` (`%PDF-`) + `tripleShaMatch: true`, `283` блока с полным текстом (`blocksOver320Chars: 6`, `maxRawTextLength: 551`, `never_truncate`), строгий `reading_order` `0..282`, `11` разделов в `toc.json`, все `24` страницы в `page-map.json`, все `bbox` в `[0..1]`, `humanConfirmedCount: 0`, `search.db` (`STORE`, `v1.1.0`, `237` записей, запрос `'механика'` вернул `2` хита; в `no_search` чисто отсутствует).
2. **Политика и данные — `PARTIAL`:** `283` последовательных `node_id` (`p{page}_b{idx}`), `24` страницы с `media_box: null` при заполненном `crop_box`, неформализованная на стороне схем ABB таблица `search.db`.
3. **Строгая проверка `Ajv2020` против схем `ABB Draft rev. 2` — `FAIL` (оба пакета):**
   - `package-meta.json`: `21` / `19` ошибок (`package_variant` vs `brn_variant_compat`, `"ocr_required"` vs `"production"|"working"`, `"toc"` / `"search_fts5"`, лишние поля).
   - `content/book-source.json`: `19,060` / `19,060` ошибок (`format_version` vs `schema_version`, `normalized_text` vs `effective_text`, `role_tag: null`, `anchors[].kind`, старый `StatusEnvelope`, вложенные `*_summary`).
   - `navigation/page-map.json`: `122` / `122` ошибок (`media_box: null`, `coverage_class`, `recommended_action` и др.).
   - `passport/metadata.json`: `12` / `12` ошибок (`bibliography` vs `bibliographic`, структура массивов, `reconstruction_passport`).
   - `provenance/sources.json`: `14` / `14` ошибок (`primary_source_id`, `role: "primary_pdf"`, ключи путей).
   - `reports/readiness-report.json`: `11` / `11` ошибок (`metrics_groups`, `completeness_tier`, `consumer_warnings[]`).
4. **Непроверяемо в контейнере:** импорт в `book_content.db` / `Room`, Android UI/Reflow, рендеринг `source.pdf` + подсветка `bbox` с `rotation_deg`, сборка и запуск APK (нет кода ABB, Android SDK и Gradle).

---

## 12. Текущее фактическое состояние `abb-upstream`

На зафиксированном в [`ABB_SANDBOX/UPSTREAM_MANIFEST.json`](./UPSTREAM_MANIFEST.json) коммите **`4c4f97e7bec30d3b806a464e74c8ee30e93fef07`**:
- **Кода ABB нет (`upstream_runtime_code_present: false`):** в upstream-репозитории присутствуют только архитектурные документы, `DECISIONS_LOG.md`, 13 JSON Schema (`Draft 2020-12 rev. 2`) + `README.md` и пустая 116-байтная заглушка `src/App.tsx`. Импортёр `.bpkg`, `Book IR`, `book_content.db`, `BNE`, Android/Kotlin/Compose-проект и генератор APK **отсутствуют**.
- **Важное ограничение локального снимка `ABB_SANDBOX/abb-upstream/`:** сюда перенесены только `README.md`, `CHANGELOG.md`, `docs/03_BOOKPACKAGE_CONTRACT/*`, `docs/10_DECISIONS/*`, `schemas/README.md` и `schemas/production-bpkg-v1.0.0-draft/*`. Документы upstream ABB `01_`, `02_`, `04_BOOK_CLASSIFICATION/14_BOOK_CLASSIFICATION_AND_PROFILING.md`, `05_`..`09_`, `15_`, `research/` и `src/App.tsx` в этом workspace отсутствуют — в самой сессии ABB они должны браться из собственного репозитория ABB!

---

## 13. Ограничения, известные дефекты, открытые вопросы и запреты для ABB

### 13.1. Известные дефекты и пробелы
- **Реестр BRN → ABB (`GAP-01..GAP-21`):** Stage 1 закрыл `GAP-01` (полный текст), частично `GAP-04` (6 файлов без `FULL`-схем), частично `GAP-05`/`GAP-06` и `GAP-10`. Остаются открытыми до `Draft rev. 3` / Этапа 2: `GAP-02` (структуры таблиц/единицы/кропы), `GAP-03` (формулы/LaTeX/кропы), `GAP-07` (`cover.*`, `assets/catalog.json`), `GAP-08` (граф `relations`), `GAP-09` (`p{page}_b{idx}` → устойчивые `node_id` + `id-aliases.json`), `GAP-11` (лимит `safeZip.ts` 128 МБ / 512 записей — ABB обязан использовать потоковый ZIP), `GAP-12` (`ISS-01..ISS-12` в M0.2), `GAP-13`/`GAP-14`/`GAP-15` (раздельная классификация, ББК/УДК, полная библиография), `GAP-17` (`semantic_title`/`description`), `GAP-21` (`SOURCE+FLOW+STATE`).
- **Дефекты `ABB Draft rev. 2`:** жёсткий `media_box != null` провоцирует выдумывание `/MediaBox`; `publication_types.minItems: 1` провоцирует заглушку `"unknown"`; урезаны поля `textAnchor` (`quote_hash_algorithm`, `source_block_id`, `segment_index`) и `basis_source_id`; `^x_` отсутствует на вложенных объектах; `relations-ext.schema.json` потенциально конфликтует с M0.2 `relations.json`; в `17_` § 4.2 осталась опечатка про «нормализованный» текст для `quote_hash`.
- **Некалиброванные пороги PQA:** числовые пороги `node_id` (§ 8) являются `PROVISIONAL / UNCALIBRATED`.

### 13.2. Открытые вопросы, требующие решения владельца (`[OPEN]`)
- **Синхронизация контракта Stage 1 ↔ `Draft rev. 3` (`BRN-PROP-11`):** `Q1` (`package_variant` vs `brn_variant_compat`), `Q2` (`production_readiness` vs `reconstruction_state`), `Q3`/`Q3a` (`raw_text_hash` + `quote_hash` + обязательный `target_text_layer` без подмены слоя), `Q4` (`structure_ref` / `asset_refs` / `caption` vs `*_summary` в `minimal`), `Q5`/`OD-03` (`search.db` опциональна + индексация `book-source.json` в ABB), `Q6`/`SD-03` (сквозной `^x_` + 3-режимный SemVer).
- **Решения ABB (`DECISIONS_LOG.md` ABB):** `OD-01` (Kotlin/Compose vs Flutter, `DEFERRED`), `OD-02` (TypeScript/Node vs Kotlin/JVM для CLI, `DEFERRED`), `OD-03` (поиск без `search.db`), `OD-04` (API-ключи опц. ИИ, `DEFERRED`), `OD-05` (`applicationId`/keystore, `DEFERRED`), `OD-06` (`--allow-working` для `production_readiness: "working"`), `OD-07` (передача `GAP`/`ISS` в BRN), `SD-01..SD-06` (вкл. `SD-05`: `REJECT` или `WARN` для сжатого `source.pdf`), `ISS-01..ISS-12` (M0.2.1).
- **Решения PQA (`BRN-PROP-06..10`):** `PQA-OD-01` (`reports/pqa-report.json` вне `A6` `readiness-report.json`), `PQA-OD-02` (`continuity_break` и `AI Quarantine` в `x_brn_*` vs `MINOR 1.1`), `PQA-OD-03` (поведение при `publication_types: []` и не-цветовое оформление `[↺]`/`[AI?]`/`[⊕]`), `PQA-OD-04` (калибровка порогов `node_id` и блокеров профилей на реальных книгах).

### 13.3. Решения, которые ABB ЗАПРЕЩЕНО менять самостоятельно
1. **Неизменяемые принципы `[APPROVED]`:** `A1` (`source.pdf` обязателен во всех производственных `.bpkg`), `A2` (`CHECKED` и зелёный цвет = **строго только** проверка человеком по оригиналу), `A3` (`LOST` и красный цвет = **строго только** подтверждённый дефект оригинала, не тех. сбой), `A4` (отклонение `.brn-workspace.zip` и M0.2 `compact`), `A6` (7 независимых групп в `readiness-report.json` без единого взвешенного %), `A7` (происхождение доп. PDF и `basis_source_id`), `ABB-D01..05` (независимый репозиторий ABB, запрет дублирования OCR/парсинга PDF, запрет изменения `.bpkg`), `BRN-DEC-02`/`04`/`08` (неизменяемый `raw_text`, разделение Read-Only `.bpkg` и Read-Write `Room`), `D-04` (`64-hex` SHA-256 по точному UTF-8), `D-05` (запрет авто-`confirmed`), `D-06` (заморозка корневого M0.2 массива `relations.json`).
2. **Жёсткие запреты поведения ABB:**
   - нельзя добавлять новые цвета статуса (например, синий/фиолетовый) вместо ортогональных флагов без явного решения владельца;
   - нельзя синтезировать текст отсутствующих страниц, тихо склеивать разрывы `continuity_break` или скрывать предупреждения `"working"`/`OCR_REQUIRED`;
   - нельзя выполнять «тихий fallback» между `raw_text` и `effective_text` при проверке `quote_hash`;
   - нельзя автоматически переносить читательские закладки при неоднозначном сопоставлении `node_id` или неразрешённом `split`;
   - нельзя использовать некалиброванные (`PROVISIONAL / UNCALIBRATED`) пороги как утверждённый норматив до калибровки на реальных книгах;
   - нельзя включать ответы ИИ или `ai_hypothesis` в основной текст книги.

---

## 14. Ближайшие шаги для развития ABB (без самовольного старта кода)

1. **Проверить локальные upstream-документы ABB:** в сессии самого репозитория `Android-Book-Builder-ABB` сопоставить этот handover-контекст с файлами, отсутствующими в снимке BRN (в первую очередь `docs/04_BOOK_CLASSIFICATION/14_BOOK_CLASSIFICATION_AND_PROFILING.md`, `docs/02_ARCHITECTURE/*`, `docs/05_ANDROID_APPLICATION/*`, `docs/06_BUILD_PIPELINE/*`, `docs/08_GAPS_AND_PROPOSALS/*`).
2. **Дождаться утверждения владельцем открытых вопросов (`Gate` перед кодом):** `Q1–Q6` (`Q3a`), `OD-03`, `OD-06`, `SD-03`, `SD-05`, `PQA-OD-01..04`.
3. **После утверждения выпустить `Draft rev. 3` схем и обновить доки ABB:** внести 6 точечных правок в JSON Schema (`ABB_SANDBOX/BRN_ABB_JOINT_INTEGRATION_PLAN.md` § 8 фаза `D2`), перенести 3 документа из `ABB_SANDBOX/doc_proposals/abb/` в `docs/03_BOOKPACKAGE_CONTRACT/` ABB, синхронизировать `17_` § 4.2 и `19_`, обновить `ABB_SANDBOX/UPSTREAM_MANIFEST.json`.
4. **Дождаться синхронизации BRN Stage 1 и `PASS` в `ABB_SANDBOX`:** получить 2 эталонных `.bpkg` (`0` ошибок `Ajv2020`, `0` последовательных `p{page}_b{idx}`, пройденный `D-04` и `StatusEnvelope`).
5. **Только после закрытия `OD-01` / `OD-02` / `OD-05` начать `ABB-1` (реализация станка ABB):** потоковый ZIP-импортёр `Fail Closed` (`BPKG_IMPORT_VALIDATION.md`) + `Book IR` / `book_content.db` + локальный FTS5-индексатор (если утверждён по `OD-03`) + затем прототип Android UI (Jetpack Compose, PDF Viewer + `bbox`, `Room`) и APK Builder.
