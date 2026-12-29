# Спецификация минимального `BPKG v1` и контракт BRN ↔ ABB

Документ фиксирует **фактически производимый** формат `.bpkg` (Этап 3) и анализ совместимости с Android Book Builder (ABB). Замороженные схемы M0.2 (`schemas/bookpackage/*.schema.json`) **не изменялись**.

## 1. Структура архива `.bpkg` (`production_lite + minimal`)

Архив является стандартным ZIP. Проверка безопасности (`safeZip.ts`) запрещает `..`, абсолютные пути, symlink, дубликаты записей и чрезмерные коэффициенты сжатия.

| Путь в архиве | Метод ZIP | Обязательность | Назначение |
| :--- | :---: | :---: | :--- |
| `manifest.json` | `DEFLATE (8)` | Обязателен (M0.2) | Паспорт пакета M0.2 (`book_id`, `title`, `language`, `languages`, `schema_version`, `min_runtime_version`, `package_profile`, `source_pdf_sha256`, `created_at`, `page_count`, опционально `authors`) |
| `classification.json` | `DEFLATE (8)` | Обязателен (M0.2) | Детерминированная классификация (`categories`, `ui_profile`, `uncertainty_flags`) |
| `toc.json` | `DEFLATE (8)` | Обязателен (M0.2) | Дерево оглавления M0.2 |
| `nodes.json` | `DEFLATE (8)` | Обязателен (M0.2) | Узлы M0.2 (`text_excerpt` до 320 симв., короткие 32-hex `quote_hash` для обратной совместимости) |
| `relations.json` | `STORE`/`DEFLATE` | Обязателен (M0.2) | **Строго массив M0.2** (`D-06`); при отсутствии подтверждённых связей — `[]` |
| `package-integrity.json` | `DEFLATE (8)` | Обязателен (M0.2) | `{ "algorithm": "sha256", "files": { "<path>": { "sha256": "...", "size_bytes": N } } }`. **Не хэширует сам себя**; все остальные файлы архива должны быть перечислены |
| `package-meta.json` | `DEFLATE (8)` | Обязателен (v1) | Метаданные производственного слоя (`package_kind`, `package_variant`, `completeness_tier`, `production_readiness`, `source_pdf_included`, `search_db_included`, `relations_format`, `quote_hash_policy`, `capabilities`, `producer`) |
| `content/book-source.json` | `DEFLATE (8)` | Обязателен (v1) | **Полный текст** всех блоков без обрезки (`text_truncation_policy: "never_truncate"`), `raw_text_hash` и полные 64-hex `quote_hash` (`sha256_exact_utf8_64hex`), `StatusEnvelope` |
| `navigation/page-map.json` | `DEFLATE (8)` | Обязателен (v1) | Карта всех страниц `0..page_count-1`, `node_ids[]`, `coverage_class`, `media_box`, `crop_box`, `toc_navigation[]` (плоский список с прямым `page_index`) |
| `passport/metadata.json` | `DEFLATE (8)` | Обязателен (v1) | Библиография, классификация, происхождение обложки (`cover.origin`: `ORIGINAL_COVER` / `NO_COVER`), `reconstruction_disclaimer`, `source_pdf_sha256` |
| `provenance/sources.json` | `DEFLATE (8)` | Обязателен (v1) | Массив `sources[]`; обязательна запись `role: "primary_original"` с `included_in_archive: true`, `archive_path: "source.pdf"`, точными `sha256` и `size_bytes` |
| `reports/readiness-report.json` | `DEFLATE (8)` | Обязателен (v1) | **7 независимых групп метрик** (без единого `%` готовности — правило `A6`), `diagnostics`, `warnings`, `errors` |
| `source.pdf` | **`STORE (0)`** | Обязателен (v1, `A1`) | Неизменяемый оригинальный PDF, **побайтно равный** исходному файлу |
| `search.db` | **`STORE (0)`** | Опционален (`OD-03`) | Переносимая база SQLite 3 FTS5 (`schema_version = "1.2.0"`) |
| `assets/page_*_img_*.png` | **`STORE (0)`** | По наличию | Извлечённые PNG-изображения иллюстраций и оригинальной обложки |

## 2. Идентификаторы, якоря и правила обработки отсутствующих данных

- **`book_id`:** одинаков во всех файлах (`manifest.json`, `package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`, `search.db:metadata.book_id`).
- **`source_pdf_sha256`:** 64-символьный нижнерегистровый hex SHA-256 файла `source.pdf`; совпадает между `manifest.json`, `package-meta.json`, `book-source.json`, `passport/metadata.json`, `provenance/sources.json`, `readiness-report.json` и `search.db:metadata.source_sha256`.
- **`node_id`:** детерминированно санитизируется регулярным выражением `[^A-Za-z0-9._:-] → _`, макс. 128 символов.
- **Координаты:** `coordinate_space: "display_normalized_top_left"`, `bbox: [x0, y0, x1, y1]` в диапазоне `[0, 1]` (`x1 > x0`, `y1 > y0`).
- **Хэши текста в `content/book-source.json`:** `raw_text_hash` и `text`-якоря используют полный 64-hex `SHA-256(UTF-8 raw_text)` без обрезки и нормализации (`D-04`).
- **Разделение автопроверки и человека (`D-05`, `A2`, `A3`):** `human_verification.status` при автоматической сборке всегда `"not_reviewed"`; автопроверка никогда не выставляет `"confirmed"`. Значение `"checked"` запрещено.
- **Честные `null` и пустые массивы (КРИТИЧНО для ABB):**
  - `page-map.json → pages[].media_box` и `crop_box` могут быть **`null`** (на реальной фикстуре `24/24` страниц имеют `media_box: null`).
  - `passport/metadata.json → classification.publication_types`, `subject_domains`, `topics`, `bibliographic_classifications` могут быть **`[]`**, если не заданы переопределениями.
  - `passport/metadata.json → bibliography.publisher | year | edition | isbn` могут быть **`null`**.
  - `relations.json` может быть **`[]`**.
  - `figure_summary.caption` и `caption_node_id` могут быть **`null`**.
  - `formula_summary.latex_hint` может быть **`null`**, а `formula_summary.is_verified` всегда `false`.
- **Обложка:** `origin` определяется **только по содержимому первой страницы** (`ORIGINAL_COVER` или `NO_COVER`). Искусственная обложка BRN не генерируется.
- **Иллюстрации/таблицы/формулы:** фиксируется факт обнаружения, `page_index`, `bbox`, ссылка на PNG (для `figure`) и `caption_node_id` (если найден). `source.pdf` остаётся единственным первичным источником истины.

## 3. Обязательные vs опциональные поля

- **Обязательные для потребителя (ABB):** все 6 M0.2 JSON + 6 производственных JSON + `source.pdf` (`STORE`, проверка SHA-256).
- **Опциональные:** `search.db` (управляется флагом `package-meta.search_db_included`, ABB вправе строить собственный индекс), `assets/*.png` (если в книге нет изображений), `manifest.authors` (если авторы не извлечены).

## 4. Схема и контракт запросов `search.db` (`schema_version = "1.2.0"`)

Создаётся с `PRAGMA journal_mode = DELETE;` (единый переносимый файл без `-wal`/`-shm`).

```sql
CREATE TABLE metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
-- Обязательные ключи: book_id, source_sha256, tokenizer, yo_folded, schema_version

CREATE TABLE documents (
  rowid_id INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  section_title TEXT,
  body TEXT NOT NULL,
  search_body TEXT NOT NULL,
  page_index INTEGER NOT NULL,
  printed_page_label TEXT,
  anchor_check TEXT NOT NULL,
  processing_state TEXT NOT NULL DEFAULT 'processed',
  human_status TEXT NOT NULL DEFAULT 'not_reviewed',
  bbox_x0 REAL NOT NULL,
  bbox_y0 REAL NOT NULL,
  bbox_x1 REAL NOT NULL,
  bbox_y1 REAL NOT NULL
);
CREATE INDEX idx_documents_kind ON documents(kind);

-- Внимание: имя виртуальной таблицы — именно search_fts (НЕ documents_fts!)
CREATE VIRTUAL TABLE search_fts USING fts5(
  node_id UNINDEXED,
  title,
  section_title,
  body,
  tokenize = 'unicode61 remove_diacritics 0'
);
```

Правила индексирования и поиска:
- Колонтитулы и номера страниц (`role_tag IN ('running_header', 'page_number')`) исключаются из индекса.
- В `documents.title`/`body` хранится оригинальный текст; в `search_fts` и `search_body` — дегифенированный текст со свёрнутой `ё → е` (`yo_folded = "true"`).
- Пример безопасного FTS5-запроса:
  ```sql
  SELECT d.node_id, d.kind, d.page_index, d.processing_state, d.human_status,
         bm25(search_fts, 0.0, 6.0, 2.0, 1.0) AS rank_score
  FROM search_fts
  JOIN documents d ON d.rowid_id = search_fts.rowid
  WHERE search_fts MATCH '"сила"*'
  ORDER BY rank_score ASC, d.page_index ASC
  LIMIT 30;
  ```
- Для математических символов (`=`, `∑`, `∫`, `√`, `Δ`), которые отбрасывает `unicode61`, BRN использует `LIKE`-фолбэк по `title`, `body`, `search_body`.

## 5. Анализ совместимости с ABB и предложения (без односторонних изменений)

### Фактическое состояние ABB (`https://github.com/a50kv109/Android-Book-Builder-ABB`, коммит `ab1ecfb50dca942f9c0c1723af09186469d929aa`)
- Присутствует документ `docs/08_GAPS_AND_PROPOSALS/ABB_0A0/BRN_ABB_ARCHITECTURAL_PRINCIPLES_V1.md` (`PRINCIPLES DRAFT / FOR OWNER REVIEW`).
- В репозитории ABB пока **0** файлов Kotlin/Gradle/XML/SQLite/`.bpkg`-импортёра; текущий интерфейс — React 19 + Vite прототип над статическим `DEMO_BOOK`.

### Выявленные расхождения и предложения к согласованию с владельцем ABB

| № | Проблема | Факт со стороны BRN | Предложение (требует решения ABB) |
| :--- | :--- | :--- | :--- |
| 1 | `page-map.schema.json` (ABB Draft rev. 2) запрещал `media_box: null` | В реальном выводе `pdfjs-dist` `24/24` страниц имеют `media_box: null` | Разрешить `type: ["array", "null"]` для `media_box` и `crop_box` в схеме ABB |
| 2 | `passport-metadata.schema.json` (ABB Draft rev. 2) требовал `publication_types.minItems: 1` | При автоматическом экспорте без ручных переопределений BRN честно выдаёт `[]` | Снять `minItems: 1` (разрешить `[]`), либо вводить классификацию как отдельное опциональное поле |
| 3 | Имя FTS5-таблицы в `search.db` | Фактическая таблица называется **`search_fts`** (`schema_version = "1.2.0"`) | Зафиксировать `search_fts` в документации ABB-импортёра (если ABB использует `search.db`, а не строит собственный индекс) |
| 4 | Единая схема v1 `production_lite + minimal` | В архиве есть и замороженный M0.2-слой, и полный `production_lite + minimal` | Читать текст и статусы строго из `content/book-source.json`, навигацию — из `navigation/page-map.json`, проверять `source.pdf` по SHA-256; M0.2 использовать для обратной совместимости |
