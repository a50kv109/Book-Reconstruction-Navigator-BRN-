# Автоматизация сборки и GitHub Releases — BRN

**Файл workflow:** [`.github/workflows/release-linux.yml`](../../.github/workflows/release-linux.yml)  
**Статус:** `IMPLEMENTED` (workflow написан и соответствует реальным скриптам `package.json`), `NOT VERIFIED` в живом GitHub Actions (требует первого push и создания тега владельцем)

---

## 1. Схема релиза по тегу версии

1. Владелец создаёт и отправляет SemVer-тег:
   ```bash
   git tag -a v0.1.0 -m "Release v0.1.0"
   git push origin v0.1.0
   ```
2. GitHub Actions запускает workflow `BRN Linux Desktop Release` на `ubuntu-24.04` (совпадает с пакетной базой Linux Mint 22.3).
3. Устанавливаются системные пакеты (`ghostscript`, `dpkg`, `fakeroot`, `libfuse2t64`, `desktop-file-utils`) и Node.js `22`.
4. Прогоняются обязательные проверки:
   - `npm install`
   - `npm run lint` (`tsc --noEmit`)
   - `npm test` (все наборы `tsx --test`)
5. Выполняется `npm run pack:linux` (`vite build` + `esbuild` backend + генерация иконок + сборка `.deb` и `AppDir`). При включённой переменной репозитория `BRN_ENABLE_ELECTRON_BUILDER=true` дополнительно собирается автономный Electron `.deb` и `.AppImage`.
6. Финализируется `.AppImage` из `AppDir` через `appimagetool`.
7. Вычисляется файл контрольных сумм `SHA256SUMS.txt`.
8. Создаётся **черновик релиза (`draft: true`, `prerelease: true`)** в GitHub Releases с прикреплёнными `.deb`, `.AppImage` и `SHA256SUMS.txt`.

> **Принцип безопасности:** релиз **никогда не публикуется автоматически** (`draft: true`). Владелец просматривает приложенные артефакты, проверяет контрольные суммы и нажимает **Publish release** вручную.

---

## 2. Версионирование и процедура обновления

- Формат версий: **SemVer (`vMAJOR.MINOR.PATCH`)**, например `v0.1.0`.
- Версия пакета в `package.json` и `desktop/electron/package.json` синхронизируется с тегом релиза перед тегированием.
- Контракт `BookPackage (.bpkg)` версионируется отдельно в `manifest.json → schema_version` (`M0.2`), а пользовательские проекты `Book Project` — в `storage/projects/<book_id>/project.json` (`schema_version: 1.0.0`).
- **Обновление у пользователя:** установка нового `.deb` поверх старого или запуск нового `.AppImage` обновляет только Program Files; книги, `.bpkg`, закладки, заметки и позиция чтения в `~/.local/share/brn` сохраняются без миграционных потерь.
