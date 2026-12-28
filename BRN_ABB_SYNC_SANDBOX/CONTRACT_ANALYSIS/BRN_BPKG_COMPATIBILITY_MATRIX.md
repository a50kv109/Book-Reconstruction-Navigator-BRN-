# BRN ↔ ABB — Матрица совместимости `.bpkg`

> **Статус:** `BRN-ABB-INTEGRATION-REVIEW — ANALYSIS ONLY / FOR OWNER REVIEW`  
> **Источники сверки:**  
> - Реальные пакеты BRN `Stage 1` в [`../BPKG_FIXTURES/`](../BPKG_FIXTURES/), измеренные скриптом [`../TEST_RESULTS/run-empirical-sync-check.mjs`](../TEST_RESULTS/run-empirical-sync-check.mjs) → [`../TEST_RESULTS/EMPIRICAL_CHECK_RESULTS.json`](../TEST_RESULTS/EMPIRICAL_CHECK_RESULTS.json) (`2026-12-28T16:27:23.594Z`).  
> - Схемы ABB `Draft rev. 2` в [`../ABB_SNAPSHOT/schemas/production-bpkg-v1.0.0-draft/`](../ABB_SNAPSHOT/schemas/production-bpkg-v1.0.0-draft/).  
> - **Честное ограничение проверки:** живой валидатор `Ajv2020` в этом контейнере **не запускался** (`ajvRuntimeAvailable: false`, так как `ABB_SANDBOX/node_modules` не установлен). Ниже приведены результаты прямой структурной сверки (`directRev2ContractAudit`) против `ABB_SNAPSHOT`, а исторические счётчики `Ajv2020` из `ABB_SANDBOX/SANDBOX_COMPATIBILITY_REPORT.md` выделены отдельно.

---

## 1. Сводка исторических счётчиков `Ajv2020` (справочно, `ABB_SANDBOX`)

| Файл пакета | Ошибок `Ajv2020` (с `search.db`) | Ошибок `Ajv2020` (без `search.db`) | Примечание |
| :--- | :---: | :---: | :--- |
| `package-meta.json` | `21` | `19` | Лишние корневые ключи, `production_readiness`, `capabilities[]`. |
| `content/book-source.json` | `19,060` | `19,060` | `effective_text`, `role_tag: null`, `anchor.kind`, `reliability_status`, `*_summary`. |
| `navigation/page-map.json` | `122` | `122` | `format_version`, `media_box: null`, `coverage_class`, лишние поля страницы. |
| `passport/metadata.json` | `12` | `12` | Вложенная структура, `publication_types.minItems: 1` (баг схемы ABB). |
| `provenance/sources.json` | `14` | `14` | `primary_source_id`, `role`, имена полей записи источника. |
| `reports/readiness-report.json` | `11` | `11` | Корневые ключи и 6 из 7 имён групп метрик. |
| **ИТОГО** | **`19,240`** | **`19,238`** | Исторический отчёт по тем же схемам `Draft rev. 2`. |

---

## 2. Построчная матрица совместимости (`BRN Stage 1` vs `ABB Draft rev. 2` vs проект `Draft rev. 3`)

### 2.1. Контейнер, корень M0.2 и бинарные активы

| Элемент | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` (`Gate 0`) | Статус |
| :--- | :--- | :--- | :--- | :---: |
| `source.pdf` | Обязательный, `4,644,777` B, ZIP method `0` (`STORE`), SHA-256 во всех отчётах | Обязательный, `STORE`, SHA-256 | Без изменений (`A1`, `G0-07` по `DEFLATE`) | `ALREADY IMPLEMENTED` |
| `relations.json` | Массив `[]` (`2` B, method `0`, `D-06`) | В папке схем лежит конфликтующий `relations-ext.schema.json` (обёртка) | `relations.json` остаётся массивом M0.2; обёртка → `DEFERRED` (`G0-10`) | `ALREADY IMPLEMENTED` *(в BRN)* / `OWNER DECISION REQUIRED` *(в ABB)* |
| `search.db` | Опциональный, SQLite FTS5 `v1.1.0`, `319,488` B, method `0`, `237` док. | Не описан явно в корне, конфликт `PROP-05` | `OPT`, корневой путь `search.db`, capability `search_fts5` (`G0-06`, `G0-11`) | `SUPPORTED WITH LIMITATIONS` |
| `assets/page_XXX_img_0.png` | `7` PNG (`4,507,060` B, method `0`) | Ожидаются ссылки через `asset_refs[]` | Сохраняются; `assets/catalog.json` отложен в `FULL` | `ALREADY IMPLEMENTED` |
| `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `package-integrity.json` | Создаются (`toc.json` = `11` разделов, `nodes.json` = `338,875` B) | Совместимость через заморозку M0.2 (`BRN-DEC-10`) | Без ломки M0.2 | `ALREADY IMPLEMENTED` |

### 2.2. `package-meta.json` (прямая сверка `EMPIRICAL_CHECK_RESULTS.json`)

| Поле / правило | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` | Статус |
| :--- | :--- | :--- | :--- | :---: |
| `package_variant` | `"production_lite"` | Ожидает опциональный `brn_variant_compat` | Обязательно вместе с `completeness_tier` (`G0-01b`(А)) | `OWNER DECISION REQUIRED` |
| `completeness_tier` | `"minimal"` | `"minimal" \| "full" \| "extended"` | `"minimal" \| "full" \| "extended"` | `ALREADY IMPLEMENTED` |
| Лишние корневые ключи (`7`) | `package_variant`, `source_pdf_included`, `source_pdf_sha256`, `search_db_included`, `relations_format`, `quote_hash_policy`, `human_verification_enum` | Запрещены (`additionalProperties: false`) | Часть в ядро (`package_variant`), остальное удалить или `x_brn_*` (`G0-09`) | `REQUIRED CHANGE` |
| `production_readiness` | `"ocr_required"` | Только `"production" \| "working"` | `"production" \| "working"`, а OCR → `reconstruction_state` (`G0-02b`(А)) | `REQUIRED CHANGE` |
| `capabilities[]` (с `search.db`) | `source_pdf`, `full_text`, `page_map`, `passport`, `provenance`, `readiness_report`, `search_db` | Нет `"toc"`; запрещены `passport`, `provenance`, `readiness_report`, `search_db` (ожидает `"search_fts5"`) | Согласовать словарь и добавить `"toc"`, `"search_fts5"` (`G0-06`) | `REQUIRED CHANGE` |
| `producer` | `extraction_version` (нет `paths`/`build_ref`) | Ожидает `paths`/`build_ref` | Закрепить пути в `package-meta.schema.json → paths` (`G0-11`) | `REQUIRED CHANGE` |

### 2.3. `content/book-source.json`

| Поле / правило | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` | Статус |
| :--- | :--- | :--- | :--- | :---: |
| Версия схемы | `format_version` | Ожидает `schema_version` | `schema_version` (`SemVer`, `G0-09`) | `REQUIRED CHANGE` |
| Лишние корневые ключи | `format_version`, `source_pdf_sha256`, `quote_hash_policy` | Запрещены | Выровнять или перенести в `x_brn_*` | `REQUIRED CHANGE` |
| Основной текст блока | `raw_text` + `normalized_text` + `normalized_text_sha256` | Требует `effective_text`; `normalized_text` не предусмотрен | `raw_text` + `raw_text_hash` + `effective_text` (`G0-04`) | `REQUIRED CHANGE` |
| Текстовые якоря (`842` шт.) | `kind`: `"page" \| "region" \| "text"`; нет `target_text_layer` | `"page_anchor" \| "region_anchor" \| "text_anchor"` | Обязательный `target_text_layer` + `quote_hash_algorithm: "sha256_exact_utf8"` (`G0-04`) | `REQUIRED CHANGE` |
| `role_tag` | `null` на **`237`** блоках | Запрещает `null` | Разрешить `null` (предпочтительно) или строгий enum | `REQUIRED CHANGE` *(или правка rev. 3)* |
| `node_id` | **`283/283`** — шаблон `p{page}_b{idx}` / `p{page}_img{idx}` | Нет проверки в rev. 2 | Запрет `p{page}_b{idx}` для `v1.0+`, строго `new_id` на `split`/`merge` (`G0-08`) | `REQUIRED CHANGE` |
| `status` | Нет `reliability_status` на **`283`** блоках; lowercase `processing_state`; `reconstructed`/`confirmed_lost` внутри `human_verification` | Требует `reliability_status` | Выровнять конверт статусов без смешения `A2`/`A3` | `REQUIRED CHANGE` |
| Лишние поля блока | `page_index`, `printed_page_label`, `normalized_text`, `normalized_text_sha256`, `source_block_ids`, `table_summary` (`38`), `formula_summary` (`6`), `figure_summary` (`7`) | Запрещены | `structure_ref` + `asset_refs[]` + `caption`; эвристики → `x_brn_*` или опускать (`G0-05`) | `REQUIRED CHANGE` |
| `human_verification.status` | `not_reviewed` на `283/283` (`0` авто-`confirmed`) | Требует `confirmed === 0` для автопакетов (`D-05`) | Без изменений (`A2`) | `ALREADY IMPLEMENTED` |
| Полный текст без обрезки | `maxRawTextLength: 551`, `blocksOver320Chars: 6` | `never_truncate` | Без изменений | `ALREADY IMPLEMENTED` |

### 2.4. `navigation/page-map.json`

| Поле / правило | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` | Статус |
| :--- | :--- | :--- | :--- | :---: |
| Версия | `format_version` | `schema_version` | `schema_version` | `REQUIRED CHANGE` |
| `page_index` / `rotation_deg` / `crop_box` | `0..23`, `crop_box` на `24/24` | Поддерживаются | Без изменений | `ALREADY IMPLEMENTED` |
| `media_box` | `null` на **`24/24`** (честное ограничение `pdfjs-dist`) | Запрещает `null` (**баг схемы ABB rev. 2**) | Разрешить `null` (`preserve_null_never_fabricate`) | `SUPPORTED WITH LIMITATIONS` *(баг ABB)* |
| `coverage_class` | `mixed_page`, `digital_text`, `corrupted_text_layer` | `text_layer`, `ocr_layer`, `hybrid`, `image_only`, `blank`, `unprocessed` | Унифицировать словарь | `REQUIRED CHANGE` |
| Лишние поля страницы | `recommended_action`, `has_text_layer`, `has_encoding_warning` | Запрещены | Вынести в `x_brn_*` или включить в rev. 3 | `REQUIRED CHANGE` |

### 2.5. `passport/metadata.json`

| Поле / правило | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` | Статус |
| :--- | :--- | :--- | :--- | :---: |
| Версия | `format_version` | `schema_version` | `schema_version` | `REQUIRED CHANGE` |
| Библиография и корень | `bibliography`, вложенный `classification: { ... }`, `source_pdf_sha256`, `reconstruction_disclaimer` | `bibliographic`, корневые массивы объектов `publication_types`, `subject_domains`, `bibliographic_classifications`, `missing_fields_policy`, `reconstruction_passport` | Выровнять к единой плоской схеме (`ABB-D04`) | `REQUIRED CHANGE` |
| `publication_types: []` | Пустой массив (`[]`) | `minItems: 1` (**баг схемы ABB rev. 2**) | Снять `minItems: 1` (`G0-15`, `preserve_null_never_fabricate`) | `SUPPORTED WITH LIMITATIONS` *(баг ABB)* |

### 2.6. `provenance/sources.json`

| Поле / правило | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` | Статус |
| :--- | :--- | :--- | :--- | :---: |
| Корень | `format_version`, нет `primary_source_id` | `schema_version`, обязательный `primary_source_id` | `schema_version`, `primary_source_id` | `REQUIRED CHANGE` |
| `role` | `"primary_original"` | `"primary_pdf" \| "auxiliary_pdf" \| "errata" \| "external_catalog" \| "manual_notes"` | `"primary_pdf"` | `REQUIRED CHANGE` |
| Поля записи | `file_name`, `archive_path`, `included_in_archive` | `file_path`, `embedded`, `description` | `file_path`, `embedded`, `description` | `REQUIRED CHANGE` |

### 2.7. `reports/readiness-report.json`

| Поле / правило | BRN Stage 1 (факт) | ABB `Draft rev. 2` | Проект `Draft rev. 3` | Статус |
| :--- | :--- | :--- | :--- | :---: |
| Корень | `format_version`, `source_pdf_sha256`, `metrics`, `warnings`, `errors` | `schema_version`, `completeness_tier`, `metrics_groups`, `consumer_warnings`, `missing_capabilities` | Плюс `reconstruction_state` (`G0-02b`(А)) | `REQUIRED CHANGE` |
| 7 групп метрик (`A6`) | `source_integrity`, `text_coverage`, `structural_extraction`, `anchor_geometry`, `encoding_quality`, `human_review`, `ocr_status` | `source_integrity`, `text_completeness`, `structure_and_toc`, `special_objects`, `grounding_and_links`, `verification_coverage`, `metadata_and_classification` | Синхронизировать имена 6 из 7 групп без единого `%` | `REQUIRED CHANGE` |
| Единый общий `%` | Отсутствует (`A6`) | Отсутствует (`A6`) | `ABB-D08` считает `>80% / ≤80%` на стороне приёмки ABB | `ALREADY IMPLEMENTED` *(в BRN)* / `OWNER DECISION REQUIRED` *(разграничение с `PROP-07`)* |
| `reports/pqa-report.json` | Не создаётся | Не определён в rev. 2 | Опциональный отдельный файл (`G0-12`) | `PROPOSED` |

---

## 3. Сводная оценка совместимости

- **Текущая совместимость с `Draft rev. 2`:** `0/6` производственных JSON-файлов проходят строгую валидацию без адаптации.
- **Причина несовместимости:** расхождение словарей/структуры полей при **совпадении ключевых смысловых инвариантов** (`source.pdf`, `never_truncate`, `sha256_exact_utf8`, `human_verification` без авто-`confirmed`, массив `relations.json`, 7 групп без `%`), плюс **2 явных бага** в самих схемах ABB rev. 2 (`media_box` и `publication_types.minItems: 1`).
- **Целевая точка:** согласованный `Draft rev. 3` после `Gate 0` (`G0-17`) + `CHG-01..CHG-10` в BRN.
