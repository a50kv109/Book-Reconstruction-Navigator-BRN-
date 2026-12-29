# Отчёт об исправлении `BPKG v1.0.0 — CORRECTION ROUND 1`

> **Статус:** **`CORRECTION PASS`**  
> **Область изменений:** исключительно каталог `BPKG_V1_0_0_PROPOSAL/` (`schemas/`, `examples/`, верхнеуровневые спецификации, новый каталог `CORRECTION_ROUND_1/`).  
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
| **AUD-10** | Неполная формула `reliability_status` | Дополнены правила для `rejected`, `failed` и `not_processed` | `BPKG_V1_0_0_FIELD_MAPPING.md` | **Закрыт** |

---

## 3. Проверка сохранности полей BRN

Ни одно полезное поле BRN не удалено: сохранены `raw_text`, `normalized_text`, `raw_text_hash`, `page_index`, **`printed_page_label`** (фактическое имя поля в BRN и схемах; не `print_page_label`), nullable `media_box` и `crop_box`, `section_title`, `table_summary`/`formula_summary`/`figure_summary`, `corrupted_text_layer`, `toc_navigation`, достоверный `StatusEnvelope`. Координаты, OCR-результаты, подтверждения человека и метаданные **не выдумывались**.

---

## 4. Итоги проверки

- `Ajv2020({ strict: true })`: **`7/7 STRICT_PASS`**
- Положительные примеры: **`30/30 PASS`**, межфайловые ссылки: **`0` ошибок**, метрики готовности: **`0` ошибок**
- Отрицательные примеры: **`7/7 REJECTED`** (+ `bad_checksum.package-integrity.json` как контейнерная фикстура)
- Целевые пробы (`A6`, `x_*`, словари, `if/then`, `StatusEnvelope`): **`35/35 PASS`**
- Реальный `book_15d6c47d88431813` (после 4-правильной трансформации, **`strict: true`**): **`6/6 PASS (0 errors)`**
- `search.db` FTS5 (базовый ретест без изменения кода BRN): подтверждены `ru` `ё`/`е` и `uk` `і`/`ї`/`є`/`ґ`/`’`/`ʼ`; честно зафиксирован открытый баг ASCII-апострофа `'` (см. `SEARCH_DB_RETEST_REPORT.md`).

**Итоговый статус: `CORRECTION PASS`** (по критерию раздела 8 задания: все 7 схем проходят `Ajv2020 strict: true`, все положительные и отрицательные примеры ведут себя ожидаемо, межполевые противоречия устранены). Оставшиеся внешние задачи перечислены в `REMAINING_ISSUES.md`.
