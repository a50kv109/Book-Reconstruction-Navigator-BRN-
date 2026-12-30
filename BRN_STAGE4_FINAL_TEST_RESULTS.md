# BRN Stage 4 — Final Test Results (Post Acceptance Corrections)

Дата: 2026-12-30  
Окружение: Node.js `v22.24.0`, Express, Vite, `http://127.0.0.1:3000` (после перезапуска dev-сервера с обновлёнными `server.ts` и `src/lib/bpkg/buildRequest.ts`).

---

## 1. Автоматические проверки (выполнены после финальных правок)

| Проверка | Команда / инструмент | Фактический результат | Статус |
| --- | --- | --- | --- |
| Полный прогон тестов | `npm test` | `# tests 69`, `# suites 0`, `# pass 69`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0`, `duration_ms 22022.373332` (код выхода `0`) | **PASS** |
| Целевой прогон Stage 4 | `npx tsx --test src/lib/bpkg/stage4.test.ts` | `# tests 3`, `# suites 0`, `# pass 3`, `# fail 0`, `duration_ms 6231.916954` (в подтест 2 добавлены проверки не-объектных тел, неизвестных ключей, невалидных типов boolean и query-параметров) | **PASS** |
| Проверка типов TypeScript | `lint_applet` (`tsc --noEmit`) | Без ошибок и предупреждений (`Linting completed successfully`) | **PASS** |
| Клиентская сборка | `compile_applet` (Vite build) | `Build succeeded - the applet is compiled` | **PASS** |
| Серверная сборка | `npm run build:server` | `dist-server/server.mjs  534.5kb`, `Done in 46ms` (код выхода `0`) | **PASS** |
| Перезапуск сервера | `restart_dev_server` | `Dev server restarted successfully` | **PASS** |

*Примечание:* общее число тестов осталось `69`, так как новые проверки в `src/lib/bpkg/stage4.test.ts` добавлены внутрь существующего второго подтеста `Stage 4: buildRequest helper & strict parser preserve valid flags and reject untrusted passport overrides`.

---

## 2. Live HTTP Smoke-тесты (`POST /api/bpkg/build/:bookId`)

Базовый URL: `http://127.0.0.1:3000`.

Предварительное состояние сервера:
- `GET /api/health` → HTTP `200`, `{"status":"ok","service":"book-to-app-factory-workspace","version":"0.1.0-m1.5","runtime":"Node.js v22.24.0 / Express","schemaCount":6,"docCount":89,"storageReady":true}`
- `GET /api/extraction/results` → HTTP `200`, найдена извлечённая тестовая книга `book_15d6c47d88431813` (`intro_mechanics_test_book.pdf`, 24 стр., 349 текстовых блоков, 7 изображений)
- `GET /api/bpkg/list` → HTTP `200`, `{"packages":[]}`

### 2.1. Ошибочные и граничные запросы (ранняя валидация до `getOrBuildReaderArtifacts` / `404`)

| Кейс | URL | Тело запроса | HTTP | `code` | Фактическое сообщение ответа |
| --- | --- | --- | --- | --- | --- |
| Невалидный `book_id` | `/api/bpkg/build/bad_id` | `{"includeSearchDb":true,"allowWorking":false}` | `400` | — | `Некорректный идентификатор book_id.` |
| Пустой массив | `/api/bpkg/build/book_0000000000000000` | `[]` | `400` | `INVALID_BUILD_OPTION` | `Тело запроса должно быть JSON-объектом.` |
| Массив со строкой | `/api/bpkg/build/book_0000000000000000` | `["includeSearchDb"]` | `400` | `INVALID_BUILD_OPTION` | `Тело запроса должно быть JSON-объектом.` |
| `null` (перехват `express.json` strict) | `/api/bpkg/build/book_0000000000000000` | `null` | `400` | — | `Некорректный JSON в теле запроса.` |
| Строка (перехват `express.json` strict) | `/api/bpkg/build/book_0000000000000000` | `"invalid"` | `400` | — | `Некорректный JSON в теле запроса.` |
| Число (перехват `express.json` strict) | `/api/bpkg/build/book_0000000000000000` | `123` | `400` | — | `Некорректный JSON в теле запроса.` |
| Boolean (перехват `express.json` strict) | `/api/bpkg/build/book_0000000000000000` | `true` | `400` | — | `Некорректный JSON в теле запроса.` |
| Неизвестное поле (опечатка) | `/api/bpkg/build/book_0000000000000000` | `{"includeSearchDbTypo":false}` | `400` | `UNKNOWN_BUILD_OPTION` | `Неизвестное поле тела запроса "includeSearchDbTypo". Разрешены только: includeSearchDb, allowWorking.` |
| Лишнее поле | `/api/bpkg/build/book_0000000000000000` | `{"includeSearchDb":false,"extra":1}` | `400` | `UNKNOWN_BUILD_OPTION` | `Неизвестное поле тела запроса "extra". Разрешены только: includeSearchDb, allowWorking.` |
| Неверный тип `includeSearchDb` (строка) | `/api/bpkg/build/book_0000000000000000` | `{"includeSearchDb":"no"}` | `400` | `INVALID_BUILD_OPTION` | `Поле includeSearchDb должно быть boolean.` |
| Неверный тип `includeSearchDb` (`null`) | `/api/bpkg/build/book_0000000000000000` | `{"includeSearchDb":null}` | `400` | `INVALID_BUILD_OPTION` | `Поле includeSearchDb должно быть boolean.` |
| Неверный тип `allowWorking` (число) | `/api/bpkg/build/book_0000000000000000` | `{"allowWorking":1}` | `400` | `INVALID_BUILD_OPTION` | `Поле allowWorking должно быть boolean.` |
| Запрещённое поле `passportOverrides` | `/api/bpkg/build/book_0000000000000000` | `{"passportOverrides":{"subtitle":"x"}}` | `400` | `UNTRUSTED_PASSPORT_OVERRIDE` | `Поле "passportOverrides" нельзя передавать напрямую в /api/bpkg/build: данные паспорта и ручной проверки должны читаться из серверного хранилища.` |
| Запрещённое поле `confirmed` | `/api/bpkg/build/book_0000000000000000` | `{"confirmed":true}` | `400` | `UNTRUSTED_PASSPORT_OVERRIDE` | `Поле "confirmed" нельзя передавать напрямую в /api/bpkg/build: данные паспорта и ручной проверки должны читаться из серверного хранилища.` |
| Запрещённое поле `human_review` | `/api/bpkg/build/book_0000000000000000` | `{"human_review":{"status":"ok"}}` | `400` | `UNTRUSTED_PASSPORT_OVERRIDE` | `Поле "human_review" нельзя передавать напрямую в /api/bpkg/build: данные паспорта и ручной проверки должны читаться из серверного хранилища.` |
| Неверный query-параметр | `/api/bpkg/build/book_0000000000000000?includeSearchDb=1` | *(нет тела)* | `400` | `INVALID_BUILD_OPTION` | `Параметр запроса includeSearchDb должен быть "true" или "false".` |
| Валидное тело, несуществующая книга | `/api/bpkg/build/book_0000000000000000` | `{"includeSearchDb":true,"allowWorking":false}` | `404` | — | `Не найден результат извлечения для сборки .bpkg.` |
| Пустое тело, несуществующая книга | `/api/bpkg/build/book_0000000000000000` | *(нет тела)* | `404` | — | `Не найден результат извлечения для сборки .bpkg.` |

**Вывод:** все невалидные запросы к несуществующему `book_0000000000000000` вернули `400` (а не `404`), что фактически подтверждает выполнение валидации **до** вызова `ensureM12Dirs` и `getOrBuildReaderArtifacts`. Валидное и пустое тело корректно прошли раннюю проверку и получили `404`.

### 2.2. Валидные запросы сборки (реальная книга `book_15d6c47d88431813`)

| Кейс | Тело запроса | HTTP | `size_bytes` | `entry_count` | `has_search_db` | `search_docs_indexed` | `integrity_verified` | `schema_valid` | `strict_schema_passed` | `production_valid` | `error_count` / `warning_count` / `production_issue_count` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Сборка с `search.db` | `{"includeSearchDb":true,"allowWorking":false}` | `201` | `9577327` | `21` | `true` | `237` | `true` | `true` | `true` | `true` | `0 / 0 / 0` |
| Сборка без `search.db` | `{"includeSearchDb":false,"allowWorking":false}` | `201` | `9253598` | `20` | `false` | `0` | `true` | `true` | `true` | `true` | `0 / 0 / 0` |

После прогона `GET /api/bpkg/list` показал собранный пакет (`package_sha256: c307ab0f32246f38f11ad05054d459800a24b61ef56d08de4b915971368bfe02`), после чего временные файлы из `storage/packages/` были удалены и список вернулся к `{"packages":[]}`.

---

## 3. Невыполненные / заблокированные проверки (`BLOCKED / UNVERIFIED`)

Следующие проверки **не выполнялись** и **не помечаются как `PASS`**, так как соответствующие внешние артефакты отсутствуют в текущем окружении:

1. **Интеграционный импорт в Android Book Builder (ABB) и Reader** — исходный код проекта ABB отсутствует в данном контейнере.
2. **Сквозной тест на книге «Машиностроительное черчение», 1987 г. (`book_5a1235f128f9df15`)** — файл PDF/экстракции данной книги отсутствует в контейнере (доступна только тестовая фикстура `intro_mechanics_test_book.pdf`).
3. **Валидация против `BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES`** — каталог `BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES` отсутствует в файловой системе.

---

## 4. Итоговый статус приёмки

- **Узкие замечания код-ревью по `POST /api/bpkg/build/:bookId` и `buildRequest.ts`:** закрыты и подтверждены юнит-тестами, сборками и реальными HTTP-запросами.
- **Статус в пределах BRN (локальный):** `PASS` (69/69 тестов, `tsc --noEmit`, `vite build`, `build:server`, 18 негативных + 2 позитивных live HTTP проверки).
- **Межпроектный сквозной статус BRN → BPKG → ABB → Reader:** `BLOCKED / UNVERIFIED` до выполнения тестов в окружении с ABB, книгой 1987 г. и `BPKG_FIXTURES`.
