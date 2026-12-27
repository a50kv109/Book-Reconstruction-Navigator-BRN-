# ABB HANDOVER DOCUMENT INDEX — Каталог документов, схем и артефактов для переноса в ABB

> **Статус документа:** **`PROPOSED — FOR OWNER REVIEW`**  
> **Дата:** 2026-12-27  
> **Назначение:** точный перечень документов, JSON Schema, скриптов, тестовых `.bpkg` и фикстур из репозитория **BRN** и песочницы **`ABB_SANDBOX`**, которые нужно приложить или учитывать при открытии/работе сессии **Android Book Builder (`ABB`)** в Google AI Studio.  
> **Зафиксированный upstream ABB:** `https://github.com/a50kv109/Android-Book-Builder-ABB`, ветка `main`, commit `4c4f97e7bec30d3b806a464e74c8ee30e93fef07` (`2026-12-27T11:00:40Z`).

### Легенда категорий
- **Статус артефакта:**
  - `APPROVED` — утверждено владельцем проекта.
  - `IMPLEMENTED` — реально присутствует в коде/пакетах/скриптах.
  - `PROPOSED` — согласованный или проектный черновик (ожидает утверждения владельцем).
  - `OPEN` — содержит открытые решения владельца (`OD-*`, `SD-*`, `Q1–Q6`, `PQA-OD-*`, `ISS-*`).
- **Обязательность для новой сессии ABB:**
  - **`MUST ATTACH`** — необходимо приложить/вставить сразу при старте сессии ABB.
  - **`RECOMMENDED`** — рекомендуется приложить для работы над схемами, приёмкой, классификацией или PQA.
  - **`OPTIONAL / HISTORICAL`** — справочный / диагностический материал (не обязателен в базовом промпте; код BRN не должен импортироваться в ABB).

---

## 1. Стартовый комплект передачи и документы согласования (`ABB_SANDBOX/`)

| Точный путь в репозитории BRN | Назначение для ABB | Версия / commit / факт | Статус | Обязательность |
| :--- | :--- | :--- | :---: | :---: |
| `ABB_SANDBOX/ABB_HANDOVER_CONTEXT.md` | Самодостаточная вводная памятка по 14 разделам интеграции, ограничениям и запретам ABB | `Rev. 1` (`2026-12-27`) | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/ABB_HANDOVER_DOCUMENT_INDEX.md` | Данный реестр всех файлов переноса и отсутствующих upstream-документов | `Rev. 1` (`2026-12-27`) | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/BRN_ABB_CONTRACT_RECONCILIATION.md` | Детальное построчное согласование 19 расхождений `BRN Stage 1` ↔ `ABB Draft rev. 2` (`Q1–Q6`, `Q3a`, `RECOMMENDED`/`NEEDS_OWNER_DECISION`) | `2026-12-27` (`82,520` байт) | `PROPOSED` / `OPEN` | **`MUST ATTACH`** |
| `ABB_SANDBOX/BRN_ABB_JOINT_INTEGRATION_PLAN.md` | План синхронизации двух независимых репозиториев, 7 правил `node_id`, матрица `StatusEnvelope`, порядок фаз `D1–D4`, открытые `Q1–Q6` | `2026-12-27` (`83,469` байт) | `PROPOSED` / `OPEN` | **`MUST ATTACH`** |
| `ABB_SANDBOX/SANDBOX_COMPATIBILITY_REPORT.md` | Отчёт фактического прогона 2 пакетов Stage 1 против `ABB Draft rev. 2` (`PASS`/`PARTIAL`/`FAIL` и точные счётчики ошибок `Ajv2020`) | `2026-12-27` (`24,235` байт) | `IMPLEMENTED` *(отчёт факта)* | **`MUST ATTACH`** |
| `ABB_SANDBOX/UPSTREAM_MANIFEST.json` | Фиксация commit SHA (`4c4f97e7...`), tree SHA (`fd20226f...`), флага `upstream_runtime_code_present: false` и границ изоляции | `commit 4c4f97e7...` | `IMPLEMENTED` | **`RECOMMENDED`** |

---

## 2. Проекты контрактных документов в `ABB_SANDBOX/doc_proposals/`

| Точный путь в репозитории BRN | Назначение для ABB | Целевой путь после утверждения | Статус | Обязательность |
| :--- | :--- | :--- | :---: | :---: |
| `ABB_SANDBOX/doc_proposals/abb/BRN_BPKG_CONSUMER_SPEC.md` | Входной потребительский контракт ABB (`MIN`/`FULL`/`EXT`, `raw_text`/`effective_text`, `role_tag`, `D-04`, `media_box`, `search.db`, `DEFERRED`) | ABB: `docs/03_BOOKPACKAGE_CONTRACT/BRN_BPKG_CONSUMER_SPEC.md` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/doc_proposals/abb/BPKG_IMPORT_VALIDATION.md` | 7-шаговый `Fail Closed` конвейер приёмки `.bpkg` и реестр кодов `REJECT_*` / `WARN_*` / `INFO_*` | ABB: `docs/03_BOOKPACKAGE_CONTRACT/BPKG_IMPORT_VALIDATION.md` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/doc_proposals/abb/BPKG_SCHEMA_VERSIONING.md` | SemVer `MAJOR.MINOR.PATCH`, 3-режимная проверка `MINOR`, сквозной `^x_*`, защита M0.2 `relations.json` | ABB: `docs/03_BOOKPACKAGE_CONTRACT/BPKG_SCHEMA_VERSIONING.md` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/doc_proposals/brn/BRN_BPKG_PRODUCTION_CONTRACT.md` | Выходной производственный контракт стороны BRN v1.0 (для сверки зеркальности полей с ABB) | BRN: `docs/02_BOOKPACKAGE/BRN_BPKG_PRODUCTION_CONTRACT.md` | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/doc_proposals/brn/BRN_ABB_COMPATIBILITY_MATRIX.md` | Матрица профилей комплектации, соответствия `capabilities[]` и SemVer *(примечание: числовой отрыв `0.15` актуализирован в PQA `0.2.1-draft` как `UNCALIBRATED`)* | BRN: `docs/02_BOOKPACKAGE/BRN_ABB_COMPATIBILITY_MATRIX.md` | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/doc_proposals/brn/BRN_ABB_INTEGRATION_SPEC.md` | Границы станков № 1 и № 2, разделение осей комплектации и состав Release Handoff Bundle | BRN: `docs/02_BOOKPACKAGE/BRN_ABB_INTEGRATION_SPEC.md` | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/doc_proposals/brn/BRN_ABB_CHANGELOG.md` | Сводный журнал согласованных изменений `[1.0.0-rc.1]` vs `[0.1.0-m1.5]` | BRN: `docs/02_BOOKPACKAGE/BRN_ABB_CHANGELOG.md` | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |

---

## 3. Копия upstream ABB в `ABB_SANDBOX/abb-upstream/` (`4c4f97e7...`)

*(Если сессия ABB уже имеет доступ к собственному репозиторию `Android-Book-Builder-ABB`, эти файлы уже там; при старте в чистом чате без репозитория — прикладывать отсюда.)*

### 3.1. Документация и решения ABB
| Точный путь в репозитории BRN | Назначение для ABB | Версия / commit | Статус | Обязательность |
| :--- | :--- | :--- | :---: | :---: |
| `ABB_SANDBOX/abb-upstream/docs/10_DECISIONS/DECISIONS_LOG.md` | Утверждённые `ABB-D01..05` и унаследованные `A1–A7`, открытые `OD-01..07`, предложения `PROP-01..05` | `commit 4c4f97e7...` | `APPROVED` / `OPEN` / `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/docs/03_BOOKPACKAGE_CONTRACT/17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md` | Базовая спецификация `Production BookPackage v1.0` (роль, `StatusEnvelope`, `MIN`/`FULL`/`EXT`, правила приёмки) | `commit 4c4f97e7...` (`Draft rev. 2`) | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/docs/03_BOOKPACKAGE_CONTRACT/19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md` | Сводные требования ABB к пакету BRN (`OD-03`, `OD-06`, `OD-07`, `SD-01..SD-06`, `REJECT_*`/`WARN_*`) | `commit 4c4f97e7...` | `PROPOSED` / `OPEN` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/docs/03_BOOKPACKAGE_CONTRACT/18_SPECIFICATION_CONSISTENCY_REVIEW.md` | Аудит согласованности спецификации и схем `rev. 2` (вкл. правила SemVer § 8.1) | `commit 4c4f97e7...` | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/docs/03_BOOKPACKAGE_CONTRACT/13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md` | Поэлементная спецификация сырья (14 групп данных, 3 уровня комплектности) | `commit 4c4f97e7...` | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/docs/03_BOOKPACKAGE_CONTRACT/16_PRODUCTION_CONTRACT_VALIDATION.md` | Исторический аудит контракта против раннего коммита BRN `e985fce` (`GAP-01..21`) | `commit 4c4f97e7...` | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |
| `ABB_SANDBOX/abb-upstream/docs/03_BOOKPACKAGE_CONTRACT/03_INPUT_CONTRACT_BPKG.md` | Ранний входной контракт `.bpkg` (до `17_` и схем `rev. 2`) | `commit 4c4f97e7...` | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |
| `ABB_SANDBOX/abb-upstream/README.md`, `CHANGELOG.md`, `docs/10_DECISIONS/README.md` | Обзор upstream ABB на стадии `ARCHITECTURE LAB / DESIGN STAGE` | `commit 4c4f97e7...` | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |

### 3.2. JSON Schema Draft 2020-12 (`Draft rev. 2` — 13 схем + 2 `README.md`)
| Точный путь в репозитории BRN | Целевой файл в `.bpkg` / назначение | Уровень | Статус | Обязательность |
| :--- | :--- | :---: | :---: | :---: |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/common.defs.schema.json` | Общие `$defs` (`ID`, `SHA-256`, `bbox`, `anchors`, `StatusEnvelope`, `entityKind`) | Общий | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/package-meta.schema.json` | `package-meta.json` | `MIN` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/book-source.schema.json` | `content/book-source.json` | `MIN` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/page-map.schema.json` | `navigation/page-map.json` | `MIN` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/passport-metadata.schema.json` | `passport/metadata.json` | `MIN` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/sources.schema.json` | `provenance/sources.json` | `MIN` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/readiness-report.schema.json` | `reports/readiness-report.json` | `MIN` | `PROPOSED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/tables.schema.json` | `structures/tables.json` | `FULL` (`DEFERRED`) | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/formulas.schema.json` | `structures/formulas.json` | `FULL` (`DEFERRED`) | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/assets-catalog.schema.json` | `assets/catalog.json` | `FULL` (`DEFERRED`) | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/source-mapping.schema.json` | `provenance/source-mapping.json` | `FULL` (`DEFERRED`) | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/id-aliases.schema.json` | `navigation/id-aliases.json` (`rev > 1`) | `FULL` (`DEFERRED`) | `PROPOSED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/relations-ext.schema.json` | Будущее расширение `relations` (`DEFERRED` на `EXT`, не подменяет M0.2 `relations.json`!) | `EXT` (`DEFERRED`) | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |
| `ABB_SANDBOX/abb-upstream/schemas/README.md`, `schemas/production-bpkg-v1.0.0-draft/README.md` | Описания каталога схем `Draft rev. 2` | — | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |

---

## 4. Замороженный слой M0.2 и архитектурные документы BRN

### 4.1. Замороженные 6 JSON Schema BRN M0.2 v1.0.0
| Точный путь в репозитории BRN | Назначение для ABB | Версия | Статус | Обязательность |
| :--- | :--- | :---: | :---: | :---: |
| `schemas/bookpackage/manifest.schema.json` | Схема корневого `manifest.json` | `M0.2 v1.0.0` | `APPROVED` *(заморожена)* | **`MUST ATTACH`** |
| `schemas/bookpackage/classification.schema.json` | Схема корневого `classification.json` (`ui_profile[]`, `categories[]`) | `M0.2 v1.0.0` | `APPROVED` *(заморожена)* | **`MUST ATTACH`** |
| `schemas/bookpackage/toc.schema.json` | Схема корневого `toc.json` | `M0.2 v1.0.0` | `APPROVED` *(заморожена)* | **`MUST ATTACH`** |
| `schemas/bookpackage/nodes.schema.json` | Схема корневого `nodes.json` (вкл. legacy `32-hex` `quote_hash`) | `M0.2 v1.0.0` | `APPROVED` *(заморожена)* | **`MUST ATTACH`** |
| `schemas/bookpackage/relations.schema.json` | Схема корневого `relations.json` (строго массив `[]` в v1.0, `D-06`) | `M0.2 v1.0.0` | `APPROVED` *(заморожена)* | **`MUST ATTACH`** |
| `schemas/bookpackage/package-integrity.schema.json` | Схема корневого `package-integrity.json` (`sha256`, без self-hash) | `M0.2 v1.0.0` | `APPROVED` *(заморожена)* | **`MUST ATTACH`** |

### 4.2. Документы решений, PQA и валидации со стороны BRN
| Точный путь в репозитории BRN | Назначение для ABB | Версия / дата | Статус | Обязательность |
| :--- | :--- | :--- | :---: | :---: |
| `docs/00_PROJECT/DECISIONS_LOG.md` | Главный журнал BRN (`BRN-DEC-01..10`, сводка `A1–A9`, предложения `BRN-PROP-01..11`) | `2026-12-26 / 27` | `APPROVED` + `PROPOSED` | **`RECOMMENDED`** |
| `docs/01_ARCHITECTURE/PRODUCTION_QUALITY_ASSESSMENT.md` | Концепция PQA (3 оси, 5 профилей, пропуски 2–4 стр., `continuity_break`, легенда `A2/A3` без новых цветов, `AI Quarantine`, 7 правил `node_id` с `PROVISIONAL / UNCALIBRATED` порогами, `PQA-OD-01..04`) | `0.2.1-draft` (`2026-12-27`) | `PROPOSED` / `OPEN` | **`RECOMMENDED`** |
| `docs/01_ARCHITECTURE/PQA_ARCHITECTURE_RECONCILIATION.md` | Разбор расхождений `R1–R7` между PQA, `A1–A9`, Stage 1 кодом и `ABB_SANDBOX` | `2026-12-27` | `PROPOSED` | **`RECOMMENDED`** |
| `docs/02_BOOKPACKAGE/VALIDATION_RULES.md` | Три уровня валидации BRN и правило `AI Quarantine` на уровне 3 | актуальная редакция | `APPROVED` + `PROPOSED` | **`RECOMMENDED`** |
| `docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md` | Реестр `ISS-01..ISS-12` по замороженным схемам M0.2 | M0.2 | `OPEN` *(до `M0.2.1`)* | **`RECOMMENDED`** |
| `docs/02_BOOKPACKAGE/BOOKPACKAGE_CONTRACT.md`, `BOOKPACKAGE_OVERVIEW.md` | Исторический контракт M0.2 в BRN | M0.2 | `APPROVED` | **`OPTIONAL / HISTORICAL`** |
| `docs/05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md` | Первоисточник утверждённых правил `A1–A9` (§ 15.1) и цветовой легенды `A2/A3` (§ 7.2) | BRN alignment | `APPROVED` | **`OPTIONAL / HISTORICAL`** |
| `docs/04_ANDROID_RUNTIME/*`, `docs/05_APK_BUILDER/*` | Ранние заметки BRN для будущих этапов M3/M4 (до выделения ABB в отдельный репозиторий) | ранние черновики | `PROPOSED` | **`OPTIONAL / HISTORICAL`** |

---

## 5. Скрипты, реальные тестовые пакеты `.bpkg`, фикстуры и эталонный код BRN

| Точный путь в репозитории BRN | Назначение для ABB | Версия / размер | Статус | Обязательность |
| :--- | :--- | :--- | :---: | :---: |
| `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` | Готовый автономный Node.js-прототип входного контролёра ABB (ZIP-чтение, `package-integrity`, тройной SHA-256 `source.pdf`, `Ajv2020`, проверка `search.db` через `node:sqlite`) | `11,026` байт (`285` строк) | `IMPLEMENTED` | **`MUST ATTACH`** |
| `ABB_SANDBOX/package.json` | Манифест зависимостей песочницы (`ajv@^8.17.1`, `ajv-formats@^3.0.1`) | `0.1.0-sandbox` (`391` байт) | `IMPLEMENTED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.bpkg` | Реальный бинарный пакет Stage 1 (с `search.db`, 21 файл в ZIP) для проверки парсера ABB | `9,568,343` байт | `IMPLEMENTED` | **`RECOMMENDED`** |
| `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.no_search.bpkg` | Реальный бинарный пакет Stage 1 (без `search.db`, 20 файлов в ZIP) для теста сценария `OD-03` | `9,248,712` байт | `IMPLEMENTED` | **`RECOMMENDED`** |
| `examples/fixtures/intro_mechanics_test_book.pdf` (+ `.meta.json`) | Исходный 24-страничный эталонный PDF, из которого собраны оба тестовых `.bpkg` (`SHA-256: 15d6c47d8843...`) | `4,644,777` байт + `474` байт | `IMPLEMENTED` | **`OPTIONAL / HISTORICAL`** |
| `src/lib/bpkg/searchIndexBuilder.ts` | Точный SQLite DDL для `search.db` FTS5 `v1.1.0` (`metadata`, `documents`, `search_fts`, `yo_folded`) — **только как справка формата**, без импорта кода | `15,158` байт | `IMPLEMENTED` | **`RECOMMENDED`** *(справка SQL)* |
| `src/lib/bpkg/productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts`, `safeZip.ts`, `stage1.test.ts` | Исходный код Stage 1 BRN (показывает точные причины расхождений с `Draft rev. 2` и текущие 128 МБ RAM-ограничения `safeZip.ts`; **ABB не копирует и не импортирует их**) | Stage 1 | `IMPLEMENTED` | **`OPTIONAL / HISTORICAL`** |

---

## 6. Что ОТСУТСТВУЕТ в данном снимке BRN (`ABB_SANDBOX/abb-upstream/`) — важно знать при переносе в ABB!

На текущем workspace в `ABB_SANDBOX/abb-upstream/` скопированы **только** пути, перечисленные в `ABB_SANDBOX/UPSTREAM_MANIFEST.json → copied_paths`. Следующие документы upstream-репозитория **`Android-Book-Builder-ABB`** упоминаются по перекрёстным ссылкам, но **физически отсутствуют в этом снимке** (их необходимо подтянуть непосредственно из репозитория ABB):

| Ожидаемый путь в upstream-репозитории ABB | О чём документ (по ссылкам из `abb-upstream/README.md` и `CHANGELOG.md`) | Зачем нужен в ABB |
| :--- | :--- | :--- |
| `docs/04_BOOK_CLASSIFICATION/14_BOOK_CLASSIFICATION_AND_PROFILING.md` | Система 3-уровневой классификации (`ABB-D04`: тип издания, тематическая область, ББК/УДК) на эталоне Поповой/Алексеева 1987 | Сверка словарей `publication_types` / `subject_domains` / ББК/УДК с 5 профилями PQA (`R7`) |
| `docs/01_CONCEPT/01_PROJECT_CONCEPT.md` | Концепция проекта ABB и границы | Базовый контекст ABB |
| `docs/02_ARCHITECTURE/02_MACHINE_ARCHITECTURE.md`, `04_INTERNAL_BOOK_MODEL.md`, `07_TECH_STACK_COMPARISON.md` | Внутренняя модель `Book IR`, шаблоны, сравнение Android-стеков (`OD-01`, `PROP-03`, `PROP-04`) | Проектирование `Book IR` и выбор Android-стека после закрытия `OD-01` |
| `docs/05_ANDROID_APPLICATION/05_ANDROID_APP_SPEC.md` | Спецификация Android-приложения и опционального ИИ (`OD-04`) | Архитектура UI/Room после утверждения контракта |
| `docs/06_BUILD_PIPELINE/06_BUILD_PIPELINE_ARCHITECTURE.md` | 9 стадий конвейера сборки APK и `brn-feedback-report.json` | Проектирование CLI-оркестратора (`OD-02`) |
| `docs/07_COMPATIBILITY/09_BRN_TO_ABB_COMPATIBILITY_MATRIX.md` | Первичная матрица совместимости по 20 функциям (на базу `e985fce`) | Сравнение с обновлённой `BRN_ABB_COMPATIBILITY_MATRIX.md` |
| `docs/08_GAPS_AND_PROPOSALS/10_BRN_GAPS_AND_PROPOSALS.md` | Полный реестр `GAP-01..GAP-21` и детализация `OD-01..OD-07` | Трекинг закрытия пробелов BRN |
| `docs/09_ROADMAP/11_IMPLEMENTATION_ROADMAP.md` | Дорожная карта `ABB-0..ABB-5` | Планирование этапов ABB |
| `docs/03_BOOKPACKAGE_CONTRACT/15_ARCHITECTURAL_CONTINUITY_AUDIT.md` | Аудит непрерывности, ссылка на который есть в шапке `16_` | Контекст предыдущих аудитов ABB |
| `research/BRN_AUDIT_e985fce.md`, `src/App.tsx` | Снимок аудита `e985fce` и 116-байтная заглушка стартового шаблона ABB | Подтверждение исходной нулевой кодовой базы ABB |
