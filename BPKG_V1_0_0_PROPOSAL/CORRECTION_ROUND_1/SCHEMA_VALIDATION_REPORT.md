# Отчёт валидации схем (`Ajv2020 strict: true`)

> **Среда:** Node.js `v22.24.0`, `Ajv2020({ strict: true, allErrors: true })` без `allowUnionTypes`, `ajv-formats`.

---

## 1. Компиляция всех 7 схем

| Схема (`BPKG_V1_0_0_PROPOSAL/schemas/`) | Результат `strict: true` | Основные изменения Round 1 |
| :--- | :---: | :--- |
| `common.defs.schema.json` | **`STRICT_PASS`** | Удалён `semver`; добавлены `nonEmptyTrimmedString`, `noForbiddenAggregateScoreKey`, `a6SafeValue` (без union-типов); добавлен `type: "object"` в `statusEnvelope.allOf`; `if/then` в `coverProvenance` |
| `package-meta.schema.json` | **`STRICT_PASS`** | `allOf` для `search_db_included` ↔ `"search_db"` и `package_variant` ↔ `completeness_tier` (с явным `type: "array"`); `capabilities` принимает `x_*`; `nonEmptyTrimmedString` для `producer.name/version` |
| `book-source.schema.json` | **`STRICT_PASS`** | Автоматически исправлен через `common.defs.schema.json#/$defs/statusEnvelope` |
| `page-map.schema.json` | **`STRICT_PASS`** | Без структурных изменений; сохранены `media_box: null`, `crop_box: null`, `corrupted_text_layer`, `printed_page_label`, `toc_navigation` |
| `passport-metadata.schema.json` | **`STRICT_PASS`** | `classification.bibliographic_classifications[].source` принимает `x_*`; `cover` получил `if/then`-инварианты через `coverProvenance` |
| `sources.schema.json` | **`STRICT_PASS`** | `contains` и `allOf` требуют не-`null` `sha256`, `size_bytes`, `page_count` и `source.pdf`/`included_in_archive: true` для каждого `primary_original`; `source_id`/`file_name` объявлены в `contains.properties` |
| `readiness-report.schema.json` | **`STRICT_PASS`** | Удалён `not.anyOf` (ломавший `strictRequired`); добавлен рекурсивный запрет `A6` (`propertyNames` + `a6SafeValue`); строго типизированы все 7 групп `metrics` с поддержкой `x_*`; добавлен `x_*` в `diagnostics.missing_page_gaps[]`; добавлен `allOf` для `production_readiness === "ready"` (включая `errors: { type: "array", maxItems: 0 }`) |

---

## 2. Проверка целевых инвариантов (`35/35 PASS`)

### 2.1. Рекурсивный запрет `A6` (10/10 PASS)
- `overall_percent` в корне → **`REJECTED`**
- `x_overall_percent` в корне → **`REJECTED`**
- `x_brn_overall_score_v2` в корне → **`REJECTED`**
- `metrics.overall_percent` → **`REJECTED`**
- `metrics.source_integrity.overall_percent` → **`REJECTED`**
- `metrics.ocr_status.readiness_percent` → **`REJECTED`**
- `diagnostics.quality_percent` → **`REJECTED`**
- `diagnostics.missing_page_gaps[0].total_score` → **`REJECTED`**
- `x_meta.deep[0].overall_percent` (вложенный массив/объект) → **`REJECTED`**
- `metrics.source_integrity.x_source_note = "ok"` (разрешённое расширение) → **`ACCEPTED`**

### 2.2. Расширения `x_*` и словари (9/9 PASS)
- `diagnostics.missing_page_gaps[0].x_note = "gap"` → **`ACCEPTED`**
- `capabilities: [..., "x_brn_layout_v2"]` → **`ACCEPTED`**
- `capabilities: [..., "tables_v2"]` при `1.1.0` (не-`x_`, строгий CI) → **`REJECTED`**
- `bibliographic_classifications[].source: "x_ai_catalog"` → **`ACCEPTED`**
- `bibliographic_classifications[].source: "ai_assisted"` при `1.1.0` (не-`x_`, строгий CI) → **`REJECTED`**
- `x_Foo`, `x_foo-bar`, `foo_x_bar`, `x_` → **`REJECTED`**

### 2.3. Межполевые `if/then`-инварианты (12/12 PASS)
- `ready` + `ocr_candidate_pages: 3` → **`REJECTED`**
- `ready` + `total_nodes: 0` → **`REJECTED`**
- `ready` + `errors: ["boom"]` → **`REJECTED`**
- `ocr_required` + `ocr_candidate_pages: 3` → **`ACCEPTED`**
- `search_db_included: false` + `"search_db"` в `capabilities` → **`REJECTED`**
- `search_db_included: true` без `"search_db"` в `capabilities` → **`REJECTED`**
- `production_lite` + `completeness_tier: "full"` → **`REJECTED`**
- `production_full` + `completeness_tier: "minimal"` → **`REJECTED`**
- `production_full` + `completeness_tier: "full"` → **`ACCEPTED`**
- `ORIGINAL_COVER` + `has_original_pdf_cover: false` + `asset_path: null` → **`REJECTED`**
- `NO_COVER` + `asset_path: "assets/x.png"` → **`REJECTED`**
- `primary_original` + `sha256/size_bytes/page_count = null` → **`REJECTED`**

### 2.4. `StatusEnvelope` (4/4 PASS)
- `confirmed` + `reviewer: "   "` → **`REJECTED`**
- `confirmed_lost` + `reviewer: "\t\n "` → **`REJECTED`**
- `confirmed` + валидный `reviewer` + `processing_state: "ocr_required"` → **`REJECTED`**
- `confirmed` + `reviewer: "И. Иванов"` + `rfc3339` + `processed` → **`ACCEPTED`**

---

## 3. Реальный пакет `book_15d6c47d88431813` против обновлённых `strict: true` схем

После стандартного 4-правильного in-memory преобразования (без изменения рабочего кода BRN):
- `package-meta.json`: **`PASS (0 errors)`**
- `content/book-source.json`: **`PASS (0 errors)`** (283 блока, 842 якоря)
- `navigation/page-map.json`: **`PASS (0 errors)`** (24 стр., `24/24 media_box: null`)
- `passport/metadata.json`: **`PASS (0 errors)`** (`publication_types: []`, `ORIGINAL_COVER`)
- `provenance/sources.json`: **`PASS (0 errors)`**
- `reports/readiness-report.json`: **`PASS (0 errors)`** (`ocr_required`, 7 типизированных групп)
