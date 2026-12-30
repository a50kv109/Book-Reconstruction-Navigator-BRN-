# BRN — STAGE 4: Исходное состояние (Baseline)
## BRN Stage 4 Pre-Implementation Inventory

> **Статус:** Снимок исходного состояния **ДО** внесения любых правок Stage 4  
> **Ограничения:** `BPKG_V1_0_0_PROPOSAL/`, замороженные схемы `schemas/bookpackage/` (M0.2), `ABB_SANDBOX/`, документы Stage 1/2/3 — **не изменяются**. `git push` и релизы не выполняются.

---

## 1. Инвентаризация документации и кода

- **Stage 1 (6 документов):** присутствуют в корне репозитория (`BRN_BOOK_RESEARCH_WORKFLOW_PROPOSAL.md`, `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md`, `BRN_RESEARCH_TASKS_SPEC.md`, `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md`, `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md`, `BRN_IMPLEMENTATION_ROADMAP.md`).
- **Stage 2 (6 документов):** присутствуют в корне (`BRN_STAGE2_*.md`).
- **Stage 3 (6 документов):** присутствуют в корне (`BRN_STAGE3_*.md`).
- **Версия проекта (`package.json`):** `book-reconstruction-navigator@0.1.0-m1.5`.
- **Действующие схемы BPKG:**
  - Замороженный слой M0.2: `schemas/bookpackage/*.schema.json` (6 схем; `classification.schema.json` задаёт `ui_profile` как массив `string[]`).
  - Предлагаемый контракт: `BPKG_V1_0_0_PROPOSAL/schemas/*.schema.json` (статус **`PROPOSED / CORRECTION PASS WITH WARNINGS`** — не утверждён).
  - Черновик ABB: `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/*.schema.json` (несовместим с BRN `PROPOSED`: 9 и 22 ошибки при кросс-проверке).
- **Отсутствующие внешние артефакты (честно зафиксированы):**
  - `BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES` — **отсутствует** в контейнере (поэтому тест `abbAware.test.ts:188-201` пропускает отсутствующие исторические файлы через `continue`).
  - Исходный код ABB / Android Runtime — **отсутствует** (`android-runtime/README.md` — заглушка).
  - Архив `book_5a1235f128f9df15` («Машиностроительное черчение», 1987 г.) — **отсутствует** (доступна только 24-страничная цифровая фикстура `examples/fixtures/intro_mechanics_test_book.pdf`).

---

## 2. Исходное состояние тестов и сборки

| Проверка | Команда | Фактический результат (Baseline) |
| :--- | :--- | :--- |
| Модульные и интеграционные тесты | `npm test` | **66 / 66 PASS** (`pass 66`, `fail 0`, `cancelled 0`, `skipped 0`, `duration_ms: 19387`) |
| TypeScript check (`lint`) | `npm run lint` (`tsc --noEmit`) | **PASS** (код выхода `0`, ошибок нет) |

*Замечание по тесту `abbAware.test.ts`:* подтест `Backward compatibility: historical Stage 1 .bpkg fixtures remain valid` завершается `ok`, но фактические `.bpkg` файлы отсутствуют в каталоге `BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES`.

---

## 3. Эталонный снимок экспортируемого `passport/metadata.json` (ДО правок)

Получен прямым прогоном `buildBookPackageArchive` на `examples/fixtures/intro_mechanics_test_book.pdf`:
- `book_id`: `book_15d6c47d88431813`
- `source_pdf_sha256`: `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`
- `nodes_count`: `283`, `toc_count`: `11`, `full_text_blocks_count`: `283`
- `readiness-report.metrics.human_review`: `{"not_reviewed":283,"confirmed":0,"reconstructed":0,"uncertain":0,"confirmed_lost":0,"rejected":0}`
- Ключи `package-meta.json`: `format_version, book_id, package_kind, package_variant, completeness_tier, production_readiness, package_revision, created_at, source_pdf_included, source_pdf_sha256, search_db_included, relations_format, quote_hash_policy, human_verification_enum, capabilities, producer`
- Ключи `passport.bibliography`: `title, authors, publisher, year, edition, isbn, language, languages` (**`subtitle` отсутствует**)
- Ключи `passport.classification`: `publication_types, subject_domains, topics, bibliographic_classifications` (`topics` присутствует как `[]`, но **не проверяется** валидатором!)

---

## 4. Разделение всех дефектов Stage 2/3 на категории A / B / C / D

### A. Локальные исправления BRN без изменения BPKG (выполняются в Stage 4)
1. **Проверка `topics` (и элементов `publication_types`, `subject_domains`, `topics`) в `src/lib/bpkg/productionValidator.ts:465`** — `topics` уже является обязательным полем и в `productionTypes.ts:381`, и в `productionExporter.ts:616`, и в `BPKG_V1_0_0_PROPOSAL`.
2. **Проверка типа `bibliography.subtitle` (когда поле присутствует) в `src/lib/bpkg/productionValidator.ts`** — без принудительного требования поля в старых пакетах.
3. **Регрессионные и `Ajv2020 strict: true` тесты** (`src/lib/bpkg/stage4.test.ts`), проверяющие исправленные примеры Stage 3, негативную матрицу, `subtitle`, `topics`, запрос сборки и локальное сохранение неизвестных `x_*` внутри JSON.

### B. Исправления внутренних моделей данных BRN без смены контракта (выполняются в Stage 4)
1. **Добавление опционального `subtitle?: string | null` в `PassportMetadataDocument['bibliography']` (`src/lib/bpkg/productionTypes.ts:368-377`) и `ProductionPassportOverrides` (`src/lib/bpkg/productionExporter.ts:40-49`).** Поле передаётся в JSON **только** когда явно задано (`!== undefined`), поэтому дефолтный экспорт остаётся **байт-в-байт идентичным** baseline.
2. **Вынесение чистого модуля `src/lib/bpkg/buildRequest.ts`** (`buildBpkgBuildRequestBody` и строгий `parseBpkgBuildRequestOptions`, который также **явно отвергает** недоверенные поля `passportOverrides`, `human_review`, `reviewer`, `confirmed` в теле HTTP-запроса сборки).

### C. Изменения HTTP API и экспортного потока без смены публичного контракта (выполняются в Stage 4)
1. **`src/components/DualReaderView.tsx:922-931` (`handleBuildBpkg`)**: отправка явного JSON-тела (`Content-Type: application/json`) через `buildBpkgBuildRequestBody({ includeSearchDb: true, allowWorking: false })` вместо пустого `POST`.
2. **`server.ts:1291-1308` (`POST /api/bpkg/build/:bookId`)**: использование `parseBpkgBuildRequestOptions(req.body, req.query)` с честным `400` при некорректных типах флагов или попытке пробросить недоверенные `passportOverrides` / `reviewer` / `human_review`.

### D. Изменения, потенциально влияющие на BPKG и ABB (ОСТАНОВЛЕНО — требуется решение владельца!)
- Унификация `schema_version` vs `format_version`, `bibliography` vs `bibliographic`, `system` vs `scheme`, `search_db` vs `search_fts5`, `kind: "page"` vs `"page_anchor"`, `production_readiness`.
- Изменение `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json` (закрытие дыры `{}` у `x_*`).
- Включение `missing_fields_policy` и `x_brn_research` в реальный экспорт `.bpkg`.
- Внедрение `research.json` (отдельно от `project.json`), `ClaimRevisionEvent`, `reviewer_kind` и реального подсчёта `human_review` (требует утверждённого контракта хранения и прав доступа оператора).
- Изменение замороженного M0.2 `schemas/bookpackage/classification.schema.json` (`ui_profile`).
- Исправления FTS5 `searchIndexBuilder.ts` и `detectPrintedPageLabels` (отдельный спринт после фиксации тестовых кейсов).
- Подключение OCR и реализация `production_full`.

---

## 5. Перечень файлов, планируемых к изменению/созданию в Stage 4

| Файл | Действие | Категория |
| :--- | :---: | :---: |
| `src/lib/bpkg/productionTypes.ts` | Изменить (`subtitle?: string \| null`) | B |
| `src/lib/bpkg/productionExporter.ts` | Изменить (`subtitle?: string \| null` в overrides и условная передача в `bibliography`) | B |
| `src/lib/bpkg/productionValidator.ts` | Изменить (`topics` + строковая проверка элементов + `bibliography.subtitle`) | A |
| `src/lib/bpkg/buildRequest.ts` | Создать (чистый хелпер и валидатор тела запроса сборки) | B |
| `server.ts` | Изменить (применить `parseBpkgBuildRequestOptions` в `/api/bpkg/build/:bookId`) | C |
| `src/components/DualReaderView.tsx` | Изменить (отправка явного JSON-тела из `handleBuildBpkg`) | C |
| `src/lib/bpkg/stage4.test.ts` | Создать (регрессионные и `Ajv2020 strict` тесты Stage 4) | A |
| `package.json` | Изменить (добавить `src/lib/bpkg/stage4.test.ts` в скрипт `test`) | A |
