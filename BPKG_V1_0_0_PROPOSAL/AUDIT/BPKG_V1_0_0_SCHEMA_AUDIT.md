# Аудит схем Draft 2020-12 и примеров (`BPKG v1.0.0 PROPOSAL`)

> **Статус:** `AUDIT REPORT / READ-ONLY`  
> **Инструмент:** `Ajv2020` (`strict: true` и `strict: false`, `allErrors: true`) + `ajv-formats`

---

## 1. Компиляция 7 схем (`strict: true` vs `strict: false`)

| Схема (`BPKG_V1_0_0_PROPOSAL/schemas/`) | `strict: false` | `strict: true` | Выявленная причина / замечание |
| :--- | :---: | :---: | :--- |
| `common.defs.schema.json` | OK | `STRICT_OK` | Определяет неиспользуемый `$defs/semver` (все 6 схем используют `v1SchemaVersion`). Внутри `statusEnvelope.allOf[0..1].if.properties.human_verification` отсутствует `"type": "object"` рядом с `"required": ["status"]`. |
| `package-meta.schema.json` | OK | `STRICT_OK` | `capabilities.items` — закрытый `enum` (расхождение с `COMPATIBILITY_POLICY.md:27`). Нет `if/then` для `search_db_included` ↔ `"search_db"` и для пары `package_variant` ↔ `completeness_tier`. |
| `book-source.schema.json` | OK | **`STRICT_FAIL`** | `strict mode: missing type "object" for keyword "required" at "https://schemas.bpkg.local/v1.0.0/common.defs.schema.json#/allOf/0/if/properties/human_verification" (strictTypes)`. Ошибка приходит из `$ref` на `statusEnvelope`. |
| `page-map.schema.json` | OK | `STRICT_OK` | Нет декларативной проверки `pages.length === page_count` (передано в слой валидатора, задокументировано). |
| `passport-metadata.schema.json` | OK | `STRICT_OK` | `classification.bibliographic_classifications[].source` — закрытый `enum` (расхождение с `COMPATIBILITY_POLICY.md:27`). Нет `if/then` для `cover.origin === "ORIGINAL_COVER"`. |
| `sources.schema.json` | OK | `STRICT_OK` | `contains` проверяет только `role`, `archive_path`, `included_in_archive`, но **не** требует не-`null` `sha256`, `size_bytes`, `page_count` для `primary_original` (расхождение с `CONTRACT_PROPOSAL.md:59`). |
| `readiness-report.schema.json` | OK | **`STRICT_FAIL`** | `strict mode: required property "overall_percent" is not defined at "https://schemas.bpkg.local/v1.0.0/readiness-report.schema.json#/not/anyOf/0" (strictRequired)`. Также: `metrics.<group>` разрешает произвольные ключи; `diagnostics.missing_page_gaps[]` не имеет `patternProperties` для `x_*`. |

**Итого по компиляции:** `7/7` в `strict: false`, **`5/7` в `strict: true`** (2 падения).

---

## 2. Негативные и пограничные пробы (13 ключевых тестов)

| Проба | Ожидание | Факт (`Ajv2020`) | Оценка |
| :--- | :--- | :---: | :--- |
| `metrics.source_integrity.overall_percent = 95` | `REJECT` (`A6`) | **`PASS` (принято!)** | **Дефект (AUD-02):** `not.anyOf` работает только на корне |
| `x_overall_percent = 95` (корень) | `REJECT` или явный запрет политикой | **`PASS` (принято!)** | **Дефект (AUD-02):** `^x_[a-z0-9_]+$` обходит `A6` |
| `production_readiness: "ready"` + `ocr_candidate_pages: 3` | `REJECT` | **`PASS` (принято!)** | **Дефект (AUD-05):** нет `if/then` |
| `diagnostics.missing_page_gaps[0].x_note = "gap"` | `PASS` (по `COMPATIBILITY_POLICY.md:7`) | **`REJECT` (отклонено!)** | **Дефект (AUD-07):** отсутствует `patternProperties` |
| `confirmed` с `reviewer: "   "` (пробелы) | `REJECT` | **`PASS` (принято!)** | **Дефект (AUD-06):** `minLength: 1` без `pattern: "\\S"` |
| `search_db_included: false` + `"search_db"` в `capabilities` | `REJECT` | **`PASS` (принято!)** | **Дефект (AUD-05):** нет `if/then` |
| `package_variant: "production_lite"` + `completeness_tier: "full"` | `REJECT` | **`PASS` (принято!)** | **Дефект (AUD-05):** нет `if/then` |
| `ORIGINAL_COVER` + `has_original_pdf_cover: false` + `asset_path: null` | `REJECT` | **`PASS` (принято!)** | **Дефект (AUD-05):** нет `if/then` |
| `primary_original` с `sha256: null`, `size_bytes: null`, `page_count: null` | `REJECT` | **`PASS` (принято!)** | **Дефект (AUD-05):** неполный `contains` |
| `unknown capability` (`"tables_v2"`) при `schema_version: "1.1.0"` | `PASS` (если словарь «открытый») | **`REJECT` (отклонено!)** | **Дефект (AUD-04):** закрытый `enum` |
| `unknown classification source` (`"ai_assisted"`) при `1.1.0` | `PASS` (если словарь «открытый») | **`REJECT` (отклонено!)** | **Дефект (AUD-04):** закрытый `enum` |
| Инвертированный `bbox: [0.9, 0.8, 0.1, 0.2]` | Проверка валидатором | `PASS` (ожидаемо для JSON Schema) | Покрыто правилом валидатора (`CONTRACT_PROPOSAL.md:74`) |
| Инвертированный диапазон `char_start: 10, char_end: 2` | Проверка валидатором | `PASS` (ожидаемо для JSON Schema) | Покрыто правилом валидатора (`CONTRACT_PROPOSAL.md:74`) |

---

## 3. Проверка всех примеров (`BPKG_V1_0_0_PROPOSAL/examples/`)

### 3.1. Валидные наборы (`30/30` JSON прошли JSON Schema, но 2 из 5 имеют рассинхрон данных!)

| Набор | JSON Schema | Фактически блоков в `book-source.json` | `readiness-report.json` (`structural_extraction` / `human_review.not_reviewed`) | Внутренняя согласованность |
| :--- | :---: | :--- | :--- | :---: |
| `minimal_valid/` | `6/6 PASS` | `1` (`paragraph: 1`) | `total_nodes: 1`, `paragraphs: 1`, `not_reviewed: 1` | **OK** |
| **`full_valid/`** | `6/6 PASS` | **`4`** (`paragraph: 1, formula: 1, table: 1, figure: 1`) | **`total_nodes: 1`**, `paragraphs: 1`, **`formulas: 0, tables: 0, figures: 0`**, **`not_reviewed: 1`** | **FAIL (5 расхождений — AUD-08)** |
| `nullable_fields/` | `6/6 PASS` | `1` (`paragraph: 1`) | `total_nodes: 1`, `paragraphs: 1`, `not_reviewed: 1` | **OK** |
| **`empty_arrays/`** | `6/6 PASS` | **`0`** (`blocks: []`) | **`total_nodes: 1`**, **`paragraphs: 1`**, **`not_reviewed: 1`** | **FAIL (3 расхождения — AUD-08)** |
| `x_extensions/` | `6/6 PASS` | `1` (`paragraph: 1`) | `total_nodes: 1`, `paragraphs: 1`, `not_reviewed: 1` | **OK** |

### 3.2. Негативные примеры (`7/7 REJECTED` + `1` контейнерная фикстура)

| Файл (`examples/invalid_cases/`) | Статус | Точные ключевые слова ошибок `Ajv2020` | Замечание |
| :--- | :---: | :--- | :--- |
| `major_version_2.package-meta.json` | `REJECTED` | `pattern(/schema_version)` | Корректно |
| `unknown_non_x_field.package-meta.json` | `REJECTED` | `additionalProperties(/)` | Корректно |
| `missing_required.book-source.json` | `REJECTED` | `required(/)` × **3** | Отсутствуют `source_pdf_sha256`, `text_truncation_policy`, `quote_hash_policy` (в `VALIDATION_REPORT.md:23` названо только 1 поле) |
| `forbidden_checked_status.book-source.json` | `REJECTED` | `enum(/blocks/0/status/human_verification/status)` | Корректно |
| `confirmed_without_attribution.book-source.json` | `REJECTED` | `type(.../reviewer)`, `type(.../reviewed_at)`, `if(/blocks/0/status)` | Корректно |
| `forbidden_overall_percent.readiness-report.json` | `REJECTED` | `not(/)`, `additionalProperties(/)` | Оба правила срабатывают без маскировки |
| `missing_source_pdf.sources.json` | `REJECTED` | `const(/sources/0/archive_path)`, `const(/sources/0/included_in_archive)`, `contains(/sources)` | Корректно |
| `bad_checksum.package-integrity.json` | Не проверяется 6 схемами v1 | — | Контейнерная фикстура слоя M0.2 (`package-integrity.schema.json` + проверка SHA-256) |

---

## 4. Расхождения между документацией и схемами

1. **`COMPATIBILITY_POLICY.md:7` vs `readiness-report.schema.json:48-54,70-77`:** заявлено, что *в каждой схеме* одновременно действуют `additionalProperties: false` и `patternProperties: { "^x_[a-z0-9_]+$": {} }`. Фактически `diagnostics.missing_page_gaps[]` не допускает `x_*`, а каждая группа внутри `metrics` разрешает любые имена ключей.
2. **`COMPATIBILITY_POLICY.md:27` vs `package-meta.schema.json:50` и `passport-metadata.schema.json:58`:** заявлены «открытые словари (`capabilities`, `source` классификации)», фактически задан закрытый `enum`.
3. **`CONTRACT_PROPOSAL.md:59` vs `sources.schema.json:17-25`:** документ описывает `contains` с полями `source_id`, `file_name`, `sha256`, `size_bytes`, `page_count`, тогда как схема проверяет в `contains` только `role`, `archive_path`, `included_in_archive`, а `sha256`/`size_bytes`/`page_count` допускают `null`.
4. **`VALIDATION_REPORT.md:23` vs `missing_required.book-source.json`:** неполное описание 3 отсутствующих обязательных полей.
5. **`FIELD_MAPPING.md:61`:** не описано отображение `human_verification.status = "rejected"` и `processing_state = "failed" | "not_processed"` в `reliability_status` ABB.
6. **Имя поля печатной страницы:** фактическое имя поля в схемах и коде BRN — **`printed_page_label`** (упоминавшееся в задании `print_page_label` отсутствует).
7. **Неиспользуемое определение:** `common.defs.schema.json#/$defs/semver` (строки 7–10) нигде не вызывается.
