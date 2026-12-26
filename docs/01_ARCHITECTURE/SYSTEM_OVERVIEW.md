# Обзор системы — Book Reconstruction Navigator (BRN)

**Проект:** Book Reconstruction Navigator (`BRN`)  
**Дата:** 2026-12-26  
**Статус документа:** `VERIFIED` (описывает 5 архитектурных уровней, реальную модель системы и фактический статус контуров после UI Phase 1–2)

---

## 1. Пять архитектурных уровней BRN

**Book Reconstruction Navigator (BRN)** разделён на пять чётких уровней ответственности, отделяющих оболочку пользователя от конвейера обработки, модели представления книги, переносимого пакета и персональных данных читателя:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Уровень 1. Application Shell                                   [VERIFIED]   │
│ Library · Book Workspace · Processing · Diagnostics · Settings               │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │ REST API + SSE/HTTP Range (порт 3000)
┌───────────────────────────────────────▼──────────────────────────────────────┐
│ Уровень 2. Book Processing (BOOK-TO-APP Factory)  [VERIFIED / OCR PARTIAL]   │
│ PDF Intake ─▶ Coverage Router ─▶ Extraction (pdfjs+gs) ─▶ Chunked Jobs       │
│ ─▶ TextNormalizer + RunningHeaders + Reader/TOC Builder ─▶ FTS5 + BPKG       │
│   (Внешние адаптеры OCRmyPDF/Tesseract и Docling: NOT VERIFIED в контейнере) │
└───────────────────┬───────────────────────────────────────┬──────────────────┘
                    │                                       │
┌───────────────────▼──────────────────┐   ┌────────────────▼─────────────────┐
│ Уровень 3. Book Representation       │   │ Уровень 4. BookPackage (.bpkg)   │
│                         [VERIFIED]   │   │           [VERIFIED M0.2 / Full] │
│ - Original PDF (HTTP Range stream)   │   │ - Read-Only переносимый ZIP      │
│ - Reader Representation (блоки/стиль)│   │ - JSON-слои по контракту M0.2    │
│ - Dual Sync (клик <-> bbox, scroll) │   │ - search.db (SQLite FTS5, ё→е)   │
│ - Live PNG Crops формул и таблиц     │   │ - assets/, source.pdf, integrity │
│ - Боковое дерево TOC (сдвиг/переходы)│   │ - Защита ZIP-bomb и ZIP-slip     │
└───────────────────┬──────────────────┘   └────────────────┬─────────────────┘
                    └───────────────────┬───────────────────┘
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│ Уровень 5. User Data (Book Project)                            [VERIFIED]   │
│ storage/projects/<book_id>/project.json (изолировано от .bpkg):              │
│ позиция (page, node_id, char_offset), закладки, заметки, тема, шрифт, TOC    │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Подробная карта 5 уровней и 7 логических подсистем

### 2.1. Пять уровней архитектуры

| Уровень | Назначение | Текущий статус | Реализация в кодовой базе |
| --- | --- | --- | --- |
| **1. Application Shell** | Каркас приложения, библиотека книг, рабочее пространство, очередь обработки, диагностика и настройки | `VERIFIED` (Phase 1–2) | `src/App.tsx`, `LibraryView.tsx`, `BookWorkspaceView.tsx`, `ProcessingView.tsx`, `DiagnosticsView.tsx`, `SettingsView.tsx` |
| **2. Book Processing (`BOOK-TO-APP Factory`)** | Приём PDF, диагностика покрытия, чанковая обработка с паузой/возобновлением, извлечение структуры, дегифенация, индексация FTS5 и сборка `.bpkg` | `VERIFIED` (цифровые PDF); `PARTIAL` (внешний OCR `NOT VERIFIED`) | `server.ts`, `src/lib/pdfInspector.ts`, `src/lib/extraction/`, `src/lib/jobs/`, `src/lib/reader/readerBuilder.ts`, `src/lib/reader/textNormalizer.ts` |
| **3. Book Representation** | Двустороннее представление `Original ↔ Reader`, синхронизация `bbox`, боковая панель TOC, типографика и живые кропы формул/таблиц | `VERIFIED` (Phase 2) | `DualReaderView.tsx`, `ReaderTocPanel.tsx`, `ReaderStylePanel.tsx`, `src/lib/reader/tocNavigation.ts`, `src/lib/reader/cropService.ts`, [`../08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md`](../08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md) |
| **4. BookPackage (`.bpkg`)** | Переносимый неизменяемый ZIP-контейнер книги (манифесты M0.2, `search.db`, `assets/`, `source.pdf`, `package-integrity.json`) | `IMPLEMENTED` / `VERIFIED` (профиль `full`); M0.2.1 `PLANNED` | `schemas/bookpackage/`, `src/lib/bpkg/`, `src/lib/bookPackageValidator.ts`, [`../02_BOOKPACKAGE/BOOKPACKAGE_CONTRACT.md`](../02_BOOKPACKAGE/BOOKPACKAGE_CONTRACT.md) |
| **5. User Data (`Book Project`)** | Независимое чтение/запись пользовательской позиции, тем `Light/Dark/Sepia`, шрифтов, закладок, заметок и правок TOC | `VERIFIED` | `src/lib/project/bookProjectStore.ts`, `storage/projects/<book_id>/project.json` |

### 2.2. Сквозные подсистемы и будущие целевые платформы

| Подсистема / платформа | Назначение | Текущий статус | Где расположено / описано |
| --- | --- | --- | --- |
| **Linux Desktop** | Основной настольный контур (текущий веб-интерфейс на Node.js 22 + Express + React 19 + Ghostscript) | `VERIFIED` (веб-оболочка Phase 1–2); нативная обёртка/Phase 3 `PLANNED` | `server.ts`, `src/`, [`../08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md`](../08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md), [`../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md`](../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md) |
| **Windows Desktop** | Портирование настольной среды поверх того же API и пакета `.bpkg` | `PLANNED` | Дорожная карта [`../00_PROJECT/DEVELOPMENT_ROADMAP.md`](../00_PROJECT/DEVELOPMENT_ROADMAP.md) |
| **Android Runtime & APK Builder** | Автономное мобильное приложение-читалка на `Kotlin`/`Compose`/`Room` и генератор APK | `NOT IMPLEMENTED` (`PLANNED` M3–M4) | `android-runtime/` и `apk-builder/` (резерв), [`../04_ANDROID_RUNTIME/RUNTIME_ARCHITECTURE.md`](../04_ANDROID_RUNTIME/RUNTIME_ARCHITECTURE.md), [`../05_APK_BUILDER/BUILD_ARCHITECTURE.md`](../05_APK_BUILDER/BUILD_ARCHITECTURE.md) |
| **AI Classification (M2)** | Семантическая классификация и связи между узлами книги с обязательной проверкой якорей | `NOT IMPLEMENTED` (`PLANNED` M2, выключено флагом `FACTORY_EXTERNAL_AI_ENABLED=false`) | [`../03_FACTORY/CLASSIFICATION.md`](../03_FACTORY/CLASSIFICATION.md) |

---

## 3. Сквозной поток обработки и чтения книги

1. **Приём (Intake):** пользователь добавляет книгу через интерфейс `AddBookModal` или `POST /api/intake/upload`. Система проверяет сигнатуру `%PDF-`, структуру `xref`/`%%EOF`, размер файла и вычисляет SHA-256 (`book_<первые 16 hex-символов SHA-256>`).
2. **Диагностика покрытия и чанковый запуск:** `textCoverageRouter` анализирует каждую страницу (`digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`, `unknown`). Чанковый обработчик (`storage/jobs/<book_id>/progress.json`) позволяет ставить прогон на паузу и возобновлять только незавершённые страницы.
3. **Реконструкция (`Extraction` и `Reader Build`):**
   - `pdfjs-dist` и Ghostscript извлекают текстовые блоки, координаты `bbox [x0, y0, x1, y1]`, шрифты, контур PDF и изображения;
   - `textNormalizer` выполняет консервативную дегифенацию с сохранением исходного `raw_text` и аудитом смещений;
   - `runningHeaderDetector` помечает колонтитулы и номера страниц через `role_tag`, не удаляя их из данных;
   - `readerBuilder` и `pdfOutlineExtractor` согласуют PDF-закладки, печатное оглавление и заголовки, честно отмечая конфликты статусом `ambiguous`.
4. **Индексация и упаковка (`.bpkg`):**
   - `searchIndexBuilder` строит переносимую БД `search.db` (SQLite FTS5 `unicode61`, `documents.search_body` с `ё → е`, веса `bm25()`);
   - `bpkgBuilder` формирует ZIP-пакет `.bpkg` с манифестами M0.2, ресурсами `assets/`, `source.pdf` и `package-integrity.json`.
5. **Работа пользователя (`Book Workspace` + `User Data`):**
   - `GET /api/reader/:bookId/source.pdf` отдаёт оригинал потоково с HTTP Range (`206 Partial Content`);
   - `BookWorkspaceView` объединяет `DualReaderView`, `ReaderTocPanel` и `ReaderStylePanel`: переход по оглавлению скроллит `Reader` и переключает страницу PDF, клик по блоку подсвечивает `bbox` на странице `Original` (и наоборот), а сложные формулы и таблицы могут подгрузить живой PNG-кроп (`GET .../crop`);
   - позиция чтения (`{ last_page_index, last_node_id, last_char_offset }`), закладки, заметки, тема и шрифт сохраняются отдельно в `storage/projects/<book_id>/project.json`.

---

## 4. Роль BookPackage (`.bpkg`) как границы независимости

`BookPackage (.bpkg)` служит жёстким контрактом между конвейером подготовки книги (**BOOK-TO-APP Factory**) и любыми клиентами чтения (**Linux/Windows Desktop**, будущий **Android Runtime**):

- **Обновление клиента не требует переразбора PDF:** улучшения читалки или сборка нового Android Runtime работают с уже собранным `.bpkg`.
- **Версионирование разделено:** формат пакета версионируется по `manifest.json → schema_version` (SemVer), а пользовательские данные (`project.json` / будущий `Room`) привязываются по `(book_id, node_id)`.
- **Самодостаточность и проверка:** любой клиент обязан уметь проверить `package-integrity.json` и открыть `search.db` стандартным SQLite без сетевых запросов и Python/ML-зависимостей.

---

## 5. Историческая преемственность документации

На начальном этапе проект развивался под именем **BOOK-TO-APP Factory** (см. [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) и [`../00_PROJECT/PROJECT_OVERVIEW.md`](../00_PROJECT/PROJECT_OVERVIEW.md)). С формализацией **Book Reconstruction Navigator (BRN)** подсистема `BOOK-TO-APP Factory` занимает своё точное место на уровне обработки и упаковки книг внутри единой платформы BRN без утраты прежних схем и спецификаций.

---

## Связанные документы

- Детальная программная архитектура: [`ARCHITECTURE_OVERVIEW.md`](ARCHITECTURE_OVERVIEW.md)
- Потоки данных: [`DATA_FLOW.md`](DATA_FLOW.md)
- Стек технологий: [`TECHNOLOGY_STACK.md`](TECHNOLOGY_STACK.md)
- Архитектура Dual Representation: [`../08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md`](../08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md)
- Реализация UI Phase 1 и Phase 2: [`../08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md`](../08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md) · [`../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md`](../08_UI_UX/BRN_PHASE_2_TOC_AND_READER_EXPERIENCE.md)
- Контракт BookPackage: [`../02_BOOKPACKAGE/BOOKPACKAGE_CONTRACT.md`](../02_BOOKPACKAGE/BOOKPACKAGE_CONTRACT.md)
