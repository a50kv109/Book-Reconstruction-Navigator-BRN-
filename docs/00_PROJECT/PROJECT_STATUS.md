# Текущий статус проекта — Book Reconstruction Navigator (BRN)

**Дата фиксации:** 2026-12-26  
**Репозиторий:** `book-reconstruction-navigator`  
**Текущий этап:** `M1.4-A`, **BRN UI Phase 1 (`Library & Application Shell`)** и **BRN UI Phase 2 (`TOC Navigation & Reader Experience`)** завершены и подтверждены; `M1.4-B` (внешний OCR-бенчмарк) выполнен частично.

---

## 1. Сводка готовности по контурам

| Область | Статус | Фактическое состояние |
| --- | --- | --- |
| **Документация и идентичность BRN** | `VERIFIED` | Созданы `README.md`, `docs/README.md`, `PROJECT_CHARTER.md`, `SYSTEM_OVERVIEW.md`, `ARCHITECTURE_OVERVIEW.md`, `DEVELOPMENT_ROADMAP.md`, `GLOSSARY.md`, `DECISIONS_LOG.md`, `CONTRIBUTING.md`, `CHANGELOG.md` |
| **Контракт `BookPackage` M0.2** | `IMPLEMENTED` / M0.2.1 `PLANNED` | 6 JSON Schema в `schemas/bookpackage/` сохранены без изменений; 12 открытых замечаний в [`../02_BOOKPACKAGE/SCHEMA_ISSUES.md`](../02_BOOKPACKAGE/SCHEMA_ISSUES.md) |
| **PDF Intake и эталонный PDF** | `VERIFIED` | `POST /api/intake/upload`, SHA-256 дедупликация, защита от path traversal, синтетическая книга 24 стр. (`4 644 777` байт, SHA-256 `15d6c47d...102b6`) |
| **M1.1–M1.2 (Extraction, Dual Rep, FTS5, `.bpkg`)** | `VERIFIED` | `pdfjs-dist` + Ghostscript (349 блоков, 7 PNG), Dual Representation, многоисточниковое TOC, SQLite FTS5 (`search.db`), `.bpkg` Builder/Verifier/Importer (15 записей, `9 511 257` байт), изоляция `Book Project` |
| **M1.4-A (Укрепление ядра)** | `VERIFIED` | HTTP Range (`206`), `textCoverageRouter` (выявил дефект стр. 6 `\u0000`), чанковый checkpoint/resume (`progress.json`), дегифенация с аудитом, разметка колонтитулов, FTS5 (`ё→е`, `bm25`, `node_type`), PNG-кропы формул/таблиц, `last_char_offset` |
| **M1.4-B (OCR-бенчмарк)** | `PARTIAL` / `NOT VERIFIED` | Замерен baseline (`2 656.28 мс`, `539 МБ` RSS) на 24 стр. и 3 сканах; **`OCRmyPDF + Tesseract` и `Docling` имеют статус `NOT TESTED`** (в контейнере нет `pip`, `ensurepip`, `tesseract`, `ocrmypdf`) |
| **M1.3 (Внешние проекты и лицензии)** | `VERIFIED` (исследование) | 5 аудиторских документов в `docs/09_RESEARCH/`, определена 6-адаптерная модель и лицензионные ограничения |
| **Desktop UI (Phase 1 & Phase 2)** | `VERIFIED` (Phase 1–2) | Phase 1: оболочка BRN, `Library`, `Add Book` ([`BRN_UI_IMPLEMENTATION_PHASE_1.md`](../08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md)). Phase 2: боковое дерево TOC с активным маркером, двусторонняя синхронизация с PDF без `window.scroll`, оффлайн `Literata`/`Georgia`/`Arial`, темы Light/Dark/Sepia и сохранение позиции ([`BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md`](../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md)) |
| **Linux Packaging & Mint Checklist** | `BUILT` / `IMPLEMENTED` | Собраны `.deb` (15.4 МБ) и `AppDir`, лаунчер с loopback-токеном и XDG-изоляцией проверен smoke-тестом; чек-лист из 15 сценариев для Mint 22.3 сформирован в [`../11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md`](../11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md) |
| **AIA 0.1 Agent Integration & Scale 50 MB** | `VERIFIED` / `IMPLEMENTED` | Лимит PDF расширен до 50 МБ (до 200 МБ через env), BPKG до 160 МБ. Проверена шкала 10/25/40/50 МБ и отклонение >50 МБ. Разработан комплект из 8 документов агентной архитектуры ([`../12_AGENT_INTEGRATION/`](../12_AGENT_INTEGRATION/AGENT_INTEGRATION_OVERVIEW.md)), паспорт поверхностей управления, спецификации CLI/API/MCP, модель безопасности и предложение APAE |
| **Целевой Python/FastAPI каркас (`backend/`)** | `IMPLEMENTED` (каркас) | Модули подготовлены в `backend/app/`; в контейнере AI Studio на порту 3000 не исполняются (работает Node/Express) |
| **AI-классификация (M2)** | `NOT IMPLEMENTED` (`PLANNED`) | Выключено (`FACTORY_EXTERNAL_AI_ENABLED=false`) |
| **Universal Android Runtime (M3) & APK Builder (M4)** | `NOT IMPLEMENTED` (`PLANNED`) | Зарезервированы только пустые контуры `android-runtime/` и `apk-builder/` со спецификациями |

---

## 2. Подтверждённые показатели последней проверки

- **Модульные тесты (`tsx --test`):** **`50/50` пройдено** (`0` ошибок, `0` пропусков) по 12 тестовым наборам (включая `pdfInspector50mb`, `desktopStoragePaths`, `desktopSecurity`, `libraryCatalog`, `tocNavigation`, `m1_4_p0`, `m1_4_p1`, `bpkgBuilder`).
- **Сборка и типизация:** `tsc --noEmit` (`npm run lint`), `vite build` (`npm run build`) и упаковка `npm run pack:linux` проходят без ошибок.
- **Бенчмарк масштабирования PDF:** проверены тиры 10 МБ (2.9 с), 25 МБ (2.2 с), 40 МБ (3.2 с), 50 МБ (3.6 с) со сборкой валидных .bpkg; отклонение >50 МБ подтверждено с кодом `FILE_TOO_LARGE`.
- **Живые HTTP E2E проверки:** подтверждены `206 Partial Content`, `416`, `400` на path traversal, `/api/reader/:bookId/coverage`, `/api/extraction/.../crop` (PNG `716x247`), пауза/возобновление `/api/jobs/:bookId/run` (`12/24 → 24/24`), сборка/валидация `.bpkg` (`valid: true`), совместимость `search.db` в Node.js `node:sqlite` и Python `sqlite3`, автосохранение `Book Project` (`/api/projects/:bookId`).
- **Браузерная проверка (`playwright-cli`, `1440×900` и `1366×768`):** подтверждены главный экран `Library` (Grid/List, Empty State, разделение тестового эталона), реальный импорт и удаление PDF, переходы по оглавлению (`7. Основы динамики`, `8.2. Третий закон Ньютона и связанные тела`), локальная прокрутка без скролла окна, обратная синхронизация на `1. Введение`, переключение `Literata`/`Georgia`/`Arial` и тем `Светлая`/`Тёмная`/`Сепия` (без изменения `Оригинал PDF`), восстановление настроек и позиции после перезагрузки, а также `Processing`, `Diagnostics` и `Settings` (`Errors: 0, Warnings: 0`).
- **Подробные отчёты:** [`../05_VERIFICATION/BRN_OPEN_DEVELOPMENT_AND_AIA_FOUNDATION_REPORT.md`](../05_VERIFICATION/BRN_OPEN_DEVELOPMENT_AND_AIA_FOUNDATION_REPORT.md), [`../05_VERIFICATION/M1_4_IMPLEMENTATION_REPORT.md`](../05_VERIFICATION/M1_4_IMPLEMENTATION_REPORT.md), [`../05_VERIFICATION/M1_4_TEST_REPORT.md`](../05_VERIFICATION/M1_4_TEST_REPORT.md), [`../11_DISTRIBUTION/LINUX_PACKAGING_EXPERIMENT_REPORT.md`](../11_DISTRIBUTION/LINUX_PACKAGING_EXPERIMENT_REPORT.md), [`../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md`](../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md).

---

## 3. Честные ограничения и открытые блокеры

1. **Контейнерные ограничения OCR:** без локальной Linux-среды с `python3.11-venv`, `tesseract-ocr` (`rus`/`ukr`/`eng`) и `ocrmypdf` невозможно завершить сравнительный бенчмарк `M1.4-B`.
2. **Незакрытый аудит M0.2.1:** схемы `schemas/bookpackage/` заморожены с 12 открытыми замечаниями (`ISS-01`..`ISS-12`).
3. **Непереданные внешние архивы:** 5 ZIP-архивов старых репозиториев (`BOOK-NAV*`, `Document-Navigator*`) и документы `Independent Architecture Proposal` / `Architecture Review R2` отсутствуют в рабочем пространстве (см. [`../07_HISTORY/SOURCE_MATERIALS.md`](../07_HISTORY/SOURCE_MATERIALS.md)).
4. **Лицензия репозитория:** файл `LICENSE` ещё не выбран владельцем (рекомендованы `Apache-2.0` или `MIT`).

---

## 4. Рекомендуемая следующая контрольная точка

1. **На локальной Linux-машине:** завершить `M1.4-B` (прогон `OCRmyPDF + Tesseract` и `Docling CPU-only` на фикстуре и сканах из [`../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md`](../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md)).
2. **Согласование владельцем:** решения по `M0.2.1` (`SCHEMA_ISSUES.md`) и выбор лицензии (`Apache-2.0` / `MIT`).
3. **Этап `M1.5` и UI Phase 3:** подключить локальный `OcrAdapter`, собрать эталонный `.bpkg` (`M0.3`) на реальной 15–30 стр. книге, провести стресс-тест на 300–800 страницах и реализовать UI Phase 3 (углублённая интеграция очереди заданий `Processing` и расширенное редактирование TOC).
