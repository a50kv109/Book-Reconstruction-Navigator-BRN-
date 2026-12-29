# Аудит совместимости с BRN, реальных пакетов и `search.db`

> **Статус:** `AUDIT REPORT / READ-ONLY`  
> **Проверенный реальный пакет:** `book_15d6c47d88431813.production_lite_minimal.bpkg` (прямая сборка из `examples/fixtures/intro_mechanics_test_book.pdf`, 24 стр., 283 блока, 842 якоря; с `search.db` и без него).  
> **Ограничение:** бинарный файл `book_5a1235f128f9df15.production_lite_minimal.bpkg` (`Посібник_динаміка.pdf`, 248 стр., 3 999 блоков) в контейнере **отсутствует** и напрямую не проверялся.

---

## 1. Проверка контейнера и целостности `book_15d6c47d88431813`

- **Размер архива:** `9 577 326` байт (`search.db` включён) / `9 253 594` байт (`no_search`).
- **Записей в ZIP:** `21` (`10` `STORE (method = 0)`, `11` `DEFLATE (method = 8)`, прочих методов `0`).
- **Хранение без сжатия (`STORE = 0`):** `source.pdf` (`4 644 777` Б), `search.db` (`323 584` Б), `relations.json` (`2` Б), все `7` PNG-ассетов (`assets/page_001_img_0.png` … `page_021_img_0.png`).
- **Целостность `package-integrity.json`:** пропущенных файлов `0`, расхождений SHA-256/размера `0`, самохэширование `false`.
- **Единый `book_id` и `source_pdf_sha256`:** совпадают во всех файлах (`manifest`, `package-meta`, `book-source`, `page-map`, `passport/metadata`, `provenance/sources`, `readiness-report`, `search.db:metadata`).
- **`relations.json`:** массив (`[]`, длина `0`).
- **Вариант `no_search`:** `search.db` отсутствует в ZIP и в `package-integrity.json`, `package-meta.search_db_included === false`, `"search_db"` отсутствует в `capabilities`.
- **Ссылочная и семантическая целостность:**
  - `page-map.pages.length === page_count === 24`; `media_box === null` на **`24/24`**, `crop_box === null` на `0/24`;
  - `publication_types: []`, `cover.origin: "ORIGINAL_COVER"` (`assets/page_001_img_0.png`), `production_readiness: "ocr_required"`;
  - `human_verification.status`: **`not_reviewed` у `283/283` блоков** (`100%`);
  - `role_tag`: `null` (`237`), `running_header` (`46`);
  - `heading_level`: `1` (`12`), `2` (`24`), `3` (`1`);
  - `raw_text_hash` ошибок `0`, `text_anchor.quote_hash` ошибок `0`, инвертированных `bbox` `0`, нарушений строгого возрастания `reading_order` `0`;
  - висячих `parent_node_id`: `0`, висячих `caption_node_id`: `0`, отсутствующих PNG: `0`;
  - несовпадений `page-map.node_ids` ↔ `blocks.page_index`: `0`, пропущенных в `page-map` блоков: `0`;
  - `toc_navigation`: **`22/22` записей** указывают на реальные `node_id` блоков (но в коде `productionExporter.ts:251` остаётся fallback на `toc_id`, если у записи оглавления `entry.node_id === null`);
  - формы `node_id`: `pN_bN` (`276`), `pN_imgN` (`7`) — генерируются из позиционных `block_id`/`image_id` (`src/lib/reader/readerBuilder.ts:281,338,399,542`), т.е. **нестабильны** при изменении разбиения страницы.

---

## 2. Сырая проверка vs временное 4-правильное преобразование

| Файл | Raw ошибок `Ajv2020` | Уникальных причин | Затронутые объекты | После 4-правильной трансформации | Потеря данных при трансформации |
| :--- | :---: | :---: | :--- | :---: | :--- |
| `package-meta.json` | 3 | 2 | Корень (`format_version`, `human_verification_enum`) | **PASS (0)** | Удаляется дублирующий справочный массив `human_verification_enum` (не критично; можно перенести в `x_human_verification_enum`) |
| `content/book-source.json` | **8 946** | **2** | Корень (`format_version`, 2 ош.) + **`283` блока / `842` якоря** (`anchors[].kind`, **8 944** каскадных `oneOf`-ош.) | **PASS (0)** | **Нет** |
| `navigation/page-map.json` | 2 | 1 | Корень (`format_version`) | **PASS (0)** | **Нет** (`24/24 media_box: null` приняты) |
| `passport/metadata.json` | 3 | 2 | Корень (`format_version`, отсутствует `missing_fields_policy`) | **PASS (0)** | **Нет** (`publication_types: []` принят) |
| `provenance/sources.json` | 3 | 2 | Корень (`format_version`, отсутствует `primary_source_id`) | **PASS (0)** | **Нет** |
| `reports/readiness-report.json` | 2 | 1 | Корень (`format_version`) | **PASS (0)** | **Нет** (`ocr_required` и 7 групп приняты) |
| **ИТОГО** | **8 959** | **5 системных причин** | — | **`6/6 PASS (0)`** | **Только необяз. справочный список enum** |

### 4 минимальных правила трансформации (подтверждают таблицу)
1. Во всех 6 файлах: `format_version` → `schema_version` (`productionExporter.ts:554,584,593,601,627,645`).
2. В `content/book-source.json`: `anchors[].kind`: `page|region|text` → `page_anchor|region_anchor|text_anchor` (`productionExporter.ts:109,115,127`).
3. Добавить `missing_fields_policy: "preserve_null_never_fabricate"` в `passport/metadata.json` (`:600`) и `primary_source_id` в `provenance/sources.json` (`:626`).
4. Убрать `human_verification_enum` из `package-meta.json` (`:567`).

*(Системная причина №5 в исходных 8 959 ошибках — это сами имена `format_version` + `human_verification_enum` + `anchors[].kind` + `missing_fields_policy` + `primary_source_id`.)*

---

## 3. Эмпирическая проверка `search.db` (SQLite FTS5 `v1.2.0`)

### 3.1. Реальная база `book_15d6c47d88431813/search.db`
- `PRAGMA journal_mode` = `delete` (без `-wal`/`-shm`); `PRAGMA quick_check` = `ok`.
- `documents` = `237`, `search_fts` = `237` (46 колонтитулов `running_header` исключены: `283 - 46 = 237`).
- `metadata`: `schema_version="1.2.0"`, `tokenizer="unicode61 remove_diacritics 0"`, `yo_folded="true"`, `book_id` и `source_sha256` совпадают.
- **Python `sqlite3 3.40.1`:** читает файл без проблем, `PRAGMA quick_check = ok`, запрос `"сила"*` возвращает 3 релевантных хита (`p15_b13`, `p18_b6`, `p13_b4`).

### 3.2. Многоязычный тест (`buildSearchDatabaseBuffer` + `querySearchDatabase`)

| Класс запроса | Запрос | Сформированный `fts_expr` | Результат | Фактический канал / примечание |
| :--- | :--- | :--- | :---: | :--- |
| Русский `ё`/`е` | `ёлка` / `елка`, `расчёт` / `расчет`, `всё` / `все`, `учёта` / `учета` | `"елка"*`, `"расчет"*`, `"все"*`, `"учета"*` | **PASS (1/1)** | FTS5 BM25 (`yo_folded=true`) |
| Украинский `і`/`ї`/`є`/`ґ` | `динаміка`, `їжа`, `європейський`, `ґрунт`, `описує` | `"динаміка"*`, `"їжа"*`, … | **PASS (1/1)** | FTS5 BM25 (`remove_diacritics 0`) |
| **Укр. ASCII-апостроф `'`** | **`пам'ять`**, **`об'єкт`** | **`"память"*`**, **`"обєкт"*`** | **ДЕФЕКТ (FTS5=0!)** | `buildSafeFtsQuery` (`searchIndexBuilder.ts:85`) **вырезает `'`**, поэтому FTS5 даёт 0; спас только медленный `LIKE` (`rank=10.000`) |
| **Укр. перекрёстный апостроф** | **`м'який`** (в тексте `м’який` U+2019) | **`"мякий"*`** | **FAIL (0 совп.!)** | FTS5=0 **и** `LIKE` не совпал (`'` ≠ `’`) |
| Укр. типографский `’` (U+2019) | `м’який`, `пам’ять` (в тексте `'`) | `"м’який"`, `"пам’ять"` | **PASS (1/1)** | FTS5 (`unicode61` делит оба варианта как разделитель) |
| Укр. модификатор `ʼ` (U+02BC) | `зʼєднання` | `"зʼєднання"*` | **PASS (1/1)** | U+02BC — категория `Lm`, попадает в `\p{L}` |
| Без апострофа | `память` (в тексте `пам'ять`) | `"память"*` | 0 совп. | Ожидаемо при `unicode61` |
| Дефисы / перенос строки | `по-перше`, `ньютон-метр`, `кинематика` (из `Кинема-\nтика`) | `"по-перше"`, `"ньютон-метр"`, `"кинематика"*` | **PASS (1/1)** | FTS5 + `buildNormalizedTextViews` |
| Математика / греческий | `F = m·a`, `Δv`, `∑x_i`, `∫a` | `"F" "=" "m·a"`, `"Δv"*`, `"∑x_i"`, `"∫a"` | **PASS (1/1)** | Внимание: FTS5 отбрасывает `=` и `·`, поэтому `"F = m·a"` может давать ложноположительные совпадения на обычные буквы `F`, `m`, `a` |
| Порядок слов / фраза | `второй закон` и `закон второй` | `"второй"* "закон"*` / `"закон"* "второй"*` | **PASS (AND)** | Точный **фразовый** поиск не поддерживается (это поиск по мешку токенов) |
| Ранжирование BM25 | `сила` | `"сила"*` | **PASS** | Заголовок `h_1` (`-1.542`) выше абзаца `p_5` (`-0.899`) |
| Исключение колонтитулов | `СЕКРЕТНОЕ_СЛОВО` | `"СЕКРЕТНОЕ_СЛОВО"*` | **PASS (0)** | `running_header` исключён |
| Инъекции FTS5 | `сила OR ґрунт`, `сила"*` | `"сила"* "OR"* "ґрунт"*`, `"сила"*` | **PASS** | Без синтаксических ошибок; `OR` экранирован как литерал |

**Вывод по `search.db`:** формулировка `BPKG_V1_0_0_SEARCH_DB_SPEC.md:69` («апостроф корректно обрабатывается как разделитель») **частично неверна на практике** из-за строки `searchIndexBuilder.ts:85` — необходимо заменить удаление `'` на замену `'` → пробел (или нормализацию апострофов к `’`/пробелу) **либо** явно задокументировать это ограничение в спецификации.
