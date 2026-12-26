# Дорожная карта развития — Book Reconstruction Navigator (BRN)

**Проект:** Book Reconstruction Navigator (`BRN`)  
**Дата актуализации:** 2026-12-26  
**Статус документа:** `VERIFIED` (отражает реальное прохождение этапов M0–M1.4 и честный план следующих шагов)

---

## 1. Легенда статусов

- **`VERIFIED`** — этап реализован в коде и подтверждён тестами/проверками.
- **`IMPLEMENTED`** — реализовано в репозитории (требует отдельной проверки сценария).
- **`PARTIAL`** — часть подзадач выполнена и подтверждена, но критическая часть (например, внешние OCR-движки в M1.4-B) ещё не завершена.
- **`PROPOSED`** — подготовлено предложение/дизайн-концепция, ожидает утверждения владельца.
- **`PLANNED`** — утверждённый этап дальнейшей работы, разработка не начата.
- **`NOT IMPLEMENTED` / `NOT VERIFIED`** — код отсутствует или проверка невозможна в текущей среде.

---

## 2. Сводная карта этапов (M0 → M4)

| Этап | Название | Статус | Ключевые результаты и артефакты |
| --- | --- | --- | --- |
| **Bootstrap + M0.2** | Инвентаризация и контракт `BookPackage` | `VERIFIED` | 6 замороженных схем `schemas/bookpackage/`, валидатор, `SCHEMA_ISSUES.md` (`ISS-01`..`ISS-12`), веб-каркас, `backend/` каркас |
| **PDF Intake** | Приём PDF и эталонная книга | `VERIFIED` | `POST /api/intake/upload`, SHA-256 дедупликация, 24-стр. тестовый PDF `15d6c47d...102b6`, 12/12 базовых тестов |
| **M1.1** | Структурное извлечение PDF | `VERIFIED` | `pdfjs-dist` + Ghostscript: 24 стр., 349 блоков, 7 PNG-изображений, нормализованный `bbox`, якоря |
| **M1.2** | Dual Representation, FTS5 и `.bpkg` | `VERIFIED` | Двухпанельное чтение, многоисточниковое TOC (`ambiguous`), SQLite FTS5 `search.db`, `.bpkg` Builder/Verifier/Importer, изоляция `Book Project` (`23/23` тестов) |
| **M1.3** | Внешние инструменты и лицензии | `VERIFIED` (исследование) | 5 исследовательских документов в `docs/09_RESEARCH/`, адаптерная модель из 6 интерфейсов, выбор `OCRmyPDF` и `Docling` кандидатами |
| **M1.4-A** | Укрепление ядра (Foundation Hardening) | `VERIFIED` | HTTP Range (`206`), `textCoverageRouter` (выявил дефект стр. 6 `\u0000`), чанковый checkpoint/resume, дегифенация, разметка колонтитулов, FTS5 (`ё→е`, `bm25`, `node_type`), PNG-кропы формул/таблиц, `last_char_offset` (`31/31` тестов, Playwright `0` ошибок) |
| **M1.4-B** | Сравнительный OCR-бенчмарк | `PARTIAL` / `NOT VERIFIED` | Замерен baseline (`2 656 мс`, `539 МБ` RSS, 3 скан-фикстуры); **`OCRmyPDF + Tesseract` и `Docling` — `NOT TESTED`** из-за отсутствия пакетов в контейнере |
| **BRN Formalization** | Оформление платформы BRN | `VERIFIED` (текущий этап) | Единый `README.md`, `docs/README.md`, устав, глоссарий, журнал решений, шаблоны `.github/`, интеграция `docs/10_UI_UX/` |
| **UI/UX Redesign (Phase 1)** | Оболочка BRN и `Library` (`Library`, `Book Workspace`, `Processing`, `Diagnostics`, `Settings`) | `VERIFIED` | Реализована оболочка BRN, реальный каталог с разделением эталона, импорт PDF через `Add Book`, `34/34` тестов, браузерная проверка `0` ошибок ([`BRN_UI_IMPLEMENTATION_PHASE_1.md`](../08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md)) |
| **UI/UX Redesign (Phase 2)** | Структурная навигация TOC, синхронизация и опыт чтения | `VERIFIED` | Закреплённое дерево TOC с активным маркером, двусторонняя синхронизация с PDF без прокрутки `window`, оффлайн-шрифты (`Literata`/`Georgia`/`Arial`), темы Light/Dark/Sepia и сохранение позиции (`39/39` тестов, браузерная проверка `0` ошибок, [`BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md`](../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md)) |
| **Linux Packaging & Distribution** | Настольная упаковка (.deb, AppDir, XDG, Cinnamon) | `BUILT` / `IMPLEMENTED` | Собраны `.deb` (15.4 МБ) и `AppDir`, изолирован лаунчер с loopback-токеном и XDG-каталогами, составлен чек-лист 15 тестов для Mint 22.3 ([`../11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md`](../11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md)) |
| **AIA 0.1 (Agent Integration & 50MB Scale)** | Архитектура интеграции с ИИ-агентами и масштабирование | `VERIFIED` / `IMPLEMENTED` | Лимит PDF расширен до 50 МБ (до 200 МБ через env), BPKG до 160 МБ. Проверена шкала 10/25/40/50 МБ. Комплект 8 документов архитектуры агентов, паспорт поверхностей, CLI/API/MCP спецификации, модель безопасности и предложение APAE |
| **AIA 0.2 (Agent CLI Prototype)** | Консольный интерфейс `brn` для скриптов и агентов | `PLANNED` | Разработка `bin/brn-cli.mjs` с поддержкой `--json`, кодов возврата 0..7 и тестов |
| **M1.5 + UI Phase 3** | Завершение M1.4-B, M0.2.1/M0.3, пакетный `Processing` | `PLANNED` | Прогон `OCRmyPDF`/`Docling` на Linux-машине, закрытие `ISS-01..12` (`M0.2.1`), сборка `M0.3` `.bpkg` на реальной книге, стресс-тест 300–800 стр., очередь заданий `Processing` и инспектор `BookNode` |
| **AIA 0.3 – AIA 0.5** | OpenAPI 3.1, MCP Server, Human-in-the-Loop Write Gates | `PROPOSED` | Развитие агентной интеграции: стандартизованный REST API, запуск MCP сервера со stdio, подтверждение правок человеком |
| **M2** | Book Intelligence (Классификация и связи) | `PLANNED` | Multi-label классификация (`rule_based` + опциональный Gemini по явному согласию), `relations.json` с проверкой каждого якоря по PDF |
| **M3** | Universal Android Runtime | `NOT IMPLEMENTED` (`PLANNED`) | `Kotlin` + `Jetpack Compose` + `Material 3` + `Room`, чтение `.bpkg`, `Reflow` и `Original PDF`, проверка `package-integrity.json` |
| **M4** | APK Builder | `NOT IMPLEMENTED` (`PLANNED`) | Шаблон Gradle / Android SDK для упаковки конкретного `.bpkg` и метаданных в самостоятельный APK |

---

## 3. Детальный фокус ближайших этапов

### 3.1. Завершение M1.4-B (внешний OCR-бенчмарк на локальном Linux)
- Подготовить изолированный Linux-стенд с `python3.11-venv`, `tesseract-ocr` (`rus`, `ukr`, `eng`), `ocrmypdf` и (опционально) `docling`.
- Провести сравнительные замеры (CER/WER, скорость на страницу, пиковый RAM, качество таблиц и формул) на 6 страницах эталона и 3 растрированных сканах из `M1_4_OCR_BENCHMARK_RESULTS.md`.
- По результатам подключить внешний `OcrAdapter` к маршрутам `run_ocr` и `redo_ocr`, которые уже вычисляет `textCoverageRouter`.

### 3.2. Этап M1.5 — Контракт, эталон и Desktop Runtime
1. **Закрыть `M0.2.1`:** принять решения по 12 замечаниям из `docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md` (включая `ISS-01` пустой `text_anchor`, `ISS-02` порядок координат `bbox`, `ISS-03` `evidence_anchor` в `relations.schema.json`).
2. **Эталон `M0.3`:** собрать и автономно провалидировать `.bpkg` для реальной цифровой книги (15–30 стр.) без облачных вызовов.
3. **Настольный UI (`Linux Desktop First`, Phase 2):** после завершённой Phase 1 (`Library & Application Shell`) выполнить углублённую проработку `Book Workspace` и очереди заданий `Processing` согласно [`../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`](../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md).
4. **Масштаб и P2-улучшения:** проверить производительность на длинных книгах (300–800 страниц), внедрить геометрическую сегментацию колонок (XY-cut), геометрический парсинг таблиц и вычисление `page_offset`.

### 3.3. Этапы M2–M4 (Интеллект книги и Android)
- **M2 (`PLANNED`):** детерминированная multi-label классификация и опциональный AI-анализ с жёстким правилом: ни одна страница или координата не принимается без верификации по физическому PDF.
- **M3–M4 (`NOT IMPLEMENTED`):** перенос накопленного стабильного контракта `.bpkg` в `Universal Android Runtime` (`android-runtime/`) и автоматическую сборку APK (`apk-builder/`).

---

## Связанные документы

- Текущий статус: [`PROJECT_STATUS.md`](PROJECT_STATUS.md)
- Историческая версия карты (архивная преемственность): [`ROADMAP.md`](ROADMAP.md)
- Реестр задач: [`IMPLEMENTATION_BACKLOG.md`](IMPLEMENTATION_BACKLOG.md)
- Итоги M1.4-B: [`../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md`](../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md)
