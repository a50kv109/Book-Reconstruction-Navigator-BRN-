# BRN ↔ ABB — План интеграционного тестирования и эмпирические замеры

> **Статус:** `BRN-ABB-INTEGRATION-REVIEW — ANALYSIS ONLY / FOR OWNER REVIEW`  
> **Воспроизводимость:** скрипт [`run-empirical-sync-check.mjs`](run-empirical-sync-check.mjs) (read-only к производственному коду BRN), сырой отчёт [`EMPIRICAL_CHECK_RESULTS.json`](EMPIRICAL_CHECK_RESULTS.json) (`2026-12-28T16:27:23.594Z`, `node v22.24.0`, `linux/x64`).

---

## 1. Выполнено фактически в рамках этого обзора (`ALREADY IMPLEMENTED`)

### 1.1. Проверки BRN
- `./node_modules/.bin/tsc --noEmit` — **`PASS` (`EXIT:0`)**.
- `npm test` — **`PASS` (`61/61` тестов, `0` fail, `13,626.74 ms`)**, включая `stage1.test.ts`, `pdfInspector50mb.test.ts`, `m1_4_p0.test.ts`, `m1_4_p1.test.ts`, `tocNavigation.test.ts`, `desktopPaths.test.ts`.

### 1.2. Эталонные `.bpkg` фикстуры ([`../BPKG_FIXTURES/`](../BPKG_FIXTURES/))
Исходный PDF: `examples/fixtures/intro_mechanics_test_book.pdf` (`4,644,777` B, SHA-256 `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`, `book_id: book_15d6c47d88431813`, `24` стр., извлечение + reader: `2,408` ms).

| Фикстура | Размер архива (B) | Несжатый размер (B) | Записей ZIP | SHA-256 архива | Время сборки (ms) | Валидатор BRN | `search.db` |
| :--- | :---: | :---: | :---: | :--- | :---: | :---: | :--- |
| `book_15d6c47d88431813.production_lite_minimal.bpkg` | `9,568,344` | `10,422,891` | `21` | `71420e3def7b7ea0d08a9c464b458b6c9fffedc658a3aec517bae10c326b167c` | `355` | `valid: true`, `issues: 0` | `method 0`, `319,488` B, FTS5 `v1.1.0`, `237` док., `'механика'` → `2` |
| `book_15d6c47d88431813.production_lite_minimal.no_search.bpkg` | `9,248,713` | `10,103,250` | `20` | `12c45eaa4bbf0bb91eb01241c73e76d18ef9b856b3614207b363d4f8b6d7c2ef` | `311` | `valid: true`, `issues: 0` | Отсутствует (`OD-03`) |

*Примечание:* незначительная разница на несколько байт между повторными прогонами объясняется deflate-сжатием меняющегося поля `created_at`. В таблице указаны точные байты и SHA-256 файлов, фактически лежащих сейчас на диске в `BPKG_FIXTURES/` (подтверждено `sha256sum` и `EMPIRICAL_CHECK_RESULTS.json`).

### 1.3. Эмпирическая проверка лимитов и масштаба (50 MB PDF)
- `DEFAULT_MAX_PDF_SIZE_BYTES = 52,428,800` B (50 MB); вход `50 MB + 1 B` отклонён с `FILE_TOO_LARGE`.
- `DEFAULT_ZIP_LIMITS` (`safeZip.ts:25-30`): `maxEntries: 512`, `maxSingleFileBytes: 67,108,864` B (64 MB), `maxTotalUncompressedBytes: 134,217,728` B (128 MB), `maxCompressionRatio: 100`.
- **Дополненный 50 MB PDF** (`52,428,800` B, `24` стр., `283` блока, `extractImages: false`, `includeSearchDb: false`):
  - `.bpkg`: `52,524,070` B (`53,378,384` B без сжатия, `13` записей ZIP).
  - Время: `3,484` ms.
  - Память: `RSS 709.3 MB`, `heapUsed 123.6 MB`, `external 187.4 MB`.

### 1.4. Честное ограничение по `Ajv2020`
- В данном контейнере пакет `ABB_SANDBOX/node_modules/ajv` отсутствует (`ajvRuntimeAvailable: false`).
- Вместо этого выполнена прямая программная проверка обязательных полей, enum, запрещённых/лишних ключей и подсчёт проблемных блоков (`directRev2ContractAudit`) против живых схем [`../ABB_SNAPSHOT/schemas/production-bpkg-v1.0.0-draft/`](../ABB_SNAPSHOT/schemas/production-bpkg-v1.0.0-draft/).
- Повторный живой прогон `Ajv2020` является **обязательным** шагом после выпуска `Draft rev. 3` (`Gate 0` / `ABB-0a`).

---

## 2. Матрица целевых приёмочных тестов (после `Gate 0` и `CHG-01..CHG-10`)

| Тест-ID | Проверяемый контракт / сценарий | Ожидаемый результат | Этап / статус |
| :--- | :--- | :--- | :---: |
| **`T-01`** | Валидация обоих пакетов BRN (`с` и `без search.db`) через `Ajv2020` по `Draft rev. 3` | `0` ошибок на всех 6+1 схемах; `humanConfirmedCount === 0`; `relations.json` = `[]`. | `REQUIRED CHANGE` *(после `ABB-0a`)* |
| **`T-02`** | `source.pdf` (`STORE`, `method === 0`) и сквозной SHA-256 во всех манифестах | Неизменяемое побитовое совпадение; сжатый `DEFLATE` `source.pdf` проверяется согласно `G0-07`. | `SUPPORTED WITH LIMITATIONS` |
| **`T-03`** | Ортогональные оси `package_variant` + `completeness_tier` (`G0-01b`) и разделение `production_readiness` vs `reconstruction_state` (`G0-02b`) | Допустимые пары проходят, недопустимые (`production_lite + full`) → `REJECT`; `"working"` без явного флага → `REJECT`. | `REQUIRED CHANGE` *(после `G0-01b`, `G0-02b`)* |
| **`T-04`** | Криптографическая проверка `raw_text_hash` + `target_text_layer` (`G0-04`) | Точное совпадение SHA-256 UTF-8; при `null` указанного слоя → технический отказ без тихой подмены. | `REQUIRED CHANGE` *(после `G0-04`)* |
| **`T-05`** | Стабильность `node_id` (`G0-08`) | `0` блоков по шаблону `^p\d+_(b\|img)\d+$`; повторная сборка без правок даёт идентичные ID; при `split`/`merge` выдаются новые `new_id`. | `REQUIRED CHANGE` *(после `G0-08`)* |
| **`T-06`** | Честные `null` значения (`preserve_null_never_fabricate`) | `media_box: null` и `publication_types: []` проходят валидатор без выдуманных значений (`G0-15`). | `OWNER DECISION REQUIRED` *(правка схем ABB)* |
| **`T-07`** | `SemVer` и `^x_*` расширения (`G0-09`) | Поле `x_brn_test` проходит; опечатка `bok_id` → `REJECT`; `pkg.MINOR > abb.MINOR` пропускает неизвестное поле с `WARN`, но неизвестная `capability` → `REJECT`. | `PROPOSED` |
| **`T-08`** | Поисковый контур (`G0-06`) | Пакет **с** `search.db` (`search_fts5`, `STORE`) проходит проверку SQLite/FTS5 (`ё→е`); пакет **без** `search.db` проходит приёмку без ошибки (`ABB` строит индекс сам). | `SUPPORTED WITH LIMITATIONS` |
| **`T-09`** | Неполная/повреждённая синтетическая фикстура ABB (`G0-16`): `LOST`, `OCR_REQUIRED`, повороты `90°/180°/270°`, `missing_page_gaps`, `continuity_break`, `RECONSTRUCTED` | `MISSING` и `OCR_REQUIRED` строго разграничены; `CHECKED` не появляется автоматически; при оценке `≤ 80%` — предупреждение и фиксация согласия заказчика (`ABB-D08`), без автоотказа. | `OWNER DECISION REQUIRED` *(двойной эталон `G0-16`, сторона ABB)* |
| **`T-10`** | Длинные абзацы, формулы, таблицы, рисунки без `FULL`-структур (`G0-05`) | `never_truncate`; `structure_ref` (`entry_present: false, parse_state: "absent"`) + `asset_refs[]` + `caption`; отсутствие утечек эвристик в ядро. | `REQUIRED CHANGE` *(после `G0-05`)* |
| **`T-11`** | Стресс-тест масштабирования (книга 300–500 стр. с иллюстрациями) | Измерение пика RSS, количества записей ZIP (`> 512`), суммарного размера (`> 128 MB`) и проверка checkpoint/resume (`jobProgressStore`). | `PROPOSED` |
| **`T-12`** | Приёмка на стороне ABB (`verify-bpkg` + `preflight-report.json` + Android reader) | Реальный импорт в Kotlin/Room, отображение `source.pdf`, `RECONSTRUCTED`, поиска `Book Search Core` и `BNE`. | `NOT APPLICABLE TO BRN` *(реализация в ABB отсутствует: 0 строк Kotlin/importer)* |

---

## 3. Критерии готовности к переходу `BRN Stage 1.1 → ABB-0b`

1. Закрыты все обязательные пункты `Gate 0` (`G0-01b..G0-17`, вкл. `G0-14`, `G0-16`).
2. Схемы ABB `Draft rev. 3` зафиксированы с исправленными багами `media_box` и `publication_types.minItems: 1`.
3. `CHG-01..CHG-10` реализованы в BRN, а `T-01..T-08` и `T-10` проходят с `0` ошибок `Ajv2020`.
4. На стороне ABB создана синтетическая граничная фикстура (`T-09`) и прототип валидатора `verify-bpkg` (`ABB-0b`).
