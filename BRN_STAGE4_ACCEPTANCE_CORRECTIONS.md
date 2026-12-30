# BRN Stage 4 — Acceptance Corrections Report

Дата: 2026-12-30  
Статус: **Внесены точечные исправления по результатам независимой приёмки Stage 4; все локальные и live HTTP проверки BRN выполнены успешно. Внешние проверки ABB / книга 1987 г. / `BPKG_FIXTURES` остаются заблокированными (`BLOCKED / UNVERIFIED`).**

---

## 1. Закрытые замечания независимого код-ревью

В рамках узкого прохода доработки изменены ровно три файла кода/тестов:

| № | Замечание приёмки | Изменённый файл | Что именно сделано |
| --- | --- | --- | --- |
| 1 | Тело запроса не отклонялось, если оно не является JSON-объектом (`null`, массив, строка, число, boolean) | `src/lib/bpkg/buildRequest.ts` | Добавлена явная проверка перед чтением ключей: при `body !== undefined && (body === null || typeof body !== 'object' || Array.isArray(body))` возвращается `{ ok: false, code: 'INVALID_BUILD_OPTION', error: 'Тело запроса должно быть JSON-объектом.' }`. |
| 2 | Неизвестные поля в теле запроса (например, опечатка `includeSearchDbTypo` или лишнее поле `extra`) молча игнорировались | `src/lib/bpkg/buildRequest.ts` | Введён белый список `ALLOWED_BUILD_OPTION_KEYS = new Set(['includeSearchDb', 'allowWorking'])` и тип ошибки `'UNKNOWN_BUILD_OPTION'`. При обходе `Object.keys(bodyObj)`: запрещённые поля паспорта/ревью (`passportOverrides`, `passport_overrides`, `human_review`, `humanVerification`, `reviewer`, `reviewed_at`, `confirmed` при значении `!== undefined`) отклоняются кодом `UNTRUSTED_PASSPORT_OVERRIDE`; любые прочие поля вне белого списка отклоняются кодом `UNKNOWN_BUILD_OPTION` с перечнем разрешённых ключей. |
| 3 | Валидация параметров сборки выполнялась после тяжёлых операций (`ensureM12Dirs`, `getOrBuildReaderArtifacts`, `findSourcePdfPathForBook`, `fs.readFileSync`) | `server.ts` (маршрут `POST /api/bpkg/build/:bookId`, строки 1270–1285) | Вызов `parseBpkgBuildRequestOptions(req.body, req.query)` перенесён в самое начало обработчика сразу после проверки `BOOK_ID_RE.test(bookId)` — строго до `ensureM12Dirs()`, `getOrBuildReaderArtifacts(bookId)`, `findSourcePdfPathForBook(...)` и `fs.readFileSync(sourcePdfPath)`. Некорректные запросы немедленно получают HTTP `400` с `{ error, code }`. |
| 4 | Недостаточное покрытие юнит-тестами невалидных форм тела запроса | `src/lib/bpkg/stage4.test.ts` (подтест 2, строки 179–210) | Добавлены проверки на не-объектные тела (`[]`, `['includeSearchDb']`, `null`, `'invalid'`, `123`, `true` → `INVALID_BUILD_OPTION`), неизвестные ключи (`{ includeSearchDbTypo: false }`, `{ includeSearchDb: false, extra: 1 }` → `UNKNOWN_BUILD_OPTION`), невалидные типы boolean (`{ includeSearchDb: 'no' }`, `{ includeSearchDb: null }`, `{ allowWorking: 1 }`, `{ allowWorking: {} }` → `INVALID_BUILD_OPTION`) и невалидный query-параметр (`{ includeSearchDb: '1' }` → `INVALID_BUILD_OPTION`). |

---

## 2. Зафиксированное поведение `express.json()` (строго по факту)

В `server.ts:577` подключён `app.use(express.json({ limit: '2mb' }))` с настройкой Express по умолчанию (`strict: true`):

- **JSON-массивы (`[]`, `["includeSearchDb"]`)** проходят парсер Express и достигают `parseBpkgBuildRequestOptions`, который возвращает HTTP `400` с `code: "INVALID_BUILD_OPTION"` и сообщением `"Тело запроса должно быть JSON-объектом."`.
- **JSON-примитивы (`null`, `"invalid"`, `123`, `true`)** с заголовком `Content-Type: application/json` отклоняются middleware `express.json()` (и глобальным обработчиком ошибок JSON в `server.ts:1536`) **ещё до попадания в маршрут** с HTTP `400` и телом `{"error":"Некорректный JSON в теле запроса."}` (без поля `code`). При прямом вызове `parseBpkgBuildRequestOptions` (юнит-тесты) эти же значения отклоняются с `code: "INVALID_BUILD_OPTION"`.
- **Отсутствие тела запроса** (без `Content-Type: application/json`) оставляет `req.body === undefined`, парсер применяет значения по умолчанию (`{ includeSearchDb: true, allowWorking: false }`) и корректно учитывает query-параметры (`'true'`/`'false'`).

Изменение `strict: false` на глобальном `express.json()` **не выполнялось**, чтобы сохранить строгий контракт JSON-парсинга для всех остальных маршрутов приложения.

---

## 3. Проверка неизменности запрещённых областей

Проверены временные метки и состав файлов: в ходе данного прохода правки **не вносились** в:

- `BPKG_V1_0_0_PROPOSAL/` (последнее изменение `08:22`)
- `schemas/bookpackage/` (замороженные схемы M0.2, последнее изменение `08:22`)
- `ABB_SANDBOX/`
- `src/lib/bpkg/productionTypes.ts`
- `src/lib/bpkg/productionExporter.ts`
- `src/lib/bpkg/productionValidator.ts`
- `src/components/DualReaderView.tsx`
- ранее созданные документы `BRN_STAGE4_BASELINE.md`, `BRN_STAGE4_CHANGED_FILES.md`, `BRN_STAGE4_DATA_PRESERVATION_AUDIT.md`, `BRN_STAGE4_IMPLEMENTATION_REPORT.md`, `BRN_STAGE4_REMAINING_BLOCKERS.md`, `BRN_STAGE4_TEST_RESULTS.md`.

После live HTTP smoke-тестов временный пакет `storage/packages/book_15d6c47d88431813.bpkg` и `storage/packages/book_15d6c47d88431813.meta.json` удалены; каталог `storage/packages/` возвращён в исходное пустое состояние (`GET /api/bpkg/list` → `{"packages":[]}`).
