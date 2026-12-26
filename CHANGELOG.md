# Changelog

Все значимые этапы и подтверждённые состояния проекта **Book Reconstruction Navigator (BRN)** фиксируются в этом файле.

## [0.1.0-m1.4] — 2026-12-26

### Open Development & Agent Integration Foundation (AIA 0.1) (`VERIFIED` / `IMPLEMENTED`)
- **Масштабирование размера PDF до 50 МБ:**
  - `src/lib/pdfInspector.ts`: `DEFAULT_MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024` (50 МБ), поддержка `process.env.MAX_PDF_SIZE_MB` до 200 МБ.
  - `server.ts`: лимит `.bpkg` увеличен до 160 МБ.
  - Добавлен бенчмарк масштабирования `npm run bench:scale` (`scripts/benchmarks/benchmark-pdf-scale.mjs`) с замерами 10, 25, 40, 50 МБ и отклонением >50 МБ (`FILE_TOO_LARGE`).
  - Все **50/50 модульных тестов** пройдены (включая 5 новых тестов `pdfInspector50mb.test.ts`).
- **Настольная валидация Linux Mint 22.3 Cinnamon:**
  - `docs/11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md`: 15 сквозных тест-кейсов (GDebi, APT, Cinnamon меню, XDG изоляция `~/.local/share/brn`, offline-режим, устойчивость к конфликтам сетевых портов, сохранение пользовательских данных при обновлениях).
- **Комплект спецификаций архитектуры интеграции с агентами (AIA 0.1):**
  - Создана директория `docs/12_AGENT_INTEGRATION/` с 8 документами:
    1. `AGENT_INTEGRATION_OVERVIEW.md` — модель двух равноправных интерфейсов (Human GUI + Agent Interface).
    2. `BRN_CONTROL_SURFACE_PASSPORT.md` — формальный паспорт (5 групп: Входы, Команды, Объекты, Выходы, События).
    3. `AGENT_CLI_SPECIFICATION.md` — спецификация Unix CLI утилит с POSIX `stdout` JSON, `stderr` и кодами возврата 0..7.
    4. `AGENT_API_SPECIFICATION.md` — контракт REST API с паспортом происхождения `provenance` (`bbox`, страницы, хеши).
    5. `BRN_MCP_SERVER_SPECIFICATION.md` — спецификация Model Context Protocol (MCP) со схемами инструментов.
    6. `AGENT_SECURITY_AND_PERMISSIONS.md` — модель безопасности (Least Privilege, Path Confinement, Loopback token).
    7. `AGENT_INTEGRATION_ROADMAP.md` — поэтапная дорожная карта AIA-0.1..AIA-0.5.
    8. `APAE_COMPATIBILITY_PROPOSAL.md` — предложение совместимости с APAE (LibreOffice UNO + Blender Python API `bpy`).
- **Открытое сообщество и безопасность:**
  - Созданы `CODE_OF_CONDUCT.md`, `SECURITY.md`, `docs/00_PROJECT/OPEN_DEVELOPMENT_MODEL.md` (процесс RFC, классификация меток, флаги стабильности компонентов).
  - Создан мастер-отчёт `docs/05_VERIFICATION/BRN_OPEN_DEVELOPMENT_AND_AIA_FOUNDATION_REPORT.md` (13 разделов).

### Linux Desktop Packaging & Packaging Prototype (`BUILT` / `VERIFIED`)
- Собраны пакеты `dist-packages/brn_0.1.0-m1.4_amd64.deb` (15.4 МБ) и `dist-packages/BRN-0.1.0-x86_64.AppDir`.
- Реализованы скрипты `npm run pack:linux` и `npm run desktop:smoke`.
- Написаны 7 руководств по дистрибуции в `docs/11_DISTRIBUTION/`.

### Repository Formalization & GitHub Release Preparation (`VERIFIED`)
- Добавлен скрипт `npm test` в `package.json`, охватывающий все 9 наборов модульных тестов (`39/39`).
- Обновлён корневой `README.md` с описанием 5-уровневой архитектуры, стека, команд запуска, ограничений, сравнения лицензий и реальных скриншотов в `docs/assets/screenshots/`.
- Усилен `.gitignore` для защиты от случайной публикации `storage/`, `data/`, `.aistudio/`, `.playwright-cli/`, локальных БД `*.db`/`*.sqlite*`, архивов `*.bpkg` и секретов `.env*`.
- Добавлен workflow `.github/workflows/ci.yml` и актуализированы `CONTRIBUTING.md`, `.github/pull_request_template.md`, архитектурная документация и отчёт готовности `docs/05_VERIFICATION/BRN_REPOSITORY_RELEASE_READINESS.md`.

### BRN UI Phase 2 — Structural Navigation & Reader Experience (`VERIFIED`)
- Добавлена закреплённая/отключаемая панель дерева оглавления (`ReaderTocPanel.tsx`) с авто-раскрытием предков, цветной точкой-маркером, индикатором `Текущий раздел →` и закреплённой полосой активной главы.
- Переписана логика прокрутки (`src/lib/reader/tocNavigation.ts`): устранена прокрутка `window`, добавлена синхронная прокрутка левого PDF к верифицированному `bbox`, реализована обратная синхронизация при ручной прокрутке с `scrollend`-блокировкой от циклов и сохранением позиции при переключении вкладок.
- Добавлена панель настроек чтения `Вид` (`ReaderStylePanel.tsx`): оффлайн-шрифт `@fontsource/literata` + системные `Georgia` и `Arial`, кнопки `А−`/`А+`, регулировка межстрочного интервала и ширины колонки, темы **Светлая / Тёмная / Сепия** только для читателя (не затрагивающие **Оригинал PDF**) и автосохранение в `Book Project` (`last_scroll_top`).
- Подтверждено `5/5` новыми тестами `tocNavigation.test.ts` (итого `39/39`) и проверкой в headless Chromium (`1440×900`, `1366×768`, `Errors: 0`).

### BRN UI Phase 1 — Library View & Application Shell (`VERIFIED`)
- Реализована единая настольная оболочка BRN (`Library`, `Book Workspace`, `Processing`, `Diagnostics`, `Settings`) в палитре Linux Desktop (`src/App.tsx`).
- Созданы `LibraryView.tsx` (режимы Grid/List, сортировка, Empty State, разделение `Ваши книги` и `Тестовые материалы и эталон`), `BookCoverCard.tsx`, `AddBookModal.tsx` (импорт PDF и `.bpkg`), `BookWorkspaceView.tsx`, `ProcessingView.tsx`, `DiagnosticsView.tsx`, `SettingsView.tsx` и `src/lib/libraryCatalog.ts` (`3/3` тестов).

### Project Formalization (Documentation Foundation) (`VERIFIED`)
- Закреплена идентичность **Book Reconstruction Navigator (`book-reconstruction-navigator`)** и статус **BOOK-TO-APP Factory** как производственной подсистемы.
- Сформированы `docs/README.md`, `PROJECT_CHARTER.md`, `DEVELOPMENT_ROADMAP.md`, `GLOSSARY.md`, `DECISIONS_LOG.md`, `SYSTEM_OVERVIEW.md`, `ARCHITECTURE_OVERVIEW.md` и дизайн-концепция `docs/10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`.

### M1.4-B — Comparative OCR Benchmark (`PARTIAL` / `NOT VERIFIED` for external OCR)
- Измерен baseline-экстрактор M1.2 на 24-стр. эталонном PDF (`2 656.28 мс`, `349/349` валидных `bbox`, `25 875` символов) и 3 растрированных скан-фикстурах (`200 DPI`, `300 DPI`, `~2°` перекос).
- Внешние движки (`OCRmyPDF + Tesseract`, `Docling`, `Surya/Marker`) зафиксированы как `NOT TESTED` / `NOT VERIFIED` из-за отсутствия `pip`, `ensurepip`, `tesseract` и `ocrmypdf` в контейнерной среде.

### M1.4-A — Foundation Hardening (`VERIFIED`)
- Реализованы потоковая выдача PDF с HTTP Range (`200`/`206`/`416`/`HEAD`), постраничный `textCoverageRouter` (обнаруживший 5 нулевых байтов `\u0000` на стр. 6 эталона), чанковый checkpoint/resume (`storage/jobs/<book_id>/progress.json`), консервативная дегифенация с аудитом смещений, разметка колонтитулов, FTS5-поиск с фолдингом `ё → е`, `bm25()` и фильтром `node_type`, динамические PNG-кропы формул/таблиц и сохранение `last_char_offset`.

### M1.3 — Open-Source Landscape Research (`VERIFIED`)
- Выполнен аудит инструментов, лицензий (код отдельно от весов моделей), техник и системных требований (`docs/09_RESEARCH/`).

### M1.2 — Dual Representation, SQLite FTS5 & BookPackage Builder (`VERIFIED`)
- Реализованы синхронизированный просмотр `Оригинал PDF ↔ Читатель`, многоисточниковое оглавление, `search.db` на `node:sqlite` FTS5, сборка/верификация/импорт `.bpkg` (M0.2) и изоляция `Book Project` (`23/23` тестов).

### M1.1 & PDF Intake (`VERIFIED`)
- Реализованы безопасная загрузка PDF (`%PDF-`, SHA-256 дедупликация, `isInsideDir`), генератор синтетического 24-стр. учебного пособия (`examples/fixtures/intro_mechanics_test_book.pdf`) и структурное извлечение через `pdfjs-dist` + Ghostscript (`backend/app/pdf_extraction/` подготовлен как каркас FastAPI/PyMuPDF).

### Project Bootstrap & M0.2 Audit (`VERIFIED`)
- Проведена инвентаризация спецификаций M0.1/M0.2, сохранены 6 эталонных JSON Schema в `schemas/bookpackage/` и зафиксированы 12 замечаний (`ISS-01`..`ISS-12`) в `docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`.
