# BRN — STAGE 3: Корректировка JSON Schema и примеров
## BRN Stage 3 JSON Schema Corrections & Verification Matrix

> **Статус:** Исправленные примеры и предлагаемая companion-схема для ревью (**НЕ внесены** в `BPKG_V1_0_0_PROPOSAL/`, `schemas/bookpackage/` или `ABB_SANDBOX/`).  
> **Связь со Stage 2:** `CON-CRIT-01`, `CON-CRIT-04`, `CON-HIGH-01..04`, `CON-MED-01`, `CON-MED-04`, `RISK-BPKG-01..04`, `RISK-COMPAT-02`, `DEC-B-07`.  
> **Важно:** Все проверки ниже выполнены фактически в `node` через `Ajv2020({ strict: true, allErrors: true })` + `ajv-formats` против реальных файлов схем из `BPKG_V1_0_0_PROPOSAL/schemas/`. Идентификатор `book_0123456789abcdef` и поля с `is_illustrative_only: true` являются **явно помеченными учебными фикстурами**, а не данными книги 1987 г.

---

## 1. Разбор ошибок исходных примеров Stage 1 (и кросс-раскола с ABB draft)

Фактические результаты прогона `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §3 и §4 против обеих веток схем:

| Исходный кейс | Схема проверки | Результат | Первопричина |
| :--- | :--- | :---: | :--- |
| **`NEG-01`** Stage 1 §3 (`passport/metadata.json`) | `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json` (`strict: true`) | **`false` (14 ошибок)** | Смешаны поля двух схем и выдуманные ключи: `bibliographic` вместо `bibliography`, `publication_year` вместо `year`, `scheme` вместо `system`, выдуманный `reconstruction_passport`, отсутствуют обязательные `missing_fields_policy`, `source_pdf_sha256`, `reconstruction_disclaimer`, `classification.{publication_types, subject_domains, topics, bibliographic_classifications}`; запрещённые `target_audience`, `reading_level`, `content_features`, `suggested_shelf` |
| **`NEG-01b`** Тот же Stage 1 §3 | `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/passport-metadata.schema.json` (`strict: false`) | **`false` (13 ошибок)** | Даже против ABB draft пример невалиден: лишние `classification`, `publication_year` вместо `year`, отсутствуют обязательные корневые `publication_types`, `subject_domains`, `bibliographic_classifications`, в `reconstruction_passport` не хватает `producer_name`, `producer_version`, `methods_summary` |
| **`NEG-02`** Stage 1 §4 (`package-meta.json`) | `BPKG_V1_0_0_PROPOSAL/schemas/package-meta.schema.json` (`strict: true`) | **`false` (31 ошибка)** | Отсутствуют 9 обязательных полей (`package_kind`, `production_readiness`, `package_revision`, `created_at`, `source_pdf_included`, `source_pdf_sha256`, `search_db_included`, `relations_format`, `quote_hash_policy`); запрещённый `package_id`; невалидный `"dual_page_view"` в `capabilities[]`; пропущены обязательные `"source_pdf"`, `"full_text"`, `"page_map"` |
| **`NEG-02b`** Тот же Stage 1 §4 | `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/package-meta.schema.json` (`strict: false`) | **`false` (37 ошибок)** | ABB draft требует `format_version` (не `schema_version`), `toc` в `capabilities[]`, `search_fts5` (не `search_db`), запрещает `x_*` в `capabilities[]`, допускает только `production_readiness: ["production", "working"]` |
| **`CROSS-01`** *Валидный* BRN `POS-01` (`passport/metadata.json`) | ABB upstream draft `passport-metadata.schema.json` | **`false` (9 ошибок)** | **Доказанный раскол черновиков:** `bibliography` vs `bibliographic`, `system` vs `scheme`, `reconstruction_disclaimer` vs `reconstruction_passport`, `classification.*` на корне vs вложенный |
| **`CROSS-02`** *Валидный* BRN `POS-04` (`package-meta.json`) | ABB upstream draft `package-meta.schema.json` | **`false` (22 ошибки)** | **Доказанный раскол черновиков:** `schema_version` vs `format_version`, `search_db` vs `search_fts5`, `x_*` в `capabilities[]` запрещён в ABB draft, `production_readiness` enum не совпадает |

**Следствие (`S3-D-01`):** Невозможно «просто починить пример» так, чтобы он одновременно проходил **оба** черновика, пока владельцы BRN и ABB не выберут единый канонический вариант схем `BPKG v1.0.0`. Все исправленные примеры ниже нацелены на **`BPKG_V1_0_0_PROPOSAL` (Draft 2020-12, `strict: true`)**.

---

## 2. Таблица точечных исправлений (Было → Причина → Стало → Ожидаемый результат)

| Поле / блок | Исходная проблема (Stage 1) | Причина | Предлагаемое исправление | Ожидаемый результат `Ajv2020 strict` |
| :--- | :--- | :--- | :--- | :---: |
| `passport.bibliographic` | Отклонён в BRN `v1.0.0` | Имя взято из ABB draft | Переименовать в `bibliography` | `PASS` (в BRN `v1.0.0`) |
| `publication_year` | Отклонён **в обеих** схемах | Выдуманное имя в Stage 1 | Использовать `year` (`integer \| null`) | `PASS` |
| `missing_fields_policy`, `source_pdf_sha256`, `reconstruction_disclaimer` | Отсутствуют | Не сверено с `required` | Добавить все три обязательных поля (`preserve_null_never_fabricate`, 64-hex, строка) | `PASS` |
| `classification.{target_audience, reading_level, content_features, suggested_shelf}` | Запрещены `additionalProperties: false` | Выдумано поверх закрытого объекта | Оставить в `classification` строго `publication_types`, `subject_domains`, `topics`, `bibliographic_classifications`; расширенные признаки вынести в `x_brn_research` | `PASS` |
| `bibliographic_classifications[].scheme` | Отклонён в BRN `v1.0.0` | Имя взято из ABB draft | Использовать `system` (и `source` из разрешённого enum или `^x_[a-z0-9_]+$`) | `PASS` |
| `package-meta.package_id` | Запрещено | Выдуманное поле | Удалить (канонический ключ — `book_id`) | `PASS` |
| `package-meta.package_variant` | `"production_full"` не реализован в `bpkgBuilder.ts:225-229` | Опережение кода | Для текущих примеров использовать `"production_lite"` + `"completeness_tier": "minimal"` | `PASS` (и исполнимо в BRN) |
| `package-meta.capabilities[]` | `"dual_page_view"` запрещён; нет обязательных 3 значений | Смешаны UI-идеи и возможности пакета | Обязательно включить `"source_pdf"`, `"full_text"`, `"page_map"`; `"search_db"` строго синхронизировать с `search_db_included`; экспериментальные возможности писать с `x_` (`"x_zoomable_drawings"`) | `PASS` |
| `package-meta.producer.version` | `"1.1.0-alpha"` | Расхождение с кодом (`bpkgBuilder.ts:21`) | Указать фактическую версию `"0.1.0-m1.5"` | `PASS` |
| `x_ClassificationResolver` | CamelCase отклонён | `patternProperties` требует строгий `snake_case` | Использовать единый ключ **`x_brn_research`** (нижний регистр) | `PASS` |
| Содержимое `x_brn_research` | **Не проверяется** схемой `passport-metadata.schema.json` (`{}`) | Пустая под-схема в `patternProperties` | Валидировать отдельной строгой companion-схемой `x-brn-research.schema.json` до упаковки (см. §4) | `PASS` для валидного; `FAIL` для `overall_percent`, `checked` и `agent` + `confirmed` |
| `classification.json` (M0.2) `ui_profile` | Строка вместо массива | Игнорирование замороженной M0.2 схемы | Оставить `ui_profile` **массивом** в M0.2; строку-подсказку вынести в `x_brn_research.recommended_reader_preset` | `PASS` |

---

## 3. Исправленные JSON-примеры (проверены в `Ajv2020 strict: true`)

### 3.1. `POS-01`: Минимальный `passport/metadata.json` (`BPKG v1.0.0 PROPOSED`, без `x_*`)

```json
{
  "schema_version": "1.0.0",
  "book_id": "book_0123456789abcdef",
  "missing_fields_policy": "preserve_null_never_fabricate",
  "bibliography": {
    "title": "Введение в механику (пример фикстуры)",
    "subtitle": null,
    "authors": ["Тестовый автор"],
    "publisher": null,
    "year": null,
    "edition": null,
    "isbn": null,
    "language": "ru",
    "languages": ["ru"]
  },
  "classification": {
    "publication_types": [],
    "subject_domains": [],
    "topics": [],
    "bibliographic_classifications": []
  },
  "cover": {
    "origin": "NO_COVER",
    "has_original_pdf_cover": false,
    "source_pdf_page": null,
    "asset_path": null,
    "bbox": null,
    "width": null,
    "height": null,
    "aspect_ratio": null,
    "affects_book_completeness": false,
    "note": "Оригинальная обложка на page_index=0 не обнаружена."
  },
  "source_pdf_sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "reconstruction_disclaimer": "Автоматическая реконструкция. Авторитетным источником остаётся встроенный source.pdf."
}
```

### 3.2. `POS-02`: `passport/metadata.json` + строго структурированное расширение `x_brn_research` *(иллюстративный пример, `is_illustrative_only: true`)*

```json
{
  "schema_version": "1.0.0",
  "book_id": "book_0123456789abcdef",
  "missing_fields_policy": "preserve_null_never_fabricate",
  "bibliography": {
    "title": "Введение в механику (пример фикстуры)",
    "subtitle": null,
    "authors": ["Тестовый автор"],
    "publisher": null,
    "year": null,
    "edition": null,
    "isbn": null,
    "language": "ru",
    "languages": ["ru"]
  },
  "classification": {
    "publication_types": [],
    "subject_domains": [],
    "topics": [],
    "bibliographic_classifications": []
  },
  "cover": {
    "origin": "NO_COVER",
    "has_original_pdf_cover": false,
    "source_pdf_page": null,
    "asset_path": null,
    "bbox": null,
    "width": null,
    "height": null,
    "aspect_ratio": null,
    "affects_book_completeness": false,
    "note": "Оригинальная обложка на page_index=0 не обнаружена."
  },
  "source_pdf_sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "reconstruction_disclaimer": "Автоматическая реконструкция. Авторитетным источником остаётся встроенный source.pdf.",
  "x_brn_research": {
    "extension_schema_version": "1.0.0-draft",
    "is_illustrative_only": true,
    "identifiers": [],
    "shelf_marks": [
      {
        "id": "sm_1",
        "kind": "author_mark_khavkina",
        "raw_value": "П58",
        "table_hint": "Таблицы Хавкиной (иллюстрация)",
        "source_fact_id": "fact_sm_1"
      }
    ],
    "classifications": [
      {
        "id": "cls_1",
        "system": "BBK",
        "raw_value": "30.11я2",
        "normalized_value": "30.11я2",
        "edition_label": null,
        "edition_year": null,
        "source_fact_id": "fact_cls_1"
      }
    ],
    "facts": [
      {
        "fact_id": "fact_sm_1",
        "field_path": "shelf_marks[0].raw_value",
        "source_id": "src_aaaaaaaaaaaaaaaa",
        "source_kind": "source_pdf_page",
        "page_index": 1,
        "printed_page_label": null,
        "raw_value": "П58",
        "extraction_method": "native_pdf_text"
      },
      {
        "fact_id": "fact_cls_1",
        "field_path": "classifications[0].raw_value",
        "source_id": "src_aaaaaaaaaaaaaaaa",
        "source_kind": "source_pdf_page",
        "page_index": 1,
        "printed_page_label": null,
        "raw_value": "30.11я2",
        "extraction_method": "native_pdf_text"
      }
    ],
    "lookups": [
      {
        "lookup_id": "lkp_1",
        "derived_from_fact_ids": ["fact_cls_1"],
        "catalog_id": "illustrative_offline_stub",
        "edition_version": null,
        "edition_year": null,
        "query": "30.11я2",
        "lookup_mode": "local_dictionary",
        "match_kind": "offline_unavailable",
        "decoded_parts": []
      }
    ],
    "inferences": [
      {
        "inference_id": "inf_1",
        "derived_from_fact_ids": ["fact_cls_1"],
        "derived_from_lookup_ids": ["lkp_1"],
        "target_dimension": "publication_type",
        "proposed_value": "handbook",
        "method": "heuristic",
        "evidence_basis": "single_source_heuristic",
        "review": {
          "status": "not_reviewed",
          "reviewer_kind": null,
          "reviewer_id": null,
          "reviewed_at": null
        }
      }
    ],
    "recommendations": [
      {
        "recommendation_id": "rec_1",
        "derived_from_inference_ids": ["inf_1"],
        "recommended_module_id": "figures_registry",
        "priority": "suggested",
        "advisory_only": true
      }
    ],
    "recommended_reader_preset": "technical_reference"
  }
}
```

### 3.3. `POS-03`: `package-meta.json` (`production_lite + minimal`, без `search.db`)

```json
{
  "schema_version": "1.0.0",
  "book_id": "book_0123456789abcdef",
  "package_kind": "production",
  "package_variant": "production_lite",
  "completeness_tier": "minimal",
  "production_readiness": "working",
  "package_revision": 1,
  "created_at": "2026-12-30T09:00:00Z",
  "source_pdf_included": true,
  "source_pdf_sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "search_db_included": false,
  "relations_format": "m02_array",
  "quote_hash_policy": "sha256_exact_utf8_64hex",
  "capabilities": [
    "source_pdf",
    "full_text",
    "page_map",
    "passport",
    "provenance",
    "readiness_report"
  ],
  "producer": {
    "name": "Book Reconstruction Navigator (BRN)",
    "version": "0.1.0-m1.5",
    "extraction_version": "1.0.0",
    "build_ref": null
  },
  "paths": {
    "source_pdf": "source.pdf",
    "book_source": "content/book-source.json",
    "page_map": "navigation/page-map.json",
    "passport_metadata": "passport/metadata.json",
    "sources": "provenance/sources.json",
    "readiness_report": "reports/readiness-report.json"
  }
}
```

### 3.4. `POS-04`: `package-meta.json` (`production_lite + minimal`, с `search.db` и `x_zoomable_drawings`)

Отличается от `POS-03` только:
- `"search_db_included": true`
- `"capabilities"` дополнен `"search_db"` и `"x_zoomable_drawings"`
- `"paths"` дополнен `"search_db": "search.db"`

### 3.5. `POS-05`: M0.2 `classification.json` (сохраняет `ui_profile` как массив!)

```json
{
  "book_id": "book_0123456789abcdef",
  "categories": [
    {
      "tag": "reference",
      "confidence": 0.45,
      "source": "rule_based",
      "rationale": "Пример M0.2"
    }
  ],
  "ui_profile": [
    "reader_pdf",
    "reader_reflow",
    "toc",
    "search",
    "bookmarks",
    "figures_registry"
  ]
}
```

---

## 4. Тестовая матрица `POS / NEG` (фактические прогоны `Ajv2020 strict: true`)

| Код теста | Описание | Проверяемая схема | Фактический результат |
| :--- | :--- | :--- | :--- |
| **`POS-01`** | Минимальный `passport/metadata.json` v1.0.0 | `passport-metadata.schema.json` (`strict: true`) | `valid=true`, `errors=0` |
| **`POS-02`** | `passport/metadata.json` + `x_brn_research` | `passport-metadata.schema.json` (`strict: true`) | `valid=true`, `errors=0` |
| **`POS-02b`** | Тело `x_brn_research` | Предлагаемая companion-схема `x-brn-research.schema.json` (`strict: true`) | `valid=true`, `errors=0` |
| **`POS-03`** | `package-meta.json` (`production_lite`, `no_search`) | `package-meta.schema.json` (`strict: true`) | `valid=true`, `errors=0` |
| **`POS-04`** | `package-meta.json` (`production_lite`, `search_db` + `x_zoomable_drawings`) | `package-meta.schema.json` (`strict: true`) | `valid=true`, `errors=0` |
| **`POS-05`** | M0.2 `classification.json` с `ui_profile[]` | `schemas/bookpackage/classification.schema.json` | `valid=true`, `errors=0` |
| **`NEG-01`** | Stage 1 §3 `passport` без правок | `passport-metadata.schema.json` (`strict: true`) | `valid=false`, `errors=14` |
| **`NEG-02`** | Stage 1 §4 `package-meta` без правок | `package-meta.schema.json` (`strict: true`) | `valid=false`, `errors=31` |
| **`NEG-03`** | Ключ `x_ClassificationResolver` (CamelCase) | `passport-metadata.schema.json` (`strict: true`) | `valid=false`, `errors=1` (`must NOT have additional properties`) |
| **`NEG-04a`** | `overall_percent: 100` внутри `x_brn_research` | `passport-metadata.schema.json` (`strict: true`) | **`valid=true`, `errors=0` *(доказанная дыра v1.0.0!)*** |
| **`NEG-04b`** | Тот же `overall_percent: 100` | Companion-схема `x-brn-research.schema.json` (`strict: true`) | `valid=false`, `errors=3` *(заблокировано `noForbiddenAggregateScoreKey`)* |
| **`NEG-05a`** | `status: "confirmed"` + `reviewer_kind: "agent"` | `passport-metadata.schema.json` (`strict: true`) | **`valid=true`, `errors=0` *(доказанная дыра v1.0.0!)*** |
| **`NEG-05b`** | Тот же `agent` + `confirmed` | Companion-схема `x-brn-research.schema.json` (`strict: true`) | `valid=false`, `errors=2` (`reviewer_kind must be equal to constant "human"`) |
| **`NEG-06`** | Устаревший `status: "checked"` | Companion-схема `x-brn-research.schema.json` (`strict: true`) | `valid=false`, `errors=1` (`must be equal to one of the allowed values`) |
| **`NEG-07`** | `search_db_included: false` + `"search_db"` в `capabilities[]` | `package-meta.schema.json` (`strict: true`) | `valid=false`, `errors=2` (`allOf if/then`) |
| **`NEG-08`** | `production_lite` + `completeness_tier: "full"` | `package-meta.schema.json` (`strict: true`) | `valid=false`, `errors=2` (`completeness_tier must be "minimal"`) |
| **`NEG-09`** | `"dual_page_view"` в `capabilities[]` | `package-meta.schema.json` (`strict: true`) | `valid=false`, `errors=3` |
| **`NEG-10`** | M0.2 `classification.json` с `ui_profile: "technical_handbook"` | `schemas/bookpackage/classification.schema.json` | `valid=false`, `errors=1` (`must be array`) |
| **`NEG-11`** | Вложенный `x_brn_debug.nested.overall_score: 0.98` | `readiness-report.schema.json` (`strict: true`) | `valid=false`, `errors=14` *(заблокировано `a6SafeValue`)* |

---

## 5. Классификация решений (A / B / C / D)

- **A:** Принять `POS-01..POS-05` и матрицу `NEG-01..NEG-11` как обязательный регрессионный набор при будущей правке документации и валидатора; использовать `x-brn-research.schema.json` как внутренний предэкспортный валидатор BRN.
- **B:** Уточнить перечень обязательных полей companion-схемы `x-brn-research.schema.json` (например, добавлять ли `conflicts[]` и `revision_events[]` в экспортный срез).
- **C:** Выполнить кросс-проверку обновлённых примеров против реального кода импортёра ABB после получения исходников.
- **D:** Выбрать одну каноническую схему `BPKG v1.0.0` (устранив раскол `CROSS-01` и `CROSS-02` между BRN `PROPOSED` и ABB upstream draft).
