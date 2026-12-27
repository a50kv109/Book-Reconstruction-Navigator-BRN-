# ABB Consumer Specification for `.bpkg` v1.0 (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории ABB (после утверждения):** `docs/03_BOOKPACKAGE_CONTRACT/BRN_BPKG_CONSUMER_SPEC.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL` (согласование входного контракта ABB `Draft rev. 2 → rev. 3` с BRN Stage 1)  
> **База сопоставления:** `docs/03_BOOKPACKAGE_CONTRACT/17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md`, `19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md` (`4c4f97e7bec30d3b806a464e74c8ee30e93fef07`).

---

## 1. Назначение документа

Этот документ определяет **входной потребительский контракт ABB** — что именно Android Book Builder (Станок № 2) требует от входящего `.bpkg`, что принимает как опциональное и как трактует пограничные состояния, не создавая жёсткой привязки к внутреннему коду конкретного производителя.

> **Принцип независимости и «Один источник — множество производных продуктов»:** производителем `.bpkg` **не обязан быть BRN** (возможен BRN, отдельный агент, математический реконструктор или редакторский инструмент), а сам `.bpkg` выступает универсальным стандартизированным цифровым книжным ресурсом с привязкой к `source.pdf`. На базе единого `.bpkg` могут работать Android-книги ABB, интерактивные математические/инженерные стенды, учебные тренажёры, научные каталоги и предметные ИИ-агенты — поэтому ядро контракта остаётся **consumer- и UI-agnostic**.

> **Граница:** документ описывает только контракт данных и поведение приёмщика ABB. Реализация Android-проекта, `Room`, `book_content.db`, `BNE` и потребительских профилей глубины (`Book Processing Profile`) относится к будущему коду ABB (`DEFERRED`).

---

## 2. Обязательный состав пакета на входе ABB (`MIN` / `production_lite + minimal`)

Любой производственный `.bpkg` (`package_kind: "production"`) обязан содержать:

1. **Замороженный базовый слой M0.2 (обратная совместимость):**
   - `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (в v1.0 строго корневой массив; в `minimal` — `[]`, решение `D-06`), `package-integrity.json` (SHA-256 и размеры всех записей архива, кроме самого `package-integrity.json`).
   - `source.pdf` — **обязательный неизменённый оригинал** методом `STORE` (`compression_method = 0`), сигнатура `%PDF-`, тройная сверка SHA-256 (`manifest.json` == `package-integrity.json` == `provenance/sources.json`).
2. **Обязательный производственный слой (`MIN`):**
   - `package-meta.json` (`format_version`);
   - `content/book-source.json` (`schema_version`);
   - `navigation/page-map.json` (`schema_version`);
   - `passport/metadata.json` (`schema_version`);
   - `provenance/sources.json` (`schema_version`);
   - `reports/readiness-report.json` (`schema_version`).
3. **Опциональные элементы в `minimal`:**
   - `search.db` (`STORE`, если включён в `capabilities: ["search_fts5"]` и `paths.search_db`);
   - `assets/*.png` / `assets/images/*` (`STORE`), на которые ссылаются `blocks[].asset_refs[]`.

---

## 3. Ключевые правила интерпретации на стороне ABB

### 3.1. `package_variant` и `completeness_tier` (Q1)
ABB принимает **оба** обязательных поля в `package-meta.json` как независимые оси:
- `package_variant`: `"production_lite" | "production_full"` (технологическая комплектация Станка № 1, заменяет `brn_variant_compat`);
- `completeness_tier`: `"minimal" | "full" | "extended"` (контрактный уровень данных для потребителя).
- **Правило поведения ABB:** решение о доступных экранах, парсинге `structures/*.json` и отображении заглушек ABB принимает по `completeness_tier` и `capabilities[]`, не делая скрытых предположений по `producer.name`.

### 3.2. `production_readiness` vs `reconstruction_state` (Q2)
ABB разделяет допуск контейнера к сборке и качество реконструкции книги:
- `production_readiness`: строго `"production" | "working"`.
  - `"production"` — пакет допущен к штатному импорту ABB (даже если у части страниц `coverage_class = "image_only"` / `"hybrid"` или на части блоков `OCR_REQUIRED`).
  - `"working"` — черновой или незавершённый выпуск; отклоняется по умолчанию (`REJECT_WORKING_NOT_ALLOWED`), принимается только при явном флаге `--allow-working` с пометкой сборки.
- `reconstruction_state` (в `reports/readiness-report.json`): `"complete" | "partial_ocr_required" | "ocr_required" | "incomplete"`.
  - Не блокирует приём валидного `"production"`-пакета, но отображается в отчёте приёмки ABB и в карточке книги вместе с `consumer_warnings[]` и 7 группами `metrics_groups` (без единого сводного процента `overall_percent`).

### 3.3. `capabilities[]` и `paths{}`
- Обязательный минимум `capabilities[]` для `MIN`: `["source_pdf", "full_text", "toc", "page_map"]`.
- При наличии `search.db` добавляется capability **`"search_fts5"`** и `paths.search_db = "search.db"`.
- Карта `paths{}` в `package-meta.json` должна перечислять фактические относительные пути присутствующих файлов пакета (ABB использует `paths{}` как канонический индекс местоположений).
- Неизвестная активная/обязательная capability **никогда не игнорируется** (`REJECT_UNSUPPORTED_CAPABILITY`).

### 3.4. Текст, целостность блока, роли и специальные объекты (`content/book-source.json`)
- **Два текстовых слоя и хеш блока:**
  - `effective_text` (`string | null`) — канонический текст для чтения (reflow), полнотекстовой индексации на стороне ABB и показа пользователю;
  - `raw_text` (`string | null`) — исходный неизменённый текст PDF-слоя/OCR без дефисной склейки и обрезки; **обязателен и не-null**, если блок имеет `raw_text_hash != null` или `text_anchor` с `target_text_layer: "raw_text"`;
  - `raw_text_hash` (`64-hex sha256 | null`) — полный `SHA-256` точных байтов **UTF-8 всего `raw_text`** блока (`sha256_exact_utf8`, наследует `computeFullQuoteHash` BRN); при `raw_text === null` или пустом `""` обязан быть `null`;
  - `text_truncation_policy` обязан быть `"never_truncate"` (полный текст каждой единицы чтения присутствует без лимита 320 символов).
- **`role_tag`:** обязательное не-nullable значение (`"body"`, `"running_header"`, `"running_footer"`, `"page_number"`, `"footnote"`, `"margin_note"`, `"epigraph"`, `"front_matter"`, `"back_matter"`, `"object"`). ABB скрывает `"running_header"` / `"running_footer"` / `"page_number"` из основного reflow-потока по умолчанию.
- **Таблицы и формулы в `minimal` (Q4):**
  - При `completeness_tier: "minimal"` ABB не требует и не ожидает `structures/tables.json` или `structures/formulas.json`.
  - Такие блоки содержат `structure_ref: { kind, ref_id, file: null, entry_present: false, parse_state: "absent" }`, полный текст `effective_text`/`raw_text` и `anchors[]`.
  - Опциональные эвристики производителя (`x_brn_table_summary`, `x_brn_latex_hint`) допускаются только под префиксом `x_*` и **не** подменяют верифицированную структуру уровня `FULL`.
  - На основании `parse_state: "absent"` ABB честно отображает текст блока / заглушку структуры со ссылкой перехода на `source.pdf` (`region_anchor`).
- **Иллюстрации (`figure` / `scheme`):**
  - В `minimal` пути к встроенным изображениям передаются через стандартное поле `asset_refs[]` (`["assets/page_001_img_0.png"]`), а подпись (при наличии) — через опциональное поле `caption: string | null`. В `FULL` дополнительно подключается `assets/catalog.json`.

### 3.5. Привязка к оригиналу (`anchors[]`) и фрагментный `quote_hash` (`Q3` / `Q3a` / `D-04`)
- `anchors[].kind`: `"page_anchor" | "region_anchor" | "text_anchor"`.
- `region_anchor`: координаты в `display_normalized_top_left` (`0 <= x0 < x1 <= 1`, `0 <= y0 < y1 <= 1`), `page_index`, `segment_index`, опционально `printed_page_label`.
- `text_anchor` (адресация конкретного фрагмента/цитаты, **не заменяющая** `blocks[].raw_text_hash`):
  - `page_index`, `char_start`, `char_end`, `quote_hash` (`64-hex SHA-256` от точного **UTF-8 среза `targetText.slice(char_start, char_end)`** без нормализации), `quote_hash_algorithm: "sha256_exact_utf8"`, **обязательное поле `target_text_layer: "raw_text" | "effective_text"`** (без неявного значения по умолчанию!), опционально `source_block_id`, `segment_index`, `printed_page_label`;
  - **Правила выбора слоя (`Q3a`) и запрет тихой подмены:**
    1. При наличии `raw_text` якорь рекомендуется строить с `target_text_layer: "raw_text"` (привязка к исходному неизменённому слою).
    2. Если `raw_text === null` (например, ручная реконструкция без текстового слоя оригинала), но заполнен `effective_text`, `text_anchor` допускается **только** с явным `target_text_layer: "effective_text"` (привязка к реконструированному слою чтения).
    3. Если оба слоя (`raw_text` и `effective_text`) отсутствуют (`null` или `""`), `text_anchor` не создаётся (используются `region_anchor` + `page_anchor`).
    4. **Тихая автоподмена слоёв строго запрещена:** приёмщик ABB проверяет `quote_hash` строго по `block[anchor.target_text_layer]`; если объявленный слой равен `null` (или `target_text_layer` отсутствует) → пакет отклоняется (`REJECT_QUOTE_HASH_UNVERIFIABLE` / `REJECT_SCHEMA_VIOLATION`) даже при наличии другого текстового слоя; при `!(0 <= char_start < char_end <= targetText.length)` → `REJECT_TEXT_ANCHOR_RANGE`.
    5. В UI ABB цитаты/якоря, привязанные к `"raw_text"`, и якоря, привязанные к `"effective_text"`, явно различаются для пользователя.
  - В M0.2 `nodes.json` сохраняется legacy `32-hex` `computeQuoteHash`.
- Требуемая поправка к `17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md` §4.2: заменить формулировку «от нормализованного фрагмента» на «от точного UTF-8 среза объявленного `target_text_layer` (`sha256_exact_utf8`) с обязательным `target_text_layer`, запретом тихой подмены и отделением от блочного `raw_text_hash`».

### 3.6. `StatusEnvelope` (`A2` / `A3`)
ABB читает 3 ортогональных измерения внутри `StatusEnvelope`:
- `processing_state`: `"PROCESSED" | "NOT_PROCESSED" | "EXTRACTION_ERROR" | "OCR_REQUIRED" | "OCR_ERROR" | "RECONCILIATION_ORPHANED"` + `auto_check`: `{ status, checks[], checked_at }`;
- `human_verification`: `{ status, verified_at, reviewer_role, basis_source_id?, note }` (без ФИО/email — только роль `reviewer_role`);
- `reliability_status`: `"RECOGNIZED" | "CHECKED" | "RECONSTRUCTED" | "UNCERTAIN" | "LOST"`.
- **Односторонняя импликация `CHECKED` (не `⇔`!) и обработка противоречий:**
  - `CHECKED => (processing_state == "PROCESSED" && human_verification.status == "confirmed" && human_verification.verified_at != null)` — необходимые условия, но их выполнение **не** переводит автоматически `LOST` или `RECONSTRUCTED` в `CHECKED`;
  - При `auto_check.status == "failed"` статус `CHECKED` отклоняется (`REJECT_STATUS_INVARIANT`); при `auto_check.status == "warning"` фиксируется `WARN_STATUS_CONTRADICTION`; `LOST` при техн. ошибке или `RECOGNIZED` при `rejected` отклоняются (`REJECT_STATUS_INVARIANT`).

### 3.7. Устойчивые `node_id` (7 единых правил), Page-Anchored Book Model и переоткрытие книги
- Контракт опирается на **Page-Anchored Book Model**: идентичность объекта (`node_id`), адрес в оригинале (`anchors[]`), содержимое (`raw_text`/`effective_text`) и доказательство привязки (`StatusEnvelope` + `raw_text_hash`/`quote_hash`) являются четырьмя отдельными характеристиками.
- Последовательные порядковые ID вида `p{page}_b{idx}` запрещены в целевом релизе v1.0; во всех слоях (`nodes.json`, `toc.json`, `book-source.json`, `page-map.json`, `search.db`) действуют **7 единых правил жизненного цикла `node_id`**:
  1. **Детерминированная воспроизводимость (`rev 1 → rev 1`):** при неизменном `source.pdf` ID строится от стабильных координат и типа (`<prefix>_p<page4>_<hash8(entity_kind, page_index, quantized_bbox_3dp, structural_key)>`, префиксы `sec_`, `blk_`, `tbl_`, `frm_`, `fig_`) без порядкового `idx` и без опоры только на хеш текста.
  2. **Сохранение ID при правках OCR / соседей:** исправление опечаток в тексте или изменение соседних блоков сохраняет прежний `node_id` при однозначном совпадении объекта.
  3. **Межстраничное сопоставление (`rev N → N+1`):** при переезде объекта на другую страницу поиск идёт по явным сценарным правилам **P1** (`kind` + `raw_text_hash` + `IoU >= 0.50`, либо `IoU >= 0.75` + `structural_key`/`numbering_label`) → **P2** (`kind` + `page_index`/`printed_page_label` + `IoU >= 0.60` + `Jaccard >= 0.70`) → **P3** (уникальный `raw_text_hash` или `printed_page_label`/`toc_path` + `Jaccard >= 0.85` + совместимый `bbox`; для формул и таблиц обязателен совпадающий `numbering_label` или хеш кропа); старый `node_id` переносится **только** при выполнении сценарного правила без конкурирующего кандидата (`score_1 - score_2 >= 0.15`, без неопределённого единого `T_pass`).
  4. **Разделение (`Split`: `1 → N`):** все `N >= 2` новых фрагментов получают **новые `node_id`** (`new_id_1 .. new_id_N`), в `navigation/id-aliases.json` записываются все `(old_id -> new_id_i, reason: "split")`.
  5. **Объединение (`Merge`: `N → 1`):** объединённый объект **обязательно получает НОВЫЙ `node_id`** (`new_id`; **запрещено** молча сохранять один из прежних `old_id` как доминирующий — требует синхронной поправки `18_` §5.1 проход 4), а в `navigation/id-aliases.json` записываются **все** `(old_id_i -> new_id, reason: "merge")`.
  6. **Неоднозначность (`Ambiguity`):** при наличии `>= 2` близких кандидатов (`score_1 - score_2 < 0.15`), невыполнении ни одного из сценарных правил **P1/P2/P3**, пересечении `M:N` или конфликте геометрии и текста (`IoU >= 0.60` при `Jaccard < 0.20`, когда `raw_text_hash` ушёл в другой блок) **автоматическое сохранение `old_id` СТРОГО ЗАПРЕЩЕНО**. Объект получает новый `node_id` и явный статус неоднозначности (**`reliability_status: "UNCERTAIN"`**, **`human_verification.status: "needs_review"`**).
  7. **Перенос закладок в ABB (`Room`):** ABB хранит многофакторный якорь `{ node_id, source_pdf_sha256, page_index, printed_page_label, bbox, raw_text_hash, quote_hash, text_excerpt }` и применяет цепочку: (1) точный `node_id` (если нет флага неоднозначности); (2) однозначный переход через `navigation/id-aliases.json` (`1:1` или подтверждённый `merge` с уведомлением); (3) резервный поиск по `raw_text_hash`/`quote_hash` + `printed_page_label` или `bbox IoU`. **Строгий запрет:** ABB **не должен** переносить закладку автоматически при неоднозначном сопоставлении, неразрешённом `split` (`1→N`) или спорном `merge` — необходимо сохранить fallback-ориентир и предложить пользователю выбор/подтверждение.

### 3.8. Геометрия страниц (`navigation/page-map.json`)
- `coverage_class`: `"text_layer" | "ocr_layer" | "hybrid" | "image_only" | "blank" | "unprocessed"`.
- `media_box`: `[x0, y0, x1, y1] | null` (разрешён `null`, когда извлекатель PDF предоставляет только `/CropBox`; `media_box` и `crop_box` **не могут** быть `null` одновременно; запрещено фиктивно копировать `crop_box` в `media_box`).
- При вычислении смещения между координатами PDF и экраном ABB использует `media_box ?? crop_box` и учитывает `rotation_deg`.

### 3.9. Библиографический паспорт (`passport/metadata.json`)
- `missing_fields_policy: "preserve_null_never_fabricate"`.
- Если тип издания, предметная область или ББК/УДК достоверно не определены, ABB допускает **пустой массив `[]`** для `publication_types`, `subject_domains` и `bibliographic_classifications` (без требования вставлять фиктивную запись `"unknown"`).

### 3.10. Поисковый индекс `search.db` (Q5 / `OD-03`)
- `search.db` является **опциональным (`OPT`)** компонентом во всех тирах (`minimal`, `full`, `extended`).
- ABB **не** зависит от наличия `search.db` для открытия или чтения книги и при её отсутствии строит собственный поисковый индекс из `content/book-source.json` (`effective_text`) — либо честно уведомляет пользователя об отсутствии встроенного индекса, если быстрый индекс ещё не построен.
- Если `search.db` включена в `.bpkg` и объявлена через `"search_fts5"` в `capabilities[]`:
  - запись в ZIP обязательна методом `STORE`;
  - формат: SQLite 3 + FTS5, `schema_version = "1.1.0"` в таблице `metadata`:
    - `metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL)` (`schema_version = '1.1.0'`, `tokenizer = 'unicode61 remove_diacritics 0'`, `yo_folded = 'true'`);
    - `documents(node_id TEXT PRIMARY KEY, title TEXT, body TEXT NOT NULL, node_type TEXT, page_index INTEGER, parent_id TEXT)`;
    - `search_fts` (FTS5 virtual table over `documents`: `title`, `body`, `node_id UNINDEXED`, `tokenize = 'unicode61 remove_diacritics 0'`);
  - значения `documents.node_id` обязаны совпадать с `content/book-source.json` и `nodes.json`.

---

## 4. Пометка будущих возможностей (`DEFERRED` — вне контура Stage 1)

Следующие элементы зафиксированы как совместимый задел и **не** проверяются в текущем `production_lite + minimal`:
- **Уровень `FULL` (Этап 2 BRN):** `structures/tables.json`, `structures/formulas.json`, `assets/catalog.json`, `provenance/source-mapping.json`, `navigation/id-aliases.json`.
- **Уровень `EXT`:** `content/relations-ext.json` (отдельный путь без поломки M0.2 `relations.json`), `concepts.json`, `indexes.json`, `corrections-summary.jsonl`, `quality-report.json`, `book.md`.
- **Опциональный `Typography Profile`:** `font_catalog`, `page_typography`, `block_typography` (с честным различением встроенных шрифтов цифрового PDF и визуальной оценки для сканов; ABB сохраняет право подмены недоступного шрифта).
- **`Book Processing Profile` и `Demand-Driven Book Reconstruction`:** профили потребительской глубины обработки (для текста, формул, таблиц, иллюстраций, типографики и поиска) и проверка пригодности входного `.bpkg` под выбранный профиль без требования к BRN выбрасывать уже надёжно извлечённые данные.
- **Android runtime ABB:** импорт во внутреннюю SQLite `book_content.db`, `Room` (`bookmarks`, `notes`, `reading_progress`), нативный `PdfRenderer` / BNE, компиляция APK.
