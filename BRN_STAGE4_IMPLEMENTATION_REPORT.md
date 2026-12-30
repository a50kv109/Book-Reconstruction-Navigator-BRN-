# BRN — STAGE 4: Отчёт о контролируемой реализации
## BRN Stage 4 Implementation Report

> **Статус:** Завершено в пределах разрешённых локальных исправлений BRN (категории A, B, C без изменения публичного контракта `BPKG v1.0.0`, схем M0.2, `BPKG_V1_0_0_PROPOSAL/` и `ABB_SANDBOX/`).  
> **Остановка на границе контракта:** Все задачи категории **D** (включая `research.json`, смену `format_version → schema_version`, закрытие дыры `{}` у `x_*`, раскол схем с ABB, OCR и `production_full`) **остановлены** и вынесены в `BRN_STAGE4_REMAINING_BLOCKERS.md`.

---

## 1. Что реализовано

### 1.1. Дефект #1 — Проверка `topics` в `productionValidator.ts` *(категория A)*
- **Первопричина:** В `src/lib/bpkg/productionValidator.ts:465` проверялись только `['publication_types', 'subject_domains', 'bibliographic_classifications']`; поле `topics` было забыто, хотя является обязательным и в `productionTypes.ts:381`, и в `productionExporter.ts:616`, и в `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json:43`.
- **Исправление:** `topics` добавлено в обязательный список проверки массивов классификации, а для строковых массивов (`publication_types`, `subject_domains`, `topics`) добавлена проверка типа каждого элемента (`PROD_PASSPORT_CLASS_ITEM_INVALID`).
- **Регрессия:** Проверено в `src/lib/bpkg/stage4.test.ts` (отсутствие `topics`, нестроковый элемент `123`, валидные `topics: ['Кинематика', 'Динамика']`).

### 1.2. Дефект #2 — Поддержка `subtitle` в типе и экспортёре паспорта *(категория B)*
- **Первопричина:** В `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json:29` и в ABB upstream draft (`:31`) поле `subtitle` описано как опциональный `string | null`, но отсутствовало в `PassportMetadataDocument['bibliography']` (`productionTypes.ts:368-377`), в `ProductionPassportOverrides` (`productionExporter.ts:40-49`) и терялось при сборке `passport.bibliography` (`productionExporter.ts:603-612`).
- **Исправление:**
  - Добавлено `subtitle?: string | null` в `PassportMetadataDocument['bibliography']` и `ProductionPassportOverrides`.
  - В `productionExporter.ts` поле записывается **только** при явном указании (`passportOverrides?.subtitle !== undefined`), поэтому дефолтный экспорт остаётся **полностью неизменным** по ключам и значениям, а явно переданные `string` или `null` сохраняются без искажений.
  - В `productionValidator.ts` добавлена проверка типа `bibliography.subtitle` при наличии (`PROD_PASSPORT_SUBTITLE_INVALID`), без требования поля в исторических пакетах.
- **Регрессия:** Проверено в `src/lib/bpkg/stage4.test.ts` (дефолт без ключа, строка `"Справочник (тестовый подзаголовок)"`, явный `null`, невалидный `42`).

### 1.3. Дефект #3 — Явная и безопасная передача опций сборки через `DualReaderView.tsx` и `server.ts` *(категории B, C)*
- **Первопричина:** `DualReaderView.tsx:928-930` отправлял пустой `POST /api/bpkg/build/:bookId` без заголовка `Content-Type` и тела; `server.ts:1291-1296` парсил булевы флаги вручную без строгой проверки типов и защиты от недоверенного клиентского ввода.
- **Принципиальное ограничение (без подделки и дыр безопасности!):** В коде пока **нет** серверного хранилища `research.json`. Поэтому Stage 4 **намеренно НЕ добавляет** передачу произвольных `passportOverrides` / `reviewer` / `confirmed` из браузера (это нарушило бы правило Stage 3 `S3-B-06` и инвариант `A2/D-05`).
- **Исправление:**
  - Создан чистый модуль `src/lib/bpkg/buildRequest.ts` (`buildBpkgBuildRequestBody` и `parseBpkgBuildRequestOptions`), безопасный для браузера и Node.
  - `DualReaderView.tsx` теперь отправляет явный JSON (`Content-Type: application/json`, `{ includeSearchDb: true, allowWorking: false }`).
  - `server.ts` валидирует опции через `parseBpkgBuildRequestOptions` и возвращает `400` (`INVALID_BUILD_OPTION` или `UNTRUSTED_PASSPORT_OVERRIDE`) при неверных типах флагов или попытке пробросить `passportOverrides`, `human_review`, `reviewer`, `confirmed`, `reviewed_at` в тело запроса сборки.
- **Регрессия:** Проверено в `src/lib/bpkg/stage4.test.ts`.

---

## 2. Проверка `Ajv2020 strict` и границ контракта

- Все 4 JSON-блока из `BRN_STAGE3_JSON_SCHEMA_CORRECTIONS.md` (`POS-01`, `POS-02`, `POS-03`, `POS-05`) автоматически прогоняются в `src/lib/bpkg/stage4.test.ts` через `Ajv2020({ strict: true })` против **неизменённых** файлов `BPKG_V1_0_0_PROPOSAL/schemas/` и M0.2 `classification.schema.json`.
- Проверены негативные кейсы: `x_CamelCase`, `dual_page_view`, конфликт `search_db_included: false` + `"search_db"`, вложенный `overall_score` в `readiness-report.json`, строковый `ui_profile` в M0.2 `classification.json`.
- Проверено **локальное внутри BRN** сохранение неизвестного расширения `x_unknown_roundtrip` через ZIP/JSON (`createSafeZipBuffer` → `readSafeZipBuffer`). Это **не** является заявлением о совместимости с ABB.

---

## 3. Честные итоги верификации

- `npm test`: **69 / 69 PASS** (`pass 69`, `fail 0`).
- `npm run lint` (`tsc --noEmit`): **PASS**.
- `compile_applet` (`vite build`): **PASS** (`Build succeeded`).
- `npm run build:server`: **PASS** (`dist-server/server.mjs 533.6kb`, `45ms`).
- Совместимость `BRN → BPKG → ABB → Reader`: **НЕ ПРОВЕРЕНА (`UNVERIFIED / BLOCKED`)** — исходный код ABB и книга 1987 г. отсутствуют в контейнере.
