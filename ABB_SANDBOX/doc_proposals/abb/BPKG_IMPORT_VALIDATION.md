# ABB Import & Validation Pipeline (`Fail Closed`) (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории ABB (после утверждения):** `docs/03_BOOKPACKAGE_CONTRACT/BPKG_IMPORT_VALIDATION.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL` (спецификация приёмки входящего `.bpkg` в ABB; прототип реализован в `ABB_SANDBOX/scripts/verify-production-bpkg.mjs`)

---

## 1. Принцип `Fail Closed`

Приёмщик ABB работает по правилу **`Fail Closed`**:
- Пакет **не допускается** к сборке книги и записи во внутреннее хранилище ABB при нарушении любого структурного, криптографического или семантического инварианта (`REJECT_*`).
- Каждое предупреждение (`WARN_*`) фиксируется в отчёте приёмки (`import-validation-report.json`), но не блокирует сборку допустимого `"production"`-пакета.
- **Запрет ручной доработки `.bpkg` и универсальность источника:** приёмщик ABB принимает только подлинный, consumer/UI-agnostic `.bpkg`, выпущенный совместимым производителем по этому контракту (BRN или иным сертифицированным инструментом/агентом в модели «Один источник — множество производных продуктов»); модифицированные вручную или с несовпадающим `package-integrity.json` архивы безусловно отклоняются.

---

## 2. Пошаговый конвейер проверок при импорте `.bpkg`

### Шаг 1. Безопасность ZIP-контейнера
1. Валидный ZIP-архив (проверка central directory и CRC32).
2. Отсутствие path traversal (`..`, ведущий `/`, обратные слэши `\`, управляющие символы, пустые имена).
3. Отсутствие дублирующихся имён записей (включая коллизии регистра).
4. Допустимые методы сжатия: только `0` (`STORE`) и `8` (`DEFLATE`).
5. **Обязательный `STORE` (`method === 0`)** для `source.pdf`, `search.db` (если присутствует) и бинарных медиа-ассетов (`assets/*`) для поддержки прямого random-access / `mmap` без полной декомпрессии.
6. Лимит защиты от ZIP-бомб (макс. размер одного файла и коэффициент распаковки).

### Шаг 2. Криптографическая целостность (`package-integrity.json`)
1. Наличие `package-integrity.json`, `algorithm === "sha256"`.
2. **Запрет self-hash:** `package-integrity.json` не включает сам себя в таблицу хешей.
3. Полнота и точность: каждый файл из архива (кроме `package-integrity.json`) присутствует в таблице; для каждого файла проверяются `sha256` (64 hex) и `size_bytes`. Любое несовпадение → **`REJECT_INTEGRITY_MISMATCH`**.

### Шаг 3. Обязательный оригинал `source.pdf` (инвариант `A1`)
1. `source.pdf` присутствует в архиве и сжат методом `0` (`STORE`).
2. Сигнатура файла начинается с `%PDF-`.
3. **Тройная сверка SHA-256:** хеш фактического `source.pdf` == `manifest.json` (`source_pdf.sha256`) == `package-integrity.json["source.pdf"].sha256` == запись с `role: "primary_pdf"` в `provenance/sources.json` (`primary_source_id`). Нарушение → **`REJECT_MISSING_SOURCE_PDF`** или **`REJECT_INTEGRITY_MISMATCH`**.

### Шаг 4. Метаданные пакета и политика допуска (`package-meta.json`)
1. `package_kind === "production"` (отклонять `workspace` / `compact` без `production`-слоя).
2. Проверка `format_version` по матрице SemVer (`BPKG_SCHEMA_VERSIONING.md`).
3. Проверка допустимой пары `package_variant` + `completeness_tier`:
   - `production_lite` ↔ `minimal`;
   - `production_full` ↔ `full` или `extended`.
4. Проверка `production_readiness`:
   - `"production"` → допущен к штатному импорту;
   - `"working"` → **`REJECT_WORKING_NOT_ALLOWED`**, если не задан флаг `--allow-working` (при флаге — **`WARN_WORKING_PACKAGE_ALLOWED`**).
5. Проверка `capabilities[]`:
   - Обязательный набор `MIN`: `["source_pdf", "full_text", "toc", "page_map"]`;
   - Каждый токен `capabilities[]` должен входить в реестр поддерживаемых возможностей ABB текущей версии (неизвестные токены → **`REJECT_UNSUPPORTED_CAPABILITY`**);
   - Перекрёстная сверка: каждая объявленная capability должна иметь соответствующий файл (например, `"search_fts5"` → наличие `search.db` в `STORE`).
6. Проверка `paths{}`: все перечисленные пути реально присутствуют в архиве.

### Шаг 5. Валидация по JSON Schema Draft 2020-12 (`Ajv2020`)
1. Все присутствующие производственные файлы (`package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`, а на `FULL` — и файлы структур/ассетов/алиасов) обязаны пройти валидацию по согласованным схемам `Draft 2020-12` (`rev. 3`).
2. Строгий режим при `pkg.MINOR <= abb.MINOR`; толерантный пропуск новых необязательных полей данных при `pkg.MINOR > abb.MINOR` с **`WARN_NEWER_MINOR_FIELD`** (согласно §2 `BPKG_SCHEMA_VERSIONING.md`).
3. Валидация замороженных корневых файлов M0.2 (`manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` как массив `[]`).

### Шаг 6. Семантические и структурные инварианты (`A2`–`A7`, `D-04`)
1. **Полнота текста:** `text_truncation_policy === "never_truncate"`; проверка строго возрастающего `reading_order` (`0, 1, 2, ...`) и уникальности `node_id` по всей книге.
2. **Устойчивость `node_id` и переадресация (`7 единых правил`):**
   - ни один `node_id` в `production` v1.0 не должен соответствовать запрещённым хрупким шаблонам `^p\d+_b\d+$` или `^p\d+_img\d+$`. Сквозная связность `node_id` между `toc.json`, `nodes.json`, `content/book-source.json` и `search.db`;
   - при наличии `navigation/id-aliases.json` (`FULL` / `rev > 1`): граф ацикличен (`old_id != new_id`), для `split` (`1→N`) и **`merge` (`N→1`)** используются **только новые `new_id`** (запрет тихого переиспользования `old_id` при `merge`), а объекты с флагом конфликта/неоднозначного сопоставления обязаны иметь `reliability_status: "UNCERTAIN"` и `human_verification.status: "needs_review"` (иначе → `REJECT_STATUS_INVARIANT`); приёмщик ABB помечает неоднозначные/`split` узлы для запрета автоматического переноса пользовательских закладок.
3. **Защита от фабрикации и матрица противоречий (`A2` / `A3`):**
   - односторонняя импликация `CHECKED => (processing_state === "PROCESSED" && human_verification.status === "confirmed" && human_verification.verified_at !== null)` (при нарушении → **`REJECT_STATUS_INVARIANT`**); выполнение правой части само по себе **не** требует `CHECKED` (допустимы `LOST` и `RECONSTRUCTED` с `confirmed`);
   - `CHECKED` при `auto_check.status === "failed"` → **`REJECT_STATUS_INVARIANT`**; при `auto_check.status === "warning"` → **`WARN_STATUS_CONTRADICTION`**;
   - `LOST` при `EXTRACTION_ERROR | OCR_ERROR | RECONCILIATION_ORPHANED` → **`REJECT_STATUS_INVARIANT`** (`A3`);
   - `RECOGNIZED` при `human_verification.status === "rejected"` или `processing_state !== "PROCESSED"` → **`REJECT_STATUS_INVARIANT`**.
4. **Раздельная проверка хешей блока (`raw_text_hash`) и фрагмента (`text_anchor.quote_hash`, `Q3` / `Q3a` / `D-04`):**
   - **Блочный `raw_text_hash`:** при `raw_text !== null && raw_text.length > 0` проверяется `SHA-256(UTF8(raw_text)) === raw_text_hash` (`64-hex`, без нормализации; при расхождении → **`REJECT_RAW_TEXT_HASH_MISMATCH`**); при `raw_text === null` требуется `raw_text_hash === null`;
   - **Фрагментный `quote_hash` в `text_anchor`:** поле **`target_text_layer`** (`"raw_text" | "effective_text"`) **обязательно** (отсутствие → **`REJECT_SCHEMA_VIOLATION`**). Проверяется строго `targetText = block[anchor.target_text_layer]`: если `targetText === null` или пуст → **`REJECT_QUOTE_HASH_UNVERIFIABLE`** (**автоматический silent fallback на другой текстовый слой СТРОГО ЗАПРЕЩЁН**); проверяется `0 <= char_start < char_end <= targetText.length` (**`REJECT_TEXT_ANCHOR_RANGE`**) и `SHA-256(UTF8(targetText.slice(char_start, char_end))) === quote_hash` (`64-hex`; при расхождении → **`REJECT_QUOTE_HASH_MISMATCH`**);
   - В замороженном M0.2 `nodes.json` допускается legacy `32-hex` `quote_hash`.
5. **Геометрия якорей и `page-map.json`:**
   - `page-map.json` покрывает все страницы `0 .. page_count - 1` без пропусков и дубликатов;
   - у каждой страницы заполнено хотя бы одно из `media_box` или `crop_box`;
   - у всех `region_anchor`: `0 <= x0 < x1 <= 1`, `0 <= y0 < y1 <= 1`.
6. **Ассеты и заглушки в `minimal`:**
   - каждый путь из `asset_refs[]` существует в ZIP-архиве;
   - блоки `table`/`formula` без `structures/*.json` корректно имеют `structure_ref.parse_state === "absent"` (с предупреждением `WARN_UNSTRUCTURED_SPECIAL_OBJECT` для отчёта приёмки).

### Шаг 7. Опциональный `search.db` (`OD-03`)
- Если `"search_fts5"` объявлен в `capabilities[]`:
  - `search.db` присутствует, метод `STORE`, открывается SQLite3 без ошибок;
  - `metadata.schema_version === "1.1.0"`, существуют таблицы `metadata`, `documents`, `search_fts`;
  - тестовый FTS5-запрос отрабатывает, а `documents.node_id` ссылаются на валидные `node_id` книги.
- Если `search.db` отсутствует и `"search_fts5"` не объявлен:
  - пакет **не** отклоняется; приёмщик ставит заметку `INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED` и (в будущем рантайме ABB) строит собственный индекс из `book-source.json → blocks[].effective_text`.

---

## 3. Коды результатов приёмки ABB

| Код | Класс | Условие срабатывания |
| :--- | :---: | :--- |
| `REJECT_BAD_ZIP` | `REJECT` | Повреждён ZIP, path traversal, дубликат записи, запрещённый метод сжатия |
| `REJECT_INTEGRITY_MISMATCH` | `REJECT` | Отсутствует или не сходится `package-integrity.json`, либо тройная сверка `source.pdf` |
| `REJECT_MISSING_SOURCE_PDF` | `REJECT` | Отсутствует `source.pdf`, не `STORE`, или невалидный заголовок `%PDF-` |
| `REJECT_UNSUPPORTED_VERSION` | `REJECT` | Несовпадающий `MAJOR` версии контракта или `min_runtime_version` выше поддерживаемой |
| `REJECT_WORKING_NOT_ALLOWED` | `REJECT` | `production_readiness === "working"` без флага `--allow-working` |
| `REJECT_UNSUPPORTED_CAPABILITY` | `REJECT` | В `capabilities[]` указана неизвестная текущей версии ABB возможность |
| `REJECT_SCHEMA_VIOLATION` | `REJECT` | Ошибки валидации `Ajv2020` / Draft 2020-12 для одного или нескольких файлов |
| `REJECT_TRUNCATED_TEXT` | `REJECT` | Отсутствует `never_truncate` или обнаружено искусственное усечение текста |
| `REJECT_STATUS_INVARIANT` | `REJECT` | Нарушение импликации `CHECKED => ...`, `LOST`/`RECOGNIZED` противоречий (`A2`/`A3`), `CHECKED` + `auto_check.failed`, или хрупкий `node_id` |
| `REJECT_RAW_TEXT_HASH_MISMATCH` | `REJECT` | Несовпадение `blocks[].raw_text_hash` с `SHA-256(UTF8(raw_text))` или не-null при `raw_text === null` |
| `REJECT_QUOTE_HASH_UNVERIFIABLE` | `REJECT` | Наличие `text_anchor`, чей объявленный `target_text_layer` отсутствует (`null` или пуст) на блоке; тихая подмена слоя запрещена |
| `REJECT_TEXT_ANCHOR_RANGE` | `REJECT` | Нарушение границ среза `0 <= char_start < char_end <= block[target_text_layer].length` |
| `REJECT_QUOTE_HASH_MISMATCH` | `REJECT` | Несовпадение `text_anchor.quote_hash` с `SHA-256(UTF8(targetText.slice(char_start, char_end)))` |
| `WARN_STATUS_CONTRADICTION` | `WARN` | `CHECKED` при `auto_check.status === "warning"` (требуется пометка для аудита) |
| `WARN_WORKING_PACKAGE_ALLOWED` | `WARN` | Пакет `"working"` импортирован по явному флагу `--allow-working` |
| `WARN_NEWER_MINOR_FIELD` | `WARN` | Пропущено неизвестное необязательное поле из более нового `MINOR` (`pkg.MINOR > abb.MINOR`) |
| `WARN_OCR_REQUIRED_PAGES` | `WARN` | В `readiness-report.json` отмечены страницы/блоки с `OCR_REQUIRED` или `UNCERTAIN` |
| `WARN_UNSTRUCTURED_SPECIAL_OBJECT` | `WARN` | В `minimal` присутствуют неструктурированные таблицы/формулы (`parse_state: "absent"`) |
| `INFO_SEARCH_DB_ABSENT_LOCAL_INDEX_REQUIRED` | `INFO` | Пакет выпущен без `search.db`; требуется локальная индексация `book-source.json` |
