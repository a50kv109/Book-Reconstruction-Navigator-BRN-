# Совместный план интеграции и согласования контракта BRN ↔ ABB (`v1.0`)

**Дата:** 2026-12-27  
**Статус:** `PROPOSED FOR OWNER APPROVAL`  
**Режим работы:** аналитика и планирование внутри `ABB_SANDBOX/`. Исходный код BRN (`src/`, `server.ts`), `docs/`, JSON Schema (`schemas/` и `ABB_SANDBOX/abb-upstream/`), `package.json`, `tsconfig.json` и тестовые `.bpkg` в `ABB_SANDBOX/inbox/` **не изменялись**; Этап 2 BRN (`production_full`) **не запускался**; Android-код ABB **не создавался**.

---

## 1. Краткое описание обоих станков и границ контура

| Критерий | Станок № 1 — **BRN** (`Book-Reconstruction-Navigator-BRN-`) | Станок № 2 — **ABB** (`Android-Book-Builder-ABB`) |
| :--- | :--- | :--- |
| **Назначение** | Обработка исходных PDF/сканов, извлечение/OCR, реконструкция текста, структур и метаданных, трассировка происхождения (`provenance`) и сборка `.bpkg`. | Приём и строгая проверка (`Fail Closed`) производственного `.bpkg`, импорт в локальное хранилище приложения, сборка интерфейса чтения/поиска/ссылок на оригинал и компиляция APK. |
| **Что входит в ответственность** | Извлечение текста/графики, `source.pdf`, M0.2-совместимость, `package-meta`, `book-source`, `page-map`, `passport`, `provenance`, `readiness-report`, опциональная `search.db`. | Импортёр `.bpkg`, валидатор инвариантов, `book_content.db`, `Room` (закладки, заметки, прогресс чтения), BNE, PDF-вьюер с подсветкой `bbox`, Android-сборка. |
| **Что строго ЗАПРЕЩЕНО делать** | Не формирует Android-ресурсы (`res/`), Kotlin-код, APK, пользовательские закладки или структуру `book_content.db`. | Не переизвлекает книгу из PDF с нуля (если пакет валиден), не додумывает отсутствующие поля, не меняет `CHECKED`/`LOST` автоматически. |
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
| **Q3** | **`text_anchor` и политика `quote_hash` (`D-04`)** | `kind: "page"\|"region"\|"text"`; 64-hex SHA-256 точного UTF-8 `raw_text`, `quote_hash_algorithm`, `source_block_id`, `segment_index`, `printed_page_label`. | `kind: "*_anchor"`; в `textAnchor` урезаны мета-поля (`additionalProperties: false`); в док. `17_` §4.2 ошибочно указан «нормализованный» текст. | **`NEEDS_OWNER_DECISION` + `RECOMMENDED`:** принять имена `*_anchor` (как в M0.2); считать `quote_hash` **строго по UTF-8 `raw_text.slice(char_start, char_end)`** (`"sha256_exact_utf8"`); при наличии `text_anchor` запретить пропуск `raw_text`; вернуть в ABB `textAnchor` опц. `quote_hash_algorithm`, `source_block_id`, `segment_index`, `printed_page_label`; поправить `17_` §4.2. | Полностью совпадает с решением владельца `D-04 / Q1` и форматом имён M0.2. | ABB `common.defs.schema.json`, `17_` §4.2; BRN `productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts` | Криптографическая сверка `SHA256(UTF8(raw_text[start:end])) === quote_hash` в `stage1.test.ts` и песочнице |
| **Q4** | **Таблицы, формулы и рисунки в `minimal`** | В `BookSourceBlock` вложены `table_summary`, `formula_summary`, `figure_summary` (`asset_path`, `caption`, `latex_hint`). | Запрещены (`additionalProperties: false`); используются `structure_ref` и `asset_refs[]` (`caption` в схеме отсутствует). | **`NEEDS_OWNER_DECISION`:** не создавать фиктивных `tables.json`/`formulas.json`; для `table`/`formula` ставить `structure_ref` (`entry_present: false, parse_state: "absent"`), для `figure` — `asset_refs[]` + опциональный `caption: string \| null` в `book-source.schema.json`; опц. подсказки BRN допустимы только под `x_brn_*`. | Сохраняет подпись и картинку рисунков в `minimal` без нарушения чистоты контракта структур `FULL`. | ABB `book-source.schema.json`; BRN `productionTypes.ts`, `productionExporter.ts` | Проверка `minimal`: `tables.json` отсутствует, у таблиц/формул `parse_state === "absent"`, у рисунков валидны `asset_refs[]` |
| **Q5** | **Переносимый `search.db` (`OD-03`)** | Опция `includeSearchDb` (SQLite FTS5 `v1.1.0`: `metadata`, `documents`, `search_fts`, метод `STORE`). | `OPT` (`OD-03` открыто), без SQL-спецификации; в `capabilities` имя `"search_fts5"`. | **`NEEDS_OWNER_DECISION`:** `search.db` строго опциональна (`OPT`) во всех тирах; BRN объявляет `"search_fts5"` + `paths.search_db` только при наличии; документировать схему M0.2 FTS5 `v1.1.0`; при отсутствии `search.db` ABB индексирует `book-source.json` (либо честно сообщает пользователю). | Оба варианта сборки BRN (с `search.db` и без неё) одинаково валидны на входе ABB. | ABB `17_` §8, `19_` §8, `BRN_BPKG_CONSUMER_SPEC.md`; BRN `productionExporter.ts` (`"search_fts5"`) | Тесты обоих `.bpkg` в `ABB_SANDBOX` (`search_fts` query при наличии и `INFO_SEARCH_DB_ABSENT` без неё) |
| **Q6** | **Расширения `x_*` и эволюция `MINOR` (`SD-03`)** | Валидатор BRN игнорирует неизвестные необязательные поля. | `^x_[a-z0-9_]+$` прописан только в корне; `additionalProperties: false` везде; в `18_` §8.1 заложена идея толерантности `MINOR`. | **`NEEDS_OWNER_DECISION`:** разрешить `^x_[a-z0-9_]+$` (`x_brn_*`, `x_abb_*`, `x_ext_*`, `x_vendor_*`) **на всех расширяемых вложенных объектах**; закрепить 3-режимную проверку SemVer (`MINOR <= abb` строгий, `MINOR > abb` толерантен **только** к необязательным полям данных; неизвестные активные **`capabilities[]` всегда `REJECT`**). | Защищает контракты `1.x` от ломки при добавлении полей, не позволяя молча глотать незнакомые фичи. | Все 13 схем ABB (`common.defs` и др.), `18_` §7–8, `BPKG_SCHEMA_VERSIONING.md` | Юнит-тесты валидатора: `x_brn_*` на вложенном блоке = PASS, неизвестное поле при том же `MINOR` = FAIL, неизвестная `capability` при старшем `MINOR` = FAIL |

---

### 3.2. Решения по 10 дополнительным архитектурным требованиям

| № | Требование | Текущее состояние BRN | Текущее состояние ABB | Согласованное решение *(статус)* | Обратная совместимость | Файлы и проверяющий тест |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **A** | **`raw_text` vs `effective_text`** | Есть `raw_text` (обяз.) и `normalized_text` (опц.). | Есть `effective_text` (обяз.) и `raw_text` (опц.). | **`RECOMMENDED`:** в `book-source.json` передавать оба — `effective_text` (для чтения/поиска) и `raw_text` (исходный текст до правок; обязателен при наличии `text_anchor`). | Никакой потери исходника и единый слой чтения. | `book-source.schema.json`, `productionExporter.ts`; тест `blocks` на `raw_text` + `effective_text` |
| **B** | **Явный `role_tag` без `null`** | `237` из `283` блоков имеют `role_tag: null`. | Строгий не-nullable enum (`"body"`, `"object"`, ...). | **`RECOMMENDED`:** маппить `null` → `"object"` для `table`/`formula`/`figure`/`scheme`, `"footnote"` → `"footnote"`, остальное → `"body"`. | Устраняет `237` ошибок схемы и упрощает фильтрацию колонтитулов в ABB. | `productionExporter.ts`, `productionTypes.ts`; проверка `role_tag !== null` по всем блокам |
| **C** | **Устойчивые `node_id` и переадресация** | Все `283` блока имеют порядковые `p{page}_b{idx}`. | Запрещены `p12_b3`; префиксы `sec_`, `blk_`, `tbl_`, `frm_`, `fig_` + `id-aliases.json` (`rev > 1`). | **`RECOMMENDED`:** уже в Stage 1 формировать детерминированные ID (хэш позиции/контента с префиксами) во всех слоях (`nodes`, `toc`, `book-source`, `search.db`). При `rev > 1` (в `FULL` / `Stage 2`) — `id-aliases.json`; на стороне ABB — резервное восстановление закладок по `(page_index, quote_hash)` при небольших правках. | Сквозные ID во всех слоях пакета; защита закладок читателя от сдвига при правке соседнего блока. | `pdfExtractionEngine.ts`, `readerBuilder.ts`, `productionExporter.ts`; `sequentialNodeIdsCount === 0` и сквозная проверка связности `node_id` |
| **D** | **4-частный `StatusEnvelope` (`A2/A3`)** | Нет `reliability_status`; `processing_state` lowercase; свои поля `auto_check`. | `reliability_status` + UPPERCASE `processing_state` + `auto_check` + `human_verification`. | **`RECOMMENDED`:** принять 4-компонентную модель ABB целиком; `auto_check.checks[]` формировать из диагностик BRN (`geometry:*`, `encoding:*`); `CHECKED` ⇔ `PROCESSED` + `confirmed` + `verified_at != null`. | Исключает тихую фабрикацию `CHECKED` / `LOST`; сразу даёт статус `UNCERTAIN`. | `common.defs.schema.json`, `productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts`; тесты инвариантов `A2/A3` |
| **E** | **Явные `"toc"`, `paths{}`, `"search_fts5"` в `package-meta.json`** | Нет `"toc"` в `capabilities`, нет `paths{}`, используется `"search_db"`. | Требуются `"toc"`, `"search_fts5"`, опц. `paths{}`. | **`RECOMMENDED`:** добавить `"toc"` и `paths{}` ко всем имеющимся файлам, переименовать `"search_db"` → `"search_fts5"`, убрать `"passport"`/`"provenance"`/`"readiness_report"` из `capabilities[]` (они безусловны для `MIN`). | Устраняет ручной хардкод путей в ABB и расхождение по `search.db`. | `productionExporter.ts`, `productionValidator.ts`; сверка `paths{}` и `capabilities[]` в песочнице |
| **F** | **Честный `media_box: pdfBox \| null`** | `media_box: null`, `crop_box: [...]` на всех `24` страницах (`pdfjs-dist`). | `media_box` запрещён как `null` (`24` ошибки Ajv). | **`RECOMMENDED`:** разрешить `media_box: oneOf [pdfBox, null]` в `page-map.schema.json` при условии, что минимум одно из `media_box` или `crop_box` не `null` (запрет копирования `crop_box` в `media_box`!). | Сохраняет честность данных (`D-02`), не выдумывая `/MediaBox`. | `page-map.schema.json`; тест на допустимость `media_box: null` при валидном `crop_box` и отказ при обоих `null` |
| **G** | **Пустые массивы классификации вместо `"unknown"`** | `classification: { publication_types: [], ... }`. | `publication_types` в корне требует `minItems: 1`. | **`RECOMMENDED`:** перейти на корневую структуру `passport-metadata.schema.json`, но **снять `minItems: 1`** у `publication_types` в схеме ABB, разрешив `[]` без фиктивной заглушки `"unknown"`. | Исполняет `missing_fields_policy: preserve_null_never_fabricate`. | `passport-metadata.schema.json`, `productionTypes.ts`, `productionExporter.ts`; тест паспорта с `publication_types: []` |
| **H** | **Сохранение `basis_source_id` в `human_verification`** | Поле `basis_source_id` присутствует (`productionTypes.ts:95`). | Поле отсутствует (`additionalProperties: false` отклоняет). | **`RECOMMENDED`:** добавить опциональное `basis_source_id: nodeId \| null` в `common.defs.schema.json#/$defs/humanVerification` (при сохранении `reviewer_role` без ФИО/email). | Поддерживает требование `A7` (трассировка основания ручной правки). | `common.defs.schema.json`, `productionTypes.ts`; `Ajv2020` тест с `basis_source_id: null` и со строкой |
| **I** | **7 групп метрик готовности без единого `%`** | `metrics: { 7 групп }` с конкретными счётчиками, но другой структурой. | `metrics_groups: { 7 групп }` в виде `{ status, counts, notes }`. | **`RECOMMENDED`:** BRN использует `metrics_groups` ABB (`source_integrity`, `text_completeness`, `structure_and_toc`, `special_objects`, `grounding_and_links`, `verification_coverage`, `metadata_and_classification`), перенося все счётчики внутрь `counts` и заполняя `consumer_warnings[]`. | Полностью сохраняет аналитику BRN и инвариант `A6` (без `overall_percent`). | `readiness-report.schema.json`, `productionTypes.ts`, `productionExporter.ts`; проверка наличия 7 групп и отсутствия `overall_percent` |
| **J** | **Заморозка корневого M0.2 `relations.json` (`D-06`)** | Строго массив (`[]` в `minimal`), валиден по M0.2. | В `Draft rev. 2` есть `relations-ext.schema.json` (объект-обёртка). | **`RECOMMENDED`:** в `v1.0` оставить корневой `relations.json` нетронутым массивом M0.2; расширенный граф `relations-ext` перевести в **`DEFERRED`** и для `EXT` вынести по отдельному пути (`content/relations-ext.json`). | Нулевой риск поломки существующих читателей M0.2. | `bpkgBuilder.ts`, `schemas/bookpackage/relations.schema.json`, `BPKG_SCHEMA_VERSIONING.md`; тест `Array.isArray(relations)` |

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
   - `common.defs.schema.json`: в `textAnchor` добавить опц. `quote_hash_algorithm`, `source_block_id`, `segment_index`, `printed_page_label`; в `humanVerification` добавить опц. `basis_source_id`; добавить `patternProperties: { "^x_[a-z0-9_]+$": {} }` на `statusEnvelope`, `autoCheck`, `humanVerification`, `pageAnchor`, `regionAnchor`, `textAnchor`.
   - `package-meta.schema.json`: ввести `package_variant` (вместо/взамен `brn_variant_compat`), уточнить опц. политические поля или документировать `x_brn_*`, добавить `^x_` на `producer`/`paths`.
   - `page-map.schema.json`: разрешить `media_box: oneOf [pdfBox, null]` (с `anyOf`/правилом, что `media_box` и `crop_box` не могут быть `null` одновременно), добавить `^x_` на элемент `pages[]`.
   - `book-source.schema.json`: добавить опц. `caption: string | null` (для `figure` в `minimal`), добавить `^x_` на элемент `blocks[]`, `list_meta`, `structure_ref`.
   - `passport-metadata.schema.json`: снять `minItems: 1` у `publication_types`, добавить `^x_` на `bibliographic`, `classificationItem`, `reconstruction_passport`.
   - `readiness-report.schema.json`: добавить поле `reconstruction_state`, добавить `^x_` на `metricGroup` и `consumer_warnings[]`.
2. Обновить спецификации `17_`, `18_`, `19_` и добавить 3 утверждённых документа (`BRN_BPKG_CONSUMER_SPEC.md`, `BPKG_SCHEMA_VERSIONING.md`, `BPKG_IMPORT_VALIDATION.md`) в ABB `docs/03_BOOKPACKAGE_CONTRACT/`.
3. Зафиксировать новый коммит ABB в `ABB_SANDBOX/UPSTREAM_MANIFEST.json` и синхронизировать `ABB_SANDBOX/abb-upstream/`.

### Фаза D3. Синхронизация BRN Stage 1 (`production_lite + minimal`)
1. **`src/lib/extraction/pdfExtractionEngine.ts` и `src/lib/reader/readerBuilder.ts`:**
   - заменить генерацию последовательных ID `p{page}_b{idx}` / `p{page}_img{idx}` на детерминированные content/position ID с префиксами (`sec_`, `blk_`, `tbl_`, `frm_`, `fig_`) до построения `nodes.json`, `toc.json`, `book-source.json` и `search.db`.
2. **`src/lib/bpkg/productionTypes.ts`:**
   - обновить типы: `schema_version` для 5 производственных файлов, `effective_text` + `raw_text`, `role_tag` без `null`, `StatusEnvelope` с `reliability_status` + UPPERCASE `processing_state` + `auto_check.checks[]` + `human_verification` (с `basis_source_id`), `*_anchor`, `coverage_class` ABB, структура `passport/metadata`, `provenance/sources`, `readiness-report` с `metrics_groups` + `reconstruction_state` + `consumer_warnings[]`.
3. **`src/lib/bpkg/productionExporter.ts`:**
   - выгрузить обновлённый контракт (`paths{}`, `capabilities` с `"toc"` и `"search_fts5"`, `effective_text` + `raw_text`, явный `role_tag`, `asset_refs[]` + `caption` для иллюстраций, `structure_ref` (`parse_state: "absent"`) для таблиц/формул `minimal`, 7 групп счётчиков внутри `metrics_groups.*.counts`, без `overall_percent`).
4. **`src/lib/bpkg/productionValidator.ts`:**
   - синхронизировать программную проверку: запрет `p{page}_b{idx}`, инварианты `A2/A3` для `CHECKED`/`LOST`, сверка `quote_hash` по UTF-8 `raw_text`, запрет одновременного `media_box: null && crop_box: null`, проверка `capabilities ↔ files`.
5. **Документация BRN:** перенести 4 утверждённых документа из `ABB_SANDBOX/doc_proposals/brn/` в `docs/02_BOOKPACKAGE/`.

### Фаза D4. Обновление автотестов BRN и скрипта `ABB_SANDBOX`
1. Обновить фикстуры и тесты в `src/lib/bpkg/stage0.test.ts` и `src/lib/bpkg/stage1.test.ts`, добавив прямую валидацию выгружаемых 6 JSON-файлов по схемам `Draft 2020-12` (`Ajv2020`).
2. Обновить `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` под `Draft rev. 3` (добавить 3-режимную проверку SemVer, проверку `sequentialNodeIdsCount === 0`, проверку `quote_hash` по `raw_text` и `INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`).
3. Пересобрать оба тестовых `.bpkg` из `intro_mechanics_test_book.pdf` в `ABB_SANDBOX/inbox/` (с `search.db` и без неё) и провести повторную приёмку.

---

## 9. Критерии повторной приёмки (`ABB_SANDBOX` PASS Checklist)

Переход в «зелёную» совместимость Stage 1 считается выполненным только при одновременном выполнении **всех** условий на обоих тестовых пакетах (`production_lite_minimal.bpkg` и `production_lite_minimal.no_search.bpkg`):

1. **`Ajv2020` = `0` ошибок** на всех 6 файлах производственного уровня (`package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`) против зафиксированного коммита схем ABB `Draft rev. 3`.
2. **Обратная совместимость M0.2 = `PASS`:** `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (корневой массив `[]`), `package-integrity.json` валидны без ошибок, self-hash отсутствует.
3. **Оригинал PDF и криптография (`A1`):** `source.pdf` присутствует в `STORE`, `%PDF-` валиден, `tripleShaMatch === true`.
4. **Устойчивые идентификаторы:** `sequentialNodeIdsCount === 0` (отсутствуют `p\d+_b\d+` и `p\d+_img\d+`), единые `node_id` во всех слоях и в `search.db`.
5. **Текст и привязка (`D-04`):** `text_truncation_policy === "never_truncate"`, у всех блоков присутствуют корректные `effective_text`, `raw_text` (где есть `text_anchor`), non-null `role_tag`, все `quote_hash` совпадают с `SHA256(UTF8(raw_text[char_start:char_end]))`, `reading_order` строго `0..N-1`.
6. **Статусы и геометрия (`A2/A3/D-02`):** `humanConfirmedCount === 0`, `reliability_status !== "CHECKED"`, все `bbox` в `[0..1]`, все `24` страницы покрыты в `page-map.json`, ни у одной страницы `media_box` и `crop_box` не `null` одновременно, без фиктивного копирования `crop_box → media_box`.
7. **Опциональность `search.db` (`OD-03`):** при наличии (`"search_fts5"` в `capabilities`) `search.db` (`STORE`) проходит `node:sqlite` FTS5-поиск по `documents`/`search_fts`; при отсутствии (`no_search.bpkg`) `"search_fts5"` не объявлена и приёмка проходит без `REJECT` (`INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED`).
8. **Независимость кодовой базы BRN:** `npm test` (`vitest`), `npm run lint` (`tsc --noEmit`) и `npm run build` (`vite build`) проходят без ошибок и без импортов из `ABB_SANDBOX/`.

---

## 10. Открытые вопросы, требующие явного решения владельца

Для запуска Фазы D2/D3 достаточно подтвердить пункты группы A (можно утвердить пакетом с поправками или по отдельности). Пункты группы B сознательно отложены и **не** блокируют Stage 1.

### Группа A — Утвердить сейчас для синхронизации `Stage 1 ↔ ABB Draft rev. 3`
1. **`Q1` (`package_variant` vs `brn_variant_compat`):** утвердить обязательное наличие обоих полей `package_variant` и `completeness_tier` в `package-meta.json` вместо опционального `brn_variant_compat`?
2. **`Q2` (`production_readiness` vs `reconstruction_state`):** утвердить разделение `production_readiness` (`"production" | "working"`, допуск в ABB) и `reconstruction_state` (`"complete" | "partial_ocr_required" | ...`, качество реконструкции в `readiness-report.json`)?
3. **`Q3` (`text_anchor` & `D-04`):** подтвердить, что `text_anchor.quote_hash` считается от точного UTF-8 `raw_text` (`"sha256_exact_utf8"`), поле `raw_text` обязательно при наличии `text_anchor`, а `textAnchor` в схеме ABB возвращает `quote_hash_algorithm`, `source_block_id`, `segment_index`, `printed_page_label` (с поправкой док. `17_` §4.2)?
4. **`Q4` (подсказки `table`/`formula` в `minimal`):** оставить в `minimal` только стандартные `effective_text` + `structure_ref` (`parse_state: "absent"`), разрешить опциональные диагностические подсказки под `x_brn_*` (`x_brn_table_summary`, `x_brn_latex_hint`), а для `figure` добавить в схему опциональный `caption` рядом с `asset_refs[]`?
5. **`Q5` / `OD-03` (`search.db`):** закрепить, что `search.db` остаётся строго опциональной (`"search_fts5"`), соответствует M0.2 FTS5 `v1.1.0` при включении, а ABB не зависит от неё и индексирует `book-source.json` сам?
6. **`Q6` / `SD-03` (`x_*` и `MINOR`):** утвердить сквозной `^x_[a-z0-9_]+$` на всех вложенных объектах схем ABB и 3-режимное правило SemVer (со строгим `REJECT_UNSUPPORTED_CAPABILITY` при неизвестных `capabilities[]`)?
7. **Состав `RECOMMENDED`-правок (п. 3.2 `A–J`):** принять единый пакет из 10 выравниваний (`role_tag` без `null`, устойчивые `node_id`, 4-частный `StatusEnvelope` + `basis_source_id`, `"toc"` + `paths{}`, `media_box: pdfBox | null`, пустые массивы классификации `[]` без `"unknown"`, 7 групп счётчиков в `metrics_groups.*.counts`, заморозка M0.2 `relations.json` `[]`)?

### Группа B — Отложено (`DEFERRED` до Этапа 2 BRN и реализации Android-приложения ABB)
- **`OD-01 / OD-02`:** выбор Android-движка PDF-рендеринга, UI-библиотеки (Compose) и архитектуры BNE (`DEFERRED` до старта кода ABB).
- **`OD-04 / OD-05`:** точные детали деградации нераспознанных объектов в UI и структура пользовательской БД `Room` (`DEFERRED` до старта кода ABB).
- **`OD-07`:** окончательный момент заморозки стабильного релиза схем `v1.0.0` (после успешного `PASS` Stage 1 в `ABB_SANDBOX` и проверки перед Этапом 2).
- **`SD-01 / SD-02 / SD-04 / SD-05`:** целевые пути для `FULL`/`EXT` (`content/relations-ext.json`), параметры `table_summary`/`formula_summary` в `FULL`, 5-проходный алгоритм пересопоставления `id-aliases.json` при `package_revision > 1` (`DEFERRED` до Этапа 2 BRN).
