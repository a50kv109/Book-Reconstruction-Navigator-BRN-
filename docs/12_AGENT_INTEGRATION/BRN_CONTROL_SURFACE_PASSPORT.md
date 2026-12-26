# Book Reconstruction Navigator (BRN)
# Control Surface Passport (AIA 0.1)

**Документ:** `docs/12_AGENT_INTEGRATION/BRN_CONTROL_SURFACE_PASSPORT.md`  
**Версия спецификации:** AIA 0.1  
**Лицензия:** Apache License 2.0  
**Статус:** `FORMAL PASSPORT`

---

## 1. Назначение документа

Паспорт поверхности управления (Control Surface Passport) формализует полный перечень входов, команд, доменных объектов, выходов и событий, через которые внешние программные агенты взаимодействуют с ядром BRN Core.

---

## 2. Группа 1: Входы (Inputs)

Входы представляют собой структурированные данные или потоки, принимаемые BRN для анализа и обработки.

| Идентификатор входа | Формат / Тип | Ограничения и параметры | Описание и назначение | Статус |
| :--- | :--- | :--- | :--- | :--- |
| `IN-PDF-BUFFER` | Двоичный поток / Файл | До 50 МБ (до 200 МБ через env), PDF 1.3–2.0 | Исходный файл книги в формате PDF для структурного извлечения и связывания. | `IMPLEMENTED` |
| `IN-BPKG-ARCHIVE` | ZIP-архив `.bpkg` | До 160 МБ, соответствие спецификации M0.2 | Автономный пакет восстановленной книги, содержащий структуры, манифест, SQLite FTS5 и исходный PDF. | `IMPLEMENTED` |
| `IN-INSPECT-PARAMS` | JSON / CLI flags | `sourceFileName: string`, `fastMetadataOnly: boolean` | Параметры предварительной инспекции заголовков, шифрования и валидности PDF. | `IMPLEMENTED` |
| `IN-SEARCH-QUERY` | Строка UTF-8 | До 500 символов, рус/лат символы | Поисковый запрос для полнотекстового движка SQLite FTS5 с морфологической нормализацией. | `IMPLEMENTED` |
| `IN-CROP-COORDS` | JSON объект | `pageIndex: int, bbox: [x0, y0, x1, y1], padding: int` | Координаты фрагмента страницы для вырезки растрового изображения высокого разрешения. | `IMPLEMENTED` |
| `IN-EXPORT-CONFIG` | JSON объект | `format: "markdown" \| "json" \| "tsv", includeBbox: bool` | Конфигурация выгрузки восстановленных материалов книги. | `PLANNED (AIA-0.2)` |
| `IN-TOC-CORRECTION` | JSON объект | `nodeId: string, newTitle: string, parentTocId: string` | Структурные правки дерева оглавления книги от агента (Human-in-the-Loop). | `PLANNED (AIA-0.5)` |

---

## 3. Группа 2: Команды (Commands)

Матрица команд, поддерживаемых ядром BRN, с указанием режима выполнения и гарантий детерминизма.

| Команда (CLI / API) | Режим | Детерминизм | Назначение | Текущий статус |
| :--- | :--- | :--- | :--- | :--- |
| `brn book inspect <pdf>` | Sync | 100% детерминировано | Валидация файла, извлечение метаданных, подсчет страниц, проверка шифрования. | `IMPLEMENTED (Core)` / `PLANNED (CLI wrapper)` |
| `brn books list` | Sync | Детерминировано состоянием каталога | Получение каталога доступных книг и пакетов в рабочей библиотеке. | `IMPLEMENTED (Core/API)` / `PLANNED (CLI wrapper)` |
| `brn book get <id>` | Sync | 100% детерминировано | Получение метаданных, сводки и путей к артефактам конкретной книги. | `IMPLEMENTED (Core/API)` |
| `brn book toc <id>` | Sync | 100% детерминировано | Экспорт иерархического дерева оглавления с уровнями глубины и ссылками на узлы. | `IMPLEMENTED (Core/API)` |
| `brn search <id> <q>` | Sync | 100% детерминировано (FTS5) | Полнотекстовый поиск по книге с ранжированием BM25 и точными ссылками на страницы и `bbox`. | `IMPLEMENTED (Core/API)` |
| `brn extract <id> --type` | Sync | 100% детерминировано | Извлечение списков формул (LaTeX), таблиц или иллюстраций. | `IMPLEMENTED (Core)` / `PLANNED (Agent endpoint)` |
| `brn node get <id> <node>` | Sync | 100% детерминировано | Получение точного содержимого семантического блока с координатным паспортом. | `IMPLEMENTED (Core)` / `PLANNED (Agent endpoint)` |
| `brn crop <id> <page> <bbox>` | Sync | Детерминировано рендером | Генерация PNG-изображения фрагмента оригинальной страницы книги. | `IMPLEMENTED (Core/API)` |
| `brn package build <id>` | Async | Детерминировано (SHA-256) | Сборка переносимого архива `.bpkg` с валидацией схемы M0.2. | `IMPLEMENTED (Core/API)` |
| `brn package validate <bpkg>` | Sync | 100% детерминировано | Проверка целостности манифеста, схем и хешей SHA-256 пакета. | `IMPLEMENTED (Core/API)` |
| `brn export <id> --format` | Sync | 100% детерминировано | Экспорт книги в очищенный Markdown, TSV-таблицы или JSON. | `PLANNED (AIA-0.2)` |
| `brn book mutate-node` | Sync | С контролем версий | Внесение исправлений в распознанный текст (с фиксацией истории изменений). | `PLANNED (AIA-0.5)` |

---

## 4. Группа 3: Объекты доменной модели (Objects)

Первоклассные программные сущности, с которыми оперируют агенты:

1. **`Book` / `BookProject`:**
   - Поля: `book_id`, `title`, `author`, `sha256`, `page_count`, `created_at`, `status`.
   - Назначение: Корневой контекст исследуемой книги.
2. **`BookNode`:**
   - Поля: `node_id`, `kind` (`heading` | `paragraph` | `formula` | `table` | `figure` | `list_item` | `caption`), `source_page`, `page_index`, `bbox: [x0, y0, x1, y1]`, `text`, `raw_text`, `confidence`, `dehyphenated_words`.
   - Назначение: Базовый неделимый семантический квант восстановленного текста.
3. **`TocItem` / `TocNode`:**
   - Поля: `toc_id`, `title`, `target_page`, `target_node_id`, `level`, `parent_toc_id`, `is_ambiguous`, `match_method`.
   - Назначение: Элемент структурированного оглавления книги.
4. **`FormulaNode`:**
   - Поля: `node_id`, `latex`, `display_mode` (`inline` | `block`), `source_page`, `bbox`, `variables_detected`.
   - Назначение: Математическое выражение для передачи в системы компьютерной алгебры.
5. **`TableNode`:**
   - Поля: `node_id`, `rows: Array<Array<string>>`, `headers: string[]`, `source_page`, `bbox`, `tsv_representation`.
   - Назначение: Табличные данные для математической обработки (например, через LibreOffice Calc / pandas).
6. **`FigureAsset`:**
   - Поля: `asset_id`, `source_page`, `bbox`, `mime_type`, `resolution: [width, height]`, `caption_node_id`.
   - Назначение: Графическая иллюстрация, диаграмма, векторная схема.
7. **`Anchor` / `Provenance`:**
   - Поля: `source_page`, `page_index`, `bbox: [x0, y0, x1, y1]`, `extraction_engine`, `verification_status`.
   - Назначение: Координатный паспорт любого фрагмента данных, гарантирующий верифицируемость.
8. **`ProcessingJob`:**
   - Поля: `job_id`, `book_id`, `status` (`pending` | `running` | `completed` | `failed`), `progress_percent`, `current_page`, `total_pages`, `error_message`.
   - Назначение: Дескриптор фоновой длительной операции извлечения или сборки пакета.

---

## 5. Группа 4: Выходы (Outputs)

Форматы данных, которые BRN генерирует по запросам агентов:

1. **`Structured JSON with Provenance`:**
   - Канонический машиночитаемый вывод с полным графом документа и координатами.
2. **`Reflow Markdown`:**
   - Очищенный линейный текст книги с формулами LaTeX `$$ ... $$`, таблицами GFM и ссылочными тегами на страницы исходного PDF `<!-- page: 14, bbox: [50, 100, 500, 600] -->`.
3. **`Tabular TSV / CSV`:**
   - Извлеченные таблицы в формате TSV, готовые для импорта в электронные таблицы.
4. **`High-Resolution Image Crops (PNG)`:**
   - Растровые вырезки фрагментов страниц, формул или чертежей для передачи в визуальные мультимодальные модели.
5. **`Autonomous BookPackage (.bpkg)`:**
   - Автономный ZIP-контейнер M0.2, включающий полную базу поиска SQLite FTS5 и манифест целостности.

---

## 6. Группа 5: События (Events)

События жизненного цикла, публикуемые ядром BRN (через Server-Sent Events или MCP notifications):

| Имя события | Полезная нагрузка | Момент генерации | Статус |
| :--- | :--- | :--- | :--- |
| `book_imported` | `{ book_id, title, page_count, sha256 }` | После успешной загрузки и валидации файла. | `IMPLEMENTED` |
| `extraction_started` | `{ book_id, total_pages, engine }` | Начало конвейера извлечения структуры. | `IMPLEMENTED` |
| `extraction_progress` | `{ book_id, current_page, total_pages, percent }` | Завершение обработки очередного пакета страниц (чанков). | `IMPLEMENTED` |
| `extraction_completed` | `{ book_id, summary: { nodes, toc, formulas, tables } }` | Успешное завершение формирования Reader Document. | `IMPLEMENTED` |
| `extraction_failed` | `{ book_id, error_code, error_message, last_page }` | Прерывание конвейера с сохранением контрольной точки. | `IMPLEMENTED` |
| `package_created` | `{ book_id, bpkg_sha256, size_bytes }` | Завершение сборки архива `.bpkg`. | `IMPLEMENTED` |
| `package_validated` | `{ book_id, valid, integrity_passed, issues }` | Завершение верификации архива. | `IMPLEMENTED` |
| `node_updated` | `{ book_id, node_id, modifier, timestamp }` | Ручная или агентная корректировка узла. | `PLANNED (AIA-0.5)` |
