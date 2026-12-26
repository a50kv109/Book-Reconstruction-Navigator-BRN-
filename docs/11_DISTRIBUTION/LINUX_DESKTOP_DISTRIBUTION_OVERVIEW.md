# Обзор распространения BRN для Linux Desktop

**Проект:** Book Reconstruction Navigator (`BRN`)  
**Репозиторий:** `book-reconstruction-navigator`  
**Лицензия:** Apache License 2.0  
**Целевая ОС:** Linux Mint 22.3 Cinnamon (Ubuntu 24.04 / Debian-совместимая база, `x86_64`)  
**Статус документа:** `IMPLEMENTED` / `VERIFIED` (для ядра и сборочного пайплайна); живая GUI-установка на Linux Mint — `NOT VERIFIED` в контейнере

---

## 1. Общая концепция распространения

На этапе формализации репозитория BRN запускался как веб-приложение разработчика (`npm run dev` на порту `3000`). Для конечного пользователя настольного Linux такой сценарий неприемлем: программа должна скачиваться с **GitHub Releases**, устанавливаться или запускаться в один шаг, открываться из системного меню Cinnamon и не смешивать программные файлы с библиотекой книг.

Платформа распространяется в **двух взаимодополняющих Linux-форматах**:

| Формат | Файл релиза | Сценарий использования | Способ установки и удаления |
| --- | --- | --- | --- |
| **Debian Package (`.deb`)** | `brn_<version>_amd64.deb` | Основная интеграция в Linux Mint 22.3 / Ubuntu / Debian | Двойной клик в GDebi / Менеджере программ или `sudo apt install ./brn_*.deb`; системное меню, иконки `hicolor`, MIME-ассоциация `.bpkg`; удаление через `apt remove` без потери книг |
| **Portable AppImage** | `BRN-<version>-x86_64.AppImage` | Автономный запуск без прав root и без системной установки | `chmod +x` и запуск из файлового менеджера или терминала; удаление удалением одного файла, данные в `~/.local/share/brn` сохраняются |

---

## 2. Целевые платформы и границы этапа

- **Основная цель (текущий этап):** **Linux Mint 22.3 Cinnamon (`x86_64` / `amd64`)** и совместимые дистрибутивы (Ubuntu 24.04 LTS, Debian 12+).
- **Вне границ данного этапа (не затрагиваются):** Windows Packaging (`PLANNED`), Universal Android Runtime (`NOT IMPLEMENTED`, M3), APK Builder (`NOT IMPLEMENTED`, M4), схемы BookPackage M0.2 (`schemas/bookpackage/`, заморожены).

---

## 3. Выбранная архитектура настольной версии

По итогам сравнения технологий ([`LINUX_PACKAGING_TECHNOLOGY_COMPARISON.md`](LINUX_PACKAGING_TECHNOLOGY_COMPARISON.md)):

1. **Основной целевой стек для полноразмерного Linux Desktop:** **Electron** (`contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`) + встроенный loopback-сервер **Express / Node.js 22** на `127.0.0.1:<ephemeralPort>` (запускаемый как дочерний процесс / `ELECTRON_RUN_AS_NODE=1`).
2. **Подтверждённый в контейнере экспериментальный прототип (`desktop/launcher/brn-desktop.mjs`):** минимальный standalone-лаунчер поверх **Node.js 22 (`node:sqlite`)** + собранного `dist-server/server.mjs` + `dist/`, открывающий системный Chromium в режиме `--app=` и проверенный в headless Chromium.
3. **Жёсткое разделение `Program Files` и `User Data` (XDG Base Directory Specification):**
   - **Program Files (Read-Only):** `/usr/lib/book-reconstruction-navigator/` (или `resources/app-payload/` в Electron, или монтируемый SquashFS в AppImage) — хранит только код, `dist/`, `schemas/`, `docs/`, `examples/fixtures/`, иконки и `LICENSE`.
   - **User Data (Read-Write):** `$XDG_DATA_HOME/brn` (`~/.local/share/brn`), `$XDG_CONFIG_HOME/brn` (`~/.config/brn`), `$XDG_CACHE_HOME/brn` (`~/.cache/brn`) — хранит загруженные PDF, извлечения, задания, `.bpkg`, `Book Project` (позицию, закладки, заметки, темы) и никогда не удаляется при обновлении или `apt remove`/`purge`.

---

## 4. Связанные документы раздела

- Сравнение технологий: [`LINUX_PACKAGING_TECHNOLOGY_COMPARISON.md`](LINUX_PACKAGING_TECHNOLOGY_COMPARISON.md)
- Архитектура desktop runtime: [`LINUX_DESKTOP_RUNTIME_ARCHITECTURE.md`](LINUX_DESKTOP_RUNTIME_ARCHITECTURE.md)
- Руководства по сборке: [`DEB_PACKAGING_GUIDE.md`](DEB_PACKAGING_GUIDE.md) · [`APPIMAGE_PACKAGING_GUIDE.md`](APPIMAGE_PACKAGING_GUIDE.md) · [`GITHUB_RELEASES_AND_CI.md`](GITHUB_RELEASES_AND_CI.md)
- Инструкция для пользователя Linux Mint: [`LINUX_DESKTOP_INSTALLATION_USER_GUIDE.md`](LINUX_DESKTOP_INSTALLATION_USER_GUIDE.md)
- Итоги эксперимента: [`LINUX_PACKAGING_EXPERIMENT_REPORT.md`](LINUX_PACKAGING_EXPERIMENT_REPORT.md)
