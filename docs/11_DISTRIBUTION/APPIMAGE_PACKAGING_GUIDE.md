# Руководство по AppImage — Book Reconstruction Navigator (BRN)

**Целевой файл:** `BRN-<version>-x86_64.AppImage`  
**Целевая ОС:** Linux Mint 22.3 Cinnamon / Ubuntu 24.04+ / любые современные `x86_64` дистрибутивы

---

## 1. Назначение и отличие от DEB

`.AppImage` — это переносимый формат «один файл = одно приложение», не требующий прав администратора (`sudo`), установки через `apt` или изменения системных каталогов `/usr`.

- **DEB** интегрируется с пакетным менеджером (`apt`), системным меню, обновлениями и зависимостями (`ghostscript`).
- **AppImage** монтирует свой образ (SquashFS) в `/tmp/.mount_BRN...` **только для чтения** во время работы и читает/пишет пользовательские книги исключительно в `~/.local/share/brn` (`XDG_DATA_HOME`).

---

## 2. Текущее состояние сборки

1. **Собранный каталог `AppDir` (`npm run pack:linux`):** **`BUILT`** в `dist-packages/BRN-0.1.0-x86_64.AppDir/` (содержит `AppRun`, `.desktop`, иконки, `dist/`, `dist-server/server.mjs`, `schemas/`, `docs/`, `examples/fixtures/`, 85 runtime `node_modules` и `brn-desktop.mjs`).
2. **Финальная упаковка в `.AppImage` (`appimagetool` / `electron-builder`):** **`IMPLEMENTED`** в `desktop/electron-builder.yml` и `.github/workflows/release-linux.yml`, **`NOT BUILT` / `NOT VERIFIED`** в контейнере (отсутствуют `appimagetool`, `electron` и FUSE).

---

## 3. Сборка единого `.AppImage` на Linux-машине

### Вариант A: Через `electron-builder` (полностью автономный с Chromium + Node)
```bash
npm install
npm run pack:linux
npm install --no-save electron electron-builder
npx electron-builder --config desktop/electron-builder.yml --linux AppImage --x64 --publish never
```

### Вариант B: Из подготовленного `AppDir` через `appimagetool`
*(Для полной автономности без системного Node.js скопируйте бинарник `node` v22 в `AppDir/usr/bin/node` перед упаковкой.)*
```bash
npm run pack:linux
cp "$(which node)" dist-packages/BRN-0.1.0-x86_64.AppDir/usr/bin/node
ARCH=x86_64 appimagetool dist-packages/BRN-0.1.0-x86_64.AppDir dist-packages/BRN-0.1.0-x86_64.AppImage
chmod +x dist-packages/BRN-0.1.0-x86_64.AppImage
```

---

## 4. Запуск, переносимость и ограничения на Linux Mint 22.3

```bash
chmod +x BRN-0.1.0-x86_64.AppImage
./BRN-0.1.0-x86_64.AppImage
```

### Важные системные нюансы (Ubuntu 24.04 / Linux Mint 22.3)
1. **FUSE 2 (`libfuse2t64`):** в Ubuntu 24.04 / Linux Mint 22.x библиотека FUSE 2 не всегда предустановлена (или называется `libfuse2t64`). Если AppImage не стартует с ошибкой `dlopen(): error loading libfuse.so.2`:
   - либо установите пакет: `sudo apt install libfuse2t64`
   - либо запустите без FUSE: `./BRN-0.1.0-x86_64.AppImage --appimage-extract-and-run`
2. **Ghostscript (`gs`):** для рендеринга PNG-превью и живых кропов формул/таблиц в системе желателен `ghostscript` (`sudo apt install ghostscript`). Без `gs` приложение и чтение PDF работают, но PNG-превью страниц не генерируются.
3. **AppArmor и Chromium `--no-sandbox` в Ubuntu 24.04+:** на ядрах с ограниченными непривилегированными user namespaces (`kernel.apparmor_restrict_unprivileged_userns=1`) Electron внутри AppImage может потребовать флаг `--no-sandbox` при ручном запуске вне `.deb`-установки.
4. **Интеграция в меню:** по умолчанию AppImage не прописывается в меню Cinnamon автоматически (для этого существует AppImageLauncher или выбор `.deb`). Пользовательские данные при этом всё равно сохраняются в `~/.local/share/brn`.
