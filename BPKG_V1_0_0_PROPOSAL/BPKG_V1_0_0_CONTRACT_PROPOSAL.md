# Проект единого контракта `BPKG v1.0.0` (6 производственных файлов)

> **Статус:** `PROPOSED / CORRECTION ROUND 1 (FOR FINAL OWNER APPROVAL)`  
> **База проверки:** BRN (Stage 3, `66/66` тестов) ↔ ABB `main` **`13839cdfd9c60d4c372745b6bd8218627666fa62`** (`v0.3.5-arch`, `2026-12-29T11:11:40+02:00`; схемы в `schemas/production-bpkg-v1.0.0-draft/` идентичны предыдущей ревизии Draft rev. 2).  
> **Ограничение:** рабочий код BRN, ABB и замороженные схемы M0.2 **не изменялись**. Исправления выполнены исключительно внутри `BPKG_V1_0_0_PROPOSAL/` (см. `CORRECTION_ROUND_1/`).  
> **Принятые рабочие решения владельца:** (1) единое имя версии внутренних JSON-схем — `schema_version` (логически отделено от версии контейнера/M0.2); (2) непрозрачный `node_id` для `v1.0.0` (подробно: `CORRECTION_ROUND_1/NODE_ID_POLICY.md`); (3) двухконтурная политика неизвестных полей с сохранением `x_*` при повторной записи в ABB.  
> **Примечание о наименовании:** фактическое имя поля печатной страницы в схемах и в BRN — **`printed_page_label`** (не сокращённое `print_page_label`).

## 1. Назначение и границы

`BPKG v1.0.0` — независимый версионируемый контракт передачи книжного полуфабриката:
- **BRN (Станок №1)** — извлечение, сохранение `source.pdf`, структурирование, честная диагностика.
- **BPKG v1.0.0** — самостоятельный контейнер (ZIP + 6 файлов M0.2 + 6 производственных JSON + `source.pdf` + опционально `search.db` + `assets/*.png`).
- **ABB (Станок №2)** — проверка пригодности, преобразование в собственную внутреннюю модель (`Book IR`) и сборка Android-приложения.

Замороженные файлы M0.2 (`manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` как массив `D-06`, `package-integrity.json` без самохэширования) **сохраняются без изменений**.

## 2. Обоснование сохранённых возможностей BRN

| Поле / элемент | Решение | Техническое обоснование |
| :--- | :---: | :--- |
| `raw_text` + `raw_text_hash` | Обязателен | Неизменяемый исходный текст + 64-hex UTF-8 SHA-256 (`D-04`); без него невозможно доказать отсутствие искажений при нормализации/импорте |
| `normalized_text` | Опц. (`nullable`) | Удобный текст для reflow-чтения; потребитель берёт `effective = normalized_text ?? raw_text` |
| `page_index` + `printed_page_label` | `page_index` обяз., `label` `nullable` | Прямой переход к странице PDF без парсинга `anchors[]`; печатная нумерация часто не совпадает с физической |
| `section_title` | Опц. (`nullable`) | Быстрый контекст раздела при отображении сниппетов поиска и карточек блоков |
| `table_summary` / `formula_summary` / `figure_summary` | Опц. (`nullable`) | Честная фиксация `unparsed_lines`, чернового `latex_hint` (`is_verified: false`), PNG-пути и `caption_node_id` на этапе `production_lite + minimal` |
| `anchors[]`: `page_anchor`, `region_anchor`, `text_anchor` | Обязателен | Унифицировано с M0.2; устраняет ~85% ошибок `oneOf` при проверке `book-source.json` |
| `coverage_class` с `corrupted_text_layer` | Обязателен в `page-map` | Критично для различения «скан без текста» (`run_ocr`) и «битый текстовый слой» (`redo_ocr`) |
| `media_box` / `crop_box` (`nullable`) | Обязательны, но допускают `null` | В реальных выгрузках `pdfjs-dist` `24/24` (`intro_mechanics_test_book.pdf`) и `248/248` (`Посібник_динаміка.pdf`) страниц имеют `media_box: null` |
| `production_readiness`: `ready \| working \| ocr_required \| incomplete` | Обязателен | Точнее отражает реальное состояние книги, чем пара `["production", "working"]` |
| Единый `StatusEnvelope` | Обязателен | Изолирует автопроверку (`auto_check`) от человека (`human_verification`); запрещает `"checked"`, требует `reviewer` + `reviewed_at` для `"confirmed"` |
| `toc_navigation` | Опц. | Плоский индекс оглавления с прямым `page_index` без модификации замороженного `toc.json` |
| `search.db` SQLite FTS5 `v1.2.0` | Опционален (`OD-03`) | Переносимый индекс без `-wal`/`-shm`; таблица `search_fts` |

## 3. Спецификация шести производственных файлов

Полные машиночитаемые схемы Draft 2020-12: `BPKG_V1_0_0_PROPOSAL/schemas/`.

### 3.1. `package-meta.json` (`schemas/package-meta.schema.json`)
- **Обязательные:** `schema_version` (`1.x.y`), `book_id`, `package_kind` (`"production"`), `package_variant` (`production_lite | production_full`), `completeness_tier` (`minimal | full | extended`), `production_readiness` (`ready | working | ocr_required | incomplete`), `package_revision` (`int >= 1`), `created_at` (RFC 3339), `source_pdf_included` (`true`), `source_pdf_sha256` (64-hex), `search_db_included` (`bool`), `relations_format` (`"m02_array"`), `quote_hash_policy` (`"sha256_exact_utf8_64hex"`), `capabilities` (содержит минимум `source_pdf`, `full_text`, `page_map`), `producer` (`name`, `version`, опц. `extraction_version`, `build_ref`).
- **Опциональные:** `paths` (явная карта путей внутри архива), `x_*`.
- **Nullable:** `producer.extraction_version`, `producer.build_ref`.

### 3.2. `content/book-source.json` (`schemas/book-source.schema.json`)
- **Обязательные (корень):** `schema_version`, `book_id`, `source_pdf_sha256`, `text_truncation_policy` (`"never_truncate"`), `quote_hash_policy` (`"sha256_exact_utf8_64hex"`), `blocks`.
- **Обязательные (`blocks[]`):** `node_id`, `kind`, `reading_order` (`>= 0`, строго возрастающий), `page_index` (`>= 0`), `raw_text`, `raw_text_hash` (64-hex), `anchors[]`, `status` (`StatusEnvelope`).
- **Опциональные / Nullable:** `printed_page_label`, `parent_node_id`, `section_title`, `heading_level` (`1..6 | null`), `role_tag` (`enum | null`), `language` (BCP 47 или `und | null`), `normalized_text`, `normalized_text_sha256`, `text_diff_kind`, `dehyphenation_count` (default `0`), `source_block_ids`, `table_summary`, `formula_summary`, `figure_summary`.
- **Якоря (`anchors[]`):** `page_anchor`, `region_anchor` (`display_normalized_top_left`, `bbox: [x0,y0,x1,y1]` в `[0,1]`), `text_anchor` (64-hex `quote_hash`).

### 3.3. `navigation/page-map.json` (`schemas/page-map.schema.json`)
- **Обязательные (корень):** `schema_version`, `book_id`, `page_count` (`>= 1`), `pages[]` (ровно `page_count` записей `0..page_count-1`).
- **Обязательные (`pages[]`):** `page_index`, `printed_page_label` (`nullable`), `width_pt` (`> 0`), `height_pt` (`> 0`), `rotation_deg` (`0|90|180|270`), `media_box` (`pdfBox | null`), `crop_box` (`pdfBox | null`), `coordinate_space` (`"display_normalized_top_left"`), `coverage_class` (включая `corrupted_text_layer`), `node_ids[]`.
- **Опциональные:** `recommended_action`, `has_text_layer`, `has_encoding_warning`, `toc_navigation[]`.

### 3.4. `passport/metadata.json` (`schemas/passport-metadata.schema.json`)
- **Обязательные:** `schema_version`, `book_id`, `missing_fields_policy` (`"preserve_null_never_fabricate"`), `bibliography` (`title`, `authors`, `language`, `languages`), `classification` (`publication_types`, `subject_domains`, `topics`, `bibliographic_classifications` — **без `minItems: 1`!**), `source_pdf_sha256`, `reconstruction_disclaimer`.
- **Опциональные / Nullable:** `bibliography.{subtitle,publisher,year,edition,isbn}`, `cover` (`origin`: `ORIGINAL_COVER | GENERATED_COVER | NO_COVER`, `affects_book_completeness: false`, provenance note по `BRN_ABB_ARCHITECTURAL_PRINCIPLES_V1.md`).

### 3.5. `provenance/sources.json` (`schemas/sources.schema.json`)
- **Обязательные:** `schema_version`, `book_id`, `primary_source_id`, `sources[]` (`minItems: 1`).
- **Обязательный элемент (`contains` + `allOf` для каждого `primary_original`):** `role: "primary_original"`, `archive_path: "source.pdf"`, `included_in_archive: true`, плюс **не-`null`** `sha256` (64-hex), `size_bytes` (`>= 0`), `page_count` (`>= 1`), `source_id`, `file_name` (не только пробелы).
- **Опциональные / Nullable:** `description`, дополнительные записи `supplementary_original | errata | external_catalog | manual_notes`.

### 3.6. `reports/readiness-report.json` (`schemas/readiness-report.schema.json`)
- **Обязательные:** `schema_version`, `book_id`, `source_pdf_sha256`, `generated_at`, `production_readiness`, `metrics` (ровно **7 типизированных независимых групп**: `source_integrity`, `text_coverage`, `structural_extraction`, `anchor_geometry`, `encoding_quality`, `human_review`, `ocr_status`), `warnings[]`, `errors[]`.
- **Жёсткий рекурсивный запрет `A6` (`propertyNames` + `a6SafeValue`):** запрещены ключи `overall_percent`, `overall_score`, `readiness_percent`, `total_score`, `quality_percent` **везде** — на корне, внутри `metrics`, каждой из 7 групп, `diagnostics`, `missing_page_gaps[]` и **рекурсивно внутри любых `x_*`-объектов/массивов**.
- **Межполевые инварианты (`allOf`):** при `production_readiness === "ready"` обязательно `errors: []`, `source_pdf_included: true`, `source_sha256_verified: true`, `total_nodes >= 1` и `ocr_candidate_pages === 0`.
- **Опциональные:** `diagnostics` (`ocr_candidate_page_indices`, `encoding_warning_page_indices`, `encoding_warning_node_ids`, `failed_anchor_node_ids`, `toc_ambiguous_titles`, `missing_page_gaps` с поддержкой `x_*`, `missing_page_detection_supported`).

## 4. Правила ссылочной целостности (поверх JSON Schema)
1. `book_id` и `source_pdf_sha256` совпадают во всех файлах архива и `search.db:metadata`.
2. `source.pdf` присутствует, хранится в ZIP с методом **`STORE (0)`**, его SHA-256 и размер равны `primary_original` в `provenance/sources.json`.
3. `provenance/sources.json.primary_source_id` указывает на существующую запись `sources[]` с `role: "primary_original"`.
4. Каждый `blocks[].node_id` уникален; `reading_order` строго возрастает; `parent_node_id` и `figure_summary.caption_node_id` (если не `null`) указывают на существующие `node_id`.
5. Все `figure_summary.asset_path` и `cover.asset_path` (при `ORIGINAL_COVER`) существуют в архиве.
6. `page-map.json.pages[]` покрывает все `0..page_count-1`; все `node_ids[]` ссылаются на реальные блоки той же страницы; каждый блок присутствует ровно на своей странице.
7. Для `region_anchor.bbox`: `x1 > x0` и `y1 > y0`; для `text_anchor`: `char_end > char_start` и `quote_hash == SHA-256(UTF-8 raw_text.slice(char_start, char_end))`.
8. `package-meta.search_db_included` совпадает с фактическим наличием `search.db`.
