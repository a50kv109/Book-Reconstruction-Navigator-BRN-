# Эксперимент E1 — Сквозная трассировка данных BRN → `.bpkg` → ABB

**Статус:** Результат исследовательского эксперимента (без изменения кода, схем и репозиториев).  
**Цель:** Установить, достаточно ли реально производимых BRN данных для информационного обеспечения 7 экранов ABB, где возникают пробелы, избыточность и неоднозначности контрактов.

---

## 1. Использованные версии проектов и тестового пакета

### 1.1. Исходные архивы `[FACT]`
* **BRN (Станок №1):** `Book-Reconstruction-Navigator-BRN--main (6).zip` (387 записей).
  * Базовые схемы контракта: `schemas/bookpackage/` (6 файлов `M0.2`).
  * Производственный экспортер/валидатор: `src/lib/bpkg/productionExporter.ts`, `src/lib/bpkg/productionValidator.ts`, `src/lib/bpkg/productionTypes.ts`, `src/lib/bpkg/bpkgBuilder.ts`, `src/lib/bpkg/searchIndexBuilder.ts`.
  * Эталонный входной PDF в репозитории: `examples/fixtures/intro_mechanics_test_book.pdf` (4 644 777 байт) + `intro_mechanics_test_book.meta.json`.
  * Песочница синхронизации: `BRN_ABB_SYNC_SANDBOX/TEST_RESULTS/ABB_AWARE_BUILD_REPORT.json` (1 641 байт) и `run-empirical-sync-check.mjs`.
* **ABB (Станок №2):** `Android-Book-Builder-ABB-main (5).zip` (130 записей).
  * Схемы производственного контракта: `schemas/production-bpkg-v1.0.0-draft/` (13 файлов JSON Schema).
  * Веб-прототип 7 экранов: `src/components/Screen1BookCard.tsx` … `Screen7BookStatus.tsx`, `CompletenessNoticeBanner.tsx`.
  * Модели прототипа: `src/prototype/types.ts`, `bookData.ts`, `bookSearch.ts`, `coverProvenance.ts`, `openingPolicy.ts`, `preflightModel.ts`, `adaptiveLayout.ts`.

### 1.2. Выбор тестового экземпляра `.bpkg` `[FACT]`
В загруженных ZIP-архивах **отсутствует готовый бинарный файл `*.bpkg`**. Единственные реальные артефакты о составе производимого пакета в архивах:
1. Исходный тестовый PDF `intro_mechanics_test_book.pdf` (внутри BRN).
2. Отчёт о сборке `BRN_ABB_SYNC_SANDBOX/TEST_RESULTS/ABB_AWARE_BUILD_REPORT.json`.
3. Исходный код сборщиков `src/lib/bpkg/bpkgBuilder.ts` и `src/lib/bpkg/productionExporter.ts`.

*Обоснование:* В рамках E1 трассировка выполнена честно — по **реальным контрактам кода экспортера BRN (`bpkgBuilder.ts` + `productionExporter.ts`) и отчёту `ABB_AWARE_BUILD_REPORT.json`** против **фактического кода 7 экранов ABB (`src/components/Screen*.tsx` + `src/prototype/*`)**. Искусственный «идеальный `.bpkg`» не создавался.

---

## 2. Методика исследования

1. Построена карта **7 экранов ABB** по их фактическому коду (`Screen1BookCard` … `Screen7BookStatus`) и моделям данных (`src/prototype/types.ts`).
2. Каждое требуемое поле сопоставлено с:
   * базовым контрактом `M0.2` (`schemas/bookpackage/*.schema.json`);
   * черновым производственным контрактом `production-bpkg-v1.0.0-draft` (`schemas/production-bpkg-v1.0.0-draft/*.schema.json`);
   * фактическим выходом `bpkgBuilder.ts` и `productionExporter.ts` в BRN.
3. Присвоены статусы совместимости: `AVAILABLE`, `MISSING`, `UNUSED`, `AMBIGUOUS`, `DERIVABLE`, `PROTOTYPE_ONLY`.
4. Отдельно проверены 8 классов сложных объектов (формулы, таблицы, иллюстрации, привязки к PDF, идентификаторы/связи, поиск, библиография, отчёт о полноте).

---

## 3. Трассировка данных для каждого из семи экранов ABB

### Экран 1 — Карточка книги (`Screen1BookCard.tsx`) `[FACT]`
* **Что должен получать:** название, авторы, издательство, год/издание, язык, обложка (с происхождением — из PDF или сгенерированная), количество страниц, краткий статус готовности.
* **Источник в `.bpkg`:** `manifest.json` (`M0.2`), а в `production-draft` — `passport-metadata.json`, `package-meta.json`, `assets-catalog.json`, `readiness-report.json`.
* **Фактически в BRN:** `manifest.json` даёт `book_id`, `title`, `language`, `languages`, `page_count`, `source_pdf_sha256`, опционально `authors`, `publisher`, `isbn`, `edition`, `cover_path`. Происхождение обложки (`coverProvenance.ts` в ABB) в базовом `M0.2` не формализовано.
* **Разрыв:** Поле происхождения обложки (оригинальная страница PDF vs синтезированная) — `PROTOTYPE_ONLY` / `AMBIGUOUS` на уровне `M0.2`.

### Экран 2 — Читалка (`Screen2Reader.tsx`) `[FACT]`
* **Что должен получать:** структурированный поток блоков (заголовки, абзацы, определения, формулы, таблицы, иллюстрации), привязка каждого блока к странице/области оригинала, настройки адаптивной вёрстки, баннер предупреждений (`CompletenessNoticeBanner.tsx`).
* **Источник в `.bpkg`:** `nodes.json`, `assets/`, а в `production-draft` — `book-source.json`, `formulas.json`, `tables.json`, `source-mapping.json`.
* **Фактически в BRN:** `nodes.json` содержит `node_id`, `type`, `title`, `caption`, `text_excerpt`, `asset_path`, `anchors[]`, `verification_status`.
* **Разрыв:** В базовом `M0.2` нет гарантированного полного текста главы (только опциональный `text_excerpt`), а для формул и таблиц нет единого обязательного контракта мобильного рендера (LaTeX/MathML vs crop PNG/WebP).

### Экран 3 — Оглавление (`Screen3Toc.tsx`) `[FACT]`
* **Что должен получать:** иерархическое дерево разделов (`title`, `node_id`, `printed_page_label`, `children`), возможность перейти в читалку или к странице PDF.
* **Источник в `.bpkg`:** `toc.json` (ссылки `node_id` на `nodes.json`).
* **Фактически в BRN:** `toc.json` полностью формируется и соответствует `toc.schema.json`.
* **Статус:** Наиболее зрелый и согласованный экран (`AVAILABLE`). Проблемы возникают только при конфликте `PDF bookmarks` и печатного оглавления (`AMBIGUOUS`).

### Экран 4 — Поиск (`Screen4Search.tsx`) `[FACT]`
* **Что должен получать:** быстрый полнотекстовый поиск по заголовкам, тексту, формулам, таблицам с переходом к `node_id` и `page_index`.
* **Источник в `.bpkg`:** `search.db` (SQLite FTS5) — либо локальный индекс `bookSearch.ts` (в прототипе ABB).
* **Фактически в BRN:** `src/lib/bpkg/searchIndexBuilder.ts` собирает `search.db` (FTS5).
* **Разрыв:** В прототипе ABB поиск реализован в памяти (`src/prototype/bookSearch.ts`), а не через SQLite FTS5 (`PROTOTYPE_ONLY` для мобильного клиента). Единого контракта схемы таблиц внутри `search.db` между BRN и ABB нет (`AMBIGUOUS`).

### Экран 5 — Просмотр оригинального PDF (`Screen5PdfViewer.tsx`) `[FACT]`
* **Что должен получать:** оригинальный `source.pdf`, отображение `page_index` и печатной метки страницы, подсветка `bbox` (`region_anchor`) для выбранного элемента.
* **Источник в `.bpkg`:** `source.pdf` + `nodes.json` (`page_anchor`, `region_anchor`) + в `production-draft`: `page-map.json`, `source-mapping.json`.
* **Фактически в BRN:** `source.pdf` сохраняется в профиле `Full`; координаты нормализуются в `0..1` (`coordinateNormalizer.ts`).
* **Разрыв:** В профиле `Compact` (без `source.pdf`) экран невозможен и должен быть явно скрыт/заблокирован (`OWNER DECISION REQUIRED` по поведению UI).

### Экран 6 — Закладки (`Screen6Bookmarks.tsx`) `[FACT]`
* **Что должен получать:** список пользовательских закладок (привязанных к `book_id` + `node_id` / `page_index`), заголовки разделов для отображения.
* **Источник в `.bpkg`:** Не хранятся в `.bpkg`! Пользовательское хранилище ABB (`Read-Write`) ссылается на `book_id`, `node_id`, `page_index` из `.bpkg`.
* **Статус:** Архитектурная граница соблюдена (`AVAILABLE` как контракт привязки).

### Экран 7 — Статус и паспорт книги (`Screen7BookStatus.tsx`) `[FACT]`
* **Что должен получать:** библиографический паспорт, версия схемы, статус целостности (`package-integrity.json`), отчёт о полноте и проблемах реконструкции, результат preflight-проверки ABB (`preflightModel.ts`, `openingPolicy.ts`).
* **Источник в `.bpkg`:** `manifest.json`, `package-integrity.json`, `classification.json`, в `production-draft` — `readiness-report.json`, `passport-metadata.json`.
* **Фактически в BRN:** Есть `reconstructionReport.ts` и `productionExporter.ts`.
* **Разрыв:** В базовом `M0.2` отсутствует формальный файл отчёта о полноте/проблемах реконструкции (`MISSING` в `M0.2`, есть только в `production-draft`).

---

## 4. Общая матрица совместимости

| Экран ABB | Поле / данные | Источник в `.bpkg` | JSON Path / файл | Тип | В реальном BRN | В прототипе ABB | Статус |
|---|---|---|---|---|---|---|---|
| Экран 1 | `book_id`, `title`, `language(s)` | `M0.2` | `manifest.json` | string / string[] | Да | Да | `AVAILABLE` |
| Экран 1 | Происхождение обложки | `production-draft` | `assets-catalog.json` | object/enum | Частично | Да (`coverProvenance.ts`) | `AMBIGUOUS` |
| Экран 1, 7 | `authors`, `publisher`, `isbn` | `M0.2` / `draft` | `manifest.json` / `passport-metadata.json` | string[] / string | Опционально | Да | `AVAILABLE` |
| Экран 2 | Иерархия текста/абзацев | `M0.2` / `draft` | `nodes.json` (`text_excerpt`) / `book-source.json` | array/object | Частично | Да (`bookData.ts`) | `AMBIGUOUS` |
| Экран 2 | Формулы (LaTeX/MathML + crop) | `production-draft` | `formulas.json` + `assets/` | array | Частично | Макет | `PROTOTYPE_ONLY` |
| Экран 2 | Таблицы (структура + crop) | `production-draft` | `tables.json` + `assets/` | array | Частично | Макет | `PROTOTYPE_ONLY` |
| Экран 3 | Дерево оглавления | `M0.2` | `toc.json` (`node_id`, `title`, `children`) | array | Да | Да | `AVAILABLE` |
| Экран 4 | Поисковый индекс FTS5 | `M0.2+` | `search.db` | SQLite | Да (`searchIndexBuilder.ts`) | Нет (in-memory) | `AMBIGUOUS` |
| Экран 5 | Оригинальный PDF | `M0.2` (`Full`) | `source.pdf` | binary | Да | Да (заглушка/вьюер) | `AVAILABLE` |
| Экран 5 | Координаты `bbox` (0..1) | `M0.2` | `nodes.json -> anchors[].bbox` | number[4] | Да | Да | `AVAILABLE` |
| Экран 5 | Карта нумерации страниц | `production-draft` | `page-map.json` | array | Частично | Нет | `MISSING` (в `M0.2`) |
| Экран 6 | Закладки пользователя | Вне `.bpkg` | Локальная БД ABB (`book_id`, `node_id`) | DB | Не требуется | Да | `DERIVABLE` / Вне пакета |
| Экран 7 | Контрольные суммы SHA-256 | `M0.2` | `package-integrity.json` | object | Да | Да (`preflightModel.ts`) | `AVAILABLE` |
| Экран 7 | Отчёт о полноте/дефектах | `production-draft` | `readiness-report.json` | object | Частично | Да (`CompletenessNoticeBanner`) | `AMBIGUOUS` |
| — | `relations.json` / `relations-ext` | `M0.2` / `draft` | `relations.json` | array | Опц. | Не используется | `UNUSED` |

---

## 5. Недостающие данные (`MISSING`)

1. **Формализованная схема таблиц внутри `search.db`** — BRN собирает SQLite FTS5, но контракт имён таблиц и колонок для ABB не зафиксирован.
2. **Единый обязательный формат полного текста для режима `Reflow`** — в `M0.2` есть только `text_excerpt`; для полноценного чтения нужна явная спецификация хранения текста глав.
3. **Гарантированное представление формул и таблиц** — наличие записи `type: "equation"` или `type: "table"` в `nodes.json` не гарантирует, что её можно красиво и точно отобразить на экране смартфона без обязательного резервного изображения (crop оригинальной области PDF).
4. **Статус происхождения обложки** (взята со стр. 1 PDF или сгенерирована).

---

## 6. Избыточные или неиспользуемые данные (`UNUSED`)

1. **`relations.json` и `relations-ext.schema.json`** — в текущих 7 экранах прототипа ABB граф связей не отображается и не используется.
2. **`id-aliases.schema.json` и `sources.schema.json`** — на уровне первого рабочего MVP избыточны, если не решена базовая передача текста, формул и таблиц.
3. **Дублирование метаданных** между `manifest.json` (`M0.2`) и парой `package-meta.json` + `passport-metadata.json` (`production-draft`).

---

## 7. Неоднозначности контрактов (`AMBIGUOUS`)

1. **Две параллельные линии схем:** `M0.2` (6 файлов) vs `production-bpkg-v1.0.0-draft` (13 файлов).
2. **Разное место для формул и таблиц:** общий массив `nodes.json` vs отдельные реестры `formulas.json` / `tables.json`.
3. **Смешение статусов достоверности:** `verified` / `unverified` / `ambiguous` (`M0.2`) vs политика допуска `openingPolicy.ts` (ABB) vs будущие статусы карантина внешнего ИИ (*AI Quarantine*).
4. **Отображение неполных книг:** не определено, где граница между предупреждением в баннере и жёсткой блокировкой открытия/сборки.

---

## 8. Проблемы разграничения ответственности

| Возможность | Кому принадлежит | Комментарий |
|---|---|---|
| Извлечение текста, `bbox`, оглавления, `search.db`, SHA-256 | **BRN** | Не должно переноситься в ABB. |
| Резервный crop-рисунок для каждой сложной формулы/таблицы | **BRN** | Дешевле и надёжнее вырезать при реконструкции PDF. |
| Политика открытия книги при предупреждениях (`openingPolicy`) | **ABB** | ABB самостоятельно решает, допускать ли пакет к сборке. |
| Адаптивная типографика, тёмная тема, закладки, UX поиска | **ABB** | Не должно попадать в `.bpkg`. |
| Единая схема `search.db` и формат полного текста глав | **Совместно** | Требует фиксации единого контракта. |

---

## 9. Приоритетный список обнаруженных проблем

1. **P0:** Не зафиксирован единый канонический состав `.bpkg` (`M0.2` vs `production-draft`).
2. **P0:** Отсутствует единый контракт хранения полного текста для `Screen2Reader` и структуры `search.db` для `Screen4Search`.
3. **P0:** Нет обязательного правила резервного визуального crop для формул и таблиц.
4. **P1:** Дублирование паспорта книги (`manifest.json` vs `passport-metadata.json`).
5. **P1:** Нет формального контракта деградации (предупреждение vs блокировка).
6. **P2:** Неиспользуемые в 7 экранах реестры (`relations.json`, `id-aliases.json`).

---

## 10. Вопросы, требующие решения владельца (`OWNER DECISION REQUIRED`)

1. Какой контракт замораживаем как канонический минимум для первого сквозного прогона: **расширенный `M0.2`** или **урезанное ядро `production-bpkg-v1.0.0-draft`**?
2. Допускается ли сборка APK, если формула/таблица не распознана в LaTeX/JSON, но в пакете есть её **точный crop-снимок с оригинального PDF**?
3. В профиле `Compact` (без `source.pdf`) экран 5 (`PDF Viewer`) должен **скрываться** или заменяться информационной заглушкой?
4. Нужно ли включать `relations.json` в обязательный минимум первого прогона или оставить его строго опциональным?

---

## 11. Вывод: насколько текущий `.bpkg` готов обеспечивать ABB

> **Оценка:** **Частично готов (уровень ~60–65% для базового чтения, оглавления, PDF-просмотра и закладок; не готов без согласования контракта для формул, таблиц, SQLite-поиска и отчёта о полноте).**

Главный барьер сейчас — **не отсутствие технологий**, а **одновременное существование двух не до конца сведённых версий контракта** (`M0.2` и `production-draft`) и отсутствие единого реального эталонного файла `*.bpkg`, прогнанного через оба станка.