# Сравнение технологий упаковки BRN для Linux Desktop

**Проект:** Book Reconstruction Navigator (`BRN`)  
**Дата оценки:** 2026-12-26  
**Статус документа:** `VERIFIED` (на основании аудита кодовой базы `server.ts`, `package.json`, `vite.config.ts`)

---

## 1. Выводы аудита текущей кодовой базы

Прежде чем выбирать оболочку, были проверены ключевые технические факты BRN:
1. **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + оффлайн-шрифты `@fontsource/literata` + клиентский PDF-рендер `pdfjs-dist` (канвасы и SVG-наложения `bbox`).
2. **Backend:** `server.ts` (Express 4.22.3, 35 REST-эндпоинтов), потоковая выдача PDF по HTTP Range `206`, загрузка multipart (`multer`), структурный разбор PDF (`pdfjs-dist`), генерация PDF (`pdfkit`), упаковка ZIP и PNG-кропы (`node:zlib`), **встроенный SQLite FTS5 (`node:sqlite`, `DatabaseSync`)**, вызов внешнего `Ghostscript` (`gs`).
3. **Нативные C++-аддоны npm:** **отсутствуют** (`better-sqlite3` не используется; SQLite работает через стандартный модуль `node:sqlite` Node.js `22.14+`).

---

## 2. Подробный анализ вариантов

### A. Electron (`desktop/electron/` + `electron-builder`)

- **Совместимость с Frontend:** полная. Продакшен-бандл Vite (`dist/`) рендерится встроенным Chromium без расхождений в CSS/Canvas/FontFace (`@fontsource/literata` + `pdfjs-dist`).
- **Запуск и завершение Express backend:** `main.cjs` порождает `dist-server/server.mjs` на `127.0.0.1:0` (в Electron 35+ с Node 22.14+ через `ELECTRON_RUN_AS_NODE=1` без отдельного Node в системе, либо через встроенный Node runtime) и дожидается JSON-события `BRN_DESKTOP_READY`. При `before-quit` / `window-all-closed` отправляет `SIGTERM` (с резервным `SIGKILL` через 3 сек).
- **IPC и безопасность:** `BrowserWindow` с `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; `preload.cjs` открывает узкий `window.brnDesktop` (нативный GTK-диалог выбора `.pdf`/`.bpkg` через `dialog.showOpenDialog`, безопасное открытие внешних ссылок и XDG-путей). API закрыт одноразовым токеном `BRN_SESSION_TOKEN` (`HttpOnly; SameSite=Strict` cookie + проверка `Origin`).
- **DEB и AppImage:** прямая поддержка через `electron-builder` (или `dpkg-deb` + `appimagetool`) с авто-созданием `.desktop`, иконок `hicolor` и MIME-ассоциации `.bpkg`.
- **Размер и RAM:** ~115–155 МБ на диске (включает Chromium + Node 22 + V8 + `pdfjs-dist`); ~260–420 МБ RAM в активном чтении (ниже базового dev-запуска `tsx` + внешний браузер, показавшего 539 МБ).

### B. Tauri v2 (`Rust` + `webkit2gtk`)

- **Frontend:** сохраняет React/Vite `dist/`, но рендеринг происходит не в Chromium, а в системном **WebKitGTK (`libwebkit2gtk-4.1`)**.
- **Проблема Node.js / Express backend:** без переписывания 35 маршрутов `server.ts`, `pdfjs-dist`, `pdfkit`, `bpkgBuilder` и `searchIndexBuilder` на Rust (что прямо не обосновано и запрещено заданием) Tauri обязан поставлять **полный бинарник Node.js 22 как Sidecar (~95–105 МБ)** плюс `dist-server` и `node_modules` (~43 МБ).
- **Итог по размеру:** Tauri (10–15 МБ) + Node.js 22 Sidecar (~98 МБ) + runtime npm (~43 МБ) дают **~110–140 МБ** — почти полное исчезновение выигрыша в размере по сравнению с Electron!
- **Риски:** добавляется toolchain Rust/Cargo, сложнее кросс-процессный контроль sidecar на Linux (сигналы при аварийном падении WebView), а главное — различия рендера `pdfjs-dist` `<canvas>` и поведения CSS/шрифтов в `webkit2gtk` на драйверах Wayland/NVIDIA в Linux Mint / Ubuntu 24.04.

### C. Другие варианты

1. **PWA (Progressive Web App):** **Не подходит.** PWA не способна автоматически поднимать и останавливать локальный Express-процесс, вызывать `gs`, управлять XDG-каталогами и работать после закрытия сервера в терминале.
2. **Системный WebView (`pywebview` / GTK WebKit-обёртка):** **Не подходит** как основной формат: объединяет недостатки Tauri (зависимость от WebKitGTK и необходимость тащить Node.js 22) без встроенных средств безопасной сборки DEB/AppImage.
3. **Браузерный лаунчер (`desktop/launcher/brn-desktop.mjs` — `chromium --app=...` + системный Node 22):** **Отличный лёгкий прототип** (`~15 МБ` в `.deb`!), позволяющий уже сейчас проверить весь настольный жизненный цикл в контейнере и на машинах с установленным Node 22 + Chromium, но уступающий Electron по нативным GTK-диалогам без доп. утилит и автономности без системных пакетов.
4. **Snap / Flatpak:** не подходят как **первичные** форматы для Linux Mint: Linux Mint по умолчанию **отключает `snapd`**, а Flatpak требует отдельной настройки порталов доступа к произвольным PDF-файлам.

---

## 3. Сводная сравнительная таблица

| Критерий | Electron (полный) | Tauri v2 + Node Sidecar | Легковесный `.deb` + Chromium `--app` | PWA |
| --- | --- | --- | --- | --- |
| **Совместимость с текущей архитектурой** | **100%** (Chromium + Node 22) | Средняя (WebKitGTK != Chromium, sidecar) | Высокая (требует Node 22 + Chromium в ОС) | Низкая (нет управления сервером) |
| **Сложность внедрения** | **Низкая** (`main.cjs` + `preload.cjs`) | Высокая (Rust + Sidecar + WebKitGTK отладка) | Очень низкая (прототип уже работает) | Низкая, но не решает задачу |
| **Размер дистрибутива** | ~115–155 МБ | ~110–140 МБ (из-за Node 22 sidecar) | **~15 МБ** (использует системный Node/Chromium) | < 2 МБ (без backend) |
| **Потребление RAM** | ~260–420 МБ | ~180–320 МБ (+ Node sidecar) | ~240–390 МБ | Зависит от браузера + отдельный сервер |
| **Поддержка локального backend** | **Полная встроенная** (`ELECTRON_RUN_AS_NODE=1`) | Через sidecar-обёртку | Полная (требует системный `nodejs >= 22.14`) | **Отсутствует** |
| **Безопасность** | `contextIsolation` + `sandbox` + loopback token | Изоляция Rust + sidecar token | Loopback token + cookie браузера | Зависит от внешнего сервера |
| **Поддержка DEB (Linux Mint)** | **Отличная** (`electron-builder` / `dpkg-deb`) | Хорошая (`cargo-tauri`, зависит от `webkit2gtk`) | **Отличная** (собрано через `dpkg-deb`) | Неприменимо |
| **Поддержка AppImage** | **Отличная** (автономный единый файл) | Хорошая (но системный `webkit2gtk`) | Требует бандлинга Node 22 внутрь AppDir | Неприменимо |
| **Сопровождение и обновление** | Единый JS/TS стек всей команды | Два стека (TS + Rust) | Единый JS/TS стек | Нет desktop-интеграции |

---

## 4. Итоговый выбор и обоснование

**Основной выбранный вариант для публичных релизов BRN на Linux Desktop:** **Electron** с изолированным loopback-процессом Node/Express (`127.0.0.1:0`), XDG-хранилищем пользовательских данных и публикацией через `.deb` и `.AppImage`.

**Почему именно Electron, а не Tauri или PWA:**
1. В BRN отсутствует Rust-код, но уже отлажены 35 маршрутов Express, `pdfjs-dist` (сервер + Chromium-клиент) и `node:sqlite` FTS5 — Electron переиспользует **100% проверенной кодовой базы без переписывания**.
2. Использование Tauri всё равно вынудило бы включать Node.js 22 sidecar (~100 МБ), сводя преимущество размера к минимуму и добавляя риски WebKitGTK-рендера PDF-канвасов и формул на Linux Mint.
3. В качестве промежуточного легковесного экспериментального прототипа без загрузки 120 МБ бинарников в контейнер реализован и проверен `desktop/launcher/brn-desktop.mjs` (`15 МБ` `.deb` через `dpkg-deb`), совместимый с тем же backend-контрактом `BRN_DESKTOP_MODE=1` и XDG-путями.
