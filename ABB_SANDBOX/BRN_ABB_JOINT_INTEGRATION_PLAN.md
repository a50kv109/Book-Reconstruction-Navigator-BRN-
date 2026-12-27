# Совместный план интеграции и согласования контракта BRN ↔ ABB (`v1.0`)

**Дата:** 2026-12-27  
**Статус:** `PROPOSED FOR OWNER APPROVAL`  
**Режим работы:** аналитика и планирование внутри `ABB_SANDBOX/`. Исходный код BRN (`src/`, `server.ts`), `docs/`, JSON Schema (`schemas/` и `ABB_SANDBOX/abb-upstream/`), `package.json`, `tsconfig.json` и тестовые `.bpkg` в `ABB_SANDBOX/inbox/` **не изменялись**; Этап 2 BRN (`production_full`) **не запускался**; Android-код ABB **не создавался**.

---

## 1. Краткое описание обоих станков и границ контура

| Критерий | Станок № 1 — **BRN** (`Book-Reconstruction-Navigator-BRN-`) и совместимые производители | Станок № 2 — **ABB** (`Android-Book-Builder-ABB`) |
| :--- | :--- | :--- |
| **Назначение** | Обработка исходных PDF/сканов, извлечение/OCR, реконструкция текста, структур и метаданных, трассировка происхождения (`provenance`) и выпуск универсального цифрового книжного ресурса **`.bpkg`**. | Приём и строгая проверка (`Fail Closed`) производственного `.bpkg`, импорт в локальное хранилище приложения, сборка интерфейса чтения/поиска/ссылок на оригинал и компиляция APK. |
| **Один источник — множество производных** | **Универсальный ресурс, а не экспорт под один экран:** один и тот же `.bpkg` (с обязательной привязкой к страницам `source.pdf`) может питать ABB (Android-книга), интерактивный математический/инженерный стенд, учебный тренажёр, научный каталог или предметных ИИ-агентов. Производитель `.bpkg` не обязан быть BRN (возможен любой совместимый инструмент/агент в `producer`). | Потребитель не привязывается к имени `"BRN"`, а ядро `.bpkg` остаётся consumer- и UI-agnostic: каждый потребитель применяет свой профиль и глубину отображения к единому верифицированному источнику. |
| **Что входит в ответственность** | Извлечение текста/графики, `source.pdf`, M0.2-совместимость, `package-meta`, `book-source`, `page-map`, `passport`, `provenance`, `readiness-report`, опциональная `search.db`. | Импортёр `.bpkg`, валидатор инвариантов, `book_content.db`, `Room` (закладки, заметки, прогресс чтения), BNE, PDF-вьюер с подсветкой `bbox`, Android-сборка. |
| **Что строго ЗАПРЕЩЕНО делать** | Не формирует Android-ресурсы (`res/`), Kotlin-код, APK, пользовательские закладки, внутренние схемы БД (`book_content.db`) и допущения под одного потребителя. | Не переизвлекает книгу из PDF с нуля (если пакет валиден), не додумывает отсутствующие поля, не повышает статус до `CHECKED`/`LOST` автоматически. |
| **Единственный интерфейс обмена** | Самодостаточный ZIP-архив **`.bpkg`** (`package_kind: "production"`) + комплект передачи релиза (раздел 5). | Принимает исключительно валидный **`.bpkg`** и сопровождающий отчёт готовности. |

---

## 2. Текущее состояние интеграции (проверено по факту)

### 2.1. Реальное состояние репозиториев и артефактов
- **BRN (текущий workspace):** Stage 0 и Stage 1 реализованы и проверены (`61/61` тестов в `vitest`, `tsc --noEmit` без ошибок, `vite build` проходит). Конвейер `src/lib/bpkg/bpkgBuilder.ts` + `productionExporter.ts` + `productionValidator.ts` формирует пакеты `production_lite + minimal`.
- **ABB (`ABB_SANDBOX/abb-upstream/`):** зафиксирован на upstream-коммите `4c4f97e7bec30d3b806a464e74c8ee30e93fef07` (`main`, `2026-12-27T11:00:40Z`, *"docs: update Production BookPackage spec to v1.0 draft rev. 2"*). На данном коммите **исходного кода Android/Kotlin в ABB ещё нет** (`src/App.tsx` — заглушка AI Studio `116` байт). Реальным артефактом приёмки выступают спецификации `16..19*.md`, `DECISIONS_LOG.md` и **13 JSON Schema Draft 2020-12** в `schemas/production-bpkg-v1.0.0-draft/`.
- **Песочница `ABB_SANDBOX/`:** собраны два реальных пакета из `examples/fixtures/intro_mechanics_test_book.pdf` (`24` стр., SHA-256 `15d6c47d88431813...`):
  1. `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.bpkg` — `9,568,343` байт, `21` файл в ZIP (**с** `search.db`);
  2. `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.no_search.bpkg` — `9,248,712` байт, `20` файлов в ZIP (**без** `search.db`).

### 2.2. Итоги проверки в песочнице (`SANDBOX_COMPATIBILITY_REPORT.md`)
- **`PASS` (содержимое и базовые инварианты на обоих `.bpkg`):**
  - Безопасный ZIP, `package-integrity.json` без self-hash (`20`/`19` файлов совпали по SHA-256 и `size_bytes`), `source.pdf` методом `STORE` с тройной сверкой SHA-256 (`tripleShaMatch: true`);
  - `283` блока в `book-source.json` со строго возрастающим `reading_order: 0..282`, полный текст (`never_truncate`, `6` блоков длиннее 320 симв., макс. `551`), `24` страницы в `page-map.json`, все `bbox` в `[0..1]`, `humanConfirmedCount: 0`;
  - `search.db` (`STORE`, `schema_version: "1.1.0"`) в первом пакете открывается через `node:sqlite`, `docsCount: 237`, FTS5-поиск `'механика'` возвращает `p2_b2`, `p2_b3`; во втором пакете `search.db` корректно отсутствует.
- **`PARTIAL` (3 системные области):**
  1. Все `283` блока используют хрупкие порядковые ID `p{page}_b{idx}` (запрещено политикой ABB).
  2. На всех `24` страницах `media_box: null` при заполненном `crop_box` (особенность `pdfjs-dist`, но схема ABB требует массив из 4 чисел).
  3. SQLite-схема таблиц `search.db` (`metadata`, `documents`, `search_fts`) не закреплена в документации ABB (`OD-03`).
- **`FAIL` по строгой схеме `Ajv2020` (`ABB Draft rev. 2`) — ошибки на всех 6 файлах `MIN` (вариант с `search.db` / без неё):**
  - `package-meta.json`: `21` / `19` ошибок;
  - `content/book-source.json`: `19 060` / `19 060` ошибок;
  - `navigation/page-map.json`: `122` / `122` ошибок;
  - `passport/metadata.json`: `12` / `12` ошибок;
  - `provenance/sources.json`: `14` / `14` ошибок;
  - `reports/readiness-report.json`: `11` / `11` ошибок.
  *(При этом фундаментального конфликта по данным нет — ~75% ошибок вызваны расхождением версий ключей/enums и строгим `additionalProperties: false` без сквозного `^x_*`.)*

---

## 3. Протокол согласования решений: `Q1–Q6` и 10 дополнительных архитектурных требований

Подробный попольный анализ зафиксирован в [`ABB_SANDBOX/BRN_ABB_CONTRACT_RECONCILIATION.md`](./BRN_ABB_CONTRACT_RECONCILIATION.md). Ниже — сводная таблица решений, их влияния на обратную совместимость, затрагиваемых файлов и проверяющих тестов.

### 3.1. Решения по ключевым вопросам `Q1–Q6`

| ID | Тема | Сейчас в BRN | Сейчас в ABB (`rev. 2`) | Предлагаемое решение *(рекомендация)* | Обратная совместимость | Затронутые файлы | Проверяющий тест |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Q1** | **`package_variant` и `completeness_tier`** | Обязательны оба (`productionTypes.ts:31-45`). | Обязателен `completeness_tier`; `brn_variant_compat: enum \| null`. | **`NEEDS_OWNER_DECISION`:** сделать оба поля **обязательными** в `package-meta.json` (`package_variant`: `"production_lite" \| "production_full"`, `completeness_tier`: `"minimal" \| "full" \| "extended"`), заменив `brn_variant_compat`, с матрицей допустимых пар. | Сохраняет текущую модель BRN; заменяет черновой `brn_variant_compat` до заморозки `1.0.0`. | ABB `package-meta.schema.json`, `17_`, `19_`; BRN `productionTypes.ts` | `Ajv2020` + проверка матрицы пар в `stage1.test.ts` и `verify-production-bpkg.mjs` |
| **Q2** | **`production_readiness` vs `reconstruction_state`** | Единое `"ready" \| "working" \| "ocr_required" \| "incomplete"` (реальный `.bpkg` выдал `"ocr_required"` при 1 стр. `corrupted_text_layer`). | Строго `"production" \| "working"` (остальное отклоняется). | **`NEEDS_OWNER_DECISION`:** разделить оси: `production_readiness: "production" \| "working"` (допуск ABB, `--allow-working` только для `"working"`); отдельное **`reconstruction_state`** (`"complete" \| "partial_ocr_required" \| "ocr_required" \| "incomplete"`) в `readiness-report.json` + `consumer_warnings[]`. | Не маскирует книги с частичным OCR под полностью распознанные и не блокирует приёмку годных книг. | ABB `package-meta.schema.json`, `readiness-report.schema.json`; BRN `productionTypes.ts`, `productionExporter.ts` | Инвариантный тест `production_readiness !== "ocr_required"` + наличие `reconstruction_state` на фикстуре с OCR-кандидатом |
| **Q3** | **Разделение `raw_text_hash` (блок) и `quote_hash` (фрагмент, `D-04`, вкл. `Q3a`)** | В BRN есть `computeFullQuoteHash(raw_text)` (64-hex от всего `raw_text`) и `normalized_text_sha256`; сейчас весь `raw_text` записывается и как `text_anchor.quote_hash` (`0..length`), а в M0.2 `nodes.json` используется 32-hex `computeQuoteHash`. | В `textAnchor` (`common.defs`) — 64-hex `quote_hash` и опциональные `char_start`/`char_end`; мета-поля вырезаны (`additionalProperties: false`); в `17_` §4.2 ошибочно указан «нормализованный» текст; отдельного `raw_text_hash` на блоке нет. | **`NEEDS_OWNER_DECISION`:** **не смешивать две задачи** (см. подробный разбор §3.3): 1) **`blocks[].raw_text_hash`** (`64-hex SHA-256(UTF-8 raw_text)`) — контроль целостности всего исходного блока (наследует `computeFullQuoteHash`); 2) **`text_anchor.quote_hash`** (`64-hex SHA-256(UTF-8 slice[char_start:char_end])`) с `quote_hash_algorithm: "sha256_exact_utf8"`, **обязательным `target_text_layer: "raw_text" \| "effective_text"`** (без неявного default и без тихой подмены слоёв — решение по `Q3a`), `source_block_id`, `segment_index`; M0.2 `32-hex` в `nodes.json` не трогать. | Сохраняет точную семантику `computeFullQuoteHash` (`raw_text_hash`), однозначно разделяет исходную (`"raw_text"`) и реконструированную (`"effective_text"`) привязки и полностью совместимо с M0.2 `nodes.json`. | ABB `book-source.schema.json`, `common.defs.schema.json`, `17_` §4.2; BRN `productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts` | Раздельные проверки: `raw_text_hash === SHA256(UTF8(raw_text))`, обязательность `target_text_layer`, тест запрета тихой подмены слоя при `raw_text: null` + `target_text_layer: "raw_text"`, тест коллизии составного блока (`char_end < length`) |
| **Q4** | **Таблицы, формулы и рисунки в `minimal`** | В `BookSourceBlock` вложены `table_summary`, `formula_summary`, `figure_summary` (`asset_path`, `caption`, `latex_hint`). | Запрещены (`additionalProperties: false`); используются `structure_ref` и `asset_refs[]` (`caption` в схеме отсутствует). | **`NEEDS_OWNER_DECISION`:** не создавать фиктивных `tables.json`/`formulas.json`; для `table`/`formula` ставить `structure_ref` (`entry_present: false, parse_state: "absent"`), для `figure` — `asset_refs[]` + опциональный `caption: string \| null` в `book-source.schema.json`; опц. подсказки BRN допустимы только под `x_brn_*`. | Сохраняет подпись и картинку рисунков в `minimal` без нарушения чистоты контракта структур `FULL`. | ABB `book-source.schema.json`; BRN `productionTypes.ts`, `productionExporter.ts` | Проверка `minimal`: `tables.json` отсутствует, у таблиц/формул `parse_state === "absent"`, у рисунков валидны `asset_refs[]` |
| **Q5** | **Переносимый `search.db` (`OD-03`)** | Опция `includeSearchDb` (SQLite FTS5 `v1.1.0`: `metadata`, `documents`, `search_fts`, метод `STORE`). | `OPT` (`OD-03` открыто), без SQL-спецификации; в `capabilities` имя `"search_fts5"`. | **`NEEDS_OWNER_DECISION`:** `search.db` строго опциональна (`OPT`) во всех тирах; производитель объявляет `"search_fts5"` + `paths.search_db` только при наличии; документировать схему M0.2 FTS5 `v1.1.0`; при отсутствии `search.db` ABB индексирует `book-source.json` (либо честно сообщает пользователю). | Оба варианта сборки (с `search.db` и без неё) одинаково валидны на входе ABB. | ABB `17_` §8, `19_` §8, `BRN_BPKG_CONSUMER_SPEC.md`; BRN `productionExporter.ts` (`"search_fts5"`) | Тесты обоих `.bpkg` в `ABB_SANDBOX` (`search_fts` query при наличии и `INFO_SEARCH_DB_ABSENT` без неё) |
| **Q6** | **Расширения `x_*` и эволюция `MINOR` (`SD-03`)** | Валидатор BRN игнорирует неизвестные необязательные поля. | `^x_[a-z0-9_]+$` прописан только в корне; `additionalProperties: false` везде; в `18_` §8.1 заложена идея толерантности `MINOR`. | **`NEEDS_OWNER_DECISION`:** разрешить `^x_[a-z0-9_]+$` (`x_brn_*`, `x_abb_*`, `x_ext_*`, `x_vendor_*`) **на всех расширяемых вложенных объектах**; закрепить 3-режимную проверку SemVer (`MINOR <= abb` строгий, `MINOR > abb` толерантен **только** к необязательным полям данных; неизвестные активные **`capabilities[]` всегда `REJECT`**). | Защищает контракты `1.x` от ломки при добавлении полей, не позволяя молча глотать незнакомые фичи. | Все 13 схем ABB (`common.defs` и др.), `18_` §7–8, `BPKG_SCHEMA_VERSIONING.md` | Юнит-тесты валидатора: `x_brn_*` на вложенном блоке = PASS, неизвестное поле при том же `MINOR` = FAIL, неизвестная `capability` при старшем `MINOR` = FAIL |

---

### 3.2. Решения по 10 дополнительным архитектурным требованиям

| № | Требование | Текущее состояние BRN | Текущее состояние ABB | Согласованное решение *(статус)* | Обратная совместимость | Файлы и проверяющий тест |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **A** | **`raw_text` vs `effective_text` (`Q3a`)** | Есть `raw_text` (обяз.) и `normalized_text` (опц.). | Есть `effective_text` (обяз.) и `raw_text` (опц.). | **`PROPOSED`:** в `book-source.json` передавать оба — `effective_text` (чтение/поиск) и `raw_text` (исходник до правок; обязателен при `raw_text_hash != null` или `text_anchor` с `target_text_layer: "raw_text"`). При `raw_text === null` допускается `text_anchor` только с явным обязательным `target_text_layer: "effective_text"` без автоподмены. | Никакой потери исходника, прозрачное различие слоёв привязки и единый слой чтения. | `book-source.schema.json`, `common.defs.schema.json`, `productionExporter.ts`; тесты `raw_text`, `effective_text` и запрета автоподмены слоя |
| **B** | **Явный `role_tag` без `null`** | `237` из `283` блоков имеют `role_tag: null`. | Строгий не-nullable enum (`"body"`, `"object"`, ...). | **`PROPOSED`:** маппить `null` → `"object"` для `table`/`formula`/`figure`/`scheme`, `"footnote"` → `"footnote"`, остальное → `"body"`. | Устраняет `237` ошибок схемы и упрощает фильтрацию колонтитулов в ABB. | `productionExporter.ts`, `productionTypes.ts`; проверка `role_tag !== null` по всем блокам |
| **C** | **Устойчивые `node_id` (7 единых правил) и Page-Anchored Book Model** | Все `283` блока имеют порядковые `p{page}_b{idx}`. | Запрещены `p12_b3`; префиксы `sec_`, `blk_`, `tbl_`, `frm_`, `fig_` + `id-aliases.json` (`rev > 1`). | **`PROPOSED` (см. §3.4):** детерминированный ID при `rev 1` на `(entity_kind, page_index, quantized_bbox, structural_key)`; сохранение ID при правках OCR и переезде на другую страницу при однозначном совпадении; **новый ID** и при `split` (`1→N`), и при `merge` (`N→1`) с записью в `id-aliases.json`; **запрет** авто-сохранения ID при неоднозначности (`UNCERTAIN` + `needs_review`); **запрет** авто-переноса закладок при неоднозначности. | Полная воспроизводимость, исключение ложного сцепления сущностей при `merge`/неоднозначности и безопасный перенос закладок. | `pdfExtractionEngine.ts`, `readerBuilder.ts`, `productionExporter.ts`; тесты 7 сценариев `node_id`, `sequentialNodeIdsCount === 0` |
| **D** | **4-частный `StatusEnvelope` (`A2/A3`)** | Нет `reliability_status`; `processing_state` lowercase; свои поля `auto_check`. | `reliability_status` + UPPERCASE `processing_state` + `auto_check` + `human_verification`; правило `if/then` для `CHECKED`. | **`PROPOSED` (см. §3.5):** принять 4-компонентную модель ABB; строго зафиксировать **одностороннее** условие **`CHECKED => PROCESSED + confirmed + verified_at != null`** (не `⇔`!), разделить 3 независимых измерения и прописать матрицу противоречий статусов. | Исключает как фабрикацию `CHECKED`, так и авто-перевод подтверждённых `LOST`/`RECONSTRUCTED` в `CHECKED`. | `common.defs.schema.json`, `productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts`; матрица тестов противоречий статусов |
| **E** | **Явные `"toc"`, `paths{}`, `"search_fts5"` в `package-meta.json`** | Нет `"toc"` в `capabilities`, нет `paths{}`, используется `"search_db"`. | Требуются `"toc"`, `"search_fts5"`, опц. `paths{}`. | **`PROPOSED`:** добавить `"toc"` и `paths{}` ко всем имеющимся файлам, переименовать `"search_db"` → `"search_fts5"`, убрать `"passport"`/`"provenance"`/`"readiness_report"` из `capabilities[]` (они безусловны для `MIN`). | Устраняет ручной хардкод путей в ABB и расхождение по `search.db`. | `productionExporter.ts`, `productionValidator.ts`; сверка `paths{}` и `capabilities[]` в песочнице |
| **F** | **Честный `media_box: pdfBox \| null`** | `media_box: null`, `crop_box: [...]` на всех `24` страницах (`pdfjs-dist`). | `media_box` запрещён как `null` (`24` ошибки Ajv). | **`PROPOSED`:** разрешить `media_box: oneOf [pdfBox, null]` в `page-map.schema.json` при условии, что минимум одно из `media_box` или `crop_box` не `null` (запрет копирования `crop_box` в `media_box`!). | Сохраняет честность данных (`D-02`), не выдумывая `/MediaBox`. | `page-map.schema.json`; тест на допустимость `media_box: null` при валидном `crop_box` и отказ при обоих `null` |
| **G** | **Пустые массивы классификации вместо `"unknown"`** | `classification: { publication_types: [], ... }`. | `publication_types` в корне требует `minItems: 1`. | **`PROPOSED`:** перейти на корневую структуру `passport-metadata.schema.json`, но **снять `minItems: 1`** у `publication_types` в схеме ABB, разрешив `[]` без фиктивной заглушки `"unknown"`. | Исполняет `missing_fields_policy: preserve_null_never_fabricate`. | `passport-metadata.schema.json`, `productionTypes.ts`, `productionExporter.ts`; тест паспорта с `publication_types: []` |
| **H** | **Сохранение `basis_source_id` в `human_verification`** | Поле `basis_source_id` присутствует (`productionTypes.ts:95`). | Поле отсутствует (`additionalProperties: false` отклоняет). | **`PROPOSED`:** добавить опциональное `basis_source_id: nodeId \| null` в `common.defs.schema.json#/$defs/humanVerification` (при сохранении `reviewer_role` без ФИО/email). | Поддерживает требование `A7` (трассировка основания ручной правки). | `common.defs.schema.json`, `productionTypes.ts`; `Ajv2020` тест с `basis_source_id: null` и со строкой |
| **I** | **7 групп метрик готовности без единого `%`** | `metrics: { 7 групп }` с конкретными счётчиками, но другой структурой. | `metrics_groups: { 7 групп }` в виде `{ status, counts, notes }`. | **`PROPOSED`:** BRN использует `metrics_groups` ABB (`source_integrity`, `text_completeness`, `structure_and_toc`, `special_objects`, `grounding_and_links`, `verification_coverage`, `metadata_and_classification`), перенося все счётчики внутрь `counts` и заполняя `consumer_warnings[]`. | Полностью сохраняет аналитику BRN и инвариант `A6` (без `overall_percent`). | `readiness-report.schema.json`, `productionTypes.ts`, `productionExporter.ts`; проверка наличия 7 групп и отсутствия `overall_percent` |
| **J** | **Заморозка корневого M0.2 `relations.json` (`D-06`)** | Строго массив (`[]` в `minimal`), валиден по M0.2. | В `Draft rev. 2` есть `relations-ext.schema.json` (объект-обёртка). | **`PROPOSED`:** в `v1.0` оставить корневой `relations.json` нетронутым массивом M0.2; расширенный граф `relations-ext` перевести в **`DEFERRED`** и для `EXT` вынести по отдельному пути (`content/relations-ext.json`). | Нулевой риск поломки существующих читателей M0.2. | `bpkgBuilder.ts`, `schemas/bookpackage/relations.schema.json`, `BPKG_SCHEMA_VERSIONING.md`; тест `Array.isArray(relations)` |

---

### 3.3. Разделённая модель хеширования текста и выбор текстового слоя `Q3a` (`raw_text_hash` vs `quote_hash`)

Проверка исходников BRN показала две существующие функции, семантику которых нельзя смешивать:
- **`computeQuoteHash(text)`** (`src/lib/extraction/anchorService.ts:17`, используется в `bpkgBuilder.ts:125` для M0.2 `nodes.json`): возвращает **32-hex префикс** `SHA-256(UTF-8)`. Относится только к замороженному M0.2 `nodes.json` (`schemas/bookpackage/nodes.schema.json`) и **сохраняется там без изменений**.
- **`computeFullQuoteHash(rawText)`** (`src/lib/extraction/anchorService.ts:25`, используется в `productionExporter.ts:130, 226` и `productionValidator.ts:310`): вычисляет **полный 64-hex `SHA-256` от точных байтов UTF-8 полного `raw_text`** без нормализации и обрезки (`D-04`). В текущей реализации Stage 1 этот хеш записан внутрь `text_anchor` с `char_start: 0, char_end: rawText.length`, что смешивает задачу «хеш целого блока» с задачей «хеш адресуемого фрагмента/цитаты» (например, одного абзаца внутри многоабзацного блока).

**Предлагаемая разделённая модель (`PROPOSED FOR OWNER APPROVAL`):**

| Характеристика | `raw_text_hash` *(уровень блока `blocks[]`)* | `quote_hash` *(уровень якоря `text_anchor`)* |
| :--- | :--- | :--- |
| **Назначение** | Криптографическая фиксация целостности **всего исходного текста блока** до редакторских правок и дефисных склеек (наследует точную семантику BRN `computeFullQuoteHash`). | Адресация и криптографическая привязка **конкретного текстового фрагмента / цитаты** `[char_start, char_end)` к конкретному объявленному текстовому слою блока. |
| **Точные входные данные** | Полная строка `block.raw_text` в байтах **UTF-8 без нормализации, тримминга и сжатия пробелов**. | Строковый срез `targetText.slice(char_start, char_end)` в байтах **UTF-8 без нормализации**, где `targetText = block[anchor.target_text_layer]` (индексы `char_start`, `char_end` в UTF-16 code units JS/ECMA-262). |
| **Алгоритм и кодировка** | `SHA-256`, lowercase hex, строго `64` символа (`^[0-9a-f]{64}$`), метод `"sha256_exact_utf8"`. | `SHA-256`, lowercase hex, строго `64` символа (`^[0-9a-f]{64}$`), явное поле `quote_hash_algorithm: "sha256_exact_utf8"`. |
| **Обязательность полей** | На `blocks[i]` (`rev. 3`): **обязателен (64-hex)** при `raw_text !== null && raw_text.length > 0`; строго `null` при `raw_text === null` или пустой строке. | Сам `text_anchor` **опционален**; внутри каждого присутствующего `text_anchor` **обязательны** поля `quote_hash`, `char_start`, `char_end`, `quote_hash_algorithm` и **`target_text_layer: "raw_text" \| "effective_text"`** (без значения по умолчанию!). |
| **Правила выбора слоя (`Q3a`)** | Если `raw_text === null` (ручная реконструкция без исходного слоя, `figure` без текста, `LOST`), `raw_text_hash` **строго `null`** (запрещено подставлять хеш `""` или `effective_text`). | 1. При наличии `raw_text` якорь рекомендуется строить с `target_text_layer: "raw_text"` (привязка к неизменённому первоисточнику).<br>2. Если `raw_text === null`, но заполнен `effective_text` (или цитируется именно реконструированный текст чтения), `text_anchor` допускается **только** при явном **`target_text_layer: "effective_text"`**.<br>3. Если оба (`raw_text` и `effective_text`) `null` или пусты — `text_anchor` **запрещён** (используются `region_anchor` + `page_anchor`). |
| **Запрет тихой подмены и проверка** | 1. При `raw_text !== null && raw_text.length > 0`: `SHA256(UTF8(raw_text)) === raw_text_hash` (`REJECT_RAW_TEXT_HASH_MISMATCH`).<br>2. Если `raw_text === null` и `raw_text_hash !== null` → `REJECT_RAW_TEXT_HASH_MISMATCH`. | 1. Отсутствие `target_text_layer` → `REJECT_SCHEMA_VIOLATION`.<br>2. Если `block[target_text_layer] === null` (или пуст) → **`REJECT_QUOTE_HASH_UNVERIFIABLE`** (**автоматический silent fallback между `"raw_text"` и `"effective_text"` СТРОГО ЗАПРЕЩЁН**!).<br>3. `0 <= char_start < char_end <= targetText.length` (`REJECT_TEXT_ANCHOR_RANGE`).<br>4. `SHA256(UTF8(targetText.slice(char_start, char_end))) === quote_hash` (`REJECT_QUOTE_HASH_MISMATCH`).<br>5. В UI потребителей привязка к `"raw_text"` и привязка к `"effective_text"` различаются явно. |

---

### 3.4. Единая модель идентификаторов `node_id` (7 правил) и Page-Anchored Book Model

Контракт закрепляет принцип **Page-Anchored Book Model**: смысловая структура всегда привязана к странице первоисточника как базовой координатной системе (`page_id`, `page_index`, `printed_page_label`, `page_image_ref`, геометрия `page-map.json`), а каждый объект описывается **четырьмя независимыми характеристиками**: *(1) идентичность объекта (`node_id`)*, *(2) адрес расположения (`anchors[]`)*, *(3) содержимое (`raw_text`/`effective_text`)* и *(4) доказательство привязки (`StatusEnvelope` + `quote_hash`/`raw_text_hash`)*.

Ниже сведены **7 единых обязательных правил жизненного цикла `node_id`** (одинаковых для спецификаций BRN и ABB):

| № | Сценарий / правило | Единое согласованное правило (`PROPOSED FOR OWNER APPROVAL`) |
| :-: | :--- | :--- |
| **1** | **Повторная обработка неизменённой книги (`rev 1 → rev 1`)** | **Детерминированная воспроизводимость без опоры на один текст:** при первом выпуске (`rev 1`) `node_id` вычисляется от стабильных характеристик *сущность + локализация в оригинале*: `<prefix>_p<page4>_<hash8(entity_kind, page_index, quantized_bbox_3dp, structural_key)>` (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`; суффикс `_02` при редкой коллизии). Порядковый индекс блока на странице (`idx`) и соседние блоки **не** участвуют. Неизменный `source.pdf` всегда воспроизводит те же `node_id`. |
| **2** | **Исправление опечаток OCR / правка текста и правка соседей** | **Сохранение идентичности объекта при однозначном соответствии:** правка символов/опечаток в тексте или удаление/добавление соседнего блока (напр. колонтитула) **не** меняет `node_id`: первичный ключ при `rev 1` опирается на геометрию и род сущности, а при `rev > 1` однозначно сопоставленный блок сохраняет прежний `old_id`, обновляя только `effective_text`/`raw_text_hash` и статус. |
| **3** | **Переезд объекта на другую страницу (`rev N → N+1`)** | **Межстраничное сопоставление при сдвиге вёрстки/нумерации:** матчер ищет кандидата на соседних/перенумерованных страницах по явным сценарным правилам **P1 / P2 / P3 / SpecialObject** (см. таблицу ниже и `docs/01_ARCHITECTURE/PRODUCTION_QUALITY_ASSESSMENT.md` §10, без использования неопределённого единого `T_pass`). Прежний `node_id` переносится **только** при выполнении сценарного условия однозначности и отрыве от второго кандидата `score_1 - score_2 >= 0.15`. |
| **4** | **Разделение объекта (`Split`: `1 → N`)** | При разделении одного блока на `N >= 2` фрагментов **все** результирующие фрагменты получают **новые детерминированные `node_id`** (`new_id_1 .. new_id_N`). Запрещено молча оставлять `old_id` одному из обломков. В `navigation/id-aliases.json` записываются все `N` связей **`(old_id -> new_id_i, reason: "split")`**. |
| **5** | **Объединение объектов (`Merge`: `N → 1`)** | При слиянии `N >= 2` исходных блоков в один объект объединённому объекту **обязательно присваивается НОВЫЙ `node_id`** (`new_id`). **Строго запрещено** молча переиспользовать один из прежних `old_id` как доминирующий! В `navigation/id-aliases.json` фиксируются **все** исходные связи **`(old_id_i -> new_id, reason: "merge")`**. |
| **6** | **Неоднозначное сопоставление (`Ambiguity`)** | **Запрет автоматического сохранения `old_id`:** при невыполнении условий однозначности (критерии отказа ниже) матчер **не вправе** автоматически переносить прежний `node_id`. Объект получает **новый `node_id`**, а в его `StatusEnvelope` выставляется статус неоднозначности (**`reliability_status: "UNCERTAIN"`** и **`human_verification.status: "needs_review"`**, с фиксацией кандидатов/флага конфликта в `id-aliases.json` или `x_*` до решения человека). |
| **7** | **Перенос пользовательских закладок (потребитель, напр. ABB `Room`)** | Потребитель хранит многофакторный якорь закладки `{ node_id, source_pdf_sha256, page_index, printed_page_label, bbox, raw_text_hash, quote_hash, text_excerpt }` и применяет цепочку: (1) точный `node_id` (если объект не помечен конфликтом/неоднозначностью); (2) однозначный `1:1` или подтверждённый `merge` (`N→1`) через `navigation/id-aliases.json` (с уведомлением при `merge`); (3) резервный поиск по `raw_text_hash`/`quote_hash` + `printed_page_label` или `bbox IoU`. **Строгий запрет:** закладка **не должна** переноситься автоматически при неоднозначном сопоставлении, неразрешённом `split` (`1→N`) или спорном `merge` — потребитель сохраняет исходный fallback-ориентир и запрашивает подтверждение/выбор пользователя. |

**Конкретные критерии сопоставления при перевыпуске (`rev N → N+1`), приоритет признаков и условия отказа от авто-переноса ID:**
1. **Приоритет признаков сопоставления (по убыванию строгости, взамен единого неопределённого `T_pass`):**
   - **Уровень P1 (точная привязка в пределах страницы/сдвига):** совпадение `kind` + точный `raw_text_hash` (или `quote_hash`) + `IoU(bbox_old, bbox_new) >= 0.50`, ИЛИ `kind` + `IoU >= 0.75` + совпадающий `structural_key` / `numbering_label` / `toc_path`.
   - **Уровень P2 (правка OCR / локальный сдвиг на странице):** совпадение `kind` + `page_index` (или совпадение `printed_page_label`) + `IoU >= 0.60` + лексическое сходство `Jaccard(tokens_old, tokens_new) >= 0.70` (либо `numbering_label` + `IoU >= 0.40`).
   - **Уровень P3 (межстраничный переезд объекта):** поиск по всей книге / окну перенумерации при совпадении `kind` + (точный `raw_text_hash` уникален в книге и совместим относительный `bbox` **ИЛИ** совпадение `printed_page_label`/`toc_path` + `Jaccard >= 0.85` + `norm_bbox_distance <= 0.15`).
2. **Условия обязательного отказа от автоматического переноса ID (перевод в неоднозначность — правило 6):**
   - Наличие `>= 2` конкурирующих кандидатов с близким рангом (**разница оценок `score_1 - score_2 < 0.15`**);
   - Невыполнение ни одного из явных сценарных правил **P1 / P2 / P3** (для формул и таблиц дополнительно требуется совпадение `numbering_label` или визуального хеша кропа);
   - Перекрёстное пересечение `M:N` (`M >= 2`, `N >= 2`), не распадающееся на чистый `1:N` `split` или `N:1` `merge`;
   - Конфликт сигналов: например, геометрическое совпадение на той же позиции (`IoU >= 0.60`) при совершенно другом тексте (`Jaccard < 0.20`), в то время как исходный `raw_text_hash` обнаружен на другом блоке/странице.

> **Будущие концепции и расширения (`DEFERRED` до этапов после текущей синхронизации, без изменения кода Stage 1):**
> 1. **`Typography Profile` (`DEFERRED`):** опциональные метаданные (`font_catalog`, `page_typography`, `block_typography` с указанием достоверности — реальный встроенный шрифт цифрового PDF vs визуальная оценка для сканов) — через `x_*` или будущий `MINOR`, без блокировки выпуска `.bpkg` v1.0.
> 2. **Профиль обработки книги (`Book Processing Profile`) и обработка по требованию (`Demand-Driven Book Reconstruction`, `DEFERRED`):** перспективное архитектурное разделение трёх независимых сущностей — *(a) объективного качества исходного пакета (`Source Package Quality`)*, *(b) потребительского профиля обработки (`Book Processing Profile`: требуемая глубина для текста, формул, таблиц, иллюстраций и типографики)* и *(c) результата проверки соответствия профиля (`Intake Compliance Result`)*. Важное правило для BRN: даже при выборе более лёгкого профиля потребителя Станок № 1 **не отбрасывает** уже надёжно извлечённые данные (профиль меняет глубину проверки/требований, но не разрушает полноту источника).

---

### 3.5. Уточнённый `StatusEnvelope`: логика `CHECKED` и матрица противоречий (устранение замечания № 3)

В предыдущей формулировке допускалась двусторонняя запись `CHECKED ⇔ ...`, что неверно логически. Каноническая модель строго разделяет **три ортогональных измерения**:
1. **`processing_state` + `auto_check`** — технический статус конвейера и результат автоматических проверок (геометрия, кодировка, целостность). Автоматика **никогда** не присваивает `CHECKED` и **никогда** не ставит `human_verification.status = "confirmed"`.
2. **`human_verification`** — факт участия и вердикта человека (`not_reviewed | confirmed | rejected | needs_review`, `verified_at`, `reviewer_role`, `basis_source_id`, `note`).
3. **`reliability_status`** — итоговая оценка достоверности объекта для потребителя (`RECOGNIZED | CHECKED | RECONSTRUCTED | UNCERTAIN | LOST`).

**Строгая односторонняя импликация (`PROPOSED`):**
$$\text{CHECKED} \implies (\text{processing\_state} = \text{"PROCESSED"}) \land (\text{human\_verification.status} = \text{"confirmed"}) \land (\text{human\_verification.verified\_at} \neq \text{null})$$

- **Почему условие необходимо, но НЕ достаточно:** выполнение правой части *разрешает*, но **не обязывает** автоматически присваивать `CHECKED`! Например:
  - человек подтвердил, что строка физически выцвела в бумажном оригинале (`confirmed` + `verified_at != null`) → `reliability_status` обязан быть **`LOST`** (подтверждённая утрата), а **не** `CHECKED`;
  - человек подтвердил редакторскую вставку/догадку по контексту при нечитаемом фрагменте (`PROCESSED` + `confirmed` + `verified_at != null`) → статус должен остаться **`RECONSTRUCTED`** (реконструкция, а не дословно проверенный оригинал!).

**Матрица допустимости и реакция приёмщика при противоречии статусов (`Fail Closed`):**

| Комбинация в `StatusEnvelope` | Допустимость | Реакция валидатора / приёмщика ABB |
| :--- | :---: | :--- |
| `CHECKED` + `PROCESSED` + `confirmed` + `verified_at != null` + `auto_check.status == "passed"` | **VALID** | Штатный статус «Проверено человеком». |
| `CHECKED` + (`processing_state != "PROCESSED"` **ИЛИ** `human_verification.status != "confirmed"` **ИЛИ** `verified_at == null`) | **ПРОТИВОРЕЧИЕ** | **`REJECT_STATUS_INVARIANT`** (нарушение инварианта `A2`). |
| `CHECKED` + `auto_check.status == "failed"` | **ПРОТИВОРЕЧИЕ** | **`REJECT_STATUS_INVARIANT`** (проваленная геометрия/хеш после подтверждения требует снятия `CHECKED` в `UNCERTAIN` + `needs_review`). |
| `CHECKED` + `auto_check.status == "warning"` | **ДОПУСТИМО С ПОМЕТКОЙ** | **`WARN_STATUS_CONTRADICTION`** (или `note` о допустимом расхождении эвристики после ручной проверки; приём не блокируется). |
| `LOST` + `PROCESSED` / `NOT_PROCESSED` + (`confirmed` или `needs_review`) | **VALID** | Подтверждённая или ожидающая подтверждения утрата в оригинале (**не** превращается в `CHECKED`!). |
| `LOST` + `EXTRACTION_ERROR` / `OCR_ERROR` / `RECONCILIATION_ORPHANED` | **ПРОТИВОРЕЧИЕ** | **`REJECT_STATUS_INVARIANT`** (нарушение `A3`: технический сбой нельзя выдавать за дефект оригинала). |
| `RECONSTRUCTED` + `PROCESSED` + (`not_reviewed` \| `confirmed` \| `needs_review`) | **VALID** | Автоматическая или подтверждённая человеком реконструкция (**не** превращается в `CHECKED`). |
| `RECOGNIZED` + `human_verification.status == "rejected"` | **ПРОТИВОРЕЧИЕ** | **`REJECT_STATUS_INVARIANT`** (отклонённый человеком блок обязан иметь `UNCERTAIN` + `needs_review` / исправление). |
| `RECOGNIZED` + `processing_state != "PROCESSED"` | **ПРОТИВОРЕЧИЕ** | **`REJECT_STATUS_INVARIANT`** (необработанный / сбойный блок должен иметь `UNCERTAIN`, либо `LOST` по правилам `A3`). |

---

## 4. Матрица ответственности BRN / ABB и механизм безопасной синхронизации двух репозиториев

### 4.1. Матрица ответственности

| Область | Отвечает BRN (Станок № 1) | Отвечает ABB (Станок № 2) | Где фиксируется контракт |
| :--- | :--- | :--- | :--- |
| **Исходные PDF и сканы** | Хранит, проверяет и неизменно вкладывает `source.pdf` (`STORE`), фиксирует `provenance/sources.json` и SHA-256. | Проверяет наличие `source.pdf` (`%PDF-`, `STORE`, тройной SHA-256), использует как первичный источник при рендере страниц и просмотре фрагментов. | `provenance/sources.schema.json`, `BRN_BPKG_PRODUCTION_CONTRACT.md`, `BPKG_IMPORT_VALIDATION.md` |
| **Реконструкция текста и структур** | Извлекает/OCR, нормализует `effective_text` с сохранением `raw_text`, проставляет `role_tag`, `toc`, `page-map`, `structure_ref` / `asset_refs`. | Не дублирует извлечение PDF; потребляет `book-source.json`, `toc.json`, `page-map.json` и честно показывает `parse_state: "absent"` на неструктурированных объектах. | `content/book-source.schema.json`, `navigation/page-map.schema.json`, `BRN_BPKG_CONSUMER_SPEC.md` |
| **Статусы проверки и неполноты** | Формирует 4-частный `StatusEnvelope`, `auto_check`, ставит `UNCERTAIN` при ошибках OCR/кодировки, никогда не ставит `CHECKED`/`confirmed` без человека. | Исполняет `Fail Closed` на инвариантах `A2/A3`, корректно отображает пользователю `RECOGNIZED` / `UNCERTAIN` / `CHECKED` / `LOST` и `consumer_warnings[]`. | `common.defs.schema.json`, `reports/readiness-report.schema.json` |
| **Сборка `.bpkg`** | Формирует ZIP, `package-integrity.json`, слой M0.2, слой `MIN` и (опц.) `search.db`, валидирует перед выпуском. | Никогда не модифицирует входящий `.bpkg` вручную; выполняет криптографическую и схемную приёмку архива. | `package-meta.schema.json`, `BRN_ABB_INTEGRATION_SPEC.md` |
| **Проверка `.bpkg` при импорте** | Обеспечивает самопроверку на выходе (`productionValidator.ts` + тесты по JSON Schema). | Выполняет полный 7-шаговый конвейер приёмки `Fail Closed` (ZIP, `STORE`, SHA-256, `Ajv2020`, `D-04`, `node_id`, `capabilities`). | `BPKG_IMPORT_VALIDATION.md`, `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` |
| **Хранилище Android-приложения (`book_content.db`, `Room`)** | **Не касается** и не зависит от внутренней схемы БД ABB. | Проектирует и мигрирует `book_content.db` и таблицы `Room` (закладки, заметки, позиция чтения, локальный FTS-индекс при необходимости). | `BRN_BPKG_CONSUMER_SPEC.md` (границы), будущие доки ABB |
| **UI, поиск, ссылки на оригинал** | Передаёт данные и геометрию (`region_anchor`, `text_anchor`, `page-map`, опц. `search.db`). | Реализует reflow-чтение, оглавление, поиск (`search.db` или индексация `book-source.json`), переход к странице `source.pdf` и подсветку `bbox`. | `BRN_BPKG_CONSUMER_SPEC.md`, будущий UI ABB |
| **Сборка APK** | Не участвует (выпускает `.bpkg` и комплект передачи). | Принимает проверенный пакет, генерирует/собирает проект Android и подписывает APK. | Спецификации сборки ABB (`DEFERRED`) |

### 4.2. Механизм синхронизации документации и схем между двумя независимыми GitHub-репозиториями

Так как **BRN** (`Book-Reconstruction-Navigator-BRN-`) и **ABB** (`Android-Book-Builder-ABB`) — два независимых репозитория без общего монорепозитория и без права автоматической перезаписи одного проекта другим:

1. **Единый источник канона схем (Single Source of Schema Truth):**
   - Канонические JSON Schema контракта `.bpkg` (после утверждения `Draft rev. 3 → v1.0.0`) версионируются с единым SemVer и SHA-256 контрольным манифестом; в текущем этапе master-набор 13 JSON Schema хранится в ABB (`schemas/production-bpkg-v1.0.0-draft/` → `v1.0.0/`), а зеркало для автотестов в BRN — по зафиксированному коммиту в `ABB_SANDBOX/UPSTREAM_MANIFEST.json`.
2. **Процедура изменения контракта (`Contract Change Proposal` — без «тихих» коммитов):**
   - **Шаг 1 (Инициация):** любая правка поля, enum или инварианта сначала оформляется как `Contract Change Proposal` (набор диффов схем + обновление документации обеих сторон в `doc_proposals/brn/` и `doc_proposals/abb/`).
   - **Шаг 2 (Одобрение владельца):** владелец явно утверждает `Proposal` и классифицирует изменение (`PATCH` / `MINOR` / `MAJOR`).
   - **Шаг 3 (PR в оба репозитория по очереди):**
     - Сначала PR в **ABB**: обновляются JSON Schema и документы `docs/03_BOOKPACKAGE_CONTRACT/*`, тегируется коммит/релиз контракта.
     - Затем обновление pinned-ссылки (`commit_sha`, `tree_sha`, `synced_at`, SHA-256 всех 13 схем) в **`ABB_SANDBOX/UPSTREAM_MANIFEST.json`** и синхронный PR в **BRN**: обновляются `productionTypes.ts` / `productionExporter.ts` / `docs/02_BOOKPACKAGE/*` и зеркало тестовых схем.
   - **Шаг 4 (Перекрёстная проверка в `ABB_SANDBOX`):** PR в BRN не считается закрытым без прохождения `verify-production-bpkg.mjs` (`0` ошибок `Ajv2020`) на эталонных `.bpkg`.
3. **Жёсткие защитные правила синхронизации:**
   - **Запрещён** односторонний push или авто-перезапись файлов между репозиториями без PR и проверки `UPSTREAM_MANIFEST.json`.
   - Запрещено изменять схемы M0.2 (`schemas/bookpackage/*.schema.json`) в рамках правок производственного слоя без отдельного решения `MAJOR`.

---

## 5. Архитектура обмена пакетами между станками (`.bpkg` + комплект передачи релиза)

Между BRN и ABB передаётся не «голый файл в мессенджере», а воспроизводимый **Комплект передачи релиза (Release Handoff Bundle)**:

1. **Производственный артефакт:** `<book_id>.<variant>_<tier>.bpkg` (немодифицированный ZIP, собранный конвейером BRN).
2. **Версия контракта и спецификация:** идентификатор `contract_version` (например, `1.0.0-rc.1` / `1.0.0`) + commit SHA зафиксированных JSON Schema.
3. **Набор согласованных JSON Schema:** точная копия `Draft 2020-12` схем, против которой пакет валидировался на выходе BRN.
4. **Отчёт приёмочной проверки:** JSON/Markdown отчёт `verify-production-bpkg` (SHA-256 самого `.bpkg`, `Ajv2020 = 0`, статус M0.2, `tripleShaMatch: true`, наличие/отсутствие `search.db`).
5. **Паспорт ограничений реконструкции:** выдержка или ссылка на `reports/readiness-report.json` (7 групп метрик, `reconstruction_state`, число страниц с `OCR_REQUIRED`, неструктурированные таблицы/формулы в `minimal`).
6. **Памятка по импорту в ABB:** режим допуска (`обычный` при `"production"` или `--allow-working` при `"working"`), инструкция по `search.db` (включена как `search_fts5` или требуется локальная индексация в ABB).

```text
+-------------------------------------------------------------------+
| СТАНОК № 1: BRN (Book Reconstruction Navigator)                   |
|  PDF/Scans -> Extraction/OCR -> ReaderModel -> M0.2 + Prod Layer  |
|  Output:                                                          |
|   [1] <book_id>.bpkg (source.pdf STORE + MIN JSONs + opt search.db)|
|   [2] Handoff Info (contract v1.0, schemas SHA, verification log) |
+---------------------------------+---------------------------------+
                                  |
                     [ Handoff Bundle Transfer ]
                                  v
+-------------------------------------------------------------------+
| КОНТУР СОГЛАСОВАНИЯ / ПРИЁМКИ (ABB_SANDBOX -> ABB Importer)       |
|  1. Safe ZIP + STORE + package-integrity SHA-256                  |
|  2. source.pdf triple SHA-256 check (A1)                          |
|  3. SemVer check + Ajv2020 Draft 2020-12 schema check             |
|  4. Status A2/A3 + raw_text quote_hash (D-04) + stable node_id    |
|  5. Optional search.db (FTS5 v1.1.0) or local-index fallback      |
+---------------------------------+---------------------------------+
                                  |
                         PASS (0 REJECT errors)
                                  v
+-------------------------------------------------------------------+
| СТАНОК № 2: ABB (Android Book Builder)                            |
|  Import -> book_content.db + Room + BNE/Reader UI + PDF Viewer    |
|  -> Build & Sign APK (НЕ реализовано на этапе согласования)       |
+-------------------------------------------------------------------+
```

---

## 6. Реестр обязательной документации обоих проектов (готовые проекты в `ABB_SANDBOX/doc_proposals/`)

Все 7 проектных документов уже подготовлены внутри `ABB_SANDBOX/doc_proposals/` со статусом `DRAFT PROPOSAL` для утверждения и последующего переноса в целевые репозитории:

| Репозиторий | Целевой путь после утверждения | Подготовленный черновик в песочнице | Предмет документа |
| :--- | :--- | :--- | :--- |
| **BRN** | `docs/02_BOOKPACKAGE/BRN_ABB_INTEGRATION_SPEC.md` | [`ABB_SANDBOX/doc_proposals/brn/BRN_ABB_INTEGRATION_SPEC.md`](./doc_proposals/brn/BRN_ABB_INTEGRATION_SPEC.md) | Границы станков № 1 и № 2, разделение осей комплектации, состав комплекта передачи релиза, правила эволюции. |
| **BRN** | `docs/02_BOOKPACKAGE/BRN_BPKG_PRODUCTION_CONTRACT.md` | [`ABB_SANDBOX/doc_proposals/brn/BRN_BPKG_PRODUCTION_CONTRACT.md`](./doc_proposals/brn/BRN_BPKG_PRODUCTION_CONTRACT.md) | Точный производственный контракт выходного `.bpkg` v1.0 (`package-meta`, `book-source`, `anchors/D-04`, `StatusEnvelope`, `page-map`, `passport`, `sources`, `readiness-report`). |
| **BRN** | `docs/02_BOOKPACKAGE/BRN_ABB_COMPATIBILITY_MATRIX.md` | [`ABB_SANDBOX/doc_proposals/brn/BRN_ABB_COMPATIBILITY_MATRIX.md`](./doc_proposals/brn/BRN_ABB_COMPATIBILITY_MATRIX.md) | Матрица профилей (`production_lite+minimal` и др.), таблица `capabilities[]` ↔ файлы, матрица SemVer. |
| **BRN** | `docs/02_BOOKPACKAGE/BRN_ABB_CHANGELOG.md` | [`ABB_SANDBOX/doc_proposals/brn/BRN_ABB_CHANGELOG.md`](./doc_proposals/brn/BRN_ABB_CHANGELOG.md) | Журнал согласованных изменений контракта BRN ↔ ABB (`[1.0.0-rc.1]` vs `[0.1.0-m1.5]`). |
| **ABB** | `docs/03_BOOKPACKAGE_CONTRACT/BRN_BPKG_CONSUMER_SPEC.md` | [`ABB_SANDBOX/doc_proposals/abb/BRN_BPKG_CONSUMER_SPEC.md`](./doc_proposals/abb/BRN_BPKG_CONSUMER_SPEC.md) | Входной потребительский контракт ABB: обязательный минимум `MIN`, трактовка `production_readiness`/`reconstruction_state`, `raw_text`/`effective_text`, `role_tag`, `D-04`, `media_box`, `search.db` FTS5, маркеры `DEFERRED`. |
| **ABB** | `docs/03_BOOKPACKAGE_CONTRACT/BPKG_SCHEMA_VERSIONING.md` | [`ABB_SANDBOX/doc_proposals/abb/BPKG_SCHEMA_VERSIONING.md`](./doc_proposals/abb/BPKG_SCHEMA_VERSIONING.md) | SemVer `MAJOR.MINOR.PATCH`, 3-режимная толерантность `MINOR` (без игнорирования `capabilities[]`), правила и безопасность `^x_*`, фикс вложенных объектов `rev. 2`, сохранение M0.2 `relations.json`. |
| **ABB** | `docs/03_BOOKPACKAGE_CONTRACT/BPKG_IMPORT_VALIDATION.md` | [`ABB_SANDBOX/doc_proposals/abb/BPKG_IMPORT_VALIDATION.md`](./doc_proposals/abb/BPKG_IMPORT_VALIDATION.md) | 7-шаговый `Fail Closed` конвейер приёмки `.bpkg` в ABB и полный реестр кодов `REJECT_*` / `WARN_*` / `INFO_*`. |

Дополнительно при переносе в ABB потребуется точечно обновить §4.2 документа `docs/03_BOOKPACKAGE_CONTRACT/17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md` (фиксация точного UTF-8 `raw_text` для `quote_hash`) и `19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md` (итоговый статус `search.db` и `package_variant`).

---

## 7. Сводная матрица совместимости (`Stage 1` vs `Stage 2` / `M0.2`)

| Профиль / слой | Состояние сейчас | Целевое состояние после синхронизации (`Step D`) | Статус для этапа `Stage 1` |
| :--- | :--- | :--- | :--- |
| **`production_lite + minimal` (с `search.db`)** | `PASS` по содержимому в песочнице; `FAIL` по схемам ABB `rev. 2` (`Ajv2020`). | **`PASS` (`0` ошибок `Ajv2020` + `0` ошибок M0.2 + устойчивые `node_id`)**. | **В объёме текущего согласования** |
| **`production_lite + minimal` (без `search.db`)** | `PASS` по содержимому; `FAIL` по схемам ABB `rev. 2`; нет `search_fts5`. | **`PASS` (`0` ошибок `Ajv2020`, `INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`)**. | **В объёме текущего согласования** |
| **Замороженный M0.2 слой (`manifest`, `classification`, `toc`, `nodes`, `relations` `[]`, `package-integrity`)** | `PASS` (полностью валиден). | Сохраняется без ломающих изменений; `node_id` выровнены с `book-source`. | **Сохраняется (`D-06`)** |
| **`production_full + full`** (`tables.json`, `formulas.json`, `assets/catalog.json`, `source-mapping.json`, `id-aliases.json`) | Не реализовано в BRN (схемы уже есть в ABB `rev. 2`). | После синхронизации Stage 1 опирается на уже утверждённые `common.defs`, `StatusEnvelope` и `anchors`. | **`DEFERRED` (Этап 2 BRN)** |
| **`production_full + extended`** (`relations-ext`, `concepts`, `indexes`, `corrections-summary`, `quality-report`, `book.md`) | Не реализовано (в ABB часть `relations-ext` конфликтует путём с M0.2 `relations.json`). | `relations-ext` выносится на отдельный путь (`content/relations-ext.json`) при сохранении корневого `relations.json`. | **`DEFERRED` (M2+)** |
| **Legacy `compact` / `.brn-workspace.zip`** | Без обязательного `source.pdf`. | Не допускается к передаче в ABB (`REJECT_MISSING_SOURCE_PDF`). | **Запрещено к передаче в ABB** |

---

## 8. Минимальный план синхронизации после утверждения (`Step D` — порядок фаз)

> **Важное ограничение:** ни один шаг из этого раздела не выполняется до явного утверждения владельцем ответов по `Q1–Q6` и открытым пунктам раздела 10. Этап 2 BRN (`production_full`) в данный план **не входит**.

### Фаза D1. Утверждение решений владельца (Gate перед правками)
Получить явные решения владельца по 6 вопросам (`Q1–Q6`) и списку открытых пунктов раздела 10.

### Фаза D2. Выпуск `ABB Draft rev. 3` (репозиторий ABB + обновление `ABB_SANDBOX`)
1. Точечно обновить 6 схем в `schemas/production-bpkg-v1.0.0-draft/`:
   - `common.defs.schema.json`: в `textAnchor` сделать **обязательным** `target_text_layer: "raw_text" | "effective_text"` и добавить `quote_hash_algorithm: "sha256_exact_utf8"`, опц. `source_block_id`, `segment_index`, `printed_page_label`; в `humanVerification` добавить опц. `basis_source_id`; сохранить односторонний `if (CHECKED) => then (PROCESSED & confirmed & verified_at != null)` и добавить проверки противоречий (`LOST` без техн. ошибок, `CHECKED` без `auto_check.status == "failed"`); добавить `patternProperties: { "^x_[a-z0-9_]+$": {} }` на `statusEnvelope`, `autoCheck`, `humanVerification`, `pageAnchor`, `regionAnchor`, `textAnchor`. *(Дополнительно в `id-aliases.schema.json` для `FULL` зафиксировать поддержку `reason: "split" | "merge"`, `merge => новый new_id` и пометки конфликтов/неоднозначности).*
   - `package-meta.schema.json`: ввести `package_variant` (вместо/взамен `brn_variant_compat`), уточнить опц. политические поля или документировать `x_brn_*`, добавить `^x_` на `producer`/`paths`.
   - `page-map.schema.json`: разрешить `media_box: oneOf [pdfBox, null]` (с `anyOf`/правилом, что `media_box` и `crop_box` не могут быть `null` одновременно), добавить `^x_` на элемент `pages[]`.
   - `book-source.schema.json`: добавить поле `raw_text_hash` (`sha256 | null`) на `blocks[]`, добавить опц. `caption: string | null` (для `figure` в `minimal`), добавить `^x_` на элемент `blocks[]`, `list_meta`, `structure_ref`.
   - `passport-metadata.schema.json`: снять `minItems: 1` у `publication_types`, добавить `^x_` на `bibliographic`, `classificationItem`, `reconstruction_passport`.
   - `readiness-report.schema.json`: добавить поле `reconstruction_state`, добавить `^x_` на `metricGroup` и `consumer_warnings[]`.
2. Обновить спецификации `17_`, `18_` (в т.ч. §5.1 проход 4 `merge` → строго новый ID и критерии отказа при неоднозначности), `19_` и добавить 3 утверждённых документа (`BRN_BPKG_CONSUMER_SPEC.md`, `BPKG_SCHEMA_VERSIONING.md`, `BPKG_IMPORT_VALIDATION.md`) в ABB `docs/03_BOOKPACKAGE_CONTRACT/`.
3. Зафиксировать новый коммит ABB в `ABB_SANDBOX/UPSTREAM_MANIFEST.json` и синхронизировать `ABB_SANDBOX/abb-upstream/`.

### Фаза D3. Синхронизация BRN Stage 1 (`production_lite + minimal`)
1. **`src/lib/extraction/pdfExtractionEngine.ts` и `src/lib/reader/readerBuilder.ts`:**
   - заменить генерацию последовательных ID `p{page}_b{idx}` / `p{page}_img{idx}` на детерминированные структурно-геометрические ID с префиксами (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_` — не зависящие только от хеша текста!) до построения `nodes.json`, `toc.json`, `book-source.json` и `search.db`, в соответствии с 7 едиными правилами `node_id` (§3.4).
2. **`src/lib/bpkg/productionTypes.ts`:**
   - обновить типы: `schema_version` для 5 производственных файлов, `effective_text` + `raw_text` + **`raw_text_hash`**, `role_tag` без `null`, `StatusEnvelope` с `reliability_status` + UPPERCASE `processing_state` + `auto_check.checks[]` + `human_verification` (с `basis_source_id`), `*_anchor` (**обязательный `target_text_layer`** и `quote_hash_algorithm` на `text_anchor`), `coverage_class` ABB, структура `passport/metadata`, `provenance/sources`, `readiness-report` с `metrics_groups` + `reconstruction_state` + `consumer_warnings[]`.
3. **`src/lib/bpkg/productionExporter.ts`:**
   - выгрузить обновлённый контракт (`paths{}`, `capabilities` с `"toc"` и `"search_fts5"`, `effective_text` + `raw_text` + `raw_text_hash: computeFullQuoteHash(raw_text)`, явный `target_text_layer` без тихой подмены слоя, явный `role_tag`, `asset_refs[]` + `caption` для иллюстраций, `structure_ref` (`parse_state: "absent"`) для таблиц/формул `minimal`, 7 групп счётчиков внутри `metrics_groups.*.counts`, без `overall_percent`).
4. **`src/lib/bpkg/productionValidator.ts`:**
   - синхронизировать программную проверку: запрет `p{page}_b{idx}`, односторонний инвариант `CHECKED => ...` + матрица противоречий `StatusEnvelope`, раздельная сверка `raw_text_hash` и фрагментного `quote_hash` строго по `target_text_layer` без автоподмены слоя, запрет одновременного `media_box: null && crop_box: null`, проверка `capabilities ↔ files`.
5. **Документация BRN:** перенести 4 утверждённых документа из `ABB_SANDBOX/doc_proposals/brn/` в `docs/02_BOOKPACKAGE/`.

### Фаза D4. Обновление автотестов BRN и скрипта `ABB_SANDBOX`
1. Обновить фикстуры и тесты в `src/lib/bpkg/stage0.test.ts` и `src/lib/bpkg/stage1.test.ts`, добавив прямую валидацию выгружаемых 6 JSON-файлов по схемам `Draft 2020-12` (`Ajv2020`), тесты раздельных `raw_text_hash`/`quote_hash`, тесты обязательности `target_text_layer` и запрета тихой подмены слоя (`raw_text: null`), тесты 7 правил `node_id` (правка опечатки, переезд страницы, `split` → новые ID, `merge` → новый ID, отказ при неоднозначности) и матрицу противоречий `StatusEnvelope`.
2. Обновить `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` под `Draft rev. 3` (3-режимная проверка SemVer, `sequentialNodeIdsCount === 0`, раздельная проверка `raw_text_hash` и `quote_hash` с обязательным `target_text_layer` и запретом silent fallback, матрица статусов и `INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`).
3. Пересобрать оба тестовых `.bpkg` из `intro_mechanics_test_book.pdf` в `ABB_SANDBOX/inbox/` (с `search.db` и без неё) и провести повторную приёмку.

---

## 9. Критерии повторной приёмки (`ABB_SANDBOX` PASS Checklist)

Переход в «зелёную» совместимость Stage 1 считается выполненным только при одновременном выполнении **всех** условий на обоих тестовых пакетах (`production_lite_minimal.bpkg` и `production_lite_minimal.no_search.bpkg`):

1. **`Ajv2020` = `0` ошибок** на всех 6 файлах производственного уровня (`package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`) против зафиксированного коммита схем ABB `Draft rev. 3`.
2. **Обратная совместимость M0.2 = `PASS`:** `manifest.json`, `classification.json`, `toc.json`, `nodes.json` (вкл. legacy `32-hex` `quote_hash`), `relations.json` (корневой массив `[]`), `package-integrity.json` валидны без ошибок, self-hash отсутствует.
3. **Оригинал PDF и криптография (`A1`):** `source.pdf` присутствует в `STORE`, `%PDF-` валиден, `tripleShaMatch === true`.
4. **Устойчивые идентификаторы:** `sequentialNodeIdsCount === 0` (отсутствуют `p\d+_b\d+` и `p\d+_img\d+`), `node_id` соблюдает 7 единых правил жизненного цикла (§3.4), не зависит только от хеша текста и един во всех слоях и в `search.db`.
5. **Раздельная политика хеширования, `Q3a` и полный текст (`D-04`):** `text_truncation_policy === "never_truncate"`, каждый `text_anchor` явно и обязательно задаёт `target_text_layer` (`"raw_text" | "effective_text"`), `raw_text_hash === SHA256(UTF8(raw_text))` (при `raw_text !== null`), `quote_hash === SHA256(UTF8(block[target_text_layer][char_start:char_end]))` без тихой подмены слоя, non-null `role_tag`, `reading_order` строго `0..N-1`.
6. **Статусы и геометрия (`A2/A3/D-02`):** `humanConfirmedCount === 0`, `reliability_status !== "CHECKED"`, все противоречия статусов (`CHECKED`, `LOST`, `RECOGNIZED` vs `rejected`/`auto_check.failed`) отлавливаются валидатором, все `bbox` в `[0..1]`, все `24` страницы покрыты в `page-map.json`, ни у одной страницы `media_box` и `crop_box` не `null` одновременно, без фиктивного копирования `crop_box → media_box`.
7. **Опциональность `search.db` (`OD-03`):** при наличии (`"search_fts5"` в `capabilities`) `search.db` (`STORE`) проходит `node:sqlite` FTS5-поиск по `documents`/`search_fts`; при отсутствии (`no_search.bpkg`) `"search_fts5"` не объявлена и приёмка проходит без `REJECT` (`INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`).
8. **Независимость кодовой базы BRN:** `npm test` (`vitest`), `npm run lint` (`tsc --noEmit`) и `npm run build` (`vite build`) проходят без ошибок и без импортов из `ABB_SANDBOX/`.

---

## 10. Открытые вопросы, требующие явного решения владельца (`Q1–Q6` НЕ утверждены окончательно)

Все перечисленные ниже вопросы имеют статус **`PROPOSED FOR OWNER APPROVAL`**. Ни один из `Q1–Q6` **не считается утверждённым** до явного решения владельца и явного разрешения на переход к кодовым правкам (`Step D`).

### Группа A — Для утверждения перед синхронизацией `Stage 1 ↔ ABB Draft rev. 3`
1. **`Q1` (`package_variant` vs `brn_variant_compat`):** утвердить два независимых обязательных поля `package_variant` и `completeness_tier` в `package-meta.json` вместо опционального `brn_variant_compat` *(предварительная позиция владельца: ДА)*.
2. **`Q2` (`production_readiness` vs `reconstruction_state`):** утвердить разделение `production_readiness` (`"production" | "working"`, допуск в ABB) и `reconstruction_state` (`"complete" | "partial_ocr_required" | ...`, качество реконструкции в `readiness-report.json`) *(предварительная позиция владельца: ДА)*.
3. **`Q3` и подвопрос `Q3a` (`raw_text_hash` vs `quote_hash` и выбор текстового слоя, `D-04`):**
   - утвердить отдельное поле `blocks[].raw_text_hash` (64-hex SHA-256 полного точного UTF-8 `raw_text`, `computeFullQuoteHash`) и отдельное поле `text_anchor.quote_hash` (64-hex SHA-256 среза `[char_start, char_end)` с `quote_hash_algorithm: "sha256_exact_utf8"`) при сохранении M0.2 `32-hex` в `nodes.json`;
   - **по `Q3a`:** утвердить предложенную согласованную модель — **`target_text_layer: "raw_text" | "effective_text"` обязателен** на каждом `text_anchor` (без неявного значения по умолчанию), при `raw_text === null` и наличии `effective_text` допускается привязка только через явный `target_text_layer: "effective_text"`, а тихая автоподмена между слоями строго запрещена (`REJECT_QUOTE_HASH_UNVERIFIABLE`) *(предварительная позиция владельца: ДА, при обязательном явном различении слоёв)*.
4. **`Q4` (подсказки `table`/`formula` в `minimal`):** утвердить отказ от фиктивных структур (`structure_ref.parse_state = "absent"`), `asset_refs[]` + опциональный `caption` для `figure`, а эвристики BRN (`table_summary`/`latex_hint`) разрешать только под `x_brn_*` (либо опускать) *(предварительная позиция владельца: ДА)*.
5. **`Q5` / `OD-03` (`search.db`):** закрепить, что `search.db` остаётся строго опциональной (`"search_fts5"`, схема M0.2 FTS5 `v1.1.0` при включении), а ABB не зависит от неё и индексирует `book-source.json` сам *(предварительная позиция владельца: ДА)*.
6. **`Q6` / `SD-03` (`x_*` и `MINOR`):** утвердить сквозной `^x_[a-z0-9_]+$` на всех расширяемых вложенных объектах схем ABB и 3-режимное правило SemVer (со строгим `REJECT_UNSUPPORTED_CAPABILITY` при неизвестных `capabilities[]`) *(требует финального утверждения перед обновлением 13 схем)*.
7. **Уточнения по `node_id` (7 правил), `StatusEnvelope` и архитектуре универсального ресурса:**
   - утвердить 7 единых правил жизненного цикла `node_id` (§3.4), включая **`merge (N → 1)` → строго новый `node_id`**, **`split (1 → N)` → новые `node_id`**, **запрет** авто-сохранения ID при неоднозначности (`UNCERTAIN` + `needs_review`) и **запрет** авто-переноса закладок при неоднозначном сопоставлении / неразрешённом `split`;
   - утвердить одностороннюю импликацию `CHECKED => PROCESSED + confirmed + verified_at != null` и матрицу отклонения противоречий статусов (§3.5);
   - утвердить принцип **«Один источник — множество производных продуктов»** (consumer/UI-agnostic `.bpkg`, производитель не обязан быть BRN) и пакет технических выравниваний (§3.2 `A–J`).

### Группа B — Отложено (`DEFERRED` до Этапа 2 BRN и будущих расширений ABB)
- **`Book Processing Profile` и `Demand-Driven Book Reconstruction` (`DEFERRED`):** разделение качества источника, потребительского профиля обработки и результата проверки соответствия без отбрасывания уже надёжно извлечённых данных BRN.
- **`Typography Profile` (`DEFERRED`):** опциональные метаданные типографики (`font_catalog`, `page_typography`, `block_typography` с различением достоверных шрифтов цифрового PDF и визуальной оценки для сканов) — включаются **после** текущей синхронизации контракта без изменения кода сейчас.
- **`OD-01 / OD-02`:** выбор Android-движка PDF-рендеринга, UI-библиотеки (Compose) и архитектуры BNE (`DEFERRED` до старта кода ABB).
- **`OD-04 / OD-05`:** точные детали деградации нераспознанных объектов в UI и структура пользовательской БД `Room` (`DEFERRED` до старта кода ABB).
- **`OD-07`:** окончательный момент заморозки стабильного релиза схем `v1.0.0` (после успешного `PASS` Stage 1 в `ABB_SANDBOX` и проверки перед Этапом 2).
- **`SD-01 / SD-02 / SD-04 / SD-05`:** целевые пути для `FULL`/`EXT` (`content/relations-ext.json`), параметры `table_summary`/`formula_summary` в `FULL`, полная реализация `id-aliases.json` и алгоритма 7 правил при `package_revision > 1` (`DEFERRED` до Этапа 2 BRN).

