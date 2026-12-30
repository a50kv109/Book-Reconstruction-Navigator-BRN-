# BRN — STAGE 2: Аудит междокументной согласованности (6 документов Stage 1 + код + схемы)
## BRN Stage 2 Cross-Document Consistency Audit

> **Статус:** Независимая проверка согласованности (READ-ONLY)  
> **Проверенные источники:** 6 документов Stage 1 (`BRN_BOOK_RESEARCH_WORKFLOW_PROPOSAL.md`, `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md`, `BRN_RESEARCH_TASKS_SPEC.md`, `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md`, `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md`, `BRN_IMPLEMENTATION_ROADMAP.md`), `BPKG_V1_0_0_PROPOSAL/`, `schemas/bookpackage/` (M0.2), `src/lib/bpkg/`, `ABB_SANDBOX/`.  
> **Итог:** Обнаружено **16 существенных противоречий и расхождений** (5 критических, 7 высоких, 4 средних). Исходные документы Stage 1 **не редактировались молча** — все конфликты зафиксированы ниже с точными ссылками и предлагаемым выравниванием.

---

## 1. Реестр критических противоречий (`CON-CRIT-*`)

### `CON-CRIT-01`: Примеры JSON в `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` невалидны в BPKG v1.0.0 STRICT
- **Заявление в Stage 1:** `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §2 утверждает: *«100% валидность в BPKG v1.0.0 STRICT, ноль рисков поломки»*.
- **Фактический результат проверки `Ajv2020({ strict: true })`:**
  - Пример `passport/metadata.json` (§3): **`VALID: false` — 14 ошибок** (используются несуществующие/запрещённые ключи `bibliographic`, `reconstruction_passport`, `target_audience`, `reading_level`, `content_features`, `suggested_shelf`, отсутствуют обязательные `missing_fields_policy`, `bibliography`, `source_pdf_sha256`, `reconstruction_disclaimer`, а также `classification.publication_types`, `subject_domains`, `topics`, `bibliographic_classifications`).
  - Пример `package-meta.json` (§4): **`VALID: false` — 31 ошибка** (отсутствуют 9 обязательных полей, добавлено запрещённое `package_id`, использован запрещённый элемент `"dual_page_view"` в `capabilities[]`, отсутствуют обязательные `"source_pdf"`, `"full_text"`, `"page_map"`).
  - *Коренная причина:* Stage 1 смешал поля из **двух разных схем** (`BPKG_V1_0_0_PROPOSAL` и `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/`) и добавил выдуманные поля. Проверка против схемы ABB upstream draft тоже дала **`VALID: false` (13 ошибок)**.
- **Последствие:** Копирование примеров Stage 1 в код немедленно сломает строгий CI.

### `CON-CRIT-02`: Нарушение инварианта `A2 / D-05` (агент устанавливает `confirmed`)
- **Где:** `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §3.1: `"verification": { "status": "confirmed", "reviewer": "agent_auto_resolver_v1", "confidence": 0.95 }`.
- **Противоречит:** `src/lib/bpkg/productionTypes.ts:8-9, 85`, `BPKG_V1_0_0_PROPOSAL/schemas/common.defs.schema.json`, `BRN_BOOK_RESEARCH_WORKFLOW_PROPOSAL.md` §3 (запрет превращать вывод алгоритма в подтверждённый факт).
- **Последствие:** Потребитель ABB примет результат работы агента за проверку человеком!

### `CON-CRIT-03`: Фабрикация конкретных данных для отсутствующей книги (1987 г.) и неработающего OCR
- **Где:**
  - `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §3.2: `"book_id": "book_5a1235f128f9df15"`, `drawing_density_score: 0.68`, `table_density_score: 0.74`, `formula_density_score: 0.32`, `"verified_at": "2026-12-29T11:45:00Z"`, `"exact_match"`.
  - `BRN_RESEARCH_TASKS_SPEC.md` §5: `"reviewer": "operator_andrii"`, `"reviewed_at": "2026-12-29T11:46:12Z"`, `"status": "CONFIRMED_HUMAN"`.
  - `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md` §1, §3: `248 стр., 1420 блоков, 120 табл, 84 черт`, `"OCR: выполнен Tesseract (ru+en)"`, `[7. OCR Status] 100%`.
- **Противоречит:** фактическому состоянию контейнера (`book_5a1235f128f9df15` отсутствует; OCR в BRN **не реализован** — `productionExporter.ts:695` жёстко пишет `ocr_engine_executed: false`) и результату `CORRECTION_ROUND_1` (где честно отмечено, что 248-страничный архив не проверялся).
- **Последствие:** Читатель документации может принять иллюстративный макет за измеренный результат реального прогона.

### `CON-CRIT-04`: Конфликт типа и смысла `ui_profile` с замороженным M0.2 `classification.json`
- **Где:** Все 6 документов Stage 1 используют `ui_profile` как **одиночную строку** (`"technical_handbook"`).
- **Противоречит:** `schemas/bookpackage/classification.schema.json:43-62` и `src/lib/bpkg/bpkgBuilder.ts:63-76`, где `ui_profile` — **массив** строковых идентификаторов модулей (`['reader_pdf', 'reader_reflow', 'toc', 'figures_registry', ...]`).
- **Последствие:** Два файла в одном `.bpkg` будут иметь несовместимые поля с одинаковым именем `ui_profile`.

### `CON-CRIT-05`: Подмена метрик `A6` процентными полосами в `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md`
- **Где:** `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md` §3 (`[1. Source Integrity] 100%`, `[3. Structure Nodes] 100% (1420 блоков...)`, `[5. Encoding & Fonts] 95%`, `[6. Human Verification] 60% (14 из 22!)`, `[7. OCR Status] 100%`).
- **Противоречит:** собственному заголовку §3 (*«решение A6 — без синтетического процента»*) и реальной семантике `readiness-report.json` (где хранятся точные счётчики, а не проценты!).

---

## 2. Реестр высоких противоречий (`CON-HIGH-*`)

| ID | Расхождение | Какие документы конфликтуют | Что нужно выровнять |
| :--- | :--- | :--- | :--- |
| **`CON-HIGH-01`** | Разные имена `x_*` расширений в `passport/metadata.json` | `WORKFLOW_PROPOSAL` §5.4: `x_bibliographic_classification` + `x_classification_resolver`; `BPKG_INTEGRATION` §2: `x_multidimensional_passport` + `x_classification_resolver`; `BPKG_INTEGRATION` §3 (пример): **только** `x_classification_resolver` | Выбрать **один** канонический набор ключей и версионировать `extension_schema_version` внутри него |
| **`CON-HIGH-02`** | Несовместимая внутренняя схема записи классификатора | `METADATA_CLASSIFICATION_SPEC` §3.1: `decoded_parts[]`, `authority_source.{catalog_name, edition_version, lookup_method}`, `verification`, `facet_type: subject_main\|subject_sub\|form_qualifier`; `BPKG_INTEGRATION` §3: `decoded_facets[]`, `authority_catalog` (плоская строка, **без `edition_version`!**), `type: main\|sub\|form`, без `verification` | Единый контракт `ClassificationRecord` / `LookupRecord`, обязательно сохраняющий `edition_version` |
| **`CON-HIGH-03`** | Разные имена флага конфликта | `WORKFLOW_PROPOSAL` §5.3: `has_conflict: true`; `BPKG_INTEGRATION` §3: `conflict_detected: false`; `METADATA_CLASSIFICATION_SPEC` §4.1: `conflict_detected: true` | Унифицировать (и добавить массив `conflicts[]` с описанием спорящих `fact_id`/`lookup_id`) |
| **`CON-HIGH-04`** | Несовместимость `capabilities[]` в `package-meta.json` | `BPKG_INTEGRATION` §4: `"x_zoomable_drawings"`, `"x_complex_tables_viewer"`, `"x_alphabetical_index"`, **`"dual_page_view"`** (невалиден!); `METADATA_CLASSIFICATION_SPEC` §3.2: `"zoomable_drawings"`, `"complex_tables_viewer"`, `"alphabetical_subject_index"` (без `x_`) | Разделить *возможности содержимого пакета* (`package-meta.capabilities`: `source_pdf`, `full_text`, `page_map`, `search_db`...) и *рекомендации UI-модулей ABB* (не смешивать в одном массиве!) |
| **`CON-HIGH-05`** | Смешение статусов `ResearchTask` и `StatusEnvelope` | `RESEARCH_TASKS_SPEC` §3: `CONFIRMED_HUMAN`, `REJECTED_HUMAN`, `RESOLVED_BY_AGENT`, `AUTO_CLOSED`; §4: `confirmed \| rejected \| modified`; `DASHBOARD_SPEC` §2.2: `CONFIRMED_BY_CATALOG`; `productionTypes.ts`: `not_reviewed \| confirmed \| reconstructed \| uncertain \| confirmed_lost \| rejected` | Разделить enum *жизненного цикла задачи*, enum *решения человека* и enum *результата поиска в каталоге* + явная таблица маппинга |
| **`CON-HIGH-06`** | Обязательность `search.db` и `production_full` | `WORKFLOW_PROPOSAL` §4 Фаза 5: `search.db` перечислен как обязательный выход; `ROADMAP` §4 + `BPKG_INTEGRATION` §4: `production_full` | Противоречит `OD-03` (`search.db` опционален) и `bpkgBuilder.ts:225-229` (`production_full` бросает `Error`) |
| **`CON-HIGH-07`** | `Stage 1` неполно описывает фикс `searchIndexBuilder.ts` | `ROADMAP` §2 (Задача 1.2): упоминает только строку 85 (замену ASCII `'` на пробел) и `LOWER()` | В `CORRECTION_ROUND_1/SEARCH_DB_RETEST_REPORT.md` доказаны **3 проблемы**: ASCII `'`, регистрозависимость кириллицы в SQLite `LIKE` (и стандартный SQLite `LOWER()` **тоже** не работает с кириллицей!), и кросс-апострофное сопоставление `'` / `’` / `ʼ` |

---

## 3. Реестр средних противоречий (`CON-MED-*`)

| ID | Расхождение | Источники | Комментарий |
| :--- | :--- | :--- | :--- |
| **`CON-MED-01`** | Преждевременная формулировка «утверждённые схемы / ЗАВЕРШЕНО» | `BPKG_INTEGRATION` §1 (*«утверждённые в CORRECTION ROUND 1»*) и `ROADMAP` §1 (*«ЭТАП 0 [ЗАВЕРШЕНО]»*) | Статус `BPKG_V1_0_0_PROPOSAL` по-прежнему **`PROPOSED` / `CORRECTION PASS WITH WARNINGS`**, а не утверждённый стандарт. Кроме того, в `ROADMAP` §1 не отмечено, что `book_5a1235f128f9df15` отсутствует в контейнере |
| **`CON-MED-02`** | `coverage_class: "blank"` vs реальный код | `WORKFLOW_PROPOSAL` §4 Фаза 2 перечисляет `'blank'` | `BPKG_V1_0_0_PROPOSAL` допускает `'blank'`, но реальный `src/lib/extraction/textCoverageRouter.ts` возвращает `'unknown'` для пустых страниц |
| **`CON-MED-03`** | Условие триггера `COVER_PROVENANCE_CHECK` | `RESEARCH_TASKS_SPEC` §2 (*«низкая плотность текста или шмуцтитул»*) | `productionExporter.ts:152-206` проверяет наличие растровой картинки ≥200×200 и ≥12% площади на `page_index === 0` |
| **`CON-MED-04`** | Смешение `producer.version` | `BPKG_INTEGRATION` §3-4: `"1.1.0-alpha"` | Фактический `BRN_PRODUCER_VERSION` в `src/lib/bpkg/bpkgBuilder.ts:21` — `'0.1.0-m1.5'` |

---

## 4. Сводка по «сквозным» терминам (какое значение считать каноническим)

| Термин / поле | Варианты в Stage 1 | Факт в коде / `BPKG v1.0.0 PROPOSED` | Рекомендация к выравниванию |
| :--- | :--- | :--- | :--- |
| Поле версии JSON | `passport_version: "1.1.0"`, `schema_version: "1.0.0"` | `format_version` (текущий код) / `schema_version` (`PROPOSED v1.0.0`) | `schema_version` в BPKG; `passport_extension_version` отдельно для `x_*` |
| Библиографический блок | `bibliographic`, `bibliographic_facts` | `bibliography` (`PROPOSED v1.0.0` и код) / `bibliographic` (ABB upstream draft) | Следовать единому имени `bibliography` (или решить с ABB до утверждения v1.0.0) |
| Поле года | `publication_year` | `year` (`PROPOSED v1.0.0`, код, ABB draft) | `year` |
| Схема классификатора | `scheme` | `system` (`PROPOSED v1.0.0` и код) / `scheme` (ABB draft) | Выбрать единое имя (см. `DECISION_LOG`) |
| UI-профиль | `ui_profile` (строка `"technical_handbook"`) | `ui_profile` (**массив** в M0.2 `classification.json`!) | Разделить: `recommended_reader_preset` (строка) vs `ui_modules[]` (массив) |
| Печатный номер страницы | `printed_page_label` | `printed_page_label` (`80` вхождений vs `0` у `print_page_label`) | Согласовано: `printed_page_label` |
