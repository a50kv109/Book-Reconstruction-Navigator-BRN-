# Архитектура Linux Desktop Runtime — BRN

**Статус документа:** `IMPLEMENTED` / `VERIFIED` (для модуля путей `desktopPaths.ts`, серверного режима `BRN_DESKTOP_MODE=1`, и лаунчера `brn-desktop.mjs`); `IMPLEMENTED` (для Electron-обёртки `desktop/electron/`, ожидающей локальной сборки с бинарником Electron)

---

## 1. Схема взаимодействия компонентов

```text
┌───────────────────────────────────────────────────────────────────────────┐
│ Оболочка окна: Electron BrowserWindow (desktop/electron/main.cjs)         │
│   [contextIsolation: true, nodeIntegration: false, sandbox: true]         │
│   └─ preload.cjs ──▶ window.brnDesktop (GTK openFileDialog, paths, URL)  │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ http://127.0.0.1:<ephemeralPort>
                                     │ + Cookie brn_desktop_session (HttpOnly)
┌────────────────────────────────────▼──────────────────────────────────────┐
│ Локальный backend BRN (dist-server/server.mjs, Node.js 22+)               │
│   BRN_DESKTOP_MODE=1 · BRN_HOST=127.0.0.1 · BRN_PORT=0                    │
│   ├─ Static UI (Read-Only):  dist/index.html, @fontsource/literata        │
│   ├─ Bundle Data (Read-Only): schemas/, docs/, examples/fixtures/          │
│   └─ REST API (/api/*): Intake, Extraction (pdfjs+gs), Reader, FTS5, BPKG │
└───────────────┬─────────────────────────────────────────┬─────────────────┘
                │ Чтение (Read-Only)                      │ Чтение/Запись (Read-Write)
┌───────────────▼──────────────────┐     ┌────────────────▼─────────────────┐
│ Program Files                    │     │ User Data (XDG Base Directories) │
│ /usr/lib/book-reconstruction-... │     │ ~/.local/share/brn/              │
│ (или resources/app-payload/)     │     │   uploads/, extractions/, jobs/, │
│                                  │     │   packages/, projects/           │
│                                  │     │ ~/.config/brn/ · ~/.cache/brn/   │
└──────────────────────────────────┘     └──────────────────────────────────┘
```

---

## 2. Frontend и Backend внутри настольного процесса

- **Frontend (`dist/`):** стандартная production-сборка `vite build`. Статика раздаётся локальным Express (`express.static(RUNTIME_PATHS.distDir)`), включая локальные шрифты `Literata` (`.woff2`), поэтому интерфейс полностью автономен и не требует доступа к интернету.
- **Backend (`dist-server/server.mjs`):** собран через `esbuild` с `--packages=external` и динамическим импортом `vite` (только вне `NODE_ENV=production`). В runtime включаются только 85 транзитивных пакетов `dotenv`, `express`, `multer`, `pdfkit`, `pdfjs-dist`; встроенный `node:sqlite` обеспечивает FTS5 без C++-аддонов.

---

## 3. Жизненный цикл и управление сервером

Реализовано в `desktop/electron/main.cjs` и `desktop/launcher/brn-desktop.mjs`:
1. **Защита от дублирования (`app.requestSingleInstanceLock()`):** повторный запуск фокусирует существующее окно вместо поднятия второго сервера.
2. **Выделение порта (`BRN_PORT=0`):** ОС сама назначает свободный loopback-порт на `127.0.0.1` — исключён конфликт с портом `3000` или другими сервисами.
3. **Готовность:** `server.ts` выводит структурированную строку `BRN_DESKTOP_READY {"url":...,"port":...,"dataDir":...}` после фактического `app.listen()`.
4. **Завершение:** закрытие окна или `SIGTERM`/`SIGINT` вызывает `stopBackendServer()`, посылающий `SIGTERM` процессу Express (`httpServer.close()`) с резервным `SIGKILL` через 2.5–3 секунды. Осиротевшие процессы исключены.

---

## 4. IPC и нативная интеграция (`desktop/electron/preload.cjs`)

Через `contextBridge.exposeInMainWorld('brnDesktop', ...)` открываются только безопасные вызовы:
- `getVersion()` — версия desktop-приложения;
- `getPaths()` — фактические пути XDG (`dataDir`, `configDir`, `cacheDir`, `resourcesDir`);
- `openFileDialog({ kind })` — нативный GTK-диалог выбора `.pdf` или `.bpkg`;
- `showItemInFolder(targetPath)` — открывает каталог только после проверки, что `targetPath` находится строго внутри `xdg.dataDir`;
- `openExternalSafe(url)` — разрешает только `http:`/`https:`, блокируя `file:` и `javascript:`.

---

## 5. Локальные данные (XDG) и безопасность

Реализовано и протестировано модулем `src/lib/runtime/desktopPaths.ts` (`6` unit-тестов):

1. **Чёткое разделение Program Files и User Data:**
   - Program Files: `BRN_RESOURCES_DIR` (только чтение, проверено при `chmod -R a-w`).
   - User Data: `BRN_DATA_DIR` → `$XDG_DATA_HOME/brn` (`~/.local/share/brn` по умолчанию), `BRN_CONFIG_DIR` → `~/.config/brn`, `BRN_CACHE_DIR` → `~/.cache/brn` (в т.ч. `reader-cache`).
2. **Сетевая изоляция:** сервер слушает строго `127.0.0.1`, а не `0.0.0.0` — недоступен из локальной сети.
3. **Сессионная авторизация на loopback:** каждый запуск генерирует 48-символьный случайный `BRN_SESSION_TOKEN`. Вход по `/?brn_token=...` устанавливает `HttpOnly; SameSite=Strict` cookie и перенаправляет на `/`. Любой запрос `/api/*` без валидного cookie или заголовка `x-brn-session-token` отклоняется кодом `401`.
4. **Защита от CSRF / межсайтовых запросов:** заголовок `Origin` на `/api/*` проверяется через `isAllowedLoopbackOrigin()`, отклоняя чужие источники кодом `403`.
5. **Защита путей и команд:** `isInsideDir()` на всех файловых операциях, строгий `BOOK_ID_RE`, отсутствие `shell: true` при вызове `gs`.
