# Таблица соответствия: `BRN current → BPKG v1.0.0 → ABB internal`

> **Статус:** `PROPOSED / FOR OWNER REVIEW`  
> **Источники:** BRN (`src/lib/bpkg/productionTypes.ts`, `productionExporter.ts`), ABB `main` `13839cdfd9c60d4c372745b6bd8218627666fa62` (`schemas/production-bpkg-v1.0.0-draft/`, `src/prototype/types.ts`).  
> Обозначения типа маппинга: `DIRECT` (без изменений), `RENAME` (переименование ключа/enum), `DERIVE` (вычисляемое поле), `WRAP` (изменение вложенности), `KEEP_OPTIONAL` (опциональное сохранение в v1), `PROPOSED_NEW` (новое поле контракта).

## 1. `package-meta.json`

| Поле BRN (текущее) | Поле `BPKG v1.0.0` | Поле ABB (внутр. / Draft rev. 2) | Преобразование | Потеря данных | Обязат. | Риск |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `format_version` | `schema_version` | `format_version` (Draft) / `schemaVersion` (IR) | `RENAME` (единообразие во всех 6 файлах) | Нет | Обяз. | Средний |
| `book_id` | `book_id` | `book_id` | `DIRECT` | Нет | Обяз. | Низкий |
| `package_kind` | `package_kind` | `package_kind` (`"production"`) | `DIRECT` | Нет | Обяз. | Низкий |
| `package_variant` | `package_variant` | `brn_variant_compat` | `RENAME` на стороне ABB | Нет | Обяз. | Низкий |
| `completeness_tier` | `completeness_tier` | `completeness_tier` | `DIRECT` | Нет | Обяз. | Низкий |
| `production_readiness` (`ready\|working\|ocr_required\|incomplete`) | `production_readiness` (то же) | `["production","working"]` (Draft) → расширить | `RENAME`/расширение enum ABB | Устраняет потерю `ocr_required`! | Обяз. | **Высокий** |
| `package_revision` | `package_revision` | `package_revision` | `DIRECT` | Нет | Обяз. | Низкий |
| `created_at` | `created_at` | `created_at` | `DIRECT` | Нет | Обяз. | Низкий |
| `source_pdf_included` | `source_pdf_included` | *(вычислялось из `sources.json`)* | `DIRECT` | Нет | Обяз. | Низкий |
| `source_pdf_sha256` | `source_pdf_sha256` | *(бралось из `sources.json`)* | `DIRECT` | Нет | Обяз. | Низкий |
| `search_db_included` | `search_db_included` | *(наличие `search.db`)* | `DIRECT` | Нет | Обяз. | Низкий |
| `relations_format` | `relations_format` | *(константа M0.2)* | `DIRECT` | Нет | Обяз. | Низкий |
| `quote_hash_policy` | `quote_hash_policy` | *(константа D-04)* | `DIRECT` | Нет | Обяз. | Низкий |
| `human_verification_enum` | *(убрано из обязат.; задано схемой)* | — | Устранение дубля (либо `x_human_verification_enum`) | Нет | Нет | Низкий |
| `capabilities` (`search_db`, `passport`, ...) | `capabilities` (расширенный общий enum) | `capabilities` (добавить `search_db`, `passport`, `provenance`, `readiness_report`; снять обяз. `toc` для книг без TOC) | `DIRECT` (расширить enum ABB) | Нет | Обяз. | Средний |
| `producer.extraction_version` | `producer.extraction_version` (`nullable`) | `producer.build_ref` (`nullable`) | `KEEP_OPTIONAL` | Нет | Опц. | Низкий |

## 2. `content/book-source.json`

| Поле BRN (текущее) | Поле `BPKG v1.0.0` | Поле ABB (внутр. / Draft rev. 2) | Преобразование | Потеря данных | Обязат. | Риск |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `format_version` | `schema_version` | `schema_version` | `RENAME` | Нет | Обяз. | Низкий |
| `book_id` | `book_id` | `book_id` | `DIRECT` | Нет | Обяз. | Низкий |
| `source_pdf_sha256` | `source_pdf_sha256` | *(не было в Draft)* | `KEEP_OPTIONAL`→обяз. | Нет | Обяз. | Низкий |
| `text_truncation_policy` | `text_truncation_policy` | `text_truncation_policy` | `DIRECT` | Нет | Обяз. | Низкий |
| `quote_hash_policy` | `quote_hash_policy` | *(не было в Draft)* | `DIRECT` | Нет | Обяз. | Низкий |
| `blocks[].node_id` | `node_id` | `node_id` | `DIRECT` (политика стабильных ID — отд. решение) | Нет | Обяз. | Средний |
| `blocks[].kind` | `kind` | `kind` (24 значения) | `DIRECT` | Нет | Обяз. | Низкий |
| `blocks[].reading_order` | `reading_order` | `reading_order` | `DIRECT` | Нет | Обяз. | Низкий |
| `blocks[].page_index` | `page_index` | *(извлекалось из `anchors`)* | `DIRECT` | Нет | Обяз. | Средний |
| `blocks[].printed_page_label` | `printed_page_label` (`nullable`) | *(извлекалось из `anchors`)* | `DIRECT` | Нет | Опц. | Низкий |
| `blocks[].parent_node_id` | `parent_node_id` (`nullable`) | `parent_node_id` | `DIRECT` | Нет | Опц. | Низкий |
| `blocks[].section_title` | `section_title` (`nullable`) | `semantic_title` / `sectionTitle` | `DIRECT` | Нет | Опц. | Низкий |
| `blocks[].heading_level` | `heading_level` (`1..6 \| null`) | `heading_level` | `DIRECT` | Нет | Опц. | Низкий |
| `blocks[].role_tag` (`enum \| null`) | `role_tag` (`enum \| null`) | `role_tag` (разрешить `null`, default `"body"` в адаптере) | `DIRECT` | Нет | Опц. | **Высокий** |
| `blocks[].language` | `language` (`bcp47 \| null`) | `language` (разрешить `"und"`) | `DIRECT` | Нет | Опц. | Низкий |
| `blocks[].raw_text` | `raw_text` (`string`) | `raw_text` | `DIRECT` | Нет | Обяз. | Низкий |
| `blocks[].raw_text_hash` | `raw_text_hash` (64-hex) | *(не было в Draft)* | `DIRECT` | Нет | Обяз. | Низкий |
| `blocks[].normalized_text` | `normalized_text` (`nullable`) | `effective_text = normalized_text ?? raw_text` | `DERIVE` в ABB | Нет | Опц. | **Высокий** |
| `blocks[].normalized_text_sha256` | `normalized_text_sha256` (`nullable`) | *(не было в Draft)* | `KEEP_OPTIONAL` | Нет | Опц. | Низкий |
| `blocks[].text_diff_kind` | `text_diff_kind` (`nullable`) | *(не было в Draft)* | `KEEP_OPTIONAL` | Нет | Опц. | Низкий |
| `blocks[].dehyphenation_count` | `dehyphenation_count` | `dehyphenation_edits` (детали на Этапе 2) | `KEEP_OPTIONAL` | Смещения есть только в ReaderDoc | Опц. | Низкий |
| `blocks[].source_block_ids` | `source_block_ids` | `sourceBlockIds` / `x_source_block_ids` | `KEEP_OPTIONAL` | Нет | Опц. | Низкий |
| `blocks[].table_summary` | `table_summary` (`nullable`) | `structure_ref` (Этап 2) | `KEEP_OPTIONAL` | Нет | Опц. | Средний |
| `blocks[].formula_summary` | `formula_summary` (`nullable`) | `structure_ref` (Этап 2) | `KEEP_OPTIONAL` | Нет | Опц. | Средний |
| `blocks[].figure_summary` | `figure_summary` (`nullable`) | `asset_refs` (Этап 2) | `KEEP_OPTIONAL` | Нет | Опц. | Средний |
| `anchors[].kind` (`page\|region\|text`) | **`page_anchor\|region_anchor\|text_anchor`** | `page_anchor\|region_anchor\|text_anchor` | **`RENAME` в BRN** | Нет | Обяз. | **Критический** |
| `anchors[].segment_index`, `printed_page_label`, `source_block_id`, `quote_hash_algorithm` | Явно включены в `v1.0.0` | *(в Draft отсутствовали / запрещались `additionalProperties: false`)* | Расширить ABB schema | Нет | Опц. | **Критический** |
| **`status` (`StatusEnvelope`)** | `processing_state` (`snake_case`) + `auto_check` (`geometry`, `encoding_warning`, `classification_source`, `notes`, опц. `checked_at`) + `human_verification` (`status`, `reviewer`, `reviewed_at`, `basis_source_id`, `note`) | Draft использовал `UPPERCASE` + `reliability_status` (вычисляется из `processing_state` + `human_verification.status`!) | `DERIVE` `reliability_status` в адаптере ABB | Нет (строже и проще) | Обяз. | **Критический** |

*Спецификация отображения `human_verification.status` и вычисления `reliability_status` в ABB (код ABB не изменялся):*

| Вход (`human_verification.status` / `processing_state`) | Статус ABB (`reliability_status`) | Смысл и визуальное представление | Включать в чтение по умолчанию |
| :--- | :---: | :--- | :---: |
| `confirmed` (только при `processing_state: processed` + не-пробельный `reviewer` + `reviewed_at`) | **`CONFIRMED`** *(в Draft rev. 2: `CHECKED`)* | Проверено и подтверждено человеком; отдельный спокойный индикатор подтверждения | Да |
| `rejected` | **`REJECTED`** *(**запрещено подменять на `UNCERTAIN`!**)* | Проверено человеком и **отклонено** (ошибочное извлечение/артефакт/неверный блок); отдельный контрастный бейдж «Отклонено», доступен через фильтр/историю, скрывается из чистового чтения | **Нет** |
| `confirmed_lost` (не-пробельный `reviewer` + `reviewed_at`) | **`LOST`** | Подтверждённая человеком утрата фрагмента в оригинальном материале; явная карточка «Утрачено» | Да (как честный маркер пропуска) |
| `reconstructed` | **`RECONSTRUCTED`** | Восстановленный человеком фрагмент (непрямая цитата из PDF); отдельная метка реконструкции | Да (с пометкой источника) |
| `uncertain` **или** `processing_state ∈ {ocr_required, partial, failed, not_processed}` | **`UNCERTAIN`** | Неясный или технически не завершённый результат (человеком не подтверждён и не отклонён); предупредительный индикатор | Да (с предупреждением) |
| `not_reviewed` и `processing_state === processed` | **`NOT_REVIEWED`** *(машинный слой: `RECOGNIZED`)* | Автоматическое извлечение, **проверка человеком не проводилась**; нейтральный бейдж без ложного «проверено» | Да |

Приоритет оценки (сверху вниз): `confirmed` → `rejected` → `confirmed_lost` → `reconstructed` → `uncertain` / незавершённый `processing_state` → `not_reviewed`.

## 3. `navigation/page-map.json`

| Поле BRN (текущее) | Поле `BPKG v1.0.0` | Поле ABB (внутр. / Draft rev. 2) | Преобразование | Потеря данных | Обязат. | Риск |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `format_version` | `schema_version` | `schema_version` | `RENAME` | Нет | Обяз. | Низкий |
| `book_id`, `page_count` | `book_id`, `page_count` | `book_id`, `page_count` | `DIRECT` | Нет | Обяз. | Низкий |
| `pages[].media_box` (`null` в 24/24 и 248/248!) | `media_box` (`pdfBox \| null`) | `media_box` (разрешить `null`!) | `DIRECT` | Нет | Обяз. (`nullable`) | **Критический** |
| `pages[].crop_box` | `crop_box` (`pdfBox \| null`) | `crop_box` (`nullable`) | `DIRECT` | Нет | Обяз. (`nullable`) | Низкий |
| `pages[].coverage_class` (`digital_text\|scanned_page\|corrupted_text_layer\|mixed_page\|unknown`) | `coverage_class` (+ `blank`) | `text_layer\|ocr_layer\|hybrid\|image_only\|blank\|unprocessed` | Единый enum с `corrupted_text_layer` | Устраняет потерю `corrupted_text_layer`! | Обяз. | **Высокий** |
| `pages[].recommended_action`, `has_text_layer`, `has_encoding_warning` | Включены как опциональные | *(запрещались в Draft)* | Расширить ABB schema | Нет | Опц. | Средний |
| `toc_navigation[]` | `toc_navigation[]` (опц.) | *(не было в Draft)* | `KEEP_OPTIONAL` | Нет | Опц. | Низкий |

## 4. `passport/metadata.json`

| Поле BRN (текущее) | Поле `BPKG v1.0.0` | Поле ABB (внутр. / Draft rev. 2) | Преобразование | Потеря данных | Обязат. | Риск |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `format_version` | `schema_version` | `schema_version` | `RENAME` | Нет | Обяз. | Низкий |
| *(отсутствовало)* | `missing_fields_policy: "preserve_null_never_fabricate"` | `missing_fields_policy` | `PROPOSED_NEW` в BRN | Нет | Обяз. | Низкий |
| `bibliography` (`title`, `authors`, `language`, `languages`, nullable `publisher/year/edition/isbn`) | `bibliography` (те же поля + опц. `subtitle`) | `bibliographic` (`original_language`) | `WRAP`/`RENAME` в адаптере ABB | Нет | Обяз. | Средний |
| `classification.{publication_types, subject_domains, topics, bibliographic_classifications}` | `classification` (**без `minItems: 1`!**) | Корневые массивы в Draft (`minItems: 1` на `publication_types` — **снять!**) | `WRAP` + разрешить `[]` | Нет | Обяз. (`[]` ok) | **Высокий** |
| `cover` (`ORIGINAL_COVER \| GENERATED_COVER \| NO_COVER`) | `cover` (`nullable`) | `coverProvenance` (`src/prototype/coverProvenance.ts`) | `DIRECT` | Нет | Опц. | Низкий |
| `source_pdf_sha256` | `source_pdf_sha256` | *(бралось из `sources.json`)* | `DIRECT` | Нет | Обяз. | Низкий |
| `reconstruction_disclaimer` | `reconstruction_disclaimer` | `reconstruction_passport.disclaimer` | `WRAP` в адаптере ABB | Нет | Обяз. | Низкий |

## 5. `provenance/sources.json`

| Поле BRN (текущее) | Поле `BPKG v1.0.0` | Поле ABB (внутр. / Draft rev. 2) | Преобразование | Потеря данных | Обязат. | Риск |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `format_version` | `schema_version` | `schema_version` | `RENAME` | Нет | Обяз. | Низкий |
| *(отсутствовало)* | `primary_source_id` | `primary_source_id` | `PROPOSED_NEW` в BRN (`sources.find(primary_original).source_id`) | Нет | Обяз. | Низкий |
| `sources[].role` (`primary_original`) | `primary_original \| supplementary_original \| ...` | `primary_pdf` | `RENAME` в адаптере ABB | Нет | Обяз. | Средний |
| `sources[].archive_path`, `included_in_archive`, `file_name` | Те же поля (+ опц. `description`) | `file_path`, `embedded`, `description` | `RENAME` в адаптере ABB | Нет | Обяз. | Средний |

## 6. `reports/readiness-report.json`

| Поле BRN (текущее) | Поле `BPKG v1.0.0` | Поле ABB (внутр. / Draft rev. 2) | Преобразование | Потеря данных | Обязат. | Риск |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: |
| `format_version` | `schema_version` | `schema_version` | `RENAME` | Нет | Обяз. | Низкий |
| `source_pdf_sha256` | `source_pdf_sha256` | *(не было)* | `DIRECT` | Нет | Обяз. | Низкий |
| `production_readiness` | `ready\|working\|ocr_required\|incomplete` | `["production","working"]` (Draft) → расширить | `RENAME`/расширение | Устраняет потерю `ocr_required`! | Обяз. | **Высокий** |
| `metrics` (7 групп BRN) | `metrics` (7 групп BRN, запрет единого `%`) | `metrics_groups` (7 групп ABB, запрет единого `%`) | `WRAP`/`DERIVE` в адаптере ABB | Нет | Обяз. | Средний |
| `diagnostics` (`nullable`) | `diagnostics` (`nullable`) | *(не было в Draft)* | `KEEP_OPTIONAL` | Нет | Опц. | Низкий |
| `warnings[]`, `errors[]` | `warnings[]`, `errors[]` | `consumer_warnings[]`, `missing_capabilities[]` | `WRAP` в адаптере ABB | Нет | Обяз. | Средний |
