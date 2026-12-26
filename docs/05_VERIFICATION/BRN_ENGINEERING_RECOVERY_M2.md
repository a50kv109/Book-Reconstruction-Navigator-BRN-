# BRN Engineering Recovery M2

**Дата:** 26 декабря 2026 г.  
**Рабочая копия:** `work/brn/Book-Reconstruction-Navigator-BRN--main`  
**Общий статус:** `TESTED` для локальной сборки и headless runtime; Linux Mint Cinnamon и GitHub synchronization — `NOT VERIFIED` / `GITHUB ACCESS BLOCKED`.

## 1. Исходное состояние

- Рабочая копия распакована из ZIP, содержит `package.json`, `bun.lock`, исходники, схемы M0.2 и PDF `examples/fixtures/intro_mechanics_test_book.pdf`.
- В копии отсутствуют `.git`, `package-lock.json`, `.nvmrc` и `engines` в `package.json`. `npm ci` неприменим без `package-lock.json`; канонический lock-файл проекта — `bun.lock`.
- До восстановления окружения текущий Node был `20.19.5`, а локальных `tsc`, `vite`, `pdfkit` и `pdfjs-dist` не было.
- Существующие изменения README и correction report сохранены. Входной ZIP не менялся.

## 2–4. Проблемы, причины и исправления

| Проблема | Причина | Категория | Результат |
| --- | --- | --- | --- |
| Node ниже требования, команды `tsc` и `vite` отсутствуют | Версия Node 20.19.5 была выбрана nvm; зависимости ещё не установлены | B — окружение/зависимости | Установлен Node.js 22.23.2 в user-level nvm; зависимости установлены по lock-файлу |
| `bun install --offline` не мог завершиться | В локальном Bun cache отсутствовали зафиксированные пакеты, в том числе TypeScript и PDF зависимости | B — зависимости | Сеть разрешена для установки точной версии Node и lockfile-зависимостей; `bun install --frozen-lockfile` проходит |
| Две suites не находили `storage/extractions/.../extraction-result.json` | `storage/` исключён из архива и Git, но тесты ожидали производный результат предыдущего запуска обработки | A — дефект подготовки тестов | Добавлен `pretest`, создающий fixture из PDF репозитория; существующие данные не удаляются |
| `npm test` в sandbox завершался с `EPERM` на `/tmp/tsx-1000/*.pipe` | CLI `tsx` поднимает IPC server перед запуском test workers; sandbox запрещает этот IPC | C — ограничение sandbox | Полный стандартный `npm test` успешно выполнен вне sandbox |
| Прямой запуск тестов в sandbox не мог вызвать `python3` | FTS5 suite вызывает Python `sqlite3` через `spawnSync`; запуск дочернего процесса ограничен sandbox | C — ограничение sandbox | SQLite/Python interoperability проверена в полном запуске вне sandbox |
| Пакетный сборщик запускал `npx --yes vite/esbuild` | При отсутствии локального bin `npx` мог скачать незакреплённый инструмент | A — риск воспроизводимости сборки | Сборщик вызывает локальные `node_modules/.bin/vite` и `esbuild` |
| DEB payload не включал optional canvas runtime PDF.js | Сборщик рекурсивно собирал `dependencies`, но пропускал optional platform package | B — runtime dependency packaging | В payload включены `@napi-rs/canvas` и locked Linux x64 glibc binding; packaged E2E проходит без canvas/polyfill warnings |
| Vite предупреждал о `__dirname` при будущем native config loader | Config использовал loader-provided `__dirname` в ESM | A — config compatibility | Используется `import.meta.dirname`; повторная production-сборка проходит без этого предупреждения |

## 5. Изменённые файлы

- `.nvmrc` — закрепляет Node.js `22.23.2` для nvm.
- `package.json` — Node engine, Bun package manager, pretest fixture bootstrap и integration smoke script.
- `bun.lock` — имя корневого пакета исправлено с `react-example` на имя BRN; версии зависимостей не обновлялись.
- `scripts/prepare-test-fixture.mjs` — безопасно подготавливает ignored extraction fixture из включённого PDF.
- `scripts/verification/api-smoke.mjs` — loopback production API integration smoke.
- `.github/workflows/ci.yml` — точные Node/Bun версии, frozen lock install, unit, build и API smoke.
- `.github/workflows/release-linux.yml` — точные Node/Bun версии и frozen lock install для стандартной сборки.
- `.github/workflows/release-linux.yml` — точные Node/Bun версии и frozen lock install для стандартной сборки.
- `scripts/packaging/build-linux-packages.mjs` — только локальные build tools, фактический GitHub URL в DEB metadata, PDF.js canvas runtime в payload.
- `vite.config.ts` — ESM-safe путь проекта.
- `README.md` — setup по `bun.lock`, актуальные команды проверки.
- `docs/05_VERIFICATION/BRN_POST_PUBLICATION_CORRECTIONS.md` — статус и результаты обновлены по последней локальной проверке.
- `docs/05_VERIFICATION/BRN_ENGINEERING_RECOVERY_M2.md` — этот отчёт.

`node_modules/`, `dist/`, `dist-server/`, `dist-packages/` и локальный `storage/` — generated/ignored output, не являются Git-изменениями. Иконки после сборки совпадают по SHA-256 с исходными.

## 6–7. Node.js, npm и зависимости

- Node.js: `v22.23.2`, установлен в `~/.nvm`; системный Node не менялся.
- npm: `10.9.8`.
- Bun: `1.4.5`.
- `bun install --frozen-lockfile`: exit `0`, lock-файл не переписан, зависимости не обновлялись.
- `npm ci` не запускался: в проекте нет `package-lock.json`. Для чистой установки используется `bun install --frozen-lockfile`.
- `desktop/electron/package.json` не объявляет Electron dependencies. Его отдельный optional builder path не использовался для проверенного DEB; он остаётся вне этой верификации.

## 8–10. Проверки кода и сборки

| Команда | Результат |
| --- | --- |
| `npm run lint` | `TESTED`, exit `0`; script выполняет `tsc --noEmit`. Отдельного ESLint script/config в `package.json` нет. |
| `npm test` | `TESTED`, 50 passed, 0 failed. `pretest` создал/проверил fixture из PDF. |
| `npm run build` | `TESTED`, exit `0`; Vite преобразовал 1,685 модулей. |
| `npm run build:server` | `TESTED`, exit `0`; создан `dist-server/server.mjs` (437.5 kB). |
| `npm run integration:smoke` | `TESTED`; production HTTP API, обработка PDF, Reader, FTS5, BookPackage и импорт прошли. |
| `npm run desktop:smoke` | `TESTED`; packaged backend ответил `healthStatus: ok` на `127.0.0.1`, процесс штатно остановлен. |
| `npm run pack:linux` | `TESTED`; собраны DEB и AppDir локальными инструментами. |

Полный `npm test` запускался вне sandbox, так как sandbox запрещает `tsx` IPC и subprocess Python. `node --import tsx --test` в sandbox был диагностическим обходом, но не считался итоговым тестовым запуском.

## 11–12. Runtime и сценарий PDF → BookPackage → Reader

Loopback integration smoke использует включённый 24-страничный PDF и временные данные в `/tmp`; тест удаляет только свой временный каталог.

- Загрузка и проверка PDF: `TESTED`, SHA-256 сохранён и совпал после обработки.
- Обработка и job/checkpoint: `TESTED`, состояние `completed`.
- Reader: `TESTED`, 11 TOC узлов, 283 Reader nodes; provenance `source_block_ids` и `page_index` проверены.
- FTS5/SQLite: `TESTED`, запрос `Ньютона` вернул 29 результатов.
- Original PDF: `TESTED`, HTTP Range вернул `206` и 1,024 байта.
- BookPackage: `TESTED`, размер около 9.5 MB; schema и integrity validation прошли, source PDF сохранён.
- Скачивание и повторный импорт BookPackage: `TESTED`; после импорта Reader продолжил ссылаться на тот же source SHA-256.
- Схемы BookPackage M0.2 не изменялись.

Дополнительно распакованный в временный каталог DEB payload прошёл тот же полный API smoke. Это не была установка пакета в ОС.

## 13. Ограничения sandbox

- Внутри sandbox `tsx` не может создать `/tmp/tsx-1000/*.pipe` (`listen EPERM`).
- Внутри sandbox direct Node test runner не может spawn-ить `python3` (`spawnSync EPERM`).
- Для полного `npm test`, loopback desktop smoke и integration smoke использован запуск вне sandbox. Все эти проверки завершились успешно.
- GUI окно/Cinnamon меню не запускались. Проверки были headless; это не GUI acceptance.

## 14. Git/GitHub status

- `.git` в рабочем каталоге отсутствует; `git status` возвращает `fatal: not a git repository`.
- `git ls-remote` не смог разрешить `github.com` (`Could not resolve host`). Статус: `GITHUB ACCESS BLOCKED`.
- Не создавалась фиктивная Git-история, не выполнялись push, force-push или release.
- Публичную `main` невозможно сравнить с этой ZIP-копией до появления Git clone и сети.

## 15. DEB и команды Linux Mint

- DEB: `dist-packages/brn_0.1.0-m1.4_amd64.deb`, 27,601,490 bytes, SHA-256 `9a03c8956d87100f1443978cf312ba31bbc3ff09d9d7f19a8a0b78d27ebb53db`.
- `dpkg-deb -I` и полный `dpkg-deb -c` прошли; архитектура `amd64`, зависимости `nodejs (>= 22.14.0), ghostscript`.
- AppDir собран. Финальный `.AppImage` не создан: `appimagetool` отсутствует в среде.
- DEB требует системный Node.js 22.14.0+ и Ghostscript; он не включает Node runtime. Установка/запуск на Linux Mint 22.3 остаются `NOT VERIFIED`.

На Linux Mint после переноса исходников:

```bash
nvm install 22.23.2
nvm use 22.23.2
node --version
gs --version
bun install --frozen-lockfile
npm run lint
npm test
npm run build
npm run build:server
npm run integration:smoke
npm run desktop:smoke
npm run pack:linux
dpkg-deb -I dist-packages/brn_0.1.0-m1.4_amd64.deb
```

После отдельного разрешения на системную установку можно проверить `sudo apt install ./dist-packages/brn_0.1.0-m1.4_amd64.deb`, запуск из Cinnamon и удаление. Ни одна системная установка здесь не выполнялась.

## 16. Оставшиеся проблемы

- `NOT VERIFIED`: физическая установка, обновление, удаление и Cinnamon GUI на Linux Mint 22.3.
- `NOT VERIFIED`: Electron-specific optional build; nested manifest не закрепляет Electron/electron-builder и не использовался проверенным standalone Node launcher package build.
- Optional Electron builder и AppImage-tool ветки release workflow всё ещё устанавливают/скачивают внешние инструменты без точной фиксации. Они не запускаются в стандартной сборке и не проверялись в M2.
- `NOT VERIFIED`: готовый AppImage; собран только AppDir.
- `GITHUB ACCESS BLOCKED`: нет Git метаданных и сетевого доступа к публичной ветке.
- SQLite на Node 22 выдаёт штатный `ExperimentalWarning`; FTS5 API smoke успешно проходит.

Статусы `TESTED` выше относятся к локальной headless среде с Node.js 22.23.2. Они не являются подтверждением работы на физическом Linux Mint.
