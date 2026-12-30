# BRN — STAGE 4: Фактические результаты тестирования
## BRN Stage 4 Test Results

> **Принцип честности:** статус `PASS` ставится **только** проверкам, которые фактически запускались после последних правок кода. Всё, что не запускалось или заблокировано отсутствующими артефактами, явно помечено `NOT RUN` / `BLOCKED`.

---

## 1. Фактически выполненные проверки (ПОСЛЕ правок Stage 4)

| Проверка | Команда / инструмент | Результат | Фактические детали |
| :--- | :--- | :---: | :--- |
| Модульные и регрессионные тесты (включая `stage4.test.ts`) | `npm test` | **PASS** | `tests 69`, `pass 69`, `fail 0`, `cancelled 0`, `skipped 0`, `duration_ms: 21577.99` (было `66/66` на baseline; добавлены 3 теста Stage 4) |
| TypeScript check | `lint_applet` (`tsc --noEmit`) | **PASS** | `Linting completed successfully`, 0 ошибок |
| Сборка фронтенда | `compile_applet` (`vite build`) | **PASS** | `Build succeeded - the applet is compiled` |
| Сборка сервера (`dist-server/server.mjs`) | `npm run build:server` | **PASS** | `dist-server/server.mjs  533.6kb`, `Done in 45ms` |
| Проверка примеров Stage 3 через `Ajv2020({ strict: true })` | Внутри `src/lib/bpkg/stage4.test.ts` | **PASS** | Все 4 JSON-блока в `BRN_STAGE3_JSON_SCHEMA_CORRECTIONS.md` (`POS-01`, `POS-02`, `POS-03`, `POS-05`) прошли с `0` ошибок; негативные проверки (`x_CamelCase`, `dual_page_view`, конфликт `search_db_included`, вложенный `overall_score`, строковый `ui_profile` в M0.2) отклонены |
| BRN-локальное сохранение неизвестного `x_*` через ZIP/JSON | Внутри `src/lib/bpkg/stage4.test.ts` | **PASS (только BRN)** | `x_unknown_roundtrip` (`int_val: 1`, `null_val: null`, `[true, 'ё', 'ї']`, `{ k: 'v' }`) сохранён без потерь при `createSafeZipBuffer → readSafeZipBuffer` |
| Сверка снимка `passport/metadata.json` (до / после) | Прямой прогон `buildBookPackageArchive` на `intro_mechanics_test_book.pdf` | **PASS** | Ключи дефолтного экспорта **идентичны** baseline; `subtitle` и `topics` при передаче `passportOverrides` сохраняются без искажений |

---

## 2. Проверки, которые НЕ выполнялись / ЗАБЛОКИРОВАНЫ (не заявляются как `PASS`)

| Проверка | Статус | Причина |
| :--- | :---: | :--- |
| Проверка исторических фикстур `BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES/*.bpkg` | **PARTIAL / SKIPPED BY MISSING FILES** | В `abbAware.test.ts:188-201` тест завершается `ok`, но сами `.bpkg` файлы отсутствуют в контейнере и пропускаются через `continue` |
| Живой HTTP smoke-тест (`npm run integration:smoke`) и браузерный UI-прогон | **NOT RUN** | В рамках ограниченной локальной правки проверялись модульные/регрессионные тесты, компиляция и парсер тела запроса |
| Реальный импорт и round-trip тест `x_*` в **ABB** | **BLOCKED / UNVERIFIED** | Исходный код импортёра ABB отсутствует в контейнере |
| Реальный сквозной прогон на «Машиностроительное черчение» (1987 г., `book_5a1235f128f9df15`) | **BLOCKED / UNVERIFIED** | Архив отсутствует в контейнере |
| Повторный прогон `25` кейсов `search.db` (FTS5 кириллица/апострофы) | **NOT RUN** | Правки `searchIndexBuilder.ts` отложены как отдельная задача за пределами Stage 4 |
| Тестирование качества OCR | **BLOCKED** | OCR-движок в BRN не встроен (`ocr_engine_executed: false`) |
| Сверка на совместимость с ABB upstream draft schema | **FAIL (зафиксировано на Stage 3)** | Даже валидные BRN `BPKG v1.0.0 PROPOSED` файлы дают `9` (`passport`) и `22` (`package-meta`) ошибки против ABB draft — требуется решение владельца |
