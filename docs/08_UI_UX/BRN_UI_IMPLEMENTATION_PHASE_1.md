# Book Reconstruction Navigator (BRN) — UI Implementation Phase 1

**Статус:** `VERIFIED` (реализовано в рабочей кодовой базе и проверено в headless Chromium на `http://localhost:3000`)  
**Дата фиксации:** 2026-12-26  
**Основание:** [`../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`](../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md) и [`../10_UI_UX/mockups/01_library.png`](../10_UI_UX/mockups/01_library.png)

> **Примечание о путях документации:** в исходном брифе дизайн-концепция упоминалась по пути `docs/08_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`, однако фактический дизайн-пакет и 4 HTML/PNG-макета находятся в [`../10_UI_UX/`](../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md). Настоящий отчёт размещён по точному запрошенному пути `docs/08_UI_UX/BRN_UI_IMPLEMENTATION_PHASE_1.md`.

---

## 1. Цель и результат Phase 1

В рамках Phase 1 инженерная панель прототипа (`OverviewView`) заменена на полноценную настольную оболочку **Book Reconstruction Navigator (`BRN`)** с домашним экраном **Library** и сохранением **BOOK-TO-APP Factory** в роли подсистемы приёма, извлечения структуры и сборки `.bpkg`.

Ключевые результаты:
1. Главный экран по умолчанию — **Library** (спокойная светлая палитра Linux Desktop `#f3f4f6` / `#ffffff` / `#f8f9fb` / `#dfe3e8` / `#161b22` / `#1e40af`, без декоративных плашек и ложных счётчиков).
2. Реализована единая оболочка приложения: верхняя панель (`BRN` · `Book Reconstruction Navigator`, глобальный поиск `Ctrl+K`, кнопка `Add Book`) и левый сайдбар (`Library`, `Book Workspace`, `Processing`, коллекции с реальными счётчиками, `Diagnostics`, `Settings`, подпись подсистемы `BOOK-TO-APP Factory`).
3. Каталог строится исключительно из реальных API (`/api/intake/files`, `/api/extraction/results`, `/api/bpkg/list`, `/api/projects/:bookId`) **без каких-либо вымышленных демо-карточек**.
4. Синтетическая книга-фикстура (`book_15d6c47d88431813` / SHA-256 `15d6c47d...`) детерминированно отделена от пользовательских книг:
   - раздел **«Ваши книги (N)»** при `N = 0` честно показывает Empty State с кнопкой `Add Book`;
   - эталон отображается в отдельном блоке **«Тестовые материалы и эталон»** с реальной обложкой `page_001.png` и явной пометкой `Тестовый эталон`.
5. Импорт книги через `Add Book` (`POST /api/intake/upload` или импорт `.bpkg` через `POST /api/bpkg/import`) сразу обновляет каталог библиотеки и счётчики сайдбара.

---

## 2. Изменённые и созданные файлы

### Новые файлы
- `src/types/library.ts` — типы секций (`AppSection`), коллекций, сортировки, режимов отображения (`grid`/`list`), карточки `LibraryBook` и настроек `AppUiSettings`.
- `src/lib/libraryCatalog.ts` — чистая логика объединения данных `/api/intake/files`, `/api/extraction/results`, `/api/bpkg/list` и `/api/projects/:bookId`, распознавание синтетического эталона (`isSyntheticFixtureBook`), фильтрация, сортировка, форматирование размера и дат.
- `src/lib/libraryCatalog.test.ts` — модульные тесты каталога (`node:test`, `3/3` пройдено).
- `src/components/BookCoverCard.tsx` — обложка книги (`page_001.png` с устойчивым типографским fallback при ошибке или отсутствии PNG) и карточка книги в режиме Grid (`zero-pill` метаданные).
- `src/components/AddBookModal.tsx` — модальное окно импорта PDF (`/api/intake/upload`) и готового пакета `.bpkg` (`/api/bpkg/import`).
- `src/components/LibraryView.tsx` — домашний экран `Library`: заголовок, карточка продолжения работы для извлечённой книги, переключение `Grid / List`, сортировка, разделение `Ваши книги` / `Тестовые материалы и эталон`, Empty State и таблица `BookListTable`.
- `src/components/BookWorkspaceView.tsx` — обёртка рабочей области чтения (`Library` back-navigation, прямое открытие выбранной книги, одно-кликовый запуск `POST /api/extraction/analyze/:fileId` для только что загруженных PDF, встроенный `DualReaderView`).
- `src/components/ProcessingView.tsx` — вкладки `Приём PDF` и `Структура и якоря` поверх существующих компонентов.
- `src/components/DiagnosticsView.tsx` — вкладки `Система`, `Схемы M0.2`, `Документация`, `Бэклог и аудит`.
- `src/components/SettingsView.tsx` — сохраняемые в `localStorage` (`brn_ui_settings_v1`) настройки отображения библиотеки и сводка конфигурации `/api/health` (только чтение).

### Изменённые файлы
- `index.html` — подключено семейство шрифтов `Source Serif 4` для типографских обложек и читательской типографики.
- `src/index.css` — добавлен токен `--font-serif` и приведены базовые цвета полотна/текста (`#f3f4f6` / `#161b22`).
- `src/App.tsx` — пересобран в оболочку BRN с домашним экраном `library` и маршрутизацией между 5 разделами.
- `src/components/DualReaderView.tsx` — точечное добавление опционального пропса `requestedBookId?: string | null` с синхронизацией по `[requestedBookId]` без блокировки ручного переключения книги внутри `DualReaderView`.

---

## 3. Повторное использование существующих модулей (без регрессий)

В Phase 1 backend (`server.ts`), схемы (`schemas/bookpackage/*.schema.json`), `metadata.json`, алгоритмы M1.4 и тестовый PDF (`examples/fixtures/intro_mechanics_test_book.pdf`) не изменялись. Существующие представления переиспользованы целиком:
- `DualReaderView` → встроен в `BookWorkspaceView` (сохранены `Оригинал PDF` с Range-загрузкой и `bbox`, `Читатель`, `Оглавление`, `Поиск FTS5`, `Проект` и сборка/проверка `.bpkg`);
- `PdfIntakeView` и `PdfStructureView` → встроены в `ProcessingView`;
- `OverviewView`, `SchemasView`, `DocsView`, `BacklogView` → перенесены в `DiagnosticsView` с главного экрана.

---

## 4. Результаты проверок Phase 1

1. **Модульные тесты (`npx --yes tsx --test`):** **`34/34` пройдено** (`0` ошибок, `0` пропусков), включая 3 новых теста `src/lib/libraryCatalog.test.ts` и все 31 тест предыдущих этапов.
2. **TypeScript и сборка (`tsc --noEmit` и `vite build`):** пройдены чисто после финальной правки.
3. **Браузерная проверка (`playwright-cli` + headless Chromium, `1440×900` и `1366×768`):**
   - `Library` (Grid и List): реальное отображение `Ваши книги (0)` и `Тестовые материалы и эталон (1)` с реальной обложкой `page_001.png`; после Round 1 критики убран дублирующийся поиск/кнопка `Add Book` и уплотнён блок Empty State, благодаря чему вся карточка эталона полностью помещается выше сгиба на `1440×900`.
   - Реальный импорт PDF через `Add Book` (`POST /api/intake/upload`) проверен сквозным сценарием: загруженный файл появился в `Ваши книги (1)`, затем удалён через UI в `Processing -> Приём PDF` с возвратом к `Ваши книги (0)`.
   - Переход в **Book Workspace**: `DualReaderView` открыл `Введение в основы механики: учебное пособие` (PDF + `bbox` + блоки читателя) с переходом обратно в `Library`.
   - Проверка `Processing`, `Diagnostics`, `Settings` и адаптивной ширины `1366×768`: горизонтального переполнения нет (`overflow1366: false`), ошибок консоли и страницы нет (`Errors: 0`).

---

## 5. Что остаётся на Phase 2 и далее

- **Book Workspace (Phase 2):** углублённая нативная компоновка панелей без двойной верхней шапки (`BookWorkspaceView` + внутренняя шапка `DualReaderView`), расширенные горячие клавиши навигации и инспектор выбранного узла `BookNode`.
- **Processing (Phase 2):** единый экран очереди пакетной обработки с прогрессом `/api/jobs/:bookId/*` (пауза/возобновление), отображением маршрутов `textCoverageRouter` и переходом к просмотру извлечённой книги.
- **Library (Phase 2):** дополнительные фильтры подборок (книги с закладками, книги с OCR/низким покрытием текста) по мере появления реального OCR-адаптера и многокнижных проектов.
- **Diagnostics (Phase 2):** постепенное стилевое выравнивание встроенных инструментов (`SchemasView`, `DocsView`, `BacklogView`) под единую светлую палитру BRN.
