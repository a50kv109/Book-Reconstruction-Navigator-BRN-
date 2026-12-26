# Архитектурный обзор (Architecture Overview) — BRN

**Проект:** Book Reconstruction Navigator (`BRN`)  
**Дата:** 2026-12-26  
**Статус документа:** `VERIFIED` (отражает реальную кодовую базу после этапов M1.4-A и UI Phase 1–2)

---

## 1. Принцип честного разделения кода и планов

В рабочей кодовой базе BRN строго различаются:
1. **Работающее ядро и настольная веб-оболочка (`VERIFIED`)** — исполняемый код на Node.js 22 / TypeScript / Express / React 19 / Vite 6 / Tailwind CSS 4.
2. **Подготовленные каркасы (`IMPLEMENTED` как каркас, не активны в контейнере)** — локальные Python/FastAPI модули в `backend/` и Docker-конфигурация в `docker/`.
3. **Предлагаемые и следующие этапы (`PROPOSED` / `PLANNED`)** — углублённый `UI Phase 3` (отдельные экраны обработки, ручная правка TOC), уточнения схем `M0.2.1` (`docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`), `Windows Desktop`.
4. **Зарезервированные будущие контуры (`NOT IMPLEMENTED` / `PLANNED`)** — `android-runtime/` (M3), `apk-builder/` (M4) и AI-классификация `M2`.

---

## 2. Маппинг 5 архитектурных уровней на реальные модули

Порт `3000` обслуживает единый сервер `server.ts`, который в режиме разработки монтирует Vite middleware для SPA на React 19.

### 2.1. Уровень 1 — Application Shell (`src/App.tsx`, `src/components/`)

Реализован в рамках **BRN UI Phase 1 & Phase 2 (`VERIFIED`)**:

| Компонент | Роль | Зависимости / API | Статус |
| --- | --- | --- | --- |
| `src/App.tsx` | Навигационная оболочка (левый sidebar, глобальный поиск `Ctrl+K`, переключение разделов, контекст выбранной книги) | `/api/library/books`, `/api/health`, `AddBookModal` | `VERIFIED` |
| `LibraryView.tsx` + `BookCoverCard.tsx` | Главный экран библиотеки (`Grid`/`List`, фильтры коллекций, разделение пользовательских книг и тестового эталона, удаление) | `src/lib/libraryCatalog.ts`, `/api/library/books` | `VERIFIED` |
| `AddBookModal.tsx` | Модальное окно загрузки PDF и импорта `.bpkg` | `POST /api/intake/upload`, `POST /api/bpkg/import` | `VERIFIED` |
| `ProcessingView.tsx` | Управление этапами извлечения, чанковым checkpoint/resume (`ChunkSize`, пауза/возобновление), сборкой `.bpkg` и эталоном | `/api/jobs/:bookId/run`, `/api/extraction/*`, `/api/bpkg/*` | `VERIFIED` |
| `DiagnosticsView.tsx` | Постраничная диагностика `textCoverageRouter`, просмотр контрактов `SchemasView`, встроенная документация `DocsView`, карта этапов `BacklogView` | `/api/reader/:bookId/coverage`, `/api/schemas`, `/api/docs` | `VERIFIED` |
| `SettingsView.tsx` | Настройки среды, типографики по умолчанию и состояния подсистем | `/api/projects/:bookId`, локальные настройки | `VERIFIED` |

*(Ранние прототипные экраны `OverviewView.tsx`, `PdfIntakeView.tsx`, `PdfStructureView.tsx` сохранены в каталоге как legacy-модули, но основным пользовательским интерфейсом является оболочка Phase 1–2.)*

### 2.2. Уровень 3 — Book Representation (`src/components/BookWorkspaceView.tsx` и др.)

| Компонент / модуль | Роль | Зависимости | Статус |
| --- | --- | --- | --- |
| `BookWorkspaceView.tsx` | Верхняя панель действий книги (переключение книг, сборка/проверка/скачивание `.bpkg`, сохранение проекта) и хост для рабочей области | `DualReaderView.tsx`, `/api/bpkg/*` | `VERIFIED` |
| `DualReaderView.tsx` | Двухпанельное чтение `Оригинал PDF ↔ Читательская версия`, `pdfjs-dist` рендер страниц, двусторонняя синхронизация `bbox`, FTS5-поиск с фильтрами, живые PNG-кропы формул/таблиц, закладки | `ReaderTocPanel.tsx`, `ReaderStylePanel.tsx`, `tocNavigation.ts`, `/api/reader/*` | `VERIFIED` |
| `ReaderTocPanel.tsx` | Боковая панель оглавления (разворачиваемое/сворачиваемое дерево, скрытие без изменения ширины читалки, сдвиг панелей, отслеживание видимой главы `activeTocEntryId`) | `src/lib/reader/tocNavigation.ts` | `VERIFIED` |
| `ReaderStylePanel.tsx` | Настройки шрифтов (`Literata` оффлайн из `@fontsource/literata`, `Georgia`, `Arial`), размера, межстрочного интервала, тем `Светлая`/`Тёмная`/`Сепия`, переключения колонтитулов | `project.json` (`/api/projects/:bookId`) | `VERIFIED` |

### 2.3. Уровни 2, 4 и 5 — Серверный и чистый TypeScript-слой (`server.ts`, `src/lib/`)

| Уровень | Модуль / директория | Ответственность | Статус |
| --- | --- | --- | --- |
| **2. Book Processing** | `server.ts` | REST API (`/api/health`, `/api/library/*`, `/api/intake/*`, `/api/extraction/*`, `/api/reader/*`, `/api/bpkg/*`, `/api/jobs/*`, `/api/projects/*`, `/api/schemas`, `/api/docs`, `/api/test-book/*`), path confinement (`isInsideDir`) | `VERIFIED` |
| **2. Book Processing** | `src/lib/pdfInspector.ts` | Проверка сигнатуры `%PDF-`, `xref`/`%%EOF`, SHA-256, базовая инспекция метаданных | `VERIFIED` |
| **2. Book Processing** | `src/lib/extraction/` | `pdfExtractionEngine.ts` + `pdfOutlineExtractor.ts` (`pdfjs-dist` + Ghostscript), `textCoverageRouter.ts`, `languageDetector.ts`, `anchorService.ts`, `structureClassifier.ts`, `coordinateNormalizer.ts` | `VERIFIED` |
| **2. Book Processing** | `src/lib/jobs/jobProgressStore.ts` | Чанковый checkpoint/resume обработки в `storage/jobs/<book_id>/progress.json` с привязкой к `source_sha256` и `processor_version` | `VERIFIED` |
| **2. Book Processing** | `src/lib/reader/` | Построение `Reader Representation` (`readerBuilder.ts`), навигация и сопоставление TOC (`tocNavigation.ts`), консервативная дегифенация (`textNormalizer.ts`), разметка колонтитулов (`runningHeaderDetector.ts`), чистый Node.js PNG-кроп (`cropService.ts`) | `VERIFIED` |
| **2. Book Processing** | `src/lib/http/rangeStreaming.ts` | Потоковая отдача PDF (`200`, `206 Partial Content`, `416`, `HEAD`) через `fs.createReadStream` без загрузки файла в RAM | `VERIFIED` |
| **2. Book Processing** | `src/lib/testBookGenerator.ts` | Генератор синтетического 24-страничного учебного PDF (`examples/fixtures/intro_mechanics_test_book.pdf`) | `VERIFIED` |
| **4. BookPackage** | `src/lib/bpkg/` & `src/lib/bookPackageValidator.ts` | Сборка, чтение и импорт `.bpkg` (`bpkgBuilder.ts`, `bpkgReader.ts`), защита ZIP от zip-bomb/zip-slip (`safeZip.ts`), индекс `search.db` на `node:sqlite` FTS5 (`searchIndexBuilder.ts`), валидация схем M0.2 | `VERIFIED` |
| **5. User Data** | `src/lib/project/bookProjectStore.ts` & `src/lib/libraryCatalog.ts` | Изолированное чтение/запись `storage/projects/<book_id>/project.json` (закладки, заметки, тема, шрифт, `hideRunningHeaders`, `last_char_offset`) и каталог библиотеки | `VERIFIED` |

---

## 3. Архитектура хранения данных и изоляция слоёв

Хранилище на диске жёстко разделено на независимые каталоги (все рабочие каталоги `data/` и `storage/` исключены из Git через `.gitignore`):

| Каталог / артефакт | Уровень BRN | Политика доступа |
| --- | --- | --- |
| `data/uploads/` (и `source.pdf`) | Уровень 2 (вход) | **Immutable (Read-Only после приёма)** |
| `storage/extractions/<book_id>/` | Уровень 2 (артефакты) | Производный кэш (`extraction.json`, `pages/*.png`, `assets/*.png`) |
| `storage/jobs/<book_id>/progress.json` | Уровень 2 (задания) | Атомарная перезапись (`tmp + rename`) |
| `storage/reader-cache/<book_id>/reader-doc.json` | Уровень 3 (представление) | Производный кэш `Reader Representation` (формат `1.4.0`) |
| `storage/packages/<book_id>.bpkg` | Уровень 4 (`.bpkg`) | **Immutable (Read-Only пакет)** |
| `storage/projects/<book_id>/project.json` | Уровень 5 (`User Data`) | **Read-Write (данные пользователя)** |
| `schemas/bookpackage/*.schema.json` | Уровень 4 (контракт) | **Заморожены до этапа `M0.2.1`** |

---

## 4. Адаптерная модель для внешних инструментов (итог M1.3)

По результатам исследования M1.3 ([`../09_RESEARCH/M1_3_RECOMMENDATIONS.md`](../09_RESEARCH/M1_3_RECOMMENDATIONS.md)) ядро BRN не поглощает сторонние ML/Python-фреймворки. Все тяжёлые внешние инструменты подключаются исключительно через 6 узких контрактов (CLI / субпроцесс / JSON):

| Точка расширения | Текущая базовая реализация (`VERIFIED`) | Планируемый / опциональный внешний адаптер | Статус внешнего адаптера |
| --- | --- | --- | --- |
| `PdfExtractionAdapter` | `pdfjs-dist` + Ghostscript (`src/lib/extraction/`) | `PyMuPDF` (`backend/app/pdf_extraction/`) / `docling-parse` | `backend/` — каркас (`NOT VERIFIED` в контейнере) |
| `OcrAdapter` | `textCoverageRouter` помечает `run_ocr` / `redo_ocr` без искажения данных | `OCRmyPDF + Tesseract` (`rus`/`ukr`/`eng` CLI) | `NOT IMPLEMENTED` / `NOT VERIFIED` (пакетов нет в контейнере) |
| `StructureAdapter` | `readerBuilder.ts` + `tocNavigation.ts` + `runningHeaderDetector.ts` | Опционально `Docling` (layout) | `NOT VERIFIED` |
| `FormulaAdapter` | Unicode-подсказка + **обязательный PNG-кроп** (`cropService.ts`) | Внешний LaTeX OCR с fallback на кроп | `PLANNED` (P3) |
| `TableAdapter` | Эвристики + PNG-кроп оригинала | Геометрический парсер / `Docling TableFormer` | `PLANNED` (P2) |
| `ReaderRenderAdapter` | React `DualReaderView.tsx` | Нативный `Android Runtime` (`Kotlin`/`Compose`/`Room`) | `NOT IMPLEMENTED` (`PLANNED` M3) |

---

## 5. Целевые платформы и зарезервированные контуры

- **Linux Desktop (`VERIFIED`):** текущая основная среда разработки и работы пользователя (Node.js 22 + Express + React SPA + Ghostscript).
- **Windows Desktop (`PLANNED`):** следующий настольный контур поверх тех же HTTP API, `.bpkg` и SPA-компонентов (после стабилизации OCR-адаптеров и M1.5).
- **`backend/` (`IMPLEMENTED` как каркас, не запущен на порту 3000):** содержит FastAPI-структуру и PyMuPDF-модуль (`backend/app/pdf_extraction/`) для локальной разработки с Python 3.11+ и `fitz`. В текущем контейнере не запускается.
- **`android-runtime/` (`NOT IMPLEMENTED`, `PLANNED` M3):** зарезервирован для будущего мобильного клиента (`Kotlin` + `Jetpack Compose` + `Material 3` + `Room` + `SQLite FTS5`).
- **`apk-builder/` (`NOT IMPLEMENTED`, `PLANNED` M4):** зарезервирован для будущего сборочного конвейера APK (`Gradle` + `Android SDK`).
- **AI-классификация (`M2`, `NOT IMPLEMENTED`):** выключена флагом `FACTORY_EXTERNAL_AI_ENABLED=false`; любые будущие LLM-вызовы требуют явного согласия пользователя и обязательной проверки каждого якоря по физическому PDF.

---

## 6. Межмодульные правила безопасности

1. Строгая проверка идентификаторов (`book_id`, имена файлов) и границ каталогов (`isInsideDir`).
2. Отсутствие shell-интерполяции при работе с кропами (чистый `node:zlib` PNG pipeline в `cropService.ts`) и PDF-потоком (`fs.createReadStream`).
3. Заголовок `X-Content-Type-Options: nosniff` на выдаче PDF и PNG-кропов.
4. Защита от zip-bomb (ограничение числа файлов, суммарного распакованного размера и коэффициента сжатия), запрет symlink и path traversal в `.bpkg` (`safeZip.ts`).
5. Параметризованные SQLite-запросы в `searchIndexBuilder.ts` и безопасный рендер подсветки поиска `<mark>` через React-узлы без `dangerouslySetInnerHTML`.

---

## Связанные документы

- Карта модулей (ранняя спецификация): [`MODULES.md`](MODULES.md)
- Потоки данных: [`DATA_FLOW.md`](DATA_FLOW.md)
- Стек технологий: [`TECHNOLOGY_STACK.md`](TECHNOLOGY_STACK.md)
- Изменения этапа M1.4: [`../08_ARCHITECTURE/M1_4_ARCHITECTURE_CHANGES.md`](../08_ARCHITECTURE/M1_4_ARCHITECTURE_CHANGES.md)
- Аудит лицензий и зависимостей: [`../09_RESEARCH/LICENSE_AND_DEPENDENCY_AUDIT.md`](../09_RESEARCH/LICENSE_AND_DEPENDENCY_AUDIT.md)
