# Производственный контракт `.bpkg` BRN ↔ ABB (`DRAFT PROPOSAL` v1.0)

> **Целевое размещение в репозитории BRN (после утверждения):** `docs/02_BOOKPACKAGE/BRN_BPKG_PRODUCTION_CONTRACT.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL` (единый согласованный проект на базе BRN Stage 1 и ABB Draft rev. 2)

## 1. Состав архива (уровень `production_lite + minimal`)

- **Замороженный слой M0.2 (обратная совместимость):** `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (массив `[]` в `minimal`), `package-integrity.json` (SHA-256 всех файлов кроме себя самого), `source.pdf` (`STORE`).
- **Опциональный переносимый индекс:** `search.db` (`STORE`, SQLite FTS5 v1.1.0: `metadata`, `documents`, `search_fts`).
- **Производственный слой (`MIN`):** `package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`.
- **Графика (при наличии на страницах):** `assets/page_NNN_img_M.png` (`STORE`), ссылки через `blocks[].asset_refs[]`.

## 2. Канонические соглашения по ключевым структурам

### 2.1. `package-meta.json`
- `format_version` (SemVer контракта), `package_kind: "production"`, **`package_variant`** (`"production_lite" | "production_full"`), **`completeness_tier`** (`"minimal" | "full" | "extended"`), **`production_readiness`** (`"production" | "working"`), `book_id`, `package_revision >= 1`, `created_at` (RFC 3339), `producer { name, version, build_ref? }` *(контракт не привязан только к BRN — совместимый `.bpkg` может выпустить любой инструмент или агент)*.
- `capabilities[]`: минимум `["source_pdf", "full_text", "toc", "page_map"]`; при наличии `search.db` обязательно добавляется **`"search_fts5"`**.
- `paths{}`: явная карта относительных путей ко всем присутствующим файлам пакета.
- Допустимы расширения `x_brn_*` (`x_brn_extraction_version`, `x_brn_relations_format`, `x_brn_quote_hash_policy`).

### 2.2. `content/book-source.json`
- Корень: `schema_version`, `book_id`, `text_truncation_policy: "never_truncate"`, `blocks[]`.
- Тексты и целостность блока:
  - **`raw_text`** (`string | null`) — исходный текст слоя/OCR без нормализации и обрезки;
  - **`raw_text_hash`** (`64-hex sha256 | null`) — полный `SHA-256` точных байтов **UTF-8 всего `raw_text`** блока (`sha256_exact_utf8`, наследует `computeFullQuoteHash`); строго `null`, если `raw_text === null` или пуст (запрещено подменять хешем `effective_text`);
  - **`effective_text`** (`string | null`) — текст для чтения после дефисной склейки и редакторских правок.
- `role_tag`: не-nullable enum (`"body"`, `"running_header"`, `"running_footer"`, `"page_number"`, `"footnote"`, `"margin_note"`, `"epigraph"`, `"front_matter"`, `"back_matter"`, `"object"`).
- `table` и `formula` в `minimal`: без создания фиктивных структур `structures/*.json`; заполняется `structure_ref: { kind, ref_id, file: null, entry_present: false, parse_state: "absent" }` + полный текст `raw_text`/`effective_text` + `anchors[]` (опц. диагностические подсказки — только в `x_brn_*`).
- `figure` в `minimal`: ссылки на файлы в `asset_refs[]`, подпись (при наличии) в опциональном `caption: string | null`.

### 2.3. `anchors[]` и разделённая политика хеширования (`D-04`)
- `kind`: `"page_anchor"` | `"region_anchor"` | `"text_anchor"` (единый стиль с M0.2; при этом M0.2 `nodes.json` сохраняет свой legacy `32-hex` `computeQuoteHash`).
- `region_anchor`: `page_index`, `segment_index`, `coordinate_space: "display_normalized_top_left"`, `bbox` (`0 <= x0 < x1 <= 1`, `0 <= y0 < y1 <= 1`), `printed_page_label?`.
- `text_anchor` (адресация конкретного фрагмента/цитаты, отдельно от `blocks[].raw_text_hash`):
  - `page_index`, `char_start`, `char_end`, `quote_hash` (`64-hex SHA-256(UTF-8 targetText.slice(char_start, char_end))`), `quote_hash_algorithm: "sha256_exact_utf8"`, **обязательное поле `target_text_layer: "raw_text" | "effective_text"`** (без неявного значения по умолчанию!), опц. `source_block_id`, `segment_index`, `printed_page_label`;
  - **выбор слоя (`Q3a`) и запрет тихой подмены:**
    1. при наличии `raw_text` якорь рекомендуется строить с `target_text_layer: "raw_text"` (привязка к неизменённому первоисточнику);
    2. если `raw_text === null` (напр. ручная реконструкция без текстового слоя оригинала), но заполнен `effective_text`, допускается `text_anchor` **только** с явным `target_text_layer: "effective_text"` (потребители обязаны явно отличать такую привязку от привязки к `"raw_text"`);
    3. если оба слоя (`raw_text` и `effective_text`) равны `null` или пусты — `text_anchor` запрещён (используются `region_anchor` + `page_anchor`);
    4. **тихая автоподмена слоёв строго запрещена:** проверка `quote_hash` всегда берёт строго `block[target_text_layer]`; если объявленный слой равен `null` или отсутствует — пакет отклоняется (`REJECT_QUOTE_HASH_UNVERIFIABLE`), а при `!(0 <= char_start < char_end <= targetText.length)` — `REJECT_TEXT_ANCHOR_RANGE`. *(На утверждении владельца — `PROPOSED FOR OWNER APPROVAL`.)*

### 2.4. `StatusEnvelope` (`A2` / `A3`)
- Три ортогональных измерения: технический статус + автопроверка (`processing_state`, `auto_check`), человеческая проверка (`human_verification`) и итоговая оценка достоверности (`reliability_status`).
- `reliability_status`: `"RECOGNIZED" | "CHECKED" | "RECONSTRUCTED" | "UNCERTAIN" | "LOST"`.
- `processing_state`: `"PROCESSED" | "NOT_PROCESSED" | "EXTRACTION_ERROR" | "OCR_REQUIRED" | "OCR_ERROR" | "RECONCILIATION_ORPHANED"`.
- `auto_check`: `{ status: "passed"|"warning"|"failed"|"not_run", checks: string[], checked_at: string|null }`.
- `human_verification`: `{ status: "not_reviewed"|"confirmed"|"rejected"|"needs_review", verified_at: string|null, reviewer_role: string|null, basis_source_id?: string|null, note: string|null }`.
- **Односторонняя импликация (не `⇔`!) и запрет противоречий:**
  - `CHECKED => (PROCESSED && confirmed && verified_at != null)` — необходимые условия, но выполнение этих трёх условий не присваивает `CHECKED` автоматически (подтверждённые человеком `LOST` или `RECONSTRUCTED` остаются `LOST` / `RECONSTRUCTED`);
  - `CHECKED` запрещён при `auto_check.status == "failed"`; `LOST` несовместим с `EXTRACTION_ERROR | OCR_ERROR | RECONCILIATION_ORPHANED`; `RECOGNIZED` запрещён при `rejected` или `processing_state != "PROCESSED"`.

### 2.5. `node_id` (Page-Anchored Book Model), `page-map.json`, `passport`, `sources`, `readiness-report`
- **`node_id` (7 единых правил жизненного цикла):** сквозной устойчивый идентификатор с префиксами (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`) во всех слоях (`nodes.json`, `toc.json`, `book-source.json`, `page-map.json`, `search.db`). Запрещены хрупкие `p{page}_b{idx}` и зависимость только от хеша текста:
  1. **Повтор неизменённой книги (`rev 1 → rev 1`):** детерминированный ключ `<prefix>_p<page4>_<hash8(entity_kind, page_index, quantized_bbox_3dp, structural_key)>` (без порядкового `idx` на странице) всегда даёт идентичные `node_id`.
  2. **Правка OCR и соседних блоков:** исправление опечаток или добавление/удаление соседа сохраняет прежний `node_id` при однозначном совпадении объекта.
  3. **Переезд на другую страницу (`rev N → N+1`):** межстраничное сопоставление по явным сценарным правилам **P1** (точный `raw_text_hash` + `IoU >= 0.50` или `IoU >= 0.75` + `structural_key`/`numbering_label`) → **P2** (`kind` + `page_index`/`printed_page_label` + `IoU >= 0.60` + `Jaccard >= 0.70`) → **P3** (уникальный `raw_text_hash` или `printed_page_label`/`toc_path` + `Jaccard >= 0.85` + совместимый `bbox`); для формул и таблиц требуется совпадение `numbering_label` или визуального хеша кропа; старый `node_id` переносится **только** при выполнении сценарного правила без конкурирующего кандидата (`score_1 - score_2 >= 0.15`, без опоры на неопределённый единый `T_pass`).
  4. **Разделение (`Split`: `1 → N`):** все `N` новых фрагментов получают **новые `node_id`** (`new_id_1 .. new_id_N`), в `navigation/id-aliases.json` записываются все `(old_id -> new_id_i, reason: "split")`.
  5. **Объединение (`Merge`: `N → 1`):** объединённый объект **обязательно получает НОВЫЙ `node_id`** (`new_id`, запрещено молча оставлять один из прежних `old_id`), а в `navigation/id-aliases.json` записываются **все** `(old_id_i -> new_id, reason: "merge")`.
  6. **Неоднозначность (`Ambiguity`):** при невыполнении ни одного из правил **P1/P2/P3**, отрыве `score_1 - score_2 < 0.15`, пересечении `M:N` или конфликте текста и геометрии **автоматическое сохранение `old_id` СТРОГО ЗАПРЕЩЕНО**; присваивается новый ID со статусом **`reliability_status: "UNCERTAIN"`** и **`human_verification.status: "needs_review"`** для разбора человеком.
  7. **Закладки потребителя:** закладка **не должна** переноситься автоматически при неоднозначности, неразрешённом `split` (`1→N`) или спорном `merge` — потребитель сохраняет fallback-ориентир `(page_index, printed_page_label, bbox, text_excerpt)` и предлагает выбор пользователю.
- **`navigation/page-map.json`:** `schema_version`, `media_box: pdfBox | null` (не подменять значением `crop_box`; минимум одно из `media_box` или `crop_box` не `null`), `coverage_class` (`"text_layer" | "ocr_layer" | "hybrid" | "image_only" | "blank" | "unprocessed"`).
- **`passport/metadata.json`:** `schema_version`, `missing_fields_policy: "preserve_null_never_fabricate"`, `bibliographic`, `publication_types` (`[]` допустимо без фиктивного `"unknown"`), `subject_domains`, `bibliographic_classifications`, `reconstruction_passport`.
- **`provenance/sources.json`:** `schema_version`, `primary_source_id`, `role: "primary_pdf"`, `file_path: "source.pdf"`, `embedded: true`.
- **`reports/readiness-report.json`:** `schema_version`, `production_readiness`, `reconstruction_state`, `completeness_tier`, `metrics_groups` (7 групп BRN в формате `{ status, counts, notes }` без единого `%`), `consumer_warnings[]`, `missing_capabilities[]`.
- *(Архитектурный принцип и задел `DEFERRED`):* `.bpkg` формируется как универсальный ресурс в модели **«Один источник — множество производных продуктов»** (consumer/UI-agnostic); опциональные **`Typography Profile`** и **`Book Processing Profile` / `Demand-Driven Reconstruction`** отложены на этапы после синхронизации контракта без отбрасывания надёжно извлечённых данных BRN.
