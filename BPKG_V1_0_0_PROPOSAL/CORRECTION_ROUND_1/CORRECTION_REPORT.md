# Отчёт об исправлении `BPKG v1.0.0 — CORRECTION ROUND 1`

> **Статус:** **`CORRECTION PASS WITH WARNINGS`**  
> **Причина предупреждений (некритичны для самих JSON-схем, но открыты до боевого релиза):** (1) бинарник `book_5a1235f128f9df15.production_lite_minimal.bpkg` (248 стр.) отсутствует в контейнере и **не** проверялся напрямую; (2) в текущем нетронутом `src/lib/bpkg/searchIndexBuilder.ts` подтверждены дефект украинского ASCII-апострофа `'` и чувствительность `LIKE`-фолбэка к регистру кириллицы (`пам'ять` против `Пам'ять` → `MISS`).  
> **Область изменений:** исключительно каталог `BPKG_V1_0_0_PROPOSAL/` (`schemas/`, `examples/`, верхнеуровневые спецификации, `CORRECTION_ROUND_1/`).  
> **Неприкосновенность:** рабочий код BRN, ABB, `searchIndexBuilder.ts`, `productionExporter.ts`, замороженные схемы M0.2 и предыдущие отчёты `AUDIT/` **не изменялись**.

---

## 1. Принятые рабочие решения владельца (отражены в предложении)

1. **Версионирование:** единое имя версии внутренних JSON-схем — `schema_version` (`1.x.y`), логически отделённое от версии контейнера/M0.2 (`manifest.json: schema_version`), `package_revision` и `search.db: metadata.schema_version` (`BPKG_V1_0_0_COMPATIBILITY_POLICY.md` §4).
2. **`node_id`:** непрозрачные идентификаторы в `v1.0.0` (формат `^[A-Za-z0-9._:-]{1,128}$`), политика устойчивости и будущий `id-aliases.json` вынесены в отдельный документ `CORRECTION_ROUND_1/NODE_ID_POLICY.md` (в минимальный контракт `v1.0.0` алиасы **не** внедрялись).
3. **Двухконтурная политика неизвестных полей:** `x_*` разрешены (включая `diagnostics.missing_page_gaps[]`, все 7 групп `metrics`, `capabilities`, `bibliographic_classifications[].source`) с **обязательным сохранением `x_*` при повторной записи в ABB**; неизвестные обычные поля → `WARN` в рантайме ABB и `FAIL` в строгом CI; несовместимая `MAJOR`-версия → отказ в импорте (`UNSUPPORTED_CONTRACT_VERSION`).

---

## 2. Таблица закрытых дефектов (`AUD-01` … `AUD-10`)

| ID | Было | Исправление | Затронутые файлы | Статус |
| :--- | :--- | :--- | :--- | :---: |
| **AUD-01** | 2 схемы падали в `Ajv2020({ strict: true })` | Добавлен `"type": "object"` в `statusEnvelope.allOf[0..1]`; `not.anyOf` в `readiness-report` заменён на `propertyNames`; добавлены `"type": "array"` в `allOf` и `source_id`/`file_name` в `sources.contains` | `schemas/common.defs.schema.json`, `schemas/readiness-report.schema.json`, `schemas/package-meta.schema.json`, `schemas/sources.schema.json` | **Закрыт** |
| **AUD-02** | Обход правила `A6` через `metrics.*.overall_percent` и `x_overall_percent` | Введены `$defs/noForbiddenAggregateScoreKey` и рекурсивный `$defs/a6SafeValue`, применены к корню, `metrics`, всем 7 группам, `diagnostics`, `missing_page_gaps[]` и всем вложенным `x_*` объектам/массивам | `schemas/common.defs.schema.json`, `schemas/readiness-report.schema.json`, `BPKG_V1_0_0_CONTRACT_PROPOSAL.md` | **Закрыт** |
| **AUD-03** | Украинский ASCII-апостроф `'` удаляется в `searchIndexBuilder.ts:85` | Задокументировано в `BPKG_V1_0_0_SEARCH_DB_SPEC.md` и `CORRECTION_ROUND_1/SEARCH_DB_RETEST_REPORT.md` с точным предложением патча (код BRN не менялся по запрету) | `BPKG_V1_0_0_SEARCH_DB_SPEC.md`, `CORRECTION_ROUND_1/SEARCH_DB_RETEST_REPORT.md` | **Задокументирован (ожидает PR в BRN)** |
| **AUD-04** | Противоречие «открытые словари» vs закрытые `enum` | В `capabilities` и `bibliographic_classifications[].source` разрешён `^x_[a-z0-9_]+$` рядом с каноническим `enum`; в `COMPATIBILITY_POLICY.md` явно разделены ядровые и расширяемые словари | `schemas/package-meta.schema.json`, `schemas/passport-metadata.schema.json`, `BPKG_V1_0_0_COMPATIBILITY_POLICY.md` | **Закрыт** |
| **AUD-05** | Отсутствовали межполевые `if/then`-инварианты | Добавлены `allOf if/then` для: `ready` ↔ `ocr_candidate_pages: 0`, `total_nodes >= 1`, `errors: []`, `source_pdf_included`/`source_sha256_verified`; `search_db_included` ↔ `"search_db"` в `capabilities`; `package_variant` ↔ `completeness_tier`; `cover.origin` ↔ `has_original_pdf_cover`/`source_pdf_page`/`asset_path`; `primary_original` ↔ не-`null` `sha256`/`size_bytes`/`page_count` | `schemas/readiness-report.schema.json`, `schemas/package-meta.schema.json`, `schemas/common.defs.schema.json`, `schemas/sources.schema.json` | **Закрыт** |
| **AUD-06** | `reviewer: "   "` проходил при `confirmed` / `confirmed_lost` | Введён `$defs/nonEmptyTrimmedString` (`minLength: 1`, `pattern: "\\S"`) для `human_verification.reviewer` (и `producer.name/version`, `sources[].file_name`) | `schemas/common.defs.schema.json`, `schemas/package-meta.schema.json`, `schemas/sources.schema.json` | **Закрыт** |
| **AUD-07** | `diagnostics.missing_page_gaps[]` отклонял `x_*` | Добавлен `patternProperties: { "^x_[a-z0-9_]+$": { "$ref": ".../a6SafeValue" } }`; все 7 групп `metrics` строго типизированы с поддержкой `x_*` | `schemas/readiness-report.schema.json`, `BPKG_V1_0_0_COMPATIBILITY_POLICY.md` | **Закрыт** |
| **AUD-08** | Рассинхрон метрик в `full_valid/` и `empty_arrays/` | `full_valid`: `total_nodes: 4`, `tables/formulas/figures/toc_entries: 1`, `total_anchors/passed: 6`, `not_reviewed: 4`. `empty_arrays`: `production_readiness: "incomplete"`, все счётчики блоков/якорей `0`, предупреждение о 0 блоков | `examples/full_valid/reports/readiness-report.json`, `examples/empty_arrays/reports/readiness-report.json`, `examples/empty_arrays/package-meta.json` | **Закрыт** |
| **AUD-09** | Неиспользуемый `$defs/semver` и мелкие неточности в доках | `$defs/semver` удалён; исправлены описания `missing_required.book-source.json` (3 поля) и `sources.schema.json` `contains` | `schemas/common.defs.schema.json`, `VALIDATION_REPORT.md`, `BPKG_V1_0_0_CONTRACT_PROPOSAL.md` | **Закрыт** |
| **AUD-10** | Неполная формула `reliability_status` и неоднозначность отображения `rejected` в ABB | Дополнены правила для `rejected`, `failed`, `not_processed`; зафиксирована 6-статусная таблица отображения `human_verification.status` в ABB (`REJECTED` выделен как отдельный визуальный статус и **не** сливается с `UNCERTAIN`) | `BPKG_V1_0_0_FIELD_MAPPING.md` §2 | **Закрыт** |

---

## 3. Проверка сохранности полей BRN

Ни одно полезное поле BRN не удалено: сохранены `raw_text`, `normalized_text`, `raw_text_hash`, `page_index`, **`printed_page_label`** (подтверждено по коду BRN и схемам: **`80` вхождений** против **`0`** у `print_page_label`), nullable `media_box` и `crop_box`, `section_title`, `table_summary`/`formula_summary`/`figure_summary`, `corrupted_text_layer`, `toc_navigation`, достоверный `StatusEnvelope`. Координаты, OCR-результаты, подтверждения человека и метаданные **не выдумывались**.

---

## 4. Итоги проверки

- `Ajv2020({ strict: true })`: **`7/7 STRICT_PASS`**
- Положительные примеры: **`30/30 PASS`**, межфайловые ссылки: **`0` ошибок**, метрики готовности: **`0` ошибок**
- Отрицательные примеры: **`7/7 REJECTED`** (+ `bad_checksum.package-integrity.json` как контейнерная фикстура)
- Целевые пробы (`A6`, `x_*`, словари, `if/then`, `StatusEnvelope`): **`35/35 PASS`**
- Реальный `book_15d6c47d88431813` (после 4-правильной трансформации, **`strict: true`**): **`6/6 PASS (0 errors)`**
- `search.db` FTS5 `v1.2.0` (полная матрица из **25 проверок**, без изменения кода BRN): `nodeSyncOk = true` (все возвращённые `node_id` существуют в индексе), `running_header` исключён, `ru` `ё`/`е`, `uk` `і`/`ї`/`є`/`ґ`/`’`/`ʼ`, дефисы/переносы, BM25 и прямой точный фразовый поиск SQLite FTS5 (`"второй закон"` vs `"закон второй"`) пройдены; **честно зафиксированы 3 открытых ограничения** — `об'єкт` идёт через `LIKE_FALLBACK` (из-за удаления ASCII `'` в `searchIndexBuilder.ts`), **`пам'ять` против `Пам'ять` → `MISS`** (регистрозависимый `LIKE` для кириллицы в SQLite), **`м'який` против `м’який` → `MISS`** (см. `SEARCH_DB_RETEST_REPORT.md`).
- **Не проверялось напрямую:** бинарный архив `book_5a1235f128f9df15.production_lite_minimal.bpkg` (248 стр.) отсутствует в данном контейнере; необходима локальная проверка владельцем до боевого утверждения.

**Итоговый статус: `CORRECTION PASS WITH WARNINGS`** (все 7 схем Draft 2020-12 проходят `Ajv2020({ strict: true })`, 30/30 положительных и 7/7 отрицательных примеров, 35/35 целевых проб и реальный 24-страничный `book_15d6c47d88431813` после 4-правильной трансформации проходят с 0 ошибок; предупреждения относятся исключительно к отсутствующему 248-страничному бинарнику и непатченному `src/lib/bpkg/searchIndexBuilder.ts`, перечислены в `REMAINING_ISSUES.md`).
