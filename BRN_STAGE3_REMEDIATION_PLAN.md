# BRN — STAGE 3: План корректировок (Remediation Plan)
## BRN Stage 3 Remediation Design & Verification Preparation

> **Статус:** Проект плана исправлений (`PROPOSAL` — **без изменения исходного кода, JSON Schema, экспортёра, `BPKG v1.0.0`, ABB и документов Stage 1/2**)  
> **Основание:** 6 документов аудита Stage 2 (`BRN_STAGE2_ARCHITECTURE_AUDIT.md`, `BRN_STAGE2_CROSS_DOCUMENT_CONSISTENCY.md`, `BRN_STAGE2_BPKG_COMPATIBILITY_AUDIT.md`, `BRN_STAGE2_DATA_MODEL_RECOMMENDATIONS.md`, `BRN_STAGE2_RISK_REGISTER.md`, `BRN_STAGE2_DECISION_LOG.md`) и прямые проверки фактического кода (`src/lib/bpkg/*`, `server.ts`, `src/components/DualReaderView.tsx`, `BPKG_V1_0_0_PROPOSAL/`, `ABB_SANDBOX/`).  
> **Статус `BPKG v1.0.0`:** По-прежнему **`PROPOSED` / `CORRECTION PASS WITH WARNINGS`**. Ни одно изменение из настоящего плана **не реализуется** до отдельного разрешения владельца проекта.

---

## 1. Комплект документации Stage 3 и трассировка

| Документ Stage 3 | Назначение | Какие дефекты Stage 2 закрывает проект |
| :--- | :--- | :--- |
| **`BRN_STAGE3_REMEDIATION_PLAN.md`** *(этот файл)* | Сводная карта первопричин, очередность фаз исправлений и классификация решений `A / B / C / D` | Все 7 проблем из задания Stage 3; сводит `CON-*`, `RISK-*`, `DEC-*` в единый порядок работ |
| **`BRN_STAGE3_JSON_SCHEMA_CORRECTIONS.md`** | Исправленные JSON-примеры (`Ajv2020 strict: true`), разбор каждой ошибки Stage 1, матрица `POS/NEG` и кросс-сверка BRN vs ABB draft | `CON-CRIT-01`, `CON-HIGH-01..04`, `CON-MED-01`, `CON-MED-04`, `RISK-BPKG-01..04`, `DEC-B-07` |
| **`BRN_STAGE3_EXTENSION_POLICY.md`** | Безопасная политика расширений `x_*` с жёстким разделением 4 независимых свойств (разрешено схемой / типизировано / поддерживается потребителем / сохраняется при передаче) | `RISK-BPKG-01`, `RISK-BPKG-03`, `RISK-COMPAT-01`, `CON-CRIT-02`, `DEC-B-07`, `DEC-D-04` |
| **`BRN_STAGE3_DATA_MODEL_RESOLUTION.md`** | Единая модель `ui_profile`, разделение `identifiers / shelf_marks / classifications`, 4-уровневый инвариант, `A2/D-05` (`reviewer_kind`), `ResearchTask` FSM/DAG и честный `A6`-дашборд | `CON-CRIT-02..05`, `CON-HIGH-05`, `CON-MED-02..03`, `RISK-ARCH-01..05`, `RISK-INFO-01..05`, `RISK-CLASS-01..05` |
| **`BRN_STAGE3_API_DATA_FLOW.md`** | Трассировка сквозного потока `Book Metadata → Production Passport → Exporter → HTTP API → BPKG`, точный список потерь и минимальный план будущих правок | `RISK-TECH-01`, `RISK-TECH-04`, `RISK-TECH-05`, `DEC-B-08` (плюс новые находки Stage 3 по `productionValidator.ts:465` и `DualReaderView.tsx:928`) |
| **`BRN_STAGE3_VERIFICATION_TEST_PLAN.md`** | План испытаний совместимости `BRN → BPKG → ABB → Reader` (включая честную фиксацию отсутствующих артефактов ABB и книги 1987 г.) | `RISK-COMPAT-01..04`, `RISK-TECH-02..03`, `DEC-C-01..06` |

---

## 2. Корневые причины 7 проблем из Stage 2 (фактически подтверждённые)

| # | Проблема Stage 2 | Первопричина (подтверждена кодом/схемами) | Точное место | Документ с решением |
| :---: | :--- | :--- | :--- | :--- |
| **1** | JSON-примеры не проходят `Ajv2020 strict`: **14**, **13** и **31** ошибок (+ **37** против ABB draft `package-meta`) | Авторы Stage 1 смешали поля **двух расходящихся черновиков** (`BPKG_V1_0_0_PROPOSAL` и `ABB_SANDBOX` draft) и добавили выдуманные ключи (`reconstruction_passport`, `dual_page_view`, `package_id`, `target_audience`). Более того, даже **валидный** пакет BRN проваливает ABB draft (**9 ошибок** на `passport` и **22** на `package-meta`!) | `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §3–4; `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json` и `package-meta.schema.json`; `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/*` | `BRN_STAGE3_JSON_SCHEMA_CORRECTIONS.md` |
| **2** | В `passport-metadata.schema.json` расширения `x_*` не валидируются внутри | `patternProperties: { "^x_[a-z0-9_]+$": {} }` задаёт пустую схему `{}` (в отличие от `readiness-report.schema.json`, где стоит рекурсивный `a6SafeValue`). Поэтому `overall_percent: 100`, `status: "checked"` и `reviewer_kind: "agent"` с `status: "confirmed"` проходят с `0 ошибок` | `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json:8, 25, 42, 53`; `common.defs.schema.json:13-36` | `BRN_STAGE3_EXTENSION_POLICY.md` |
| **3** | Нарушения `A2 / D-05` | В Stage 1 указаны `reviewer: "agent_auto_resolver_v1"` при `status: "confirmed"` и несуществующий `CONFIRMED_BY_CATALOG`. В действующем коде и схеме `reviewer` проверяется **только как непустая строка**, без атрибута `reviewer_kind` | `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §3.1; `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md` §2.2; `src/lib/bpkg/productionTypes.ts:176-199`; `common.defs.schema.json:122-134` | `BRN_STAGE3_DATA_MODEL_RESOLUTION.md` |
| **4** | Коллизия `ui_profile`: `string` vs `string[]` | В замороженном M0.2 `classification.json` поле `ui_profile` уже занято **массивом идентификаторов модулей** (`string[]`), а Stage 1 использовал то же имя как **строку-пресет** (`"technical_handbook"`), смешав *класс книги*, *возможности пакета* и *режим приложения* | `schemas/bookpackage/classification.schema.json:43-62`; `src/lib/bpkg/bpkgBuilder.ts:63-76`; все 6 документов Stage 1 | `BRN_STAGE3_DATA_MODEL_RESOLUTION.md` |
| **5** | Не подтверждена передача паспорта через HTTP API (реально **теряется!**) | Разрыв в **четырёх звеньях** сразу: (а) `DualReaderView.tsx:928-930` шлёт пустой `POST` без тела; (б) `server.ts:1297-1308` не передаёт `passportOverrides`; (в) в `ProductionPassportOverrides` (`productionExporter.ts:40-49`) нет `title`/`subtitle`/`authors`/`language`/`languages`; (г) `productionExporter.ts:686-693` хардкодит нули в `human_review`, а `productionValidator.ts:465` **забывает проверять `topics`** | `src/components/DualReaderView.tsx:928-930`; `server.ts:1269-1308`; `src/lib/bpkg/productionExporter.ts:40-49, 600-624, 686-693`; `src/lib/bpkg/productionTypes.ts:368-377`; `src/lib/bpkg/productionValidator.ts:455-489` | `BRN_STAGE3_API_DATA_FLOW.md` |
| **6** | Не доказана совместимость `BRN → BPKG → ABB → Reader` | Исходный код импортёра ABB (`.kt`/Compose/Room) отсутствует в контейнере (`android-runtime/README.md` — заглушка), а два черновика схем несовместимы даже без `x_*` (`9` и `22` ошибки при кросс-проверке) | `android-runtime/README.md`; `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/*`; `BPKG_V1_0_0_PROPOSAL/schemas/*` | `BRN_STAGE3_VERIFICATION_TEST_PLAN.md` |
| **7** | Не выполнен реальный сквозной тест с книгой «Машиностроительное черчение», 1987 г. | Архив `book_5a1235f128f9df15` отсутствует в контейнере (в `examples/fixtures/` только 24-страничный `intro_mechanics_test_book.pdf`), а OCR-движок не встроен (`ocr_engine_executed: false`) | `examples/fixtures/`; `src/lib/bpkg/productionExporter.ts:695` | `BRN_STAGE3_VERIFICATION_TEST_PLAN.md` |

---

## 3. Очередность фаз будущего внедрения (только после разрешения владельца!)

1. **Волна 0 — Решения владельца (Блокер для всего остального):**
   Закрыть развилки категории **D** (канонический словарь `bibliography/system` vs `bibliographic/scheme`, `schema_version` vs `format_version`, `search_db` vs `search_fts5`, `production_readiness`, судьба `ui_profile`, политика `x_*` и `research.json`).
2. **Волна 1 — Устранение потерь и дыр в BRN (без смены контракта BPKG v1.0.0):**
   - Подключить отдельный `research.json` (не в `project.json`!).
   - Пробросить полный `ProductionPassportOverrides` (включая `subtitle`, `title`, `authors`, `language`, `languages`) через `server.ts` и `DualReaderView.tsx`.
   - Заменить хардкод `human_review = 0` в `productionExporter.ts:686-693` на реальную агрегацию событий с `reviewer_kind === 'human'`.
   - Добавить проверку `topics`, полей `bibliography`, `bibliographic_classifications[]` и `missing_fields_policy` в `productionValidator.ts`.
   - Подключить `Ajv2020({ strict: true })` профиль в `schemaAjvValidator.ts` для целевых схем `v1.0.0` (и отдельной внутренней схемы `x_brn_research`).
   - Исправить все 3 дефекта `searchIndexBuilder.ts` (ASCII `'`, кириллический регистр вне ASCII `LOWER()`, кросс-апостроф `'` / `’` / `ʼ`) и расширить `detectPrintedPageLabels` в `readerBuilder.ts:215`.
3. **Волна 2 — Согласование и реальное испытание с ABB (без преждевременного `v1.1.0`):**
   - Сверить единые схемы BRN + ABB до статуса `v1.0.0 APPROVED`.
   - Выполнить полный round-trip тест на живом импортёре ABB (в песочнице) и реальный прогон на 248-страничном PDF `book_5a1235f128f9df15`.
4. **Волна 3 — Эволюция (`BPKG v1.1.0`, `production_full`, OCR, внешние каталоги):**
   Начинается **только** после закрытия Волны 2.

---

## 4. Сводная классификация решений Stage 3 (A / B / C / D)

### A — Технически обоснованы и готовы к утверждению (не требуют новых экспериментов)
- **`S3-A-01`** Замена невалидных JSON-примеров Stage 1 исправленными примерами `POS-01..POS-05` (проверены в `Ajv2020 strict: true`, `0 ошибок`).
- **`S3-A-02`** Разделение 4 независимых свойств расширений `x_*` (см. `BRN_STAGE3_EXTENSION_POLICY.md` §1) и запрет считать `x_*` проверенным только из-за прохождения родительской схемы.
- **`S3-A-03`** Введение обязательного `reviewer_kind: "human" | "agent" | "rule"` (для защиты `A2/D-05`) и append-only `ClaimRevisionEvent` с `previous_value`.
- **`S3-A-04`** Сохранение `ui_profile` как **массива** модулей в замороженном M0.2 `classification.json` и отказ от строкового `ui_profile` (переименование в `recommended_reader_preset` + `recommended_abb_modules[]`).
- **`S3-A-05`** Разделение `identifiers[]` (ISBN/ISSN/DOI/BZ), `shelf_marks[]` (Хавкина `П58`) и `classifications[]` (BBK/UDK/DDC/LCC/GRNTI с `edition_version`).
- **`S3-A-06`** Вынесение исследования книги в отдельный файл `research.json` (не в `project.json`).
- **`S3-A-07`** Устранение хардкода нулей `human_review`, добавление проверки `topics` в `productionValidator.ts:465`, отказ от деструктивной клавиши `Esc → REJECTED` и честный запрет `A6` (только сырые `X / Y`).
- **`S3-A-08`** Сохранение запрета на `v1.1.0` до закрытия и утверждения `BPKG v1.0.0`.
- **`S3-A-09`** Переиспользование `src/lib/reconstruction/reconstructionReport.ts` как единственного источника постраничных статусов вместо дублирующего радара.
- **`S3-A-10`** Исправление ссылки на правило round-trip: `BPKG_V1_0_0_COMPATIBILITY_POLICY.md` **§1 п. 4 и §2** (не несуществующий `§3.2`).

### B — Требуют уточнения (детализация контракта или алгоритма до кодирования)
- **`S3-B-01`** Единая структура компактного снэпшота `x_brn_research` (какие поля входят в экспорт `.bpkg`, а какие остаются только в локальном `research.json`).
- **`S3-B-02`** Точные правила маппинга `subtitle` и `other_identifiers` между `PassportMetadataDocument` (`productionTypes.ts`), `ProductionPassportOverrides` (`productionExporter.ts`) и `BPKG_V1_0_0_PROPOSAL`.
- **`S3-B-03`** Точный состав `ResearchTask` (перечень обязательных типов задач, правила приоритетов `P0/P1/P2`, поведение `Pre-Flight Gate` для `working` vs `ready`).
- **`S3-B-04`** Политика вычисления/отображения `coverage_class: "blank"` vs `"unknown"` в `textCoverageRouter.ts` и синхронизация описания триггера `detectOriginalCover`.
- **`S3-B-05`** Спецификация строгих правил `evidence_basis` (вместо произвольных чисел `confidence: 0.98`).
- **`S3-B-06`** Поведение API при ручном переопределении полей паспорта (`POST /api/research/:bookId/passport` vs передача `overrides` в `POST /api/bpkg/build/:bookId`, защита от подмены `source_pdf_sha256` и `reviewer_kind`).

### C — Требуют экспериментальной проверки (недоказуемы без реальных артефактов)
- **`S3-C-01`** Реальный прогон конвейера на 248-страничном PDF «Машиностроительное черчение», 1987 г. (`book_5a1235f128f9df15`).
- **`S3-C-02`** Сквозной round-trip тест `BRN → .bpkg с x_* → импорт ABB → пересохранение → экспорт → сравнение` на реальном коде ABB.
- **`S3-C-03`** Повторное тестирование `search.db` (`25 / 25`) после внедрения JS/ICU-нормализации кириллицы и апострофов (`'` / `’` / `ʼ`).
- **`S3-C-04`** Проверка `detectPrintedPageLabels` на реальном корпусе книг (немые титулы, римские предисловия, вклейки, тире `— 3 —`, чистые цифры).
- **`S3-C-05`** Измерение частоты расхождения редакций таблиц ББК/УДК (советские ≤1987 г. vs современные) и ложных срабатываний на авторском знаке Хавкиной.
- **`S3-C-06`** Калибровка порогов `COVER_PROVENANCE_CHECK` и `DRAWING_FIGURE_CLASSIFY` на разножанровых PDF.

### D — Требуют отдельного решения владельца проекта (межпроектные и продуктовые развилки)
- **`S3-D-01`** **Каноническая унификация BRN `PROPOSED` ↔ ABB draft для `BPKG v1.0.0`:** выбор единых имён и словарей (`schema_version` vs `format_version`, `bibliography` vs `bibliographic`, `system` vs `scheme`, `search_db` vs `search_fts5`, `production_readiness`, `passportVerificationStatus` vs `humanVerificationStatus`, `x_*` в `capabilities[]` и `paths`).
- **`S3-D-02`** Утверждение итогового `BPKG v1.0.0` (`PROPOSED` → `APPROVED`) и критерии выхода из `CORRECTION PASS WITH WARNINGS`.
- **`S3-D-03`** Нужно ли экспортировать `x_brn_research` (или полный `research.json`) внутрь производственного `.bpkg` или хранить исследование строго внутри BRN (передавая в `.bpkg` только проверенный минимум).
- **`S3-D-04`** Включать ли строгую JSON Schema валидацию для расширенных структур классификации в будущем `BPKG v1.1.0` и какие именно поля станут частью ядра.
- **`S3-D-05`** Архитектура OCR (встроить в BRN или внешний воркер) и приоритет реализации `production_full`.
- **`S3-D-06`** Лицензионная и оффлайн-политика внешних каталогов (РГБ, РНБ, ВИНИТИ, Open Library).
- **`S3-D-07`** Разрешение на переход от Stage 3 (проектирование) к реализации Волны 1 в коде.
