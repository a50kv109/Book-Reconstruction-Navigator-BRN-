# Отчёт о результатах эксперимента по упаковке BRN для Linux Desktop

**Дата:** 2026-12-26  
**Среда проверки:** Debian GNU/Linux 12 (`bookworm`, `x86_64`), Node.js `v22.24.0`, Ghostscript `9.55.0`, `dpkg-deb 1.21.23`, Chromium (`playwright-cli`)  
**Лицензия BRN:** Apache License 2.0 (`LICENSE`, `package.json`, `THIRD_PARTY_NOTICES.md`)

---

## 1. Матрица честных статусов (что реализовано, собрано и проверено)

| Компонент / сценарий | Статус | Фактический результат и доказательство |
| --- | --- | --- |
| Аудит архитектуры, путей и лицензий | `VERIFIED` | Проанализированы `server.ts`, `package.json`, `vite.config.ts`, `node:sqlite`, `gs`, `pdfjs-dist`; задокументировано в `LINUX_PACKAGING_TECHNOLOGY_COMPARISON.md` и `THIRD_PARTY_NOTICES.md` |
| Разделение Program Files и User Data (XDG) | `VERIFIED` | Реализован `src/lib/runtime/desktopPaths.ts` (`6/6` unit-тестов); в `server.ts` убраны жёсткие пути `./storage` |
| Защита loopback `127.0.0.1:0` + токен сессии | `VERIFIED` | Неавторизованный `/api/health` возвращает `401`, чужой `Origin` возвращает `403`, вход по `/?brn_token=...` ставит `HttpOnly; SameSite=Strict` cookie |
| Сборка desktop-сервера (`dist-server/server.mjs`) и `dist/` | `BUILT` / `VERIFIED` | `vite build` + `esbuild` собрали production SPA и `server.mjs` (`437.5 KB`), динамический импорт `vite` исключил dev-зависимости из runtime (оставлено 85 runtime-пакетов) |
| Иконки (`svg` + `64/128/256/512 png`), `.desktop`, MIME `.bpkg` | `IMPLEMENTED` / `BUILT` | Сгенерированы `scripts/packaging/generate-icons.mjs` + `desktop/xdg/*` |
| Standalone Desktop Launcher (`desktop/launcher/brn-desktop.mjs`) | `VERIFIED` | Проверен через `npm run desktop:smoke` и сквозной E2E-прогон с headless Chromium |
| Запуск с `Program Files` только для чтения (`chmod -R a-w`) | `VERIFIED` | Холодный старт из `AppDir` без прав записи в каталог установки; все записи ушли строго в `$XDG_DATA_HOME/brn` |
| Загрузка PDF, extraction, открытие `Book Workspace` | `VERIFIED` | Загружен `intro_mechanics_test_book.pdf`, сохранена тема `sepia` и страница `6` в `project.json`, открыт `Book Workspace` в Chromium (`Errors: 0, Warnings: 0`) |
| Завершение (`SIGTERM`) и перезапуск без потери данных | `VERIFIED` | Оба запуска завершились чисто (`exitCode: 0`); после перезапуска на новом эфемерном порту книга и настройки полностью сохранились |
| Системный пакет DEB (`dist-packages/brn_0.1.0-m1.4_amd64.deb`) | `BUILT` | Реальный `.deb` (`15 397 932` байт, SHA-256 `cce88d2a...180fac`) собран `dpkg-deb` и проверен `dpkg-deb -I` / `dpkg-deb -c` |
| Каталог `AppDir` (`dist-packages/BRN-0.1.0-x86_64.AppDir`) | `BUILT` | Собран с `AppRun`, `.desktop`, иконками и полезной нагрузкой |
| Electron-оболочка (`desktop/electron/*`, `electron-builder.yml`) | `IMPLEMENTED` | Код `main.cjs`, `preload.cjs` и конфиг подготовлены без загрузки 120 МБ бинарника Electron в контейнер |
| CI/CD GitHub Releases (`.github/workflows/release-linux.yml`) | `IMPLEMENTED` | Workflow по тегу `v*` с созданием **Draft** Release и `SHA256SUMS.txt` |
| Установка/удаление DEB через `apt` / GDebi в Linux Mint 22.3 | `NOT VERIFIED` | Не проверялось в контейнере (нет `sudo apt` GUI-установки и сессии Cinnamon) |
| Сборка и запуск единого `.AppImage` и системное меню Cinnamon | `NOT VERIFIED` | Не проверялось в контейнере (нет `appimagetool`, `electron`, FUSE и графического меню Cinnamon) |

---

## 2. Выявленные при эксперименте проблемы и их решения

1. **Проблема 1 — `server.ts` писал в `./storage` рядом с кодом:** в установленном `.deb` каталог `/usr/lib/book-reconstruction-navigator/` недоступен для записи пользователю. **Решено:** добавлен `desktopPaths.ts`, разделяющий `BRN_RESOURCES_DIR` (Read-Only) и XDG-каталоги (`~/.local/share/brn`, `~/.config/brn`, `~/.cache/brn`).
2. **Проблема 2 — статический `import { createServer } from 'vite'` в `server.ts`:** тянул `vite` и dev-инструменты в production runtime. **Решено:** перевод импорта `vite` в динамический `await import('vite')` только при `NODE_ENV !== 'production'`.
3. **Проблема 3 — `vite build` копировал вложения AI Studio в `dist/assets/aistudio/`:** лишние ~2 МБ не должны попадать в публичный дистрибутив Linux. **Решено:** `build-linux-packages.mjs` очищает `dist/assets/aistudio` при сборке пакета.
4. **Проблема 4 — несовместимость имени пакета ALSA в Ubuntu 24.04 / Linux Mint 22.3:** в `electron-builder.yml` для Electron учтён переход `libasound2` → `libasound2t64 | libasound2`.

---

## 3. Оставшиеся задачи перед публичным Linux Desktop релизом

1. На локальной Linux Mint 22.3 машине (или через GitHub Actions с `BRN_ENABLE_ELECTRON_BUILDER=true`) собрать полный автономный Electron `.deb` и `.AppImage` (либо финализировать `AppDir` через `appimagetool` с встроенным Node 22).
2. Провести ручную приёмку на живом **Linux Mint 22.3 Cinnamon**:
   - установка `.deb` через GDebi / `sudo apt install ./brn_*.deb`;
   - проверка ярлыка и иконки в системном меню Mint;
   - открытие PDF и `.bpkg` из файлового менеджера Nemo;
   - удаление `.deb` через `sudo apt remove` и подтверждение сохранности `~/.local/share/brn`;
   - запуск `.AppImage` на «чистой» системе (проверка `libfuse2t64` / `--appimage-extract-and-run` и `ghostscript`).
3. Прогнать GitHub Release workflow на тестовом теге `v0.1.0` и проверить прикреплённый черновик релиза с `SHA256SUMS.txt`.
