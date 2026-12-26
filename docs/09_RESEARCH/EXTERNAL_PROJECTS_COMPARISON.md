# M1.3 — Сравнение внешних open-source проектов с BOOK-TO-APP Factory (M1.2)

**Статус этапа:** `RESEARCH & TECHNICAL AUDIT ONLY` (код, JSON Schema M0.2, сборщик `.bpkg`, тесты M1.2 и зависимости не изменялись).  
**Дата актуализации:** 2026-12-26  
**Целевой контур:** Linux-first, CPU-only, 8–16 ГБ RAM, локальный/офлайн режим без обязательного облачного ИИ, с сохранением совместимости с будущим Android Runtime.

---

## 1. Уровни доказательности (Evidence Levels)

Чтобы исключить смешение проверенных фактов с предположениями, для каждого утверждения используются явные метки:

| Метка | Значение |
| :--- | :--- |
| **`EXECUTED EXPERIMENT`** | Реально выполнено на локальном стенде (относится только к нашему текущему **M1.2** и фикстуре `examples/fixtures/intro_mechanics_test_book.pdf`). |
| **`SOURCE TREE REVIEW`** | Проверена структура файлов и размеров исходного архива (для **Verso** — предоставленный пользователем дамп `Verso-main.zip`, 202 записи). |
| **`DOCUMENTATION REVIEW`** | Сведения подтверждены по официальным репозиториям GitHub, README, страницам Hugging Face и документации проектов. |
| **`NOT TESTED`** | Внешний движок не запускался в текущем контейнере (в контейнере отсутствуют `pip`, `uv`, `fitz`/PyMuPDF, `tesseract`, `docling`, `marker`, `ocrmypdf`, `surya`; установка запрещена правилами M1.3). |
| **`UNKNOWN / NOT VERIFIED`** | Первичный источник не подтвердил параметр (не найдено в публичной документации или репозиторий недоступен). |
| **`LEGAL REVIEW REQUIRED`** | Лицензия отсутствует, не определена или содержит ограничения на коммерческое/производное распространение (требуется юридическая проверка). |

---

## 2. Базовая точка отсчёта: фактическое состояние M1.2

Сравнение ведётся против реально работающей реализации **M1.2** в репозитории (`EXECUTED EXPERIMENT`):

- **Эталонная фикстура:** `examples/fixtures/intro_mechanics_test_book.pdf` (`4 644 777` байт, 24 стр., SHA-256 `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`, `book_id: book_15d6c47d88431813`).
- **Собранный `.bpkg`:** `storage/packages/book_15d6c47d88431813.bpkg` (`9 459 718` байт, 15 файлов, точное совпадение `source.pdf`, 7 PNG-ассетов `assets/*.png`, `search.db` SQLite FTS5 с `243` проиндексированными документами, `relations.json: []`, 0 ошибок и предупреждений валидатора M0.2).
- **Модули M1.2:**
  - `src/components/DualReaderView.tsx` — двухпанельный интерфейс «Оригинал ↔ Читательская версия» с настройками типографики (шрифт Serif/Sans/Mono, кегль, межстрочный интервал, ширина колонки, темы Светлая/Сепия/Тёмная).
  - `src/lib/reader/pdfOutlineExtractor.ts`, `src/lib/reader/readerBuilder.ts` — извлечение оглавления из нескольких источников (`pdf_bookmark`, `printed_toc`, `heading`), 243 структурированных блока, 11 корневых узлов оглавления, **10 узлов помечены как `ambiguous`** (битые закладки PDFKit `obj:150:0`, указывающие на стр. 24), 3 предупреждения кодировки `\u0000`.
  - `src/lib/bpkg/searchIndexBuilder.ts` — портативный SQLite FTS5 (`node:sqlite`, `unicode61`), подтверждён чтением через Python 3.11 `sqlite3`.
  - `src/lib/bpkg/safeZip.ts`, `bpkgBuilder.ts`, `bpkgReader.ts` — безопасная упаковка/чтение `.bpkg`.
  - `src/lib/project/bookProjectStore.ts` — изолированное хранение состояния пользовательского проекта (`storage/projects/<book_id>/project.json`).
- **Реальные ограничения M1.2 (честный список пробелов):**
  1. Нет рабочего OCR-движка (заглушка `ocr_fallback`; сканы дают пустой текст).
  2. Нет сегментации многоколоночной вёрстки, автоматического снятия переносов при извлечении (сейчас только мягкий reflow в UI) и кросс-страничной фильтрации колонтитулов.
  3. Нет подблочной (word/sentence) привязки внутри `text_anchor` (сейчас привязка уровня блока: `char_start: 0..len` + `bbox` блока).
  4. Нет HTTP Range-транспорта для прямой потоковой отдачи `source.pdf` (используется рендер PNG через Ghostscript).
  5. Таблицы делятся только по явным разделителям (`|`, `\t`, `\s{2,}`); таблицы с одиночными пробелами честно остаются одной ячейкой.
  6. Нет взвешенных колонок FTS5 с нормализацией `ё → е` и UI-фильтров по типу узла (только формулы / таблицы / заголовки).
  7. Нет пакетного конвейера с чекпоинтами и возобновлением (checkpoint/resume) для книг на 300–500+ страниц.
  8. `latex_hint` ограничен однозначной заменой Unicode-символов (нет распознавания MathML/LaTeX).
  9. При импорте нового `.bpkg` без локального `storage/extractions/` проверяются и распаковываются `source.pdf` и `search.db`, но PNG-превью страниц не рендерятся до прогона M1.1.

---

## 3. Исследованные проекты и уровни доказательности

| Код | Проект | URL | Основная роль | Уровень доказательности |
| :--- | :--- | :--- | :--- | :--- |
| **A** | **Verso** | `https://github.com/MrCroxx/Verso` | Двухпанельное чтение, привязка и кропы фрагментов, HTTP Range PDF | `SOURCE TREE REVIEW` (архив `Verso-main.zip`, 202 записи) + `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **B** | **Docling** | `https://github.com/docling-project/docling` | Универсальный структурный разбор PDF (`DoclingDocument`), таблицы, CPU/офлайн | `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **C** | **Marker** | `https://github.com/datalab-to/marker` | Нейросетевой PDF→Markdown/JSON (базируется на Surya), формулы и таблицы | `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **D** | **KOReader** | `https://github.com/koreader/koreader` | Эталонный ридер (Linux/Android/E-ink), reflow (K2pdfopt + MuPDF), типографика | `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **E** | **OCRmyPDF** | `https://github.com/ocrmypdf/OCRmyPDF` | Промышленный OCR-слой для сканов поверх Tesseract (`deskew`, `skip-text`, `sidecar`) | `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **F** | **Surya OCR** | `https://github.com/datalab-to/surya` (ранее `VikParuchuri/surya`) | Мультиязычный OCR (90+ языков), layout analysis, reading order, таблицы | `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **G** | **BigOcrPDF** | `https://github.com/biglinux/bigocrpdf` | Linux GTK4 GUI для пакетного OCR (`ppocr-native` / PP-OCRv6), чекпоинты, смешанные PDF | `DOCUMENTATION REVIEW` / `NOT TESTED` |
| **H** | **PDF2Text** | `https://github.com/CD11b/pdf2text` | Заявлен как утилита извлечения текста из PDF | **`UNKNOWN / NOT VERIFIED`** (репозиторий не найден в публичном индексе GitHub при проверке) |

> **Примечание по проекту H (`CD11b/pdf2text`):** при прямой проверке `site:github.com/CD11b/pdf2text` публичный репозиторий или профиль не обнаружен. Сведения о нём не выдумывались. В качестве отдельной открытой справки упомянут смежный проект **`datalab-to/pdftext`** (Apache-2.0, `pypdfium2`, `--sort`, dehyphenation, JSON блоков/строк), однако он **не подменяет** проект H в основной матрице.

---

## 4. Матрица сравнения по 18 критериям

| № | Критерий | **M1.2 (наш)** (`EXECUTED EXPERIMENT`) | **A. Verso** | **B. Docling** | **C. Marker** | **D. KOReader** | **E. OCRmyPDF** | **F. Surya OCR** | **G. BigOcrPDF** | **H. CD11b/pdf2text** |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Двухпанельный режим (Оригинал ↔ Читатель)** | Да (`DualReaderView.tsx`) | Да (оригинал ↔ перевод/читатель) | Нет (библиотека/CLI) | Нет (CLI/конвертер) | Нет (переключение PDF/reflow) | Нет (CLI) | Нет (CLI/библиотека) | Нет (GUI OCR-процессинг) | `UNKNOWN` |
| 2 | **Привязка фрагмента к странице / bbox** | Да (блок: page + `bbox` + `char_start..end`) | Да (`lib/source-alignment.ts`, кропы `image-crop.ts`) | Да (`DoclingDocument` prov/bbox) | Частично (JSON/bbox блоков) | Частично (PDF-координаты/якоря) | Да (скрытый текстовый слой + hOCR/sidecar) | Да (bbox строк, блоков, ячеек) | Да (текстовый слой в PDF) | `UNKNOWN` |
| 3 | **OCR сканированных книг** | Нет (заглушка `ocr_fallback`) | Нет встроенного (анализ PDF.js) | Да (плагины: RapidOCR, EasyOCR, Tesseract и др.) | Да (через Surya) | Нет (внешние плагины/не ядро) | **Да (основная функция, Tesseract)** | **Да (основная функция)** | **Да (`ppocr-native` / PP-OCRv6)** | `UNKNOWN` |
| 4 | **Русский / украинский (кириллица)** | Да (нативный текстовый слой, FTS5 `unicode61`) | Зависит от PDF/перевода | Да (цифровой текст + OCR-бэкенды) | Да (`--languages "ru,uk"`) | Да (шрифты + словари переносов) | Да (`-l rus+ukr`, нужны пакеты данных) | Да (90+ языков, включая `ru`/`uk`) | Да (единая мультиязычная модель PP-OCRv6) | `UNKNOWN` |
| 5 | **Многоколоночность и reading order** | Нет (базовый порядок потока PDF) | Частично (`server-source-layout.ts`) | **Да (модель layout + `docling-parse`)** | **Да (через Surya layout/order)** | Да (K2pdfopt reflow для сканов) | Ограниченно (через Tesseract PSM) | **Да (отдельная задача reading order)** | `UNKNOWN / NOT VERIFIED` (детали колонок) | `UNKNOWN` |
| 6 | **Дефисы / переносы строк (dehyphenation)** | Частично (мягкий reflow в UI) | `UNKNOWN / NOT VERIFIED` | Да (в сборке абзацев) | Да (в сборке Markdown) | Да (словари переносов для вёрстки) | Нет (сохраняет слой Tesseract) | Частично (уровень строк/блоков) | `UNKNOWN / NOT VERIFIED` | `UNKNOWN` |
| 7 | **Фильтрация колонтитулов / номеров страниц** | Нет (кросс-страничной) | `UNKNOWN / NOT VERIFIED` | Да (классы header/footer в layout) | Да (через layout-модель) | Частично (кроп полей в PDF/K2pdfopt) | Нет | Да (разметка типов блоков) | `UNKNOWN / NOT VERIFIED` | `UNKNOWN` |
| 8 | **Восстановление оглавления (TOC) и глав** | Да (3 источника + `ambiguous` при конфликтах) | Да (`document-navigation.ts`, API) | Частично (из заголовков/иерархии) | Частично (Markdown-заголовки) | Да (читает outline + закладки) | Нет (сохраняет исходное) | Нет (только layout блоки) | Нет | `UNKNOWN` |
| 9 | **Таблицы (структурированное извлечение)** | Базовое (только явные разделители) | Да (`source-table.ts`, `translation-table.tsx`) | **Да (TableFormer)** | Да (через Surya table recognition) | Нет | Нет | **Да (строки/колонки/ячейки)** | Нет (экспорт текст/MD/ODT) | `UNKNOWN` |
| 10 | **Формулы / LaTeX** | Базовое (`latex_hint` для Unicode) | Да (`math-content.ts` + рендер) | Да (опциональные модели/пайплайн) | **Да (сильная сторона в экосистеме Datalab)** | Нет | Нет | Частично (зависит от версии/режима) | Нет | `UNKNOWN` |
| 11 | **Гибрид (текст + кроп оригинала)** | Да (PNG-страницы + блоки; кроп по bbox — в плане) | **Да (`image-crop.ts`, `source-image-crop.tsx`)** | Да (изображения/фигуры + bbox) | Да (экспорт картинок/кропов) | Частично (режим PDF-областей) | Сохраняет исходную картинку под слоем | Координаты позволяют кропать | Сохраняет исходную картинку | `UNKNOWN` |
| 12 | **Полнотекстовый поиск** | Да (`search.db` SQLite FTS5, 243 док.) | Да (`translation-search.ts`, SQLite) | Нет (выдаёт JSON/MD для индексации) | Нет (выдаёт MD/JSON) | Да (поиск по тексту книги) | Делает PDF доступным для поиска | Нет (низкоуровневый OCR) | Делает PDF searchable | `UNKNOWN` |
| 13 | **Типографика ридера (шрифты, кегль, интервал, темы)** | Да (Serif/Sans/Mono, кегль, интервал, ширина, 3 темы) | Да (`reader-typography.ts`, `reader-font-controls.tsx`) | Нет | Нет | **Эталон (`.ttf/.otf`, межстрочный, поля, переносы, e-ink)** | Нет | Нет | Нет | `UNKNOWN` |
| 14 | **Локальная работа / без облачного ИИ** | Да (полностью локально) | Частично (ядро локальное, перевод нацелен на внешние API/LLM) | **Да (`DOCLING_ARTIFACTS_PATH`)** | Да (после кэширования весов 2–4 ГБ) | **Да (100% офлайн)** | **Да (100% офлайн)** | Да (после кэширования весов) | **Да (100% офлайн)** | `UNKNOWN` |
| 15 | **Работа на CPU-only (8–16 ГБ RAM)** | Да (лёгкий Node.js + Ghostscript) | Да (Next.js/Electron + SQLite + PDF.js) | Да (8 ГБ мин., 16+ ГБ рек.; медленнее без GPU) | Тяжело (8–16 ГБ мин., 16–32 ГБ рек., известны утечки RAM на длинных PDF) | **Очень легко (работает даже на e-ink)** | **Хорошо (зависит от потоков и DPI)** | Умеренно (компактные ~650M модели, есть CPU/llama.cpp пути) | Хорошо (C/ONNX OpenMP, AVX2/NEON) | `UNKNOWN` |
| 16 | **Пакетная обработка и resume / чекпоинты** | Нет (поодиночке) | Нет | Через обёртки/очереди | Через CLI-папки (риск OOM на длинных прогонах) | Нет (ридер) | Через shell-циклы/обёртки + `--skip-text` | Библиотечный батчинг | **Да (очередь + persistent per-run checkpoints)** | `UNKNOWN` |
| 17 | **Смешанные PDF (часть сканов, часть текста)** | Нет (только текстовый слой) | Ограниченно | Да (per-page пайплайн + OCR-плагины) | Да (цифровой текст приоритетен, OCR при нехватке) | Частично (просмотр/reflow) | **Да (`--skip-text` / `--redo-ocr`)** | По областям/страницам | **Да (различает сканы и текстовые страницы)** | `UNKNOWN` |
| 18 | **Совместимость с Android / переносимость артефакта** | Да (артефакт `.bpkg` + `search.db`, без привязки к ОС) | Нет (Electron/Docker web-стек; идеи переносимы) | Как оффлайн-генератор артефакта на хосте — да; runtime на Android — нет | Как хост-генератор — да; runtime на Android — нет | **Да (нативный Android APK, LuaJIT + MuPDF)** | Как хост-препроцессор — да; runtime на Android — нет | Как хост-генератор — да | Нет (Linux GTK4 desktop) | `UNKNOWN` |

---

## 5. Ключевые архитектурные находки по Verso (`SOURCE TREE REVIEW`)

Из предоставленного архива `Verso-main.zip` (202 записи) подтверждён стек **Next.js / TypeScript / SQLite / PDF.js** с двумя оболочками (Electron и Docker):
- **Привязка и кропы оригинала:** `lib/source-alignment.ts` (13.4 КБ), `lib/image-crop.ts` (9.2 КБ), `app/source-image-crop.tsx`.
- **Анализ вёрстки и типизированные блоки:** `lib/server-source-layout.ts`, `lib/server-source-analysis.ts`, `lib/translation-layout.ts`, `lib/translation-source-plan.ts`, `lib/source-table.ts` (7.1 КБ), `lib/source-code.ts` (4.5 КБ), `lib/math-content.ts` (3.3 КБ), `app/math-content.tsx`, `app/translation-table.tsx`.
- **Навигация и ридер:** `lib/document-navigation.ts` (7.4 КБ), `app/api/navigation/route.ts`, `lib/reader-typography.ts`, `lib/reading-progress.ts`, `app/reader-viewport.tsx` (16 КБ), `app/reader-font-controls.tsx`, `lib/ui-locale.ts`.
- **Потоковый транспорт PDF без загрузки файла в RAM:** `lib/local-pdf-range-transport.ts` (5.8 КБ) — **прямой прообраз решения для наших крупных книг**.
- **Поиск и хранилище:** `lib/translation-search.ts`, `db/books.ts`.
- **Desktop-оболочка:** `desktop/main.mjs`, `desktop/backend.mjs`, `desktop/protocol.mjs`, `electron-packager.config.mjs`.

**Критическое ограничение Verso:** в архиве `Verso-main.zip` **отсутствует файл `LICENSE`** (статус `UNKNOWN / LEGAL REVIEW REQUIRED`). Копирование кода Verso категорически запрещено — допустимо изучать только инженерные концепции и паттерны (Range-транспорт, кроп областей, контракт выравнивания).

---

## 6. Короткий итог сравнения

Ни один из 8 проектов **не покрывает полностью** идею BOOK-TO-APP Factory (единый переносимый контракт `.bpkg`, жёсткая связь Original↔Reader, мульти-источниковое оглавление с явным флагом `ambiguous`, локальная работа без ИИ и будущий Android Runtime). При этом сильнейшими **дополняющими** ориентирами являются:
1. **Docling** — как эталон структурного анализа (layout, TableFormer, `DoclingDocument`, MIT-код, офлайн-режим).
2. **OCRmyPDF** — как самый предсказуемый, лёгкий и изолируемый CLI-слой OCR для сканов и смешанных PDF (`MPL-2.0`, `--deskew`, `--rotate-pages`, `--skip-text`, `--sidecar`).
3. **KOReader** — как проверенный эталон UX ридера и кросс-платформенной архитектуры Linux/Android (изучение концепций без включения AGPL-кода).
4. **Verso** — исключительно как концептуальный референс (HTTP Range PDF, кропы формул/таблиц, контракт выравнивания панелей), с обязательным запретом заимствования кода из-за отсутствия `LICENSE`.
