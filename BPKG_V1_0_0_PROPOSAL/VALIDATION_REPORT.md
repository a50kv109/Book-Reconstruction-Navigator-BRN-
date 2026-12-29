# Отчёт о проверке проекта контракта `BPKG v1.0.0` (`Ajv2020`)

> **Статус:** `HISTORICAL BASELINE + CORRECTION ROUND 1 (см. BPKG_V1_0_0_PROPOSAL/CORRECTION_ROUND_1/)`  
> **Проверенная версия ABB `main`:** `13839cdfd9c60d4c372745b6bd8218627666fa62` (`2026-12-29T11:11:40+02:00`, `v0.3.5-arch`; `schemas/production-bpkg-v1.0.0-draft/` байт-в-байт совпадает с `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/`).  
> **Рабочий код BRN, ABB и замороженные схемы M0.2 не изменялись.**

## 1. Проверка тестовых примеров (`BPKG_V1_0_0_PROPOSAL/examples/`)

### Валидные наборы (`30/30` JSON-файлов — PASS)
| Набор | Файлов проверено | Ошибок | Статус |
| :--- | :---: | :---: | :---: |
| `minimal_valid/` | 6 | 0 | **PASS** |
| `full_valid/` | 6 | 0 | **PASS** |
| `nullable_fields/` (`media_box: null`, `crop_box: null`, `role_tag: null`, `cover: null`, `diagnostics: null`) | 6 | 0 | **PASS** |
| `empty_arrays/` (`publication_types: []`, `node_ids: []`, `blocks: []`, `toc_navigation: []`, `relations.json: []`) | 6 | 0 | **PASS** |
| `x_extensions/` (`x_brn_*`, `x_abb_*`, `x_ocr_engine`, `x_dpi_hint`, `x_catalog_ref`) | 6 | 0 | **PASS** |

### Негативные кейсы (`7/7` отклонены JSON Schema + `1` кейс контейнерной SHA-256)
| Файл | Ожидаемое нарушение | Результат `Ajv2020` |
| :--- | :--- | :--- |
| `major_version_2.package-meta.json` | `MAJOR` версия `2.0.0` | **REJECTED** (`pattern ^1\.`) |
| `unknown_non_x_field.package-meta.json` | Неизвестное поле без `x_` | **REJECTED** (`additionalProperties`) |
| `missing_required.book-source.json` | Отсутствуют 3 обязательных поля (`source_pdf_sha256`, `text_truncation_policy`, `quote_hash_policy`) | **REJECTED** (`required` × 3) |
| `forbidden_checked_status.book-source.json` | Запрещённый `human_verification.status = "checked"` | **REJECTED** (`enum`) |
| `confirmed_without_attribution.book-source.json` | `"confirmed"` без `reviewer`/`reviewed_at` | **REJECTED** (`if/then`, `type`) |
| `forbidden_overall_percent.readiness-report.json` | Запрещённое сводное поле `overall_percent` (`A6`) | **REJECTED** (`propertyNames`, `additionalProperties`) |
| `missing_source_pdf.sources.json` | `primary_original` без встроенного `source.pdf` | **REJECTED** (`const`, `contains`) |
| `bad_checksum.package-integrity.json` | Подмена контрольной суммы `source.pdf` | Фикстура для контейнерного верификатора SHA-256 |

## 2. Проверка реальных пакетов BRN

### 2.1. `book_15d6c47d88431813.production_lite_minimal.bpkg` (прямой прогон из `examples/fixtures/intro_mechanics_test_book.pdf`, 24 стр., 283 блока, 842 якоря)

| Файл | Raw (текущий BRN → `BPKG v1.0.0`) | После 4-правильного преобразования |
| :--- | :--- | :---: |
| `package-meta.json` | 3 (`format_version`→`schema_version`, убрать `human_verification_enum`) | **PASS (0)** |
| `content/book-source.json` | 8 946 (только `format_version`→`schema_version` и `anchors[].kind`: `page/region/text`→`*_anchor`) | **PASS (0)** |
| `navigation/page-map.json` | 2 (только `format_version`→`schema_version`; `24/24 media_box: null` **приняты**) | **PASS (0)** |
| `passport/metadata.json` | 3 (`format_version`→`schema_version`, добавить `missing_fields_policy`; `publication_types: []` **принят**) | **PASS (0)** |
| `provenance/sources.json` | 3 (`format_version`→`schema_version`, добавить `primary_source_id`) | **PASS (0)** |
| `reports/readiness-report.json` | 2 (только `format_version`→`schema_version`; `ocr_required` и 7 групп **приняты**) | **PASS (0)** |

### 2.2. `book_5a1235f128f9df15.production_lite_minimal.bpkg` (`Посібник_динаміка.pdf`, 248 стр., 3 999 блоков)
- **Бинарный файл отсутствует в данном контейнере** (проверялось по предоставленному владельцем JSON-отчёту `latest-compatibility-report.json`).
- Все расхождения с текущими схемами ABB Draft rev. 2 точно совпадают с математикой `book_15d6c47d88431813`: `21/13/14/12` константных ошибок, `1 243 = 5 × 248 + 3` в `page-map.json`, `285 945` (`≈71.5/блок`) в `book-source.json`.
- После принятия `BPKG v1.0.0` (и 4 минимальных переименований в BRN) пакет такого масштаба с `media_box: null`, `cover.origin: "NO_COVER"` и `search.db v1.2.0` (`3 719` док.) полностью покрывается предложенной схемой без потери данных. **Прямой прогон на бинарнике `book_5a1235f128f9df15` необходимо выполнить на локальной машине владельца после утверждения контракта.**

## 3. Согласовано / требует решения владельца / риски
- **Рекомендуемые изменения в BRN (после утверждения):**
  1. `format_version` → `schema_version` во всех 6 файлах.
  2. `anchors[].kind`: `page|region|text` → `page_anchor|region_anchor|text_anchor`.
  3. Добавить `missing_fields_policy: "preserve_null_never_fabricate"` в `passport/metadata.json` и `primary_source_id` в `provenance/sources.json`.
  4. Убрать дублирующий `human_verification_enum` из `package-meta.json` (задано схемой).
- **Рекомендуемые изменения в ABB (после утверждения):**
  1. Заменить черновые схемы Draft rev. 2 единой схемой `BPKG v1.0.0` (разрешить `media_box: null`, `role_tag: null`, `publication_types: []`, `corrupted_text_layer`, `production_readiness: ready|working|ocr_required|incomplete`).
  2. Вычислять внутренние `effective_text = normalized_text ?? raw_text` и `reliability_status` в адаптере импортёра ABB.
  3. Зафиксировать имя таблицы `search_fts` для опционального `search.db v1.2.0`.
- **Требует решения владельца:**
  1. Политика стабильности `node_id` между ревизиями книги (`p12_b3` vs семантические префиксы `sec_`/`blk_`/`tbl_`).
  2. Целевое поведение при неизвестных **не-`x_`** полях на минорных версиях (рекомендовано: `WARN + игнорировать` в рантайме ABB, `FAIL` в строгом CI).
  3. Подтверждение единого имени `schema_version` (вместо `format_version`).
- **Остающиеся риски:** отсутствие бинарника `book_5a1235f128f9df15` в контейнере для прямого прогона; отсутствие реального `.bpkg`-импортёра и Android-сборки в ABB (`13839cdfd9`); отсутствие OCR-бинарников в контейнере.
