# BRN — STAGE 3: Разрешение конфликтов модели данных и `ui_profile`
## BRN Stage 3 Data Model & `ui_profile` Resolution

> **Статус:** Проектная спецификация (PROPOSAL — без изменения действующего кода, M0.2 схем и `BPKG v1.0.0`)  
> **Связь со Stage 2:** `BRN_STAGE2_DATA_MODEL_RECOMMENDATIONS.md`, `CON-CRIT-02..05`, `CON-HIGH-05`, `CON-MED-02..03`, `RISK-ARCH-01..05`, `RISK-INFO-01..05`, `RISK-CLASS-01..05`, `DEC-A-02..05`, `DEC-B-01..05`, `DEC-B-09..10`.

---

## 1. Разрешение коллизии `ui_profile` (сравнение трёх вариантов)

**Корень проблемы:**
- В замороженной M0.2 схеме `schemas/bookpackage/classification.schema.json:43-62` (и `src/lib/bpkg/bpkgBuilder.ts:63-76`) поле `ui_profile` — **массив** модулей (`['reader_pdf', 'reader_reflow', 'toc', 'search', 'bookmarks', 'figures_registry', ...]`).
- Во всех 6 документах Stage 1 поле `ui_profile` использовано как **одиночная строка** (`"technical_handbook"`).
- Попытка записать строку в M0.2 `classification.json` **проваливает** валидацию (`NEG-10`: `ui_profile must be array`).
- Кроме того, **класс книги** (*технический справочник*), **возможности данных пакета** (*есть ли `search.db` и `figures`*) и **конфигурация приложения ABB** (*какие вкладки и режимы включить*) — это **три разные сущности**.

### Сравнение вариантов

| Вариант | Описание | Плюсы | Минусы | Вердикт |
| :--- | :--- | :--- | :--- | :---: |
| **1. Один профиль (строка `ui_profile: string`)** | Одна строка на книгу (`"technical_handbook"`) | Простота отображения | **Ломает M0.2** (`NEG-10`); искусственно привязывает книгу к одному типу приложения (теряется «учебник-справочник с задачами и чертежами»); смешивает класс книги с UI | **Отклонить** |
| **2. Только массив (`ui_profile: string[]`)** | Только список модулей без подсказки компоновки | 100% совместимо с M0.2 `classification.schema.json` | Нет необязательной подсказки по стартовой компоновке/режиму чтения для ABB | **Частично (хорошая база, но не хватает необязательной подсказки)** |
| **3. Раздельные сущности: массив модулей + необязательный основной пресет (рекомендация)** | **(а)** M0.2 `classification.json.ui_profile` остаётся **массивом** `string[]`; **(б)** `package-meta.json.capabilities` описывает **только фактические данные пакета**; **(в)** `recommended_reader_preset` (`string \| null`) + `recommended_abb_modules[]` (Уровень 4, `advisory_only: true`) живут в `x_brn_research` / паспорте как **подсказка** | Не ломает M0.2; не привязывает книгу к одному типу приложения; чётко разделяет *что есть в книге*, *что есть в `.bpkg`* и *что рекомендуется ABB*; ABB сам решает, игнорировать ли подсказку | Требует строгого соблюдения разных имён полей (`ui_profile[]` vs `recommended_reader_preset`) | **Принять (`S3-A-04`)** |

### Целевая четырёхконтурная схема без искусственной привязки

| Уровень | Где живёт | Имя поля и тип | Кто владеет решением | Пример (иллюстрация) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Природа книги** | `passport/metadata.json` (`classification` + `x_brn_research`) | `publication_types[]`, `subject_domains[]`, `topics[]` (в `x_brn_research` — взвешенные `WeightedLabel[]` с `primary / secondary / minor`) | Доказательный анализ + человек | `[{ "value": "handbook", "role": "primary" }, { "value": "textbook", "role": "secondary" }]` |
| **2. Содержимое `.bpkg`** | `package-meta.json` | `capabilities: string[]` (только *реально упакованные* данные) | Экспортёр BRN (автоматически) | `["source_pdf", "full_text", "page_map", "passport", "provenance", "readiness_report", "search_db"]` |
| **3. Базовые UI-модули M0.2** | `classification.json` *(замороженный слой M0.2)* | `ui_profile: string[]` | `bpkgBuilder.ts` (детерминированно по наличию блоков) | `["reader_pdf", "reader_reflow", "toc", "search", "bookmarks", "figures_registry", "tables_registry"]` |
| **4. Рекомендация для ABB** *(advisory only!)* | `x_brn_research` / локальный `research.json` | `recommended_reader_preset: string \| null` + `recommendations[]: { recommended_module_id, priority, advisory_only: true }` | BRN предлагает → **ABB сам выбирает**, что включить | `"technical_reference"` + `figures_registry` (`suggested`), `complex_tables_viewer` (`optional`) |

---

## 2. Защита инварианта `A2 / D-05` и 4 уровней информации

### 2.1. Исправление нарушений Stage 1
- **Удалить** концепцию `CONFIRMED_BY_CATALOG` (из `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md` §2.2) — совпадение с каталогом является `Lookup` (`match_kind: "exact"`), а **не** подтверждением человеком.
- **Запретить** `reviewer: "agent_auto_resolver_v1"` при `status: "confirmed"` (из `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §3.1).
- Ввести в целевой модели исследования (и в companion-схеме `x-brn-research.schema.json`) обязательное поле **`reviewer_kind: "human" | "agent" | "rule" | null`**:
  - `status ∈ {"confirmed", "confirmed_lost"}` ⇒ **`reviewer_kind === "human"`**, непустой `reviewer_id`, валидный `reviewed_at` (RFC 3339).
  - Автоматический результат каталога / эвристики / LLM всегда остаётся `status: "not_reviewed"` и пишется в `Lookup` / `Inference` (уровни 2–3), **никогда** в `human_verification`.
- **Append-only журнал `ClaimRevisionEvent`:** ни одно решение (включая оспоренные ошибки OCR или пересмотры оператора) не перезатирает предыдущее значение — `previous_value` сохраняется целиком (устраняет дефект `applied_patch` в Stage 1).

### 2.2. Разделение 3 сущностей библиографических кодов

| Сущность | Тип | Примеры | Роль |
| :--- | :--- | :--- | :--- |
| **`identifiers[]`** | Идентификаторы издания | `ISBN_10`, `ISBN_13`, `ISSN`, `DOI`, `BZ`, `LCCN`, `OCLC` | Точный поиск издания; у книг ≤1987 г. `ISBN` может честно отсутствовать (`[]` / `null`) |
| **`shelf_marks[]`** | Расстановочные / авторские шифры | Авторский знак по таблицам Хавкиной (`П58`), локальный полочный шифр | Расстановка в фонде; **никогда** не передаётся в парсер ББК/УДК |
| **`classifications[]`** | Тематические и типологические классификаторы | `BBK`, `UDK`, `DDC`, `LCC`, `GRNTI`, `OECD`, `OTHER` | Доказательная база предметной области и типа издания; **обязательно** фиксирует `edition_label` / `edition_year` |

### 2.3. Честная замена произвольных `confidence`
- Убрать некалиброванные числа (`0.98`, `0.95`, `0.92`) из обязательных полей Stage 1.
- Использовать перечислимое основание **`evidence_basis`**: `exact_catalog_and_toc` | `single_source_heuristic` | `multi_source_consensus` | `conflicting_sources` | `manual_only`.
- Числовой `heuristic_score` допускается только как необязательное поле с явной документированной формулой.

---

## 3. Единый `ResearchTask` (хранение, FSM, DAG, `Pre-Flight Gate`)

- **Место хранения:** отдельный файл **`research.json`** рядом с `project.json` (запрещено записывать задачи внутрь `src/lib/project/bookProjectStore.ts` — см. `RISK-ARCH-03`).
- **Жизненный цикл (единый `TaskLifecycleState`):**
  `OPEN`, `IN_PROGRESS`, `NEEDS_HUMAN`, `WAITING_EXTERNAL`, `BLOCKED`, `PARTIAL`, `COMPLETED`, `FAILED`, `DEFERRED`, `REOPENED`, `SUPERSEDED`, `CANCELLED`.
- **Защита от циклов (DAG):** поле `depends_on_task_ids[]` с обязательной проверкой ацикличности при создании/редактировании (`TASK_DEPENDENCY_CYCLE`).
- **Честный `Pre-Flight Gate`:**
  - `production_readiness: "working"` / `"incomplete"` — сборка `.bpkg` **разрешена** с открытыми задачами (для испытаний и промежуточных ревизий).
  - `production_readiness: "ready"` — блокируется при открытых `P0`-задачах, `ocr_candidate_pages > 0`, `errors.length > 0` или неразрешённых `blocking` конфликтах в `EvidenceConflict[]`.
- **Маппинг в `StatusEnvelope.human_verification.status`:** только `COMPLETED` с `reviewer_kind === "human"` меняет `human_verification.status`; сбои, агенты и `exact_match` из каталога всегда оставляют `not_reviewed` (полная таблица — в `BRN_STAGE2_DATA_MODEL_RECOMMENDATIONS.md` §4.3).

---

## 4. Синхронизация дашборда качества (`A6`) и расхождения терминов

1. **Единственный источник:** `src/lib/reconstruction/reconstructionReport.ts` (`GET /api/reconstruction/:bookId/report`) + `reports/readiness-report.json`.
2. **Никаких полос `%` готовности:** только сырые пары `X / Y` с явным знаменателем, **раздельно** для:
   - *блоков книги* (`human_review.*` из `readiness-report.json`);
   - *задач исследования* (`research.json`).
3. **Безопасность горячих клавиш:** убрать `Esc → REJECTED` (`Esc` только закрывает диалог/отменяет ввод); для `rejected` — отдельное явное подтверждение с обязательной причиной.
4. **Честная синхронизация с кодом:**
   - В `textCoverageRouter.ts` пустые страницы сегодня классифицируются как **`unknown`** (не `blank`).
   - `detectOriginalCover` (`productionExporter.ts:152-206`) проверяет только растр `≥200×200`, площадь `≥0.12` на `page_index === 0` без подписи «Рис. N».
   - `ocr_engine_executed` всегда **`false`** (`productionExporter.ts:695`) до подключения OCR.

---

## 5. Классификация решений (A / B / C / D)

- **A:** Вариант 3 для `ui_profile` (массив в M0.2 + необязательный `recommended_reader_preset` + `advisory_only` модули); обязательный `reviewer_kind`; append-only `ClaimRevisionEvent`; разделение `identifiers / shelf_marks / classifications`; отдельный `research.json`; отказ от `Esc → REJECTED` и процентов `A6`.
- **B:** Уточнить полный список `TaskLifecycleState` переходов, политику `blank` vs `unknown` в `textCoverageRouter.ts` и правила переключения `Pre-Flight Gate` между `working` и `ready`.
- **C:** Откалибровать триггеры `COVER_PROVENANCE_CHECK`, `DRAWING_FIGURE_CLASSIFY` и частоту конфликтов редакций ББК/УДК на реальной выборке PDF.
- **D:** Выбрать политику хранения `research.json` (только внутри BRN vs включение в будущий `production_full`) и согласовать `passportVerificationStatus` (ABB draft) с `humanVerificationStatus` (BRN `v1.0.0`).
