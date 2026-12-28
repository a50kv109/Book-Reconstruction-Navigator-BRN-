# BRN — Предложение по доработкам производственного конвейера

> **Статус:** `BRN-ABB-INTEGRATION-REVIEW — ANALYSIS ONLY / FOR OWNER REVIEW`  
> **Ограничение:** данный документ **не** является планом немедленного кодирования. Все пункты со статусом `REQUIRED CHANGE` или `PROPOSED` могут быть перенесены в производственный код **только после** официального утверждения `Gate 0` (`G0-17`) и выпуска согласованного `Draft rev. 3`.

---

## 1. Приоритетные доработки экспортера и валидатора (`Stage 1.1` / после `Gate 0`)

| ID | Затрагиваемые файлы (целевые, сейчас НЕ трогались) | Суть предлагаемого изменения | Статус | Блокер / условие запуска |
| :--- | :--- | :--- | :---: | :--- |
| **`CHG-01`** | `src/lib/bpkg/productionExporter.ts`, `productionTypes.ts` | Переход с `format_version` на `schema_version` во всех 6 производственных JSON-файлах; очистка лишних корневых ключей или перенос BRN-специфичных диагностик под префикс `x_brn_*`. | `REQUIRED CHANGE` | `G0-09`, `G0-17` (`Draft rev. 3`) |
| **`CHG-02`** | `src/lib/bpkg/productionExporter.ts`, `productionValidator.ts` | Выравнивание `package-meta.json`: оставить обязательными ортогональные `package_variant` + `completeness_tier` (при Варианте А `G0-01b`), привести `capabilities[]` к единому словарю (добавить `"toc"`, переименовать `"search_db"` → `"search_fts5"`, убрать `"passport"`, `"provenance"`, `"readiness_report"` либо закрепить их в `Draft rev. 3`), заполнить `producer.paths`/`build_ref`. | `REQUIRED CHANGE` | `G0-01b`, `G0-06`, `G0-11`, `G0-17` |
| **`CHG-03`** | `src/lib/bpkg/productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts` | Разделить `production_readiness` (`"production" \| "working"`) и состояние распознавания/неполноты `reconstruction_state` (`"complete" \| "partial_ocr_required" \| "ocr_required" \| "incomplete"`) в `reports/readiness-report.json`. Сохранить `OD-06` (запрет `"working"` без явного флага). | `REQUIRED CHANGE` | `G0-02b`, `G0-17` |
| **`CHG-04`** | `src/lib/bpkg/productionExporter.ts`, `productionValidator.ts` | Выравнивание `content/book-source.json`: добавить `raw_text_hash` (64-hex UTF-8 SHA-256 полного `raw_text`), обязать `target_text_layer: "raw_text" \| "effective_text"` + `quote_hash_algorithm: "sha256_exact_utf8"` в текстовых якорях; согласовать имя поля `normalized_text` ↔ `effective_text`; выровнять виды якорей (`"page"|"region"|"text"` → `"page_anchor"|"region_anchor"|"text_anchor"`); добавить `reliability_status` и согласовать `role_tag` (разрешить `null` в `Draft rev. 3` либо задать честный `unknown`); убрать из ядра `table_summary`/`formula_summary`/`figure_summary` (перенос в `x_brn_*` или опускание + `structure_ref` и `caption`). | `REQUIRED CHANGE` | `G0-04`, `G0-05`, `G0-17` |
| **`CHG-05`** | `src/lib/extraction/pdfExtractionEngine.ts`, `src/lib/reader/readerBuilder.ts`, `src/lib/bpkg/productionValidator.ts` | Замена хрупких последовательных ID `p{page}_b{idx}` и `p{page}_img{idx}` на детерминированные контентно-устойчивые ID (не зависящие от номера/порядка вставки); при `split (1→N)` и `merge (N→1)` выдавать строго `new_id`; добавить в валидатор запрет на шаблон `^p\d+_(b|img)\d+$` для производственных пакетов `v1.0+`. | `REQUIRED CHANGE` | `G0-08`, `G0-17` *(числовые пороги сопоставления остаются `PROVISIONAL` до `Gate 3`)* |
| **`CHG-06`** | `src/lib/bpkg/productionExporter.ts` | Выравнивание `navigation/page-map.json`: согласовать словарь `coverage_class` (`mixed_page` / `digital_text` / `corrupted_text_layer` ↔ `text_layer` / `ocr_layer` / `hybrid` / `image_only` / `blank` / `unprocessed`), вынести `recommended_action`/`has_text_layer`/`has_encoding_warning` в `x_brn_*` (если не войдут в `Draft rev. 3`). **Не фабриковать** `media_box` — оставить `null` при ограничении `pdfjs-dist`! | `REQUIRED CHANGE` | `G0-09`, `G0-17` *(плюс правка бага `media_box` в ABB)* |
| **`CHG-07`** | `src/lib/bpkg/productionExporter.ts` | Выравнивание `passport/metadata.json`: `bibliography` → `bibliographic`, корневые массивы `publication_types`, `subject_domains`, `bibliographic_classifications`, добавление `missing_fields_policy` и `reconstruction_passport`. **Сохранять** честный `publication_types: []` (`preserve_null_never_fabricate`). | `REQUIRED CHANGE` | `G0-15`, `G0-17` *(плюс снятие `minItems: 1` в ABB)* |
| **`CHG-08`** | `src/lib/bpkg/productionExporter.ts` | Выравнивание `provenance/sources.json`: добавить `primary_source_id`, заменить `role: "primary_original"` → `"primary_pdf"`, выровнять поля записи (`file_path`, `embedded`, `description`). | `REQUIRED CHANGE` | `G0-17` |
| **`CHG-09`** | `src/lib/bpkg/productionExporter.ts` | Выравнивание `reports/readiness-report.json`: перевести на `completeness_tier`, `metrics_groups` (синхронизировать 6 различающихся имён групп), `consumer_warnings`, `missing_capabilities`. **Сохранить инвариант `A6`** (никаких `overall_percent`/`overall_score`). | `REQUIRED CHANGE` | `G0-02b`, `G0-17` |
| **`CHG-10`** | `src/lib/bpkg/productionValidator.ts` | Усиление проверок целостности без смены контракта: (1) проверка ZIP `method === 0` (`STORE`) именно для `source.pdf`; (2) сквозная сверка `book_id` во всех 6 производственных JSON; (3) проверка висячих `parent_node_id`, строгой монотонности `reading_order` и наличия `figure.asset_path` в архиве; (4) базовая проверка SQLite-заголовка/схемы `search.db` при `search_db_included: true`; (5) опциональная проверка по JSON Schema Draft 2020-12 (`Ajv2020`) после утверждения `Draft rev. 3`. | `SUPPORTED WITH LIMITATIONS` → `REQUIRED CHANGE` | Пп. (1–4) независимы от `Draft rev. 3`, п. (5) ждёт `G0-17` |

---

## 2. Предложения уровня `PQA`, `MINOR 1.1+` и масштабируемости

| ID | Суть предложения | Статус | Зависимость / примечание |
| :--- | :--- | :---: | :--- |
| **`PROP-BRN-01`** | Выгрузка поблочных `dehyphenation_edits[]` в `content/book-source.json` (сейчас вычисляются в `readerBuilder.ts`, но в отчёте есть только суммарный счётчик). | `PROPOSED` | Упрощает аудит `raw_text` vs `effective_text` в ABB (`ABB-D06`). |
| **`PROP-BRN-02`** | Отдельный опциональный файл `reports/pqa-report.json` вне `readiness-report.json` (не нарушает `A6`). | `OWNER DECISION REQUIRED` | Зависит от `G0-12` (`PQA-OD-01`). |
| **`PROP-BRN-03`** | Передача `missing_page_gaps`, `continuity_break` и метаданных `AI Quarantine` (`ai_proposals`) в `v1.0` через `x_brn_*` до переноса в `MINOR 1.1`. | `OWNER DECISION REQUIRED` | Зависит от `G0-13` (`PQA-OD-02`). |
| **`PROP-BRN-04`** | Потоковая/дисковая обработка больших книг (`> 50 MB PDF`, `> 512` записей ZIP, `> 128 MB` несжатого `.bpkg`): связать существующий `jobProgressStore.ts` с постраничным экспортом, пересмотреть удержание `pdfBuffer` + `.bpkg` одновременно в ОЗУ (сейчас `709.3 MB RSS` на 50 MB PDF без картинок) и согласовать профиль лимитов с ABB. | `PROPOSED` | Не блокирует `Stage 1` на 24-страничной книге, но критично для реальных иллюстрированных архивных книг на 300–600 страниц. |
| **`PROP-BRN-05`** | Пакет `Stage 2` / `FULL`: `navigation/id-aliases.json`, `provenance/source-mapping.json`, `structures/{tables,formulas}.json`, `assets/catalog.json`, `cover.png`, `provenance/search_effort.json`. | `PROPOSED` | Отложено до завершения `ABB-0a` / `ABB-0b` и базового `MIN`. |
| **`PROP-BRN-06`** | Правка замечаний `ISS-01..12` в корневых M0.2-схемах (`M0.2.1`) без ломки заморозки `BRN-DEC-10`. | `PROPOSED` | По отдельному решению владельца (`OD-07` / `G0-17`). |

---

## 3. Что НЕ следует менять в BRN

| Область | Статус | Причина |
| :--- | :---: | :--- |
| Сохранение корневого `relations.json` массивом M0.2 (`[]`) | `ALREADY IMPLEMENTED` | Защищено `D-06` и `BRN-DEC-10`; при `G0-10(А)` правок в BRN нет. |
| Пути `passport/metadata.json` и корневой `search.db` | `ALREADY IMPLEMENTED` | При `G0-11(А)` переносов нет. |
| Запрет авто-`confirmed` (`D-05` / `A2`) и запрет `overall_percent` в `readiness-report.json` (`A6`) | `ALREADY IMPLEMENTED` | Ключевые инварианты BRN; любые проценты допуска `>80% / ≤80%` относятся к конвейеру приёмки ABB (`ABB-D08`). |
| Отказ от фабрикации `media_box` и `publication_types` | `ALREADY IMPLEMENTED` | Соответствует `preserve_null_never_fabricate`; исправление требуется в схемах ABB. |
| Внутренний UI ABB (`bg-[#DDF5BE]`, адаптивные `dp`-пороги, переключатель макета, `preflight-report.json`, `BNE`) | `NOT APPLICABLE TO BRN` | Не касается производителя `.bpkg`. |
| Подключение `TPASS` или хардкод порогов `IoU`/`Jaccard`/`0.15` как окончательных | `OWNER DECISION REQUIRED` | Запрещено до калибровки на 10–20 книгах (`PQA-OD-04` / `Gate 3`). |

---

## 4. Предлагаемая последовательность (только после `G0-17`)

1. Владелец закрывает блокеры `Gate 0` (`G0-01b`, `G0-02b`, `G0-04`, `G0-05`, `G0-06`, `G0-08`, `G0-09`, `G0-10`, `G0-11`, `G0-14`, `G0-16`, `G0-17`) и уточняет `G0-07`, `G0-12`, `G0-13`, `G0-15`.
2. На стороне ABB выпускается `Draft rev. 3` (с исправлением багов `media_box`, `publication_types.minItems: 1`, `17_` §4.2, `18_` §5.1, `05_` стр. 51).
3. В BRN выполняются `CHG-01..CHG-10` в отдельной ветке/фазе с сохранением `npm test` и перепрогоном `Ajv2020` против финальных схем `Draft rev. 3` (`0` ошибок).
4. Новые эталонные `.bpkg` (`с` и `без search.db`) передаются в `ABB-0b` вместе с синтетической граничной фикстурой ABB (`G0-16`).
