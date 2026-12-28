# BRN ↔ ABB — Дельта требований (что изменилось в ABB и как это влияет на BRN)

> **Статус:** `BRN-ABB-INTEGRATION-REVIEW — ANALYSIS ONLY / FOR OWNER REVIEW`  
> **База сравнения:** переход ABB от снимка `ABB_SANDBOX` (`4c4f97e7`, `2026-12-27`) к актуальному снимку [`../ABB_SNAPSHOT/`](../ABB_SNAPSHOT/) (`f95bfb44`, `2026-12-28`).  
> **Ключевой факт:** JSON-схемы в ABB **не** обновлялись (остаётся `Draft rev. 2`). Все изменения касаются утверждённых архитектурных решений владельца (`ABB-D06..D10`), предложений `Draft rev. 3` и документов `ABB-0a.0`.

---

## 1. Дельта по утверждённым решениям владельца в ABB (`ABB-D06..D10`)

| ID решения ABB | Дата | Что появилось / закрепилось | Статус со стороны BRN | Разъяснение (факт vs ожидание) |
| :--- | :---: | :--- | :---: | :--- |
| **`ABB-D06` (`G0-01`)** | `2026-12-27` | Обязательный `source.pdf` (`STORE`), отдельный цифровой текст, малые локальные `RECONSTRUCTED` с мягким маркером фона, запрет ИИ-генерации фрагментов, честное обозначение лакун. | `SUPPORTED WITH LIMITATIONS` | `source.pdf` (`STORE`), `raw_text` и запрет авто-`confirmed` уже работают. Не хватает поблочных данных `is_reconstructed`/основания (в `Stage 1` не формируются) и поля `target_text_layer` (`G0-04`). Визуальный стиль маркера (`bg-[#DDF5BE]` vs `05_` стр. 51) — `NOT APPLICABLE TO BRN` (но см. `G0-14`). |
| **`ABB-D07` (`G0-02`)** | `2026-12-27` | Не блокировать выпуск из-за неполноты/дефектов; разграничить `missing_page_gaps`, `OCR_REQUIRED`, `RECONSTRUCTED`; запрет тихой склейки через лакуны. | `SUPPORTED WITH LIMITATIONS` | BRN уже выпускает пакеты с `production_readiness: "ocr_required"` и не блокирует сборку. Но `page-map.json` не моделирует `missing_page_gaps` / `continuity_break`, а `production_readiness` смешивает технический допуск контейнера с потребностью в OCR (`G0-02b`). |
| **`ABB-D08` (`G0-03`)** | `2026-12-28` | Приёмка ABB с ориентиром `> 80%` / `≤ 80%` + явное согласие заказчика (человека или агента) + честное раскрытие некалиброванности метода. | `OWNER DECISION REQUIRED` | Принцип утверждён в ABB, формулы $C_{mat}/I_{sem}$ (`PROP-07`) остаются `PROPOSED / UNCALIBRATED`. В BRN `A6` запрещает единый `%` в `readiness-report.json`. BRN должен сохранять 7 неагрегированных групп; расчёт порога 80% — зона ответственности ABB (или отдельная сверка политики с владельцем). |
| **`ABB-D09` (`Input-Std`)** | `2026-12-28` | 4 независимые категории входного контроля (`A/B/C/D`), 4 исхода (`REJECT_TECHNICAL`, `WARNING`, `LIMITATION`, `CONSENT_REQUIRED`), двойной отчёт (Человек + Агент). | `NOT APPLICABLE TO BRN` *(в части отчёта ABB)* / `SUPPORTED WITH LIMITATIONS` *(в части данных BRN)* | Сам формат `preflight-report.json` (`Input-Std-01b`) и bounded-цикл исправлений относятся к ABB. От BRN требуется лишь детерминированный, непротиворечивый `.bpkg` с честными диагностиками в `readiness-report.json` и `package-integrity.json`. |
| **`ABB-D10` (`Adaptive UI`)** | `2026-12-28` | 3 класса экранов (смартфон базовый, промежуточный, планшет расширенный), авто-раскрытие предупреждения о неполноте на 3 открытиях и при изменении материала. | `NOT APPLICABLE TO BRN` | Полностью внутренняя логика Android-приложения ABB. Косвенное требование к BRN: стабильный `source_pdf_sha256` и детерминированная версия/подпись пакета, чтобы ABB мог отслеживать изменение материала. |

---

## 2. Дельта по проектным предложениям ABB (`Draft rev. 3` / `ABB-0a.0` / `PROP-*`)

Эти пункты **не являются утверждённым контрактом** — они перенесены из анализа `ABB-0a.0` и `ABB_DRAFT_REV3_CHANGE_PROPOSAL.md`:

| Тема / ID | Суть требования из `ABB_SNAPSHOT` | Статус для BRN | Что именно требуется (если владелец одобрит) |
| :--- | :--- | :---: | :--- |
| **`G0-01b`** — ортогональные оси в `package-meta.json` | Сделать оба поля обязательными (`package_variant` + `completeness_tier`), убрать `brn_variant_compat`, проверять пары (`production_lite ↔ minimal`, `production_full ↔ full\|extended`). | `OWNER DECISION REQUIRED` | Вариант (А) почти совпадает с текущим BRN (`package_variant` + `completeness_tier` уже пишутся). Потребуется очистить лишние корневые ключи и выровнять `capabilities[]`. |
| **`G0-02b`** — разделение допуска и OCR | Оставить `production_readiness: "production" \| "working"`, а потребность в OCR/неполноту вынести в `reconstruction_state` в `readiness-report.json`. | `REQUIRED CHANGE` *(после `G0-02b`)* | Сейчас BRN пишет `production_readiness: "ocr_required"`, что ломает схему ABB rev. 2. После решения владельца — развести на 2 поля в `productionExporter.ts` и `productionValidator.ts`. |
| **`G0-04`** — `raw_text_hash` + `target_text_layer` | Добавить на блок `raw_text_hash` (SHA-256 полного UTF-8 `raw_text`), в `text_anchor` обязать `target_text_layer: "raw_text" \| "effective_text"` + `quote_hash_algorithm: "sha256_exact_utf8"`, запретив тихую подмену слоя. | `REQUIRED CHANGE` *(после `G0-04`)* | BRN уже считает точный 64-hex UTF-8 SHA-256 `quote_hash` (`D-04`), но не экспортирует `raw_text_hash` и `target_text_layer`. Также переименовать `normalized_text` ↔ `effective_text` по итогу `Draft rev. 3`. |
| **`G0-05`** — таблицы/формулы/рисунки в `MIN` | В ядре `MIN` передавать `structure_ref` (`file: null, entry_present: false, parse_state: "absent"`) + `asset_refs[]` + `caption`; эвристики `table_summary`/`formula_summary`/`figure_summary` выносить в `x_brn_*` или опускать. | `REQUIRED CHANGE` *(после `G0-05`)* | В реальной фикстуре `38` блоков с `table_summary`, `6` с `formula_summary`, `7` с `figure_summary`. |
| **`G0-06`** (`OD-03`) — опциональный `search.db` и `search_fts5` | Снять конфликт `PROP-05`: `search.db` остаётся опциональной (`OPT`, `STORE`), а ABB реализует `packaged-first, rebuild-if-possible`. | `SUPPORTED WITH LIMITATIONS` | Опциональность уже работает в BRN (`no_search.bpkg` чистый). Нужно переименовать capability `"search_db"` → `"search_fts5"` (при одобрении `G0-06`). |
| **`G0-07`** (`SD-05`) — реакция на `DEFLATE` `source.pdf` | Определить, даёт ли сжатый `source.pdf` `REJECT` или `WARN`. | `OWNER DECISION REQUIRED` | BRN уже пишет `source.pdf` методом `0` (`STORE`). Полезно добавить явный assert `method === 0` в `productionValidator.ts`. |
| **`G0-08`** (`GAP-09`, `18_` §5.1) — стабильные `node_id` | Запретить (`REJECT`) `p{page}_b{idx}` для `v1.0+`; при `split` и `merge` строго выдавать `new_id` (правка `18_` §5.1). | `REQUIRED CHANGE` *(после `G0-08`)* | Сейчас **`283/283`** блока используют `p{page}_b{idx}` / `p{page}_img{idx}`. Требуется замена генератора ID в `pdfExtractionEngine.ts` / `readerBuilder.ts` и правило запрета в `productionValidator.ts`. |
| **`G0-09`** (`SD-03`) — расширения `^x_*` и SemVer | Добавить `^x_[a-z0-9_]+$` на все расширяемые объекты и 3-режимный `SemVer` (неизвестная `capability` — всегда `REJECT`). | `PROPOSED` / `OWNER DECISION REQUIRED` | Касается в основном схем ABB (`Draft rev. 3`), но BRN должен перестать писать произвольные корневые ключи без префикса `x_brn_*` и проставлять `schema_version` вместо `format_version`. |
| **`G0-10`** (`D-06`) — корневой `relations.json` | Подтвердить, что корневой `relations.json` остаётся массивом M0.2 (`[]`), а `relations-ext.schema.json` уходит в `DEFERRED`. | `ALREADY IMPLEMENTED` *(в BRN)* / `OWNER DECISION REQUIRED` *(в ABB)* | Соответствует действующему `D-06`. Изменений в BRN не требуется при Варианте (А). |
| **`G0-11`** (`SD-02`) — пути `passport/metadata.json` и корневого `search.db` | Закрепить текущие пути BRN без переноса `search.db` в `indexes/`. | `ALREADY IMPLEMENTED` *(в BRN)* / `OWNER DECISION REQUIRED` *(в ABB)* | При Варианте (А) BRN ничего не меняет. |
| **`G0-12`** (`PQA-OD-01`) — опциональный `reports/pqa-report.json` | Вынести PQA-оценку в отдельный файл вне `readiness-report.json` (`A6`). | `PROPOSED` / `OWNER DECISION REQUIRED` | Сейчас файл не генерируется. |
| **`G0-13`** (`PQA-OD-02`) — `continuity_break` и `ai_proposals` через `x_brn_*` | Передавать флаги разрывов и карантина ИИ в `v1.0` через `x_brn_*` до `MINOR 1.1`. | `PROPOSED` / `OWNER DECISION REQUIRED` | Сейчас не выгружаются. |
| **`G0-14`** (`PQA-OD-03`) — цвет/значок `RECONSTRUCTED` | Устранить конфликт `05_ANDROID_APP_SPEC.md:51` («Синий / жёлтый») с `ABB-D06` (мягкий фон + `[↺]`). | `NOT APPLICABLE TO BRN` *(UI)* / `OWNER DECISION REQUIRED` *(ABB doc)* | На файлы `.bpkg` не влияет. |
| **`G0-15`** (`PQA-OD-03`) — нейтральный UI при `publication_types: []` | При пустом `publication_types` открывать нейтральный режим чтения. | `NOT APPLICABLE TO BRN` *(UI)* / `REQUIRED CHANGE` *(баг схемы ABB rev. 2 `minItems: 1`)* | BRN честно возвращает `publication_types: []` (`preserve_null_never_fabricate`). Баг нужно убрать в схеме ABB `passport-metadata.schema.json`. |
| **`G0-16`** (`SD-06`) — двойной эталон `ABB-0b` | Реальный `.bpkg` из BRN (`с` и `без search.db`) + синтетическая граничная фикстура ABB (`T1..T9`, `LOST`, `OCR_REQUIRED`, `continuity_break`). | `OWNER DECISION REQUIRED` | Фикстуры BRN уже лежат в [`../BPKG_FIXTURES/`](../BPKG_FIXTURES/). Синтетическая граничная фикстура — на стороне ABB. |
| **`G0-17`** (`OD-07`) — разрешение на старт `ABB-0a` | Точка старта обновления 7 `MIN`-схем до `Draft rev. 3` и передачи финального ТЗ в BRN. | `OWNER DECISION REQUIRED` | Блокирует любые правки производственного кода BRN и схем ABB. |

---

## 3. Прочие предложения в `ABB_SNAPSHOT` (вне немедленного `MIN`-контракта)

| Предложение ABB | Статус для BRN | Причина |
| :--- | :---: | :--- |
| **`PROP-06` (`Book Search Core v1.0`)** | `PROPOSED` | `packaged-first, rebuild-if-possible` не обязывает BRN менять внутренний SQLite-формат в `MIN`, но требует честного `search_fts5` / совместимого индекса при наличии. |
| **`PROP-07` (`admission-report.json`, $C_{mat}/I_{sem}$, `search_effort.json`)** | `PROPOSED` | Некалиброванная методика до `Gate 3`. `search_effort.json` относится к `FULL`/расширениям, не к `MIN`. |
| **`PROP-08` (Google AI Studio Android Builder Micro-Spike)** | `NOT APPLICABLE TO BRN` | Внутренний прототип инструментария сборки APK в ABB. |
| **`PROP-09` / `PROP-13` (`preflight-report.json`, 2-уровневый допуск)** | `NOT APPLICABLE TO BRN` | Внутренний выходной формат валидатора ABB (`Input-Std-01b`). |
| **`PROP-10` / `PROP-11` (`dp`-пороги, переключатель `Авто \| Смартфон \| Планшет`)** | `NOT APPLICABLE TO BRN` | Внутренний адаптивный UI Android-приложения (`UI-Adaptive-01b`). |
| **`PROP-12` (`Cover-Prov-01`: `ORIGINAL_COVER \| GENERATED_COVER \| NO_COVER`)** | `PROPOSED` | Прямо указано, что новых обязательных полей внешнего `.bpkg` не вводится; в `MIN` отсутствие обложки (`cover.png` отложен в `FULL`) не должно снижать полноту книги. |
| **`BNE-Concept` (`GAP-16,18,19,20`)** | `NOT APPLICABLE TO BRN` | Внутренний слой навигации ABB (`Book Navigation Engine`). |

---

## 4. Дефекты в самих схемах ABB `Draft rev. 2` (не должны переноситься в BRN)

Подтверждено прямой сверкой файлов в [`../ABB_SNAPSHOT/schemas/production-bpkg-v1.0.0-draft/`](../ABB_SNAPSHOT/schemas/production-bpkg-v1.0.0-draft/):
1. **`page-map.schema.json`:** требует ненулевой `media_box`, хотя `pdfjs-dist` честно возвращает `null` на `24/24` страницах — это нарушает принцип `preserve_null_never_fabricate`.
2. **`passport-metadata.schema.json`:** задаёт `publication_types.minItems: 1`, что вынуждает выдумывать тип публикации для неклассифицированного исходника (`publication_types: []`).
3. **`17_` §4.2:** содержит устаревшее описание хэширования «нормализованного фрагмента», конфликтующее с `D-04` (`sha256_exact_utf8`).
4. **`18_` §5.1:** допускает сохранение доминирующего `old_id` при `merge`, конфликтуя с `PQA` §10 (`new_id`).
5. **`05_ANDROID_APP_SPEC.md:51`:** упоминает «Синий / жёлтый» цвет шрифта `RECONSTRUCTED`, конфликтуя с `ABB-D06` (`G0-14`).
6. **`package-meta.schema.json` / `readiness-report.schema.json`:** отсутствие сквозного `^x_[a-z0-9_]+$` на ряде вложенных объектов и отсутствие 3-режимного правила `SemVer` (`G0-09`).
