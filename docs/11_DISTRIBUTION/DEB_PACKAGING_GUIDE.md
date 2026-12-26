# Руководство по сборке и эксплуатации DEB-пакета BRN

**Целевой файл:** `brn_<version>_amd64.deb`  
**Целевая ОС:** Linux Mint 22.3 Cinnamon / Ubuntu 24.04+ / Debian 12+ (`amd64`)

---

## 1. Два варианта DEB-сборки

1. **Контейнерный / легковесный системный DEB (`npm run pack:linux`, ~15 МБ):**
   - Собирается напрямую через `dpkg-deb` (`scripts/packaging/build-linux-packages.mjs`).
   - Включает `dist/`, `dist-server/server.mjs`, `schemas/`, `docs/`, `examples/fixtures/`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, runtime `node_modules` (85 пакетов), `.desktop`, MIME XML и PNG/SVG иконки.
   - Зависит от системных пакетов `nodejs (>= 22.14.0)` и `ghostscript`, и рекомендованного браузера (`chromium` / `google-chrome-stable` / `brave-browser`).
   - **Статус в текущей среде:** **`BUILT`** (`dist-packages/brn_0.1.0-m1.4_amd64.deb`, 15 397 932 байт, инспектирован `dpkg-deb -I` / `dpkg-deb -c`); живая установка через `apt` в Linux Mint Cinnamon — **`NOT VERIFIED`**.

2. **Полный автономный Electron DEB (`electron-builder`, ~115–145 МБ):**
   - Описан в `desktop/electron-builder.yml` (`deb.depends`: `ghostscript`, `libgtk-3-0`, `libnss3`, `libnotify4`, `libxtst6`, `xdg-utils`, `libsecret-1-0`, `libasound2t64 | libasound2`).
   - Обратите внимание на `libasound2t64 | libasound2`: в Ubuntu 24.04 / Linux Mint 22.3 пакет звука переименован в `libasound2t64`, и альтернатива сохраняет совместимость с Debian 12 / Ubuntu 22.04.
   - Не требует установленного в системе Node.js или браузера.
   - **Статус:** **`IMPLEMENTED`** (конфигурация и код Electron подготовлены), **`NOT BUILT` / `NOT VERIFIED`** в контейнере (требуется загрузка Electron на локальной Linux-машине или в GitHub Actions).

---

## 2. Локальная сборка DEB

### Вариант A: Сборка через `dpkg-deb` (без загрузки Electron)
```bash
npm install
npm run pack:linux
dpkg-deb -I dist-packages/brn_*.deb
```

### Вариант B: Полная Electron-сборка для GitHub Releases
```bash
npm install
npm run pack:linux
npm install --no-save electron electron-builder
npx electron-builder --config desktop/electron-builder.yml --linux deb --x64 --publish never
```

---

## 3. Структура установленных файлов DEB (Вариант A)

| Путь в системе | Владелец / права | Назначение |
| --- | --- | --- |
| `/usr/bin/book-reconstruction-navigator` | `root:root` (`0755`) | Точка запуска desktop launcher |
| `/usr/lib/book-reconstruction-navigator/` | `root:root` (`0755`/`0644`) | Program Files (Read-Only для пользователя) |
| `/usr/share/applications/book-reconstruction-navigator.desktop` | `root:root` (`0644`) | Пункт меню Cinnamon (`Office` / `Education`) |
| `/usr/share/icons/hicolor/*/apps/book-reconstruction-navigator.*` | `root:root` (`0644`) | Иконки `64x64`, `128x128`, `256x256`, `512x512`, `scalable/svg` |
| `/usr/share/mime/packages/book-reconstruction-navigator.xml` | `root:root` (`0644`) | Ассоциация файлов `.bpkg` (`application/x-brn-bookpackage`) |
| `/usr/share/doc/book-reconstruction-navigator/` | `root:root` (`0644`) | `copyright` (`Apache-2.0`) и `THIRD_PARTY_NOTICES.md` |

---

## 4. Установка, обновление и удаление на Linux Mint 22.3

```bash
# Установка (подтягивает ghostscript и зависимости автоматически)
sudo apt install ./brn_0.1.0-m1.4_amd64.deb

# Запуск из терминала (или через меню Cinnamon: Офис -> Book Reconstruction Navigator)
book-reconstruction-navigator

# Обновление на новую версию (пользовательские книги сохраняются)
sudo apt install ./brn_0.2.0_amd64.deb

# Удаление программы (пользовательские данные в ~/.local/share/brn остаются нетронутыми!)
sudo apt remove book-reconstruction-navigator
```

Скрипт `DEBIAN/postrm` намеренно **не удаляет** `~/.local/share/brn`, `~/.config/brn` и `~/.cache/brn` ни при `remove`, ни при `purge`. Удалить библиотеку пользователь может только вручную при желании (`rm -rf ~/.local/share/brn ~/.config/brn ~/.cache/brn`).
