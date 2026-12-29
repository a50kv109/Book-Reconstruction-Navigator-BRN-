# Отчёт проверки примеров, межфайловых ссылок и метрик готовности

> **Валидатор:** `Ajv2020({ strict: true })` + скрипт проверки межфайловых ссылок и арифметики `readiness-report.json`.

---

## 1. Положительные наборы (`30/30 PASS`, `0` ошибок ссылок, `0` расхождений метрик)

| Набор | Файлов JSON | `strict: true` | Блоков | Якорей | `toc_navigation` | `production_readiness` | Межфайловые ссылки | Метрики `readiness-report` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `minimal_valid/` | 6 | `6/6 PASS` | 1 | 3 | 0 | `ready` | **0 ошибок** | **OK** |
| `full_valid/` | 6 | `6/6 PASS` | 4 (`para/formula/table/fig`) | 6 | 1 | `ready` | **0 ошибок** | **OK (синхронизировано в Round 1)** |
| `nullable_fields/` | 6 | `6/6 PASS` | 1 | 3 | 0 | `ready` | **0 ошибок** | **OK** |
| `empty_arrays/` | 6 | `6/6 PASS` | 0 | 0 | 0 | `incomplete` | **0 ошибок** | **OK (синхронизировано в Round 1)** |
| `x_extensions/` | 6 | `6/6 PASS` | 1 | 3 | 0 | `ready` | **0 ошибок** | **OK** |

### Что именно проверялось поверх JSON Schema
- Совпадение `book_id` во всех 6 файлах каждого набора.
- Совпадение `source_pdf_sha256` между `package-meta`, `book-source`, `passport/metadata`, `readiness-report` и записью `sources[primary_source_id]` (`role === "primary_original"`).
- Совпадение `production_readiness` между `package-meta` и `readiness-report`.
- Согласованность `search_db_included` ↔ наличия `"search_db"` в `capabilities`.
- `page-map.pages.length === page_count` и двусторонняя полнота `pages[].node_ids` ↔ `blocks[].page_index`.
- Строгое возрастание `reading_order`, отсутствие висячих `parent_node_id`, `caption_node_id` и `toc_navigation[].node_id`.
- Точное совпадение `raw_text_hash`, `text_anchor.quote_hash` (64-hex SHA-256), корректность `bbox` (`x1 > x0`, `y1 > y0`).
- Точное совпадение `structural_extraction.{total_nodes, headings, paragraphs, tables, formulas, figures, toc_entries}`, `anchor_geometry.total_anchors`, `human_review.not_reviewed`.

---

## 2. Отрицательные примеры (`7/7 REJECTED` + `1` контейнерная фикстура)

| Файл (`examples/invalid_cases/`) | Статус | Фактические ошибки `Ajv2020 strict: true` |
| :--- | :---: | :--- |
| `major_version_2.package-meta.json` | **`REJECTED`** | `pattern(/schema_version)` |
| `unknown_non_x_field.package-meta.json` | **`REJECTED`** | `additionalProperties(/)` |
| `missing_required.book-source.json` | **`REJECTED`** | `required(/)` × 3 (`source_pdf_sha256`, `text_truncation_policy`, `quote_hash_policy`) |
| `forbidden_checked_status.book-source.json` | **`REJECTED`** | `enum(/blocks/0/status/human_verification/status)` |
| `confirmed_without_attribution.book-source.json` | **`REJECTED`** | `type(.../reviewer)`, `type(.../reviewed_at)`, `if(/blocks/0/status)` |
| `forbidden_overall_percent.readiness-report.json` | **`REJECTED`** | `not(/)`, `propertyNames(/)`, `additionalProperties(/)` |
| `missing_source_pdf.sources.json` | **`REJECTED`** | `const(/sources/0/archive_path)`, `const(/sources/0/included_in_archive)`, `if(/sources/0)`, `contains(/sources)` |
| `bad_checksum.package-integrity.json` | Фикстура слоя M0.2 | Проверяется контейнерным валидатором `package-integrity.schema.json` + SHA-256 |
