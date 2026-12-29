# Спецификация `search.db` (SQLite FTS5 `v1.2.0`) для `BPKG v1.0.0`

> **Статус:** `PROPOSED / FOR OWNER REVIEW`  
> Базируется на фактической проверенной реализации `src/lib/bpkg/searchIndexBuilder.ts` (`book_15d6c47d88431813`: `237` док., `book_5a1235f128f9df15`: `3 719` док.).

## 1. Общие требования контейнера
- **Опциональность (`OD-03`):** `search.db` **не является обязательным** для валидности `BPKG v1.0.0`. В варианте `no_search` файл отсутствует, а `package-meta.json.search_db_included === false`. Потребитель (ABB) вправе строить собственный индекс из `content/book-source.json`.
- **Метод сжатия в ZIP:** **`STORE (method = 0)`** для быстрого чтения/извлечения без лишнего CPU.
- **Формат SQLite:** SQLite 3, `PRAGMA journal_mode = DELETE;` (единый автономный файл без `-wal`/`-shm`).
- **Версия схемы:** `metadata.schema_version = "1.2.0"`.

## 2. Таблицы и обязательные колонки

```sql
CREATE TABLE metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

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

-- Каноническое имя виртуальной таблицы: search_fts
CREATE VIRTUAL TABLE search_fts USING fts5(
  node_id UNINDEXED,
  title,
  section_title,
  body,
  tokenize = 'unicode61 remove_diacritics 0'
);
```

### Обязательные ключи `metadata`

| Ключ | Значение | Проверка целостности |
| :--- | :--- | :--- |
| `book_id` | Идентификатор книги | Должен совпадать с `manifest.json` и `package-meta.json` |
| `source_sha256` | 64-hex SHA-256 `source.pdf` | Должен совпадать с `package-meta.json.source_pdf_sha256` |
| `tokenizer` | `unicode61 remove_diacritics 0` | Информирует потребителя о правилах токенизации |
| `yo_folded` | `"true"` | Информирует, что `ё → е` применено к индексируемому тексту |
| `schema_version` | `"1.2.0"` | Версия структуры `search.db` |

### Связь с `content/book-source.json`
- `documents.node_id` **уникален (`UNIQUE`)** и совпадает с `content/book-source.json.blocks[].node_id`.
- `search_fts.rowid` **строго равен** `documents.rowid_id`, а `COUNT(*) documents == COUNT(*) search_fts`.
- Служебные блоки `role_tag IN ('running_header', 'page_number')` и пустые блоки **исключаются** из индекса.
- `processing_state` и `human_status` отражают `StatusEnvelope` блока (по умолчанию `human_status = 'not_reviewed'`).

## 3. Правила нормализации и многоязычности (RU / UK / EN / др.)
- **Оригинал не теряется:** в `documents.title` и `documents.body` хранится неискажённый текст; в `search_fts` и `documents.search_body` — дегифенированный и нормализованный текст.
- **Русский язык (`ru`):** `ё`/`Ё` сворачиваются в `е`/`Е` при индексации и при построении запроса (`yo_folded = "true"`).
- **Украинский язык (`uk`):** `unicode61 remove_diacritics 0` сохраняет различие `і`/`ї`/`є`/`ґ` и делит оба апострофа (`'` U+0027 и `’` U+2019) как разделители токенов.
  - **Известные дефекты текущей реализации BRN (`src/lib/bpkg/searchIndexBuilder.ts:85` и `LIKE`-фолбэк, код не изменялся):**
    1. `buildSafeFtsQuery` **удаляет** ASCII-апостроф `'` вместо замены его на пробел: `об'єкт` → `"обєкт"*` не находится через FTS5 (спасает только `LIKE`-фолбэк с `rank=10.0`).
    2. `LIKE` в SQLite не чувствителен к регистру **только для ASCII**, но **чувствителен для кириллицы**: запрос `пам'ять` против **`Пам'ять`** с заглавной `П` даёт **`0` совпадений** (FTS5 промахнулся из-за удаления `'`, `LIKE` промахнулся из-за регистра `п`≠`П`).
    3. При перекрёстном апострофе (`м'який` в запросе против `м’який` U+2019 в тексте) промахиваются оба контура (`0` совпадений). Модификатор `ʼ` (U+02BC) и типографский `’` (U+2019) работают штатно через FTS5 (`unicode61` регистронезависим для кириллицы).
  - **Предложение по исправлению для BRN (отдельный PR после утверждения):** заменять `'` (`U+0027`) и `’` (`U+2019`) на пробел перед токенизацией в `buildSafeFtsQuery`, унифицировать регистр/апострофы в `LIKE`-фолбэке и добавить регрессионные тесты (полный перечень кейсов: `CORRECTION_ROUND_1/SEARCH_DB_RETEST_REPORT.md`).
- **Порядок слов vs фразы:** текущий `buildSafeFtsQuery` формирует отдельные закавыченные токены (`"второй"* "закон"*`) — это **AND-поиск по мешку токенов**, а **не** строгий фразовый поиск (`"закон второй"` возвращает те же блоки, что и `"второй закон"`). При прямом SQLite FTS5 `MATCH '"закон второй"'` порядок слов строго учитывается (проверено: возвращает только `n_phrase`, исключая `n_heading_ru`).
- **Другие языки (`en`, `de`, `fr`, греческий алфавит):** `remove_diacritics 0` предотвращает потерю диакритики; для математических формул и символов (`=`, `∑`, `∫`, `√`, `Δ`, `±`, `·`), которые отбрасывает `unicode61`, потребитель **обязан** выполнять точную проверку подстроки через `LIKE` по `title`, `body`, `search_body` (иначе FTS5 для `F = m·a` может давать ложные совпадения на обычные буквы `F`, `m`, `a`).
- **Безопасность запросов:** пользовательский ввод всегда экранируется (удаляются raw-операторы FTS5, каждый токен оборачивается в `"..."` с экранированием `"`), запросы строго параметризованы (`MATCH ?`).

## 4. Поведение при отсутствии `search.db` (`no_search`)
1. `package-meta.json.search_db_included` = `false`; `"search_db"` отсутствует в `capabilities`.
2. Валидатор не выдаёт ошибку; `package-integrity.json` просто не содержит ключ `"search.db"`.
3. ABB при необходимости строит собственный SQLite FTS5 индекс напрямую из `content/book-source.json.blocks[]` (используя `effective_text = normalized_text ?? raw_text`).
