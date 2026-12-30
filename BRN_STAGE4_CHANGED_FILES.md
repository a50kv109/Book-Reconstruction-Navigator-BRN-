# BRN — STAGE 4: Перечень изменённых и созданных файлов
## BRN Stage 4 Changed Files

> **Проверка запретов:** `BPKG_V1_0_0_PROPOSAL/`, `schemas/bookpackage/`, `ABB_SANDBOX/`, документы Stage 1, Stage 2 и Stage 3 **не изменялись**.

---

## 1. Изменённые файлы кода и конфигурации

| Файл | Категория | Что изменено | Причина изменения | Результат проверки |
| :--- | :---: | :--- | :--- | :--- |
| `src/lib/bpkg/productionTypes.ts` | B | Добавлено опциональное поле `subtitle?: string \| null` в `PassportMetadataDocument['bibliography']` | Устранить потерю поля `subtitle` в типе паспорта (уже определено в `BPKG v1.0.0 PROPOSED` и ABB draft) | `tsc --noEmit`: PASS; `npm test`: 69/69 PASS |
| `src/lib/bpkg/productionExporter.ts` | B | Добавлено `subtitle?: string \| null` в `ProductionPassportOverrides`; условное добавление `subtitle` в `passport.bibliography` только при `!== undefined` | Сохранять `subtitle` (`string` и явный `null`) без изменения структуры дефолтных пакетов | `stage4.test.ts`: PASS; дефолтные ключи 1:1 совпадают с baseline |
| `src/lib/bpkg/productionValidator.ts` | A | Добавлено `'topics'` в проверку обязательных массивов `classification`, проверка строковых элементов (`PROD_PASSPORT_CLASS_ITEM_INVALID`) и проверка типа `bibliography.subtitle` (`PROD_PASSPORT_SUBTITLE_INVALID`) | Закрыть пропуск проверки обязательного массива `topics` и защитить тип `subtitle` | `stage4.test.ts`: PASS; регрессионные тесты `stage0/1/3/abbAware`: PASS |
| `src/lib/bpkg/buildRequest.ts` *(новый)* | B | Чистый модуль (браузер + Node) с `buildBpkgBuildRequestBody` и строгим `parseBpkgBuildRequestOptions` | Явная типизация параметров сборки и запрет передачи недоверенных `passportOverrides` / `human_review` / `reviewer` / `confirmed` из клиента (`S3-B-06`) | `stage4.test.ts`: PASS; `tsc --noEmit`: PASS |
| `server.ts` | C | Использование `parseBpkgBuildRequestOptions` в `POST /api/bpkg/build/:bookId` с возвратом `400` на неверные типы/запрещённые ключи | Убрать ручной нестрогий парсинг флагов и защитить инвариант `A2 / D-05` на границе HTTP API | `tsc --noEmit`: PASS; `vite build`: PASS |
| `src/components/DualReaderView.tsx` | C | `handleBuildBpkg` отправляет `Content-Type: application/json` и явное тело через `buildBpkgBuildRequestBody({ includeSearchDb: true, allowWorking: false })` | Убрать пустой `POST` без тела и заголовка без добавления визуального шума | `vite build`: PASS; `tsc --noEmit`: PASS |
| `src/lib/bpkg/stage4.test.ts` *(новый)* | A | 3 комплексных теста: `subtitle`/`topics` + валидатор, `buildRequest` + защита от недоверенных переопределений, `Ajv2020 strict` на примерах Stage 3 + BRN-локальный round-trip `x_*` | Закрыть регрессионную защиту исправлений Stage 4 и проверку примеров Stage 3 | `npm test`: PASS (в составе 69/69) |
| `package.json` | A | В скрипт `test` добавлен `src/lib/bpkg/stage4.test.ts` | Гарантировать автоматический запуск тестов Stage 4 в `npm test` | `npm test`: 69/69 PASS |

---

## 2. Новые документы Stage 4

1. `BRN_STAGE4_BASELINE.md` — снимок исходного состояния, классификация A/B/C/D и план файлов до правок.
2. `BRN_STAGE4_IMPLEMENTATION_REPORT.md` — сводный отчёт реализации.
3. `BRN_STAGE4_CHANGED_FILES.md` — этот файл.
4. `BRN_STAGE4_TEST_RESULTS.md` — фактические результаты всех выполненных проверок и список невыполненных тестов.
5. `BRN_STAGE4_DATA_PRESERVATION_AUDIT.md` — аудит сохранности данных и diff `до / после`.
6. `BRN_STAGE4_REMAINING_BLOCKERS.md` — перечень блокеров категории D и внешних зависимостей.
