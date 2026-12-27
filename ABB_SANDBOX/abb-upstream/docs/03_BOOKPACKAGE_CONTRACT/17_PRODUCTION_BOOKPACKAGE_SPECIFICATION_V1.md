# 17. Нормативная спецификация `Production BookPackage` v1.0 (Проект)

> **Статус документа:** `DRAFT NORMATIVE SPECIFICATION (rev. 2)` (**НЕ УТВЕРЖДЕНА** владельцем проекта)  
> **Назначение:** единый контракт производственного полуфабриката `.bpkg`, который Станок № 1 (**BRN**) передаёт Станку № 2 (**ABB**) для сборки автономного offline Android-приложения конкретной книги **без повторного OCR, извлечения и реконструкции оригинала**.  
> **Независимость от способа производства:** ABB не обязан знать, каким инструментом BRN подготовил книгу (текстовый слой PDF, Tesseract, другой OCR, VLM или ручная реконструкция). ABB работает исключительно со стандартизированными объектами, их привязками, связями и происхождением (`ABB-D02`).  
> **Основание:** документы [`03`](./03_INPUT_CONTRACT_BPKG.md), [`13`](./13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md), [`14`](../04_BOOK_CLASSIFICATION/14_BOOK_CLASSIFICATION_AND_PROFILING.md), [`15`](../08_GAPS_AND_PROPOSALS/15_ARCHITECTURAL_CONTINUITY_AUDIT.md), [`16`](./16_PRODUCTION_CONTRACT_VALIDATION.md), [`18`](./18_SPECIFICATION_CONSISTENCY_REVIEW.md), `DECISIONS_LOG.md`, снимок BRN `e985fce`.  
> **Ограничение этапа:** BRN, схемы M0.2 и программный код **не изменяются**. Открытые решения владельца (`OD-01..OD-07`, `SD-01..SD-06`) **не утверждаются** данным документом.  
> **Рабочее ТЗ для BRN:** см. [`19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md`](./19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md).

---

## Легенда нормативных меток

Каждое требование и проектное решение в спецификации явно помечено:

- **`REQUIRED`** — обязательное требование контракта (основано на утверждённых решениях `ABB-D01..ABB-D05`, `A1–A9` или критической необходимости для автономной работы ABB).
- **`RECOMMENDED`** — рекомендуемая инженерная норма (повышает надёжность и независимость станков, но допускает документированное отклонение по решению владельца).
- **`PROPOSED`** — проектное предложение (форматы имён, новые поля, размещение файлов или выбор между вариантами), требующее отдельного утверждения владельцем.

Обозначения уровней комплектности: **`MIN`** (`minimal`), **`FULL`** (`full`), **`EXT`** (`extended`), **`OPT`** (необязательно в любом уровне, если данные отсутствуют в оригинале).

---

## 1. Структура ZIP-контейнера `.bpkg` и назначение файлов

### 1.1. Принцип единого контракта без дублирования

- **`REQUIRED`** Все производственные пакеты используют **один** формат `.bpkg` (`package_kind: "production"`) с общим обязательным ядром и объявленными возможностями в `package-meta.json → capabilities[]` (`ABB-D03`).
- **`REQUIRED`** Архивы `.brn-workspace.zip` (`package_kind: "workspace_archive"`) и legacy M0.2 `compact` без `source.pdf` **запрещены** на входе ABB (`A1`, `A4`).
- **`REQUIRED`** Не вводить дублирующие паспорта, каталоги и индексы:
  - **единственный паспорт книги и классификации** — `passport/metadata.json` (`PROPOSED` путь, совместимый с дорожной картой BRN; `classification.json` сохраняется в корне только ради обратной совместимости M0.2);
  - **единственный источник полного текста и иерархии** — `content/book-source.json` (`nodes.json` остаётся лёгким реестром якорей M0.2 без дублирования полного текста);
  - **единственный каталог ассетов** — `assets/catalog.json`;
  - **единственный опциональный переносимый индекс поиска** — корневой `search.db` (совместимость с M0.2; рекомендуется строить индекс самим ABB — см. раздел 8 и `OD-03`).

### 1.2. Окончательная предлагаемая структура архива (`PROPOSED`)

```text
book-package.bpkg  (ZIP; source.pdf, assets/*, search.db — методом STORE)
├── package-meta.json                  # [MIN]  Паспорт контейнера, версия формата, completeness_tier, capabilities[]
├── manifest.json                      # [MIN]  Технический манифест M0.2 (обратная совместимость)
├── classification.json                # [MIN]  M0.2 обратная совместимость + ui_profile
├── toc.json                           # [MIN]  Иерархическое оглавление (M0.2)
├── nodes.json                         # [MIN]  Лёгкий реестр узлов и якорей M0.2 (БЕЗ полного текста)
├── relations.json                     # [MIN: [] / EXT: граф] Направленные связи между объектами
├── source.pdf                         # [MIN, STORE] ОБЯЗАТЕЛЬНЫЙ неизменённый оригинал (A1)
├── search.db                          # [OPT, STORE] Необязательный переносимый SQLite FTS5 (OD-03)
├── package-integrity.json             # [MIN]  SHA-256 и размеры всех файлов архива (без self-hash)
│
├── content/
│   ├── book-source.json               # [MIN]  Полный не обрезанный текст, порядок чтения, иерархия, статусы A2–A3
│   ├── concepts.json                  # [EXT]  Выделенные понятия, термины и определения (если есть)
│   └── book.md                        # [EXT]  Производная Markdown-проекция с якорями (удобно для экспорта)
│
├── structures/
│   ├── tables.json                    # [FULL] Структурированные таблицы (ячейки, объединения, единицы, примечания)
│   └── formulas.json                  # [FULL] Структурированные формулы (полный raw_text, LaTeX/MathML, номер, кроп)
│
├── navigation/
│   ├── page-map.json                  # [MIN]  Геометрия каждой страницы PDF, rotation_deg, coverage, node_ids[]
│   ├── id-aliases.json                # [FULL, rev>1] Пересопоставление old_id -> new_id при перевыпуске
│   └── indexes.json                   # [EXT]  Предметный, алфавитный, именной и др. указатели (если есть в книге)
│
├── assets/
│   ├── catalog.json                   # [FULL] Единый реестр изображений, обложки, схем и кропов (SHA-256, размеры)
│   ├── cover.<png|webp|jpg>           # [FULL, если есть] Обложка издания
│   ├── images/                        # [FULL] Иллюстрации, схемы, чертежи (поддерживается legacy page_NNN_img_M.png)
│   ├── tables/                        # [FULL*] PNG-кропы таблиц (*в MIN допустимы для нераспознанных таблиц)
│   └── formulas/                      # [FULL*] PNG/SVG-кропы формул (*в MIN допустимы для нераспознанных формул)
│
├── passport/
│   └── metadata.json                  # [MIN]  Библиография, 3 уровня классификации (вкл. ББК/УДК), дисклеймер
│
├── provenance/
│   ├── sources.json                   # [MIN]  Реестр основного PDF и метаданные/SHA-256 доп. копий (A7)
│   ├── source-mapping.json            # [FULL] Поэлементная триада SOURCE + FLOW + STATE history (GAP-21)
│   ├── corrections-summary.jsonl      # [EXT]  Существенные правки человека (JSON Lines)
│   └── sources/                       # [EXT]  Физические файлы доп. копий PDF (<copy_id>.pdf, STORE, A7)
│
└── reports/
    ├── readiness-report.json          # [MIN]  7 групп метрик (A6), production_readiness, consumer_warnings[]
    └── quality-report.json            # [EXT]  Постраничная диагностика (garbage_ratio, оценки CER/WER)
```

> **Почему здесь нет `thumbnails/` и `search/`-дубля:** `thumbnails/` детерминированно строит ABB из `assets/` (`RECOMMENDED`); переносимый индекс `search.db` при его наличии остаётся в корне ради совместимости с M0.2 (`RECOMMENDED`, вопрос `SD-02`).  
> **Заметка о `production_lite` и `minimal` (`REQUIRED`):** термины **не смешиваются** до отдельного решения владельца (`SD-01`). `completeness_tier` (`minimal` | `full` | `extended`) описывает состав данных и возможности ABB, а исторический `variant` (`production_lite` | `production_full`) остаётся опциональным справочным полем совместимости с дорожной картой BRN.

### 1.3. Требования безопасности и формата ZIP (`REQUIRED`)

- Кодировка имён файлов: UTF-8; разделитель путей — только `/`.
- Запрещены: `..`, ведущий `/`, обратный слэш `\`, `//`, `./`, завершающий `/`, дублирующиеся записи, симлинки, шифрование ZIP.
- Допустимые методы сжатия: `STORE (0)` и `DEFLATE (8)`.
- `source.pdf`, `search.db` (если присутствует), `provenance/sources/*.pdf` и растровые `assets/*` хранятся методом **`STORE`** (прямое чтение Android `PdfRenderer` / `SQLiteDatabase` по смещению без распаковки в ОЗУ).
- Коэффициент сжатия для `DEFLATE`-записей контролируется против zip-bomb.
- **`REQUIRED`** Потоковая обработка архива: жёсткие лимиты RAM M0.2 (`512` записей / `128 МБ`) неприемлемы для производственных книг на 300–800 стр. (`GAP-11`); конкретные потолки настраиваются профилем безопасности приёмки (напр., потоковая распаковка на диск с контролем квоты свободного места).

---

## 2. Спецификация JSON-файлов контракта

Полные машиночитаемые проекты схем (Draft 2020-12) вынесены в каталог [`schemas/production-bpkg-v1.0.0-draft/`](../../schemas/production-bpkg-v1.0.0-draft/README.md). Ниже зафиксированы ключевые поля, типы, обязательность, допустимые значения и кардинальность.

> **Общее правило null / отсутствия полей (`REQUIRED`):** строковые поля, для которых значение не известно в книге (например, `isbn`, `publisher`, `edition`, `year`, `equation_number`, `semantic_title`), имеют тип `T | null`. **Запрещено** заполнять неизвестные значения фиктивными строками (`"N/A"`, `"unknown"`, `0`, `1900`, `""`).

### 2.1. `package-meta.json` — `[MIN]` (`PROPOSED`)
| Поле | Тип | Обяз. | Nullable | Кардинальность / Допустимые значения |
| :--- | :--- | :---: | :---: | :--- |
| `format_version` | `string` (SemVer) | `MIN` | Нет | Напр. `"1.0.0"` (`REQUIRED`) |
| `package_kind` | `string` | `MIN` | Нет | Константа `"production"` (всё остальное отклоняется) (`REQUIRED`) |
| `completeness_tier` | `enum` | `MIN` | Нет | `"minimal"` \| `"full"` \| `"extended"` (`REQUIRED`) |
| `brn_variant_compat` | `enum \| null` | `OPT` | Да | `"production_lite"` \| `"production_full"` \| `null` *(не равно `completeness_tier`! — `PROPOSED`, `SD-01`)* |
| `production_readiness` | `enum` | `MIN` | Нет | `"production"` \| `"working"` *(правило `--allow-working` — `OD-06`)* |
| `book_id` | `string` | `MIN` | Нет | `^[A-Za-z0-9._:-]{1,128}$`, обязан совпадать с `manifest.json` |
| `package_revision` | `integer` | `MIN` | Нет | `>= 1`; увеличивается при каждом перевыпуске `.bpkg` той же книги |
| `created_at` | `string` (RFC 3339) | `MIN` | Нет | Дата-время сборки пакета |
| `producer` | `object` | `MIN` | Нет | `{ name: string, version: string, build_ref?: string \| null }` *(без утечки внутренних секретов)* |
| `capabilities` | `string[]` | `MIN` | Нет | Уникальный список фактически включённых возможностей: `source_pdf`, `full_text`, `toc`, `page_map`, `tables_structured`, `tables_crops`, `formulas_structured`, `formulas_latex`, `formulas_mathml`, `formulas_crops`, `assets_catalog`, `cover`, `figures`, `schemes`, `semantic_descriptions`, `relations_graph`, `search_fts5`, `id_aliases`, `provenance_mapping`, `aux_pdf_sources`, `corrections_summary`, `concepts`, `indexes`, `markdown_export`, `quality_report` |
| `paths` | `object` | `RECOMMENDED` | Нет | Карта относительных путей **только** из фиксированного списка ролей (`source_pdf`, `book_source`, `page_map`, `passport_metadata`, `sources`, `source_mapping`, `corrections_summary`, `tables`, `formulas`, `assets_catalog`, `id_aliases`, `readiness_report`, `quality_report`, `concepts`, `indexes`, `book_md`, `search_db`) |

### 2.2. `manifest.json` — `[MIN]` *(существующий M0.2 v1.0.0)*
- **`REQUIRED`** Сохраняет полную совместимость с M0.2: `schema_version`, `min_runtime_version`, `book_id`, `title`, `authors[]`, `language`, `languages[]`, `page_count`, `package_profile`, `source_pdf_sha256`, `created_at`, опциональные `publisher`, `isbn`, `edition`, `cover_path`.
- **`REQUIRED` (фикс `ISS-03`, `ISS-08`):** `language` обязан входить в `languages[]`; `package_profile` для производственного пакета не может быть `"compact"`; `source_pdf_sha256` обязан совпадать с фактическим SHA-256 `source.pdf`.
- **`RECOMMENDED`:** не ломать M0.2 строгим добавлением новых полей в `manifest.json`; год издания (`year`) и ББК/УДК живут в `passport/metadata.json`.

### 2.3. `classification.json` — `[MIN]` *(обратная совместимость M0.2)*
- **`REQUIRED`** Остаётся для совместимости со старыми потребителями M0.2 (`book_id`, `categories[]`, `ui_profile[]`).
- **`REQUIRED` (`ABB-D04`):** **не** является авторитетным источником классификации для ABB; авторитетная 3-уровневая классификация (`publication_types[]`, `subject_domains[]`, `bibliographic_classifications[]`) находится в `passport/metadata.json`.

### 2.4. `toc.json` — `[MIN]` *(M0.2 + фикс `ISS-11`)*
- Иерархическое дерево оглавления (`entries[]`: `node_id`, `title`, `printed_page_label?`, `children[]`).
- **`REQUIRED`:** каждый `node_id` уникален внутри `toc.json` и обязан существовать в `content/book-source.json`; `title` не может быть пустым или состоять из пробелов (`ISS-11`).
- **`RECOMMENDED`:** расширенный статус оглавления (`toc_source`, `toc_verification_status`) хранить в `reports/readiness-report.json` или `content/book-source.json` (узел `heading`), не ломая строгий `toc.schema.json`.

### 2.5. `nodes.json` — `[MIN]` *(лёгкий реестр M0.2, БЕЗ полного текста)*
- **`REQUIRED`** Сохраняет формат M0.2 (`node_id`, `type`, `verification_status`, `anchor_check?`, `semantic_review?`, `anchors[]`, опц. `text_excerpt` для совместимости со старым кодом).
- **`REQUIRED`:** **`nodes.json` запрещено использовать как единственный источник текста книги**, так как M0.2 допускает обрезку `text_excerpt` до 320 символов (`GAP-01`). Все полные данные живут в `content/book-source.json`.

### 2.6. `relations.json` — `[MIN: [] / EXT: граф]` *(M0.2 + `PROPOSED` расширение `ISS-09`)*
- В **текущем** v1.0 сохраняется совместимость с замороженной схемой M0.2 `relations.schema.json`; для `minimal` допустим пустой массив `[]`.
- **`PROPOSED` (`relations-ext.schema.json`, не заменяет M0.2):** для M2+ предложена обёртка `{ schema_version, book_id, relations: [{ relation_id, source_node_id, target_node_id, type, verification_status, label?, evidence_anchor?, source_method? }] }` с типами `"references"` | `"defines"` | `"illustrates"` | `"explains"` | `"contains"` | `"continues"` | `"derived_from"` | `"cites"` | `"see_also"` и опциональным `evidence_anchor` (`ISS-09`).
- **`REQUIRED`:** `source_node_id` и `target_node_id` обязаны существовать в `content/book-source.json`.

### 2.7. `package-integrity.json` — `[MIN]` *(M0.2 + фикс `ISS-07`, `ISS-10`)*
- `{ algorithm: "sha256", generated_at, files: { "<relative_path>": { sha256, size_bytes } } }`.
- **`REQUIRED`:** покрывает **все** файлы в ZIP, кроме самого `package-integrity.json` (self-hash запрещён); никаких «лишних» файлов вне списка (`ISS-07`, `ISS-10`).

### 2.8. `content/book-source.json` — `[MIN]` *(главный файл содержимого — `REQUIRED`)*
Содержит полный неизменённый цифровой текст книги, порядок чтения, иерархию и честные статусы всех блоков, включая **заглушки нераспознанных формул/таблиц в `minimal`**, чтобы ни один объект книги не «исчезал».

| Поле | Тип | Обяз. | Nullable | Описание / ограничения |
| :--- | :--- | :---: | :---: | :--- |
| `schema_version` | `string` (SemVer) | `MIN` | Нет | `"1.0.0"` |
| `book_id` | `string` | `MIN` | Нет | Совпадает с `manifest.json` |
| `text_truncation_policy` | `enum` | `MIN` | Нет | Константа `"never_truncate"` (`REQUIRED`) |
| `blocks[]` | `array` | `MIN` | Нет | Упорядоченный массив всех объектов книги |
| `blocks[].node_id` | `string` | `MIN` | Нет | Стабильный ID (см. раздел 3) |
| `blocks[].reading_order` | `integer` | `MIN` | Нет | Строго возрастающий уникальный индекс `0..N-1` |
| `blocks[].kind` | `enum` | `MIN` | Нет | `"part"` \| `"chapter"` \| `"section"` \| `"subsection"` \| `"heading"` \| `"paragraph"` \| `"list_item"` \| `"numbered_item"` \| `"quote"` \| `"epigraph"` \| `"footnote"` \| `"margin_note"` \| `"caption"` \| `"definition"` \| `"term"` \| `"table"` \| `"formula"` \| `"figure"` \| `"scheme"` \| `"code"` \| `"appendix"` \| `"bibliography_entry"` \| `"note"` \| `"other"` |
| `blocks[].role_tag` | `enum` | `MIN` | Нет | `"body"` \| `"running_header"` \| `"running_footer"` \| `"page_number"` \| `"footnote"` \| `"margin_note"` \| `"epigraph"` \| `"front_matter"` \| `"back_matter"` \| `"object"` |
| `blocks[].parent_node_id` | `string \| null` | `MIN` | Да | `null` только для корневых узлов |
| `blocks[].heading_level` | `integer \| null` | `MIN` | Да | `1..6` для `part`/`chapter`/`section`/`subsection`/`heading`; иначе `null` |
| `blocks[].numbering_label` | `string \| null` | `OPT` | Да | Напр. `"§ 2.3"`, `"п. 4.1.2"`, `"Рис. 12"`, `"(3.4)"` |
| `blocks[].list_meta` | `object \| null` | `OPT` | Да | `{ depth: integer>=0, marker: string\|null, ordered: boolean }` |
| `blocks[].effective_text` | `string \| null` | `MIN` | Да | **ПОЛНЫЙ** текст без обрезки; `null` только для нетекстовых объектов или `NOT_PROCESSED`/`EXTRACTION_ERROR`/`LOST` |
| `blocks[].raw_text` | `string \| null` | `OPT` *(обяз. при правке)* | Да | Исходный текст слоя/OCR до правок (`REQUIRED`, если `effective_text` отличается от исходного извлечения) |
| `blocks[].dehyphenation_edits` | `array \| null` | `EXT` | Да | Список исправлений переносов `{ offset, before, after }` |
| `blocks[].language` | `string \| null` | `OPT` | Да | BCP 47 (напр. `"ru"`, `"en"`, `"de"`), если отличается от основного языка книги *(задел многоязычного чтения; переводы в BRN v1.0 **не** входят)* |
| `blocks[].writing_direction` | `enum \| null` | `OPT` | Да | `"ltr"` \| `"rtl"` \| `"ttb"` \| `null` (переопределение направления для смешанных вставок) |
| `blocks[].anchors` | `object[]` | `MIN` | Нет | Массив привязок к `source.pdf` (см. раздел 4; может быть `[]` только для чисто синтетических структурных контейнеров) |
| `blocks[].semantic_title` | `string \| null` | `OPT` (`FULL`: `tables`/`formulas`/`assets`) | Да | «Что это за объект» (`GAP-17`); запрещено выдумывать |
| `blocks[].semantic_description` | `string \| null` | `OPT` (`FULL`: `tables`/`formulas`/`assets`) | Да | Краткое пояснение содержания объекта (`GAP-17`) |
| `blocks[].structure_ref` | `object \| null` | `MIN` (для `table`/`formula`) | Да | `{ kind: "table"\|"formula", ref_id: string, file: string\|null, entry_present: boolean, parse_state: "full"\|"partial"\|"crop_only"\|"unparsed"\|"absent" }`. При `entry_present: false` (напр. в `minimal`) `file` обязан быть `null` и `parse_state: "absent"` |
| `blocks[].asset_refs` | `string[]` | `OPT` | Нет | Относительные пути в `assets/*` (включая кропы нераспознанных формул/таблиц в `minimal`!) |
| `blocks[].status` | `StatusEnvelope` | `MIN` | Нет | Обязательная модель A2–A3 (см. раздел 6) |

### 2.9. `structures/tables.json` — `[FULL]` *(в `MIN` допускаются заглушки в `book-source.json`)*
| Поле (элемента `tables[]`) | Тип | Обяз. | Nullable | Описание |
| :--- | :--- | :---: | :---: | :--- |
| `table_id` / `node_id` | `string` | `FULL` | Нет | Стабильный ID, совпадает с блоком `kind="table"` в `book-source.json` |
| `table_number` | `string \| null` | `FULL` | Да | Напр. `"2.4"` или `"Приложение А.1"` |
| `caption` | `string \| null` | `FULL` | Да | Оригинальная подпись таблицы |
| `semantic_title` / `semantic_description` | `string \| null` | `FULL` | Да | Семантическое название/описание (`GAP-17`) |
| `headers` | `string[][]` | `FULL` | Нет | Многоуровневая шапка (минимум 1 строка или `[]`, если таблица без шапки) |
| `rows` | `array<array<TableCell>>` | `FULL` | Нет | Полная сетка строк и ячеек; **отбрасывать строки запрещено!** |
| `TableCell.text` | `string` | `FULL` | Нет | Текст ячейки (полный, без обрезки) |
| `TableCell.row_span` / `col_span` | `integer` | `FULL` | Нет | По умолчанию `1` (`>= 1`) |
| `TableCell.is_header` | `boolean` | `OPT` | Нет | По умолчанию `false` |
| `TableCell.unit` | `string \| null` | `OPT` | Да | Единица измерения ячейки (если вынесена/распознана) |
| `TableCell.confidence` | `number \| null` | `OPT` | Да | `[0..1]` |
| `column_units` | `Array<string \| null>` | `FULL` | Нет | Единицы измерения столбцов (напр. `["мм", "МПа", null]`; `[]` если не применимо) |
| `notes` / `footnotes` | `string[]` | `FULL` | Нет | Примечания и сноски под таблицей |
| `continued_from_table_id` | `string \| null` | `OPT` | Да | Ссылка на предыдущую часть многостраничной таблицы |
| `continued_on_pages` | `integer[]` | `OPT` | Нет | 0-based `page_index` продолжений |
| `mention_node_ids` | `string[]` | `OPT` | Нет | Ссылки на повторные упоминания таблицы в тексте или перечне таблиц *(не создавать дубль таблицы!)* |
| `asset_crop_path` | `string \| null` | `FULL` | Да | **Обязателен**, если `status.reliability_status != "CHECKED"` или структура неполная (`REQUIRED`) |
| `anchors` | `RegionAnchor[]` | `FULL` | Нет | Одна или несколько областей на страницах PDF |
| `status` | `StatusEnvelope` | `FULL` | Нет | Честный статус A2–A3 |

### 2.10. `structures/formulas.json` — `[FULL]` *(в `MIN` допускаются заглушки в `book-source.json`)*

> **Практическое правило для формул (`REQUIRED`):** у каждой формулы различаются, но однозначно связаны: (1) **внутренний `formula_id`** (равный `node_id`), (2) **напечатанный номер `equation_number`** (если есть в книге), (3) **страница и область `anchors[]`** в `source.pdf`, (4) **связь с местом в нормализованном тексте** (`node_id` / `text_anchor_node_id`). **Повторные упоминания формулы** в тексте, указателе формул или перечне в конце книги **обязаны ссылаться на тот же `formula_id`** (через `mention_node_ids[]` и/или `structure_ref.ref_id`), а не создавать новую независимую формулу. Сложные уровни математической экспертизы и доказательства эквивалентности **не требуются**.

| Поле (элемента `formulas[]`) | Тип | Обяз. | Nullable | Описание |
| :--- | :--- | :---: | :---: | :--- |
| `formula_id` / `node_id` | `string` | `FULL` | Нет | Внутренний стабильный ID, совпадает с основным блоком `kind="formula"` |
| `equation_number` | `string \| null` | `FULL` | Да | Напечатанный в книге номер (напр. `"(4.12)"`, `"3.1"`); отдельное поле, не заменяет `formula_id`! |
| `text_anchor_node_id` | `string \| null` | `OPT` | Да | Ссылка на связанное место в нормализованном тексте (по умолчанию совпадает с `node_id`) |
| `mention_node_ids` | `string[]` | `OPT` | Нет | Список `node_id` повторных упоминаний (текст, указатель/перечень формул в конце книги) — ссылаются на **тот же** `formula_id` |
| `display_mode` | `enum` | `FULL` | Нет | `"block"` \| `"inline"` |
| `raw_text` | `string \| null` | `FULL` | Да | **Полный** текст формулы без обрезки 140/320 симв. (`null` допустим при `math_format: "none"`) |
| `math_format` | `enum` | `FULL` | Нет | `"none"` \| `"raw_text"` \| `"latex_heuristic"` \| `"latex_verified"` \| `"mathml"` |
| `latex` / `mathml` | `string \| null` | `OPT` | Да | Эвристику **запрещено** помечать как `latex_verified` (`REQUIRED`) |
| `variables` | `array \| null` | `EXT` | Да | Опц. расшифровка символов `{ symbol, meaning, unit? }` |
| `semantic_title` / `semantic_description` | `string \| null` | `FULL` | Да | Напр. «КПД цилиндрической зубчатой передачи» (`GAP-17`) |
| `asset_crop_path` | `string \| null` | `FULL` | Да | **Обязателен**, если `math_format` не равен `"latex_verified"`/`"mathml"` или `status.reliability_status != "CHECKED"` (`REQUIRED`) |
| `anchors` | `RegionAnchor[]` | `FULL` | Нет | Одна или несколько областей на страницах PDF |
| `status` | `StatusEnvelope` | `FULL` | Нет | Честный статус A2–A3 |

### 2.11. `navigation/page-map.json` — `[MIN]` (`REQUIRED`)
Описывает **каждую** страницу `source.pdf` (`0 .. page_count - 1`) без пропусков — ключ к корректному переходу PDF ⇄ Reflow (см. раздел 4):
- `page_index` (`0..page_count-1`, строго все страницы), `printed_page_label` (`string | null`), `width_pt` / `height_pt` (`> 0`, **размеры отображённой страницы после `crop_box` и `rotation_deg`**), `rotation_deg` (`0 | 90 | 180 | 270`, по часовой стрелке), `media_box` / `crop_box` (`[x0,y0,x1,y1]` в **сыром PDF User Space**, `pt`, начало в левом нижнем углу, **до** `/Rotate`), `coordinate_space` (`"display_normalized_top_left"`), `coverage_class` (`"text_layer"` | `"ocr_layer"` | `"hybrid"` | `"image_only"` | `"blank"` | `"unprocessed"`), `node_ids[]` (упорядоченный список `node_id` на странице).

### 2.12. `navigation/id-aliases.json` — `[FULL при package_revision > 1]` (`REQUIRED` при изменении ID)
- Массив `{ old_id, new_id, entity_kind, reason: "split"|"merge"|"reextracted"|"normalized"|"renamed", confidence: number [0..1] | null, from_revision, to_revision }`.
- **`REQUIRED` инварианты:** `from_revision < to_revision`, `old_id != new_id`, запрет циклов между ревизиями (подробный 5-проходный алгоритм сопоставления — [`18_SPECIFICATION_CONSISTENCY_REVIEW.md`](./18_SPECIFICATION_CONSISTENCY_REVIEW.md), разд. 5).

### 2.13. `assets/catalog.json` — `[FULL]` *(в `MIN` — опционально, если приложены кропы нераспознанных формул/таблиц)*
- Единый реестр всех бинарных ресурсов в `assets/`: `asset_path`, `kind` (`"cover"` | `"figure"` | `"scheme"` | `"table_crop"` | `"formula_crop"` | `"other"`), `mime_type`, `sha256`, `size_bytes`, `width_px`, `height_px`, `node_id` (`string | null`), `caption` (`string | null`), `alt_text` (`string | null`), `semantic_title` (`string | null`), `semantic_description` (`string | null`), `anchors[]`, `status`.

### 2.14. `passport/metadata.json` — `[MIN]` *(единственный паспорт книги — `PROPOSED` путь)*
- `schema_version`, `book_id`, `missing_fields_policy: "preserve_null_never_fabricate"`.
- `bibliographic`: `title`, `subtitle`, `authors[]`, `translator[]`, `editor[]`, `year` (`int|null`), `publisher`, `city`, `series`, `volume`, `edition`, `isbn`, `other_identifiers[]` (`{ scheme, value }`), `original_language`, `additional_languages[]`, `writing_direction` (`"ltr"|"rtl"|"ttb"|null`), `page_count`, `human_verified`.
- **Три независимых уровня классификации (`REQUIRED`, `ABB-D04`):**
  - `publication_types[]`: `{ value, custom_label?, source, confidence?, verification_status }` *(допустимо `[{"value":"unknown",...}]`)*;
  - `subject_domains[]`: `{ value, topics[], custom_label?, source, confidence?, verification_status }` *(допустимо `[]`)*;
  - `genre`: `string | null`;
  - `bibliographic_classifications[]`: `{ scheme: "BBK"|"UDK"|"DDC"|"LCC"|"GRNTI"|"OECD"|"CUSTOM", custom_scheme_name?, raw_value, normalized_value?, edition_hint?, source, source_page_index?, verification_status }` *(оригинальное написание в `raw_value` сохраняется символ в символ; при отсутствии — `[]`, **не ошибка**!)*.
  - **Статус проверки в паспорте (`A2`):** `verification_status` использует явные значения `"human_confirmed"` | `"auto_extracted"` | `"unverified"` | `"ambiguous"` — чтобы исключить путаницу автоизвлечения с проверкой человеком!
- `reconstruction_passport`: `disclaimer` (обязательный непустой текст), `primary_source_rule: "original_pdf_is_authoritative"`, `produced_at`, `producer_name`, `producer_version`, `methods_summary[]` *(без выдумывания и без раскрытия приватных ключей)*.

### 2.15. `provenance/sources.json` — `[MIN]` (`REQUIRED`)
- `primary_source_id`, `sources[]`: `{ source_id, role: "primary_pdf"|"auxiliary_pdf"|"errata"|"external_catalog"|"manual_notes", file_path: string|null, sha256: string|null, size_bytes: integer|null, page_count: integer|null, description, embedded: boolean }`.
- Для `primary_pdf`: `file_path` обязан быть `"source.pdf"`, `embedded: true`, `sha256` обязан совпадать с `manifest.source_pdf_sha256`.

### 2.16. `provenance/source-mapping.json` — `[FULL]` (`RECOMMENDED`, `GAP-21`)
- Реализует триаду **`SOURCE + FLOW + STATE history`** на уровне отдельных узлов/объектов (см. раздел 6).

### 2.17–2.18, 2.20. Резервные файлы `EXT` (`OUT_OF_SCOPE_V1_0` — вне обязательных схем v1.0)
- `provenance/corrections-summary.jsonl`, `content/concepts.json`, `navigation/indexes.json`, `reports/quality-report.json` и `content/book.md` сохранены в дереве как **резерв расширения** (не обязательны для контракта v1.0 и **не требуют** отдельных JSON Schema на текущем этапе).

### 2.19. `reports/readiness-report.json` — `[MIN]` (`REQUIRED`, `A6`)
- `production_readiness` (`"production"` | `"working"`), `completeness_tier`, `consumer_warnings[]` (`{ code, severity: "info"|"warning"|"blocker", message, affected_count? }`), `missing_capabilities[]`, `unresolved_counts`.
- **`metrics_groups` (ровно 7 независимых групп без единого взвешенного % — `A6`):**
  1. `source_integrity` (оригинал PDF, доп. копии, покрытие страниц);
  2. `text_completeness` (доля блоков с полным текстом, `coverage_class` по страницам);
  3. `structure_and_toc` (оглавление, иерархия, `reading_order`);
  4. `special_objects` (таблицы с ячейками/кропами, формулы с LaTeX/кропами, иллюстрации);
  5. `grounding_and_links` (доля узлов с валидным `bbox`/`quote_hash`, `relations`);
  6. `verification_coverage` (отдельные счётчики `CHECKED` человеком vs `RECOGNIZED` vs `UNCERTAIN` vs `LOST` vs техн. ошибки `processing_state`);
  7. `metadata_and_classification` (библиография, ББК/УДК, дисклеймер).

---

## 3. Единая система идентификаторов и правила стабильности

### 3.1. Формат идентификаторов (`REQUIRED` / `RECOMMENDED`)

- **`REQUIRED`** Допустимый алфавит (совместим с M0.2): `^[A-Za-z0-9._:-]{1,128}$` (только ASCII, без пробелов, регистрозависимость фиксирована — рекомендуется нижний регистр).
- **`REQUIRED`** **Запрещено** использовать в качестве постоянного идентификатора порядковый индекс блока или картинки на странице (`p12_b3`, `p12_img0`), который сдвигается при повторном OCR или изменении нарезки абзацев (`GAP-09`).
- **`RECOMMENDED`** Префиксы по типу сущности (формат `<prefix>_<opaque_stable_key>`):

| Сущность | Префикс | Пример |
| :--- | :--- | :--- |
| Структурный узел (глава, раздел, часть) | `sec_` | `sec_01J7K8M9...` или `sec_ch02_s03_a1b2c3` |
| Текстовый блок (абзац, список, сноска) | `blk_` | `blk_7f9a2c41e80b` |
| Таблица | `tbl_` | `tbl_02_04_9c12ab` |
| Формула | `frm_` | `frm_04_12_3d8f11` |
| Иллюстрация / схема | `fig_` / `sch_` | `fig_01_07_5a4e02` |
| Понятие / термин | `cpt_` | `cpt_gear_ratio_88d1` |
| Связь (`relations.json`) | `rel_` | `rel_000142_a9b0c1` |
| Источник (`sources.json`) | `src_` | `src_primary_pdf` |
| Событие преобразования | `evt_` | `evt_20261227_0042` |

### 3.2. Правила стабильности при повторной обработке (`REQUIRED`)

1. **Повторный запуск над тем же `source.pdf` без изменения содержания** обязан сохранять прежние ID (детерминированное сопоставление или генерация из `book_id` + устойчивого ключа + сверка).
2. **Обновление книги (`package_revision: N -> N+1`):**
   - если объект соответствует ранее существовавшему объекту (по тексту/`quote_hash` + `page_index` + перекрытию `bbox`), **сохраняется старый ID**;
   - если объект расщеплён, слит или переименован — создаётся новый ID, а в `navigation/id-aliases.json` (`FULL`) **обязательно** записывается связь `old_id -> new_id` с указанием `reason`.
3. **Уникальность:** каждый `node_id` уникален во всём `content/book-source.json`; `table_id`/`formula_id` совпадают с `node_id` соответствующего блока.
4. **Защита закладок читателя (`RECOMMENDED`):** ABB дополнительно хранит резервный якорь `(source_pdf_sha256, page_index, quote_hash)` рядом с `node_id` для случаев, когда пользователь обновляет книгу со старого `.bpkg` без `id-aliases.json`.

---

## 4. Геометрия, координаты, поворот и переход к `source.pdf`

### 4.1. Каноническая система координат (`REQUIRED`)

| Параметр | Нормативное значение |
| :--- | :--- |
| Индексация страниц (`page_index`) | **0-based** целое число (`0 <= page_index < page_count`). Печатный номер (`"IV"`, `"12"`) хранится отдельно в `printed_page_label` |
| Пространство координат (`coordinate_space`) | **`display_normalized_top_left`** — нормализованное **экранное пространство страницы после применения `/Rotate` и `crop_box`** (если `crop_box` задан, иначе `media_box`) |
| Начало координат `(0, 0)` | **Левый верхний угол** отображённой страницы |
| Противоположный угол `(1, 1)` | **Правый нижний угол** отображённой страницы |
| Порядок координат `bbox` | Массив ровно из 4 чисел `[x0, y0, x1, y1]` (IEEE 754 float, рекомендуется точность 4–6 знаков после запятой) |
| Инварианты `bbox` (`ISS-02`) | `0 <= x0 < x1 <= 1` и `0 <= y0 < y1 <= 1` (вырожденные боксы с нулевой площадью **запрещены**) |
| Поворот страницы (`rotation_deg`) | Значение по часовой стрелке из PDF `/Rotate`: строго `0` \| `90` \| `180` \| `270` *(фиксируется в `page-map.json` для проверки и преобразования при необходимости)* |
| Пиксельные координаты | **Запрещены** в основном контракте `bbox` (зависят от DPI рендеринга и ломают независимость ABB) |

### 4.2. Объекты на нескольких областях и нескольких страницах (`REQUIRED`)

- У каждого блока используется массив **`anchors[]`** (а не один плоский `bbox`).
- Абзац, таблица или формула, перетекающие через границу колонки или страницы, содержат несколько элементов `region_anchor` с явным полем **`segment_index`** (`0, 1, ...`), собственным `page_index` и `bbox`.
- **`text_anchor`** обязан содержать `quote_hash` (SHA-256 от нормализованного фрагмента) и не может быть пустым объектом (`ISS-01`).
- **`page_anchor`** задаётся только когда точная область (`bbox`) неизвестна (допустимо с честным предупреждением — ABB открывает страницу целиком, без ложной подсветки случайного угла).

### 4.3. Правило преобразования в ABB (`REQUIRED`)

При рендеринге страницы `source.pdf` размером `(W_px, H_px)` (уже с учётом `rotation_deg` и `crop_box`, как это делает `PdfRenderer`):
- `left = x0 * W_px`, `top = y0 * H_px`, `right = x1 * W_px`, `bottom = y1 * H_px`.
- Если в `page-map.json` указан `rotation_deg != 0`, ABB **не** применяет повторный поворот к `bbox` (потому что `bbox` уже в `display_normalized_top_left`), а лишь проверяет, что соотношение сторон отрендеренной страницы соответствует `(width_pt, height_pt)` после поворота.

---

## 5. Представление контента и различие состояний отсутствия данных

### 5.1. Пять строго различаемых состояний (`REQUIRED`)

Отсутствие ISBN, ББК, УДК или невозможность распознать отдельную формулу **не являются ошибкой пакета**. Контракт обязан различать:

| Ситуация | Как кодируется в `.bpkg` | Поведение ABB |
| :--- | :--- | :--- |
| **1. Поле отсутствует (не применимо / не заполнено)** | Ключ отсутствует (для опц. полей) или `null` / `[]` | Не отображать пустые строки; не выдумывать |
| **2. Значение неизвестно** | `null` (или `value: "unknown"` в `publication_types`) + `verification_status: "unverified"` | Показать «не указано» в Паспорте; сборка не блокируется |
| **3. Объект не обработан** | `processing_state: "NOT_PROCESSED"` (или `"OCR_REQUIRED"`) | Показать кроп/переход в `source.pdf` + явную метку |
| **4. Объект не удалось восстановить** | `processing_state: "EXTRACTION_ERROR"` / `"OCR_ERROR"` или `reliability_status: "LOST"` *(A3: только дефект оригинала!)* | Показать доступный кроп или `source.pdf` + честное предупреждение |
| **5. Объект проверен человеком** | `reliability_status: "CHECKED"` **и** `human_verification.status: "confirmed"` | Зелёный значок «Проверено по оригиналу» (`A2`) |

### 5.2. Неполные формулы и таблицы в `minimal` (`REQUIRED`)

- Даже в уровне **`minimal`** нераспознанная формула или таблица **не должна исчезать** из `content/book-source.json`.
- Она сохраняется как блок `kind: "formula"` / `"table"` со своим стабильным `node_id`, `reading_order`, `parent_node_id`, `anchors[]` (координаты и страница `source.pdf`), честным `status` и, при наличии, `asset_refs: ["assets/formulas/<id>.png"]` (или `assets/tables/<id>.png`).
- В `minimal` допустимо `effective_text: null` и `structure_ref: { kind: "formula", ref_id: "...", file: null, entry_present: false, parse_state: "absent" }`. В `full` добавляются полные файлы `structures/tables.json` и `structures/formulas.json` (если запись-заглушка есть — `entry_present: true`, `parse_state: "crop_only" | "partial" | "full"`) и обязательные кропы для непроверенных объектов.
- **Кропы в `minimal` без `assets/catalog.json`:** разрешены; отсутствие `catalog.json` в `minimal` не является ошибкой, но каждый файл из `asset_refs[]` обязан присутствовать в `package-integrity.json` и ZIP.

### 5.3. Связь текста, структуры, графики и семантики

- **`REQUIRED`** Полный текст (`effective_text`) никогда не обрезается (политика `"never_truncate"`).
- **`REQUIRED`** Иерархия задаётся через `parent_node_id` и `heading_level`, а не строковым дублированием заголовка главы.
- **`REQUIRED`** Колонтитулы и номера страниц помечаются через `role_tag` (`running_header` / `running_footer` / `page_number`), чтобы ABB скрывал их в Reflow, не удаляя из модели.
- **`FULL` (`GAP-17`)** `semantic_title` и `semantic_description` отделяют смысл объекта (*«что это»*) от `node_id` (*«где это»*) и `caption` (*подпись в книге*). При отсутствии достоверного описания — `null`.

---

## 6. Provenance, статусы достоверности и независимость от движков BRN

### 6.1. Структура `StatusEnvelope` (`REQUIRED`, правила `A2` и `A3`)

В каждом узле `book-source.json`, таблице, формуле и элементе `assets/catalog.json`:

| Поле | Допустимые значения | Нормативное правило |
| :--- | :--- | :--- |
| `reliability_status` | `"RECOGNIZED"` \| `"CHECKED"` \| `"RECONSTRUCTED"` \| `"UNCERTAIN"` \| `"LOST"` | **`CHECKED`** разрешён **только** при `processing_state == "PROCESSED"`, `human_verification.status == "confirmed"` и `verified_at != null` (`A2`). **`LOST`** разрешён **только** при подтверждённом дефекте самого оригинала (`A3`) и **несовместим** с `EXTRACTION_ERROR`/`OCR_ERROR`/`RECONCILIATION_ORPHANED` |
| `processing_state` | `"PROCESSED"` \| `"NOT_PROCESSED"` \| `"EXTRACTION_ERROR"` \| `"OCR_REQUIRED"` \| `"OCR_ERROR"` \| `"RECONCILIATION_ORPHANED"` | Технические ошибки кодируются **здесь**, а не как `LOST` (`A3`) |
| `auto_check` | `{ status: "passed"\|"warning"\|"failed"\|"not_run", checks: string[], checked_at: string\|null }` | Хранится отдельно; `"passed"` **никогда** не даёт `CHECKED` (`A2`) |
| `human_verification` | `{ status: "not_reviewed"\|"confirmed"\|"rejected"\|"needs_review", verified_at: string\|null, reviewer_role: string\|null, note: string\|null }` | Без хранения личных email/секретов в `.bpkg` |

**Жёсткое правило для ABB (`REQUIRED`):** ABB **не имеет права** самостоятельно повышать `reliability_status` или `human_verification.status` ни при каких обстоятельствах (включая ответы опционального ИИ).

### 6.2. Триада `SOURCE + FLOW + STATE history` в `provenance/source-mapping.json` (`FULL`, `GAP-21`)

Каждая запись `mappings[]` связывает `node_id` с тремя независимыми слоями:
- **`source` (`SOURCE`):** `source_id` (из `provenance/sources.json`), `page_indices[]`, `quote_hash?`, `source_pdf_sha256`.
- **`flow` (`FLOW`):** упорядоченный список шагов обработки `{ step_id, stage: "extract"|"ocr"|"layout"|"table_parse"|"formula_parse"|"dehyphenate"|"manual_edit"|"reconcile", method, tool_name?, tool_version?, timestamp }`. Поле `tool_name` носит **информационный** характер для аудита — ABB не ветвит логику по имени OCR-движка!
- **`state_history` (`STATE history`):** журнал смен `reliability_status` / `processing_state` `{ timestamp, from_status, to_status, actor_kind: "pipeline"|"human", reason? }`.

---

## 7. Три уровня комплектности и гарантированные возможности ABB

| Файл / компонент | `minimal` | `full` | `extended` |
| :--- | :---: | :---: | :---: |
| `package-meta.json` | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` *(в `MIN`: `[]`)* | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `source.pdf` (`STORE`, неизменённый оригинал, `A1`) | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `package-integrity.json` | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `content/book-source.json` *(полный текст + заглушки формул/таблиц + A2–A3)* | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `navigation/page-map.json` *(все страницы, `rotation_deg`, `coverage`)* | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `passport/metadata.json` *(библиография, 3 уровня, ББК/УДК если есть, дисклеймер)* | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `provenance/sources.json` | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `reports/readiness-report.json` *(7 групп метрик `A6`)* | **`REQUIRED`** | **`REQUIRED`** | **`REQUIRED`** |
| `assets/formulas/*`, `assets/tables/*` для *нераспознанных* объектов | `RECOMMENDED` | **`REQUIRED`** | **`REQUIRED`** |
| `structures/tables.json` + `structures/formulas.json` | — *(заглушки в `book-source`)* | **`REQUIRED`** | **`REQUIRED`** |
| `assets/catalog.json` + `assets/images/*` + `assets/cover.*` *(если есть)* | — | **`REQUIRED`** | **`REQUIRED`** |
| `semantic_title` / `semantic_description` *(если достоверно известны)* | — | **`REQUIRED`** *(nullable)* | **`REQUIRED`** *(nullable)* |
| `provenance/source-mapping.json` (`SOURCE + FLOW + STATE history`) | — | **`REQUIRED`** | **`REQUIRED`** |
| `navigation/id-aliases.json` *(если `package_revision > 1`)* | — | **`REQUIRED`** *(при `rev>1`)* | **`REQUIRED`** *(при `rev>1`)* |
| `search.db` (переносимый SQLite FTS5, `STORE`) | `OPT` *(см. `OD-03`)* | `OPT` *(реком. строить в ABB — `OD-03`)* | `OPT` *(см. `OD-03`)* |
| `provenance/sources/*.pdf` *(использованные доп. копии, `A7`)* | — | — | **`REQUIRED`** *(если использованы)* |
| `provenance/corrections-summary.jsonl` | — | — | **`REQUIRED`** |
| Наполненный граф `relations.json` *(если в книге есть ссылки)* | — | `OPT` | **`REQUIRED`** *(при наличии ссылок)* |
| `content/concepts.json`, `navigation/indexes.json` *(при наличии)* | — | — | **`REQUIRED`** *(при наличии)* |
| `content/book.md`, `reports/quality-report.json` | — | — | **`RECOMMENDED`** |

### Гарантированные возможности Android-приложения ABB по уровням

- **`minimal`:** полноценное Reflow-чтение **всего доступного текста** книги (без обрезки 320 симв.), оглавление, копирование фрагментов, честные статусы достоверности, паспорт с дисклеймером и библиографией/ББК/УДК (если переданы), **точные переходы к странице/области `source.pdf`** (и видимые заглушки нераспознанных формул/таблиц с переходом в оригинал), **базовый оффлайн-поиск** (при утверждении построения FTS5 в ABB по `OD-03` — либо при наличии `search.db`).
- **`full`:** всё из `minimal` **плюс** нативные таблицы (с объединениями, единицами и примечаниями + кропы), формулы (проверенный LaTeX/MathML или PNG/SVG-кроп + номер), иллюстрации/схемы/обложка (и Adaptive Icon), семантическая навигация и поиск по `semantic_title`/`semantic_description`, поэлементное происхождение (`source-mapping.json`), сохранение закладок при обновлениях (`id-aliases.json`).
- **`extended`:** всё из `full` **плюс** просмотр/сравнение дополнительных копий PDF, история существенных исправлений, навигация по графу перекрёстных ссылок, предметные/алфавитные указатели и глоссарий понятий, экспорт Markdown и постраничная диагностика качества.

---

## 8. Разделение ответственности (`BRN` / `ABB` / `SHARED` / `OPTIONAL`)

| Область | **`BRN`** (Станок № 1) | **`ABB`** (Станок № 2) | **`SHARED`** / **`OPT`** |
| :--- | :--- | :--- | :--- |
| **Оригинал и библиография** | Сохранить неизменный `source.pdf`, извлечь/заполнить библиографию, 3 уровня классификации и ББК/УДК (`nullable`) | Проверить SHA-256, не изменять `source.pdf`, отображать карточку и профиль | Формат `passport/metadata.json` (`SHARED`) |
| **Текст и иерархия** | Полный `effective_text`, `raw_text`, `role_tag`, `parent_node_id`, `heading_level`, `reading_order` | Построить внутреннюю `book_content.db`, вёрстку Reflow, скрыть колонтитулы | Политика `never_truncate` (`SHARED`) |
| **Формулы, таблицы, графика** | Ячейки/единицы/примечания, полный текст/LaTeX/MathML, кропы, `images/`, `cover.*`, `assets/catalog.json` | Построить `thumbnails/`, рендерить нативно/KaTeX/кроп с fallback в `source.pdf` | — |
| **Идентификаторы и геометрия** | Стабильные `node_id`, `id-aliases.json`, `page-map.json`, `anchors[]` в `display_normalized_top_left` | Преобразовать `bbox` в координаты экрана, хранить резерв `(page_index, quote_hash)` в закладках | Формат ID и координат (`SHARED`) |
| **Полнотекстовый поиск (SQLite FTS5)** | **Рекомендация (`RECOMMENDED`, `OD-03`):** **не обязывать** BRN собирать `search.db` — достаточно полного текста и структуры | **Рекомендация (`RECOMMENDED`, `OD-03`):** самостоятельно строить SQLite FTS5 (`unicode61`, `yo_folded`, `bm25`) из готового `book-source.json` + `structures/*.json` | Готовый `search.db` в `.bpkg` — `OPT` переносимый индекс |
| **Обратные индексы и навигация** | Передать `toc.json`, `page-map.json`, опц. `relations.json` и `indexes.json` | Построить обратные индексы (реестры формул/таблиц/рисунков/страниц), **`BNE`**, `back-stack`, `NOT_FOUND`/`UNRESOLVED` | — |
| **Достоверность и происхождение** | Выгрузить `StatusEnvelope` (A2–A3), `sources.json`, `source-mapping.json`, 7 групп метрик | Показывать честные статусы; **запрещено** повышать статус достоверности | Запрет на выдумывание (`SHARED`) |
| **Пользовательские данные и сборка** | **Запрещено** включать закладки читателя и Android-специфику в `.bpkg` | `Room` (закладки, заметки, позиция, ответы ИИ), генерация и подпись APK | `brn-feedback-report.json` (`ABB → BRN`, `OPT`) |

> **Обоснование рекомендации по SQLite FTS5 (`OD-03`):** построение FTS5 не требует OCR или анализа PDF — это детерминированная индексация уже готового JSON-текста. Перенос этой обязанности в ABB (с сохранением `search.db` как необязательного оптимизационного файла) снижает связность двух станков, позволяет ABB свободно обновлять схему индекса (например, под `semantic_title` и формулы) без перевыпуска `.bpkg` и уменьшает вес пакета. **Окончательный выбор остаётся за владельцем (`OD-03`).**

---

## 9. Версионирование, обратная совместимость, целостность и неизвестные поля

1. **SemVer (`REQUIRED`):** `format_version`, `schema_version` и `min_runtime_version` следуют `MAJOR.MINOR.PATCH`:
   - `PATCH` — исправление опечаток/уточнение валидации без изменения структуры;
   - `MINOR` — добавление новых опциональных полей/файлов (совместимо назад);
   - `MAJOR` — несовместимые переименования/удаления обязательных полей или смена системы координат.
2. **Обратная совместимость с M0.2 (`RECOMMENDED`):** корневые файлы `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json`, `package-integrity.json`, `source.pdf` сохраняют совместимость со схемами M0.2 v1.0.0. Пакеты M0.2 без `content/book-source.json` ABB обрабатывает только в диагностическом / ограниченном режиме (как указано в документе `03`), не выдавая их за производственный релиз.
3. **Контроль целостности (`REQUIRED`):**
   - `package-integrity.json` содержит `sha256` и `size_bytes` каждого файла (без self-hash);
   - перекрёстная сверка `manifest.source_pdf_sha256 == package-integrity["source.pdf"].sha256 == provenance/sources.json[primary].sha256`;
   - любое расхождение вызывает жёсткий отказ (`REJECT_INTEGRITY_MISMATCH`, `Fail Closed`).
4. **Неизвестные поля и `MINOR`-совместимость (`PROPOSED`, `SD-03`):**
   - В файлах совместимости M0.2 соблюдаются строгие правила M0.2.
   - В новых файлах `Production BookPackage` расширения допускаются под префиксом **`x_`** (`^x_[a-z0-9_]+$`, согласованно на корневых и вложенных объектах; пространства имён `x_brn_*`, `x_abb_*`, `x_vendor_*`).
   - **Три режима SemVer-валидации** (снимают конфликт `additionalProperties: false` с `MINOR`-обновлениями):
     - `pkg.MAJOR != abb.supportedMajor` → жёсткий отказ (`REJECT_UNSUPPORTED_VERSION`);
     - `pkg.MAJOR == abb.supportedMajor` и `pkg.MINOR <= abb.supportedMinor` → **строгая** проверка схемы (опечатки в ключах отклоняются);
     - `pkg.MAJOR == abb.supportedMajor` и `pkg.MINOR > abb.supportedMinor` → **толерантная** проверка (неизвестные необязательные поля пропускаются с `WARN_NEWER_MINOR_FIELD`).
   - Проверка `min_runtime_version` выполняется как **`abb_runtime_version >= min_runtime_version`**, а не равенство `MAJOR`.

5. **Многоязычное чтение (задел вне BRN v1.0):**
   - BRN **не обязан** создавать переводы и не включает их в обязательный пакет v1.0.
   - Достаточная точка расширения в v1.0: исходный язык книги в `manifest.json`/`passport/metadata.json` и опциональные `blocks[].language` (BCP 47) + `blocks[].writing_direction` в `content/book-source.json`. Будущие переводы создаёт ABB/внешняя система и хранит отдельно по ключу `(translation_set_id, source_node_id)`, не перезаписывая оригинальный текст и структуру.

---

## 10. Сводная таблица обязательности полей (ключевые объекты)

| Файл | Ключевой путь поля | Тип | Nullable | Кард. | Уровень | Метка |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `package-meta.json` | `format_version`, `package_kind`, `completeness_tier`, `production_readiness`, `book_id`, `package_revision`, `created_at`, `producer`, `capabilities[]` | смеш. | Нет | `1` / `0..*` | `MIN` | `REQUIRED` |
| `package-meta.json` | `brn_variant_compat` | `enum` | Да | `0..1` | `OPT` | `PROPOSED` |
| `source.pdf` | бинарный PDF (`STORE`) | binary | Нет | `1` | `MIN` | `REQUIRED` |
| `package-integrity.json` | `algorithm`, `files{<path>: {sha256, size_bytes}}` | object | Нет | `1..*` | `MIN` | `REQUIRED` |
| `manifest.json` | `schema_version`, `min_runtime_version`, `book_id`, `title`, `language`, `languages[]`, `page_count`, `source_pdf_sha256` | смеш. | Нет | `1` | `MIN` | `REQUIRED` |
| `content/book-source.json` | `text_truncation_policy` (`"never_truncate"`), `blocks[]` | enum / arr | Нет | `1..*` | `MIN` | `REQUIRED` |
| `book-source.json` | `blocks[].node_id`, `reading_order`, `kind`, `role_tag`, `anchors[]`, `status` | смеш. | Нет | `1` | `MIN` | `REQUIRED` |
| `book-source.json` | `blocks[].effective_text`, `parent_node_id`, `heading_level` | смеш. | Да | `0..1` | `MIN` | `REQUIRED` |
| `book-source.json` | `blocks[].raw_text` | string | Да | `0..1` | `FULL` | `RECOMMENDED` |
| `book-source.json` | `blocks[].semantic_title`, `semantic_description` | string | Да | `0..1` | `FULL` | `PROPOSED` |
| `book-source.json` | `blocks[].dehyphenation_edits[]` | array | Да | `0..*` | `EXT` | `RECOMMENDED` |
| `structures/tables.json` | `tables[].table_id`, `headers[][]`, `rows[][]`, `column_units[]`, `notes[]`, `anchors[]`, `status` | смеш. | Нет | `0..*` | `FULL` | `REQUIRED` |
| `structures/tables.json` | `tables[].asset_crop_path` *(обяз. при неполной/`!=CHECKED`)* | string | Да | `0..1` | `FULL` | `REQUIRED` |
| `structures/formulas.json` | `formulas[].formula_id`, `display_mode`, `math_format`, `anchors[]`, `status` | смеш. | Нет | `0..*` | `FULL` | `REQUIRED` |
| `structures/formulas.json` | `formulas[].raw_text`, `latex`, `mathml`, `equation_number` | string | Да | `0..1` | `FULL` | `REQUIRED` |
| `structures/formulas.json` | `formulas[].asset_crop_path` *(обяз. без `latex_verified`/`mathml`)* | string | Да | `0..1` | `FULL` | `REQUIRED` |
| `navigation/page-map.json` | `pages[].page_index`, `width_pt`, `height_pt`, `rotation_deg`, `media_box`, `coverage_class`, `node_ids[]` | смеш. | Нет | `page_count` | `MIN` | `REQUIRED` |
| `navigation/id-aliases.json` | `aliases[].old_id`, `new_id`, `reason`, `from_revision`, `to_revision` | смеш. | Нет | `0..*` | `FULL (rev>1)` | `REQUIRED` |
| `assets/catalog.json` | `assets[].asset_path`, `kind`, `mime_type`, `sha256`, `size_bytes`, `width_px`, `height_px` | смеш. | Нет | `0..*` | `FULL` | `REQUIRED` |
| `passport/metadata.json` | `bibliographic.title`, `authors[]`, `original_language`, `publication_types[]`, `reconstruction_passport.disclaimer`, `primary_source_rule` | смеш. | Нет | `1` | `MIN` | `REQUIRED` |
| `passport/metadata.json` | `bibliographic.year`, `publisher`, `city`, `edition`, `isbn`, `subject_domains[]`, `bibliographic_classifications[]` | смеш. | Да / `[]` | `0..*` | `OPT` / `FULL` | `REQUIRED` *(nullable)* |
| `provenance/sources.json` | `primary_source_id`, `sources[]` (`source_id`, `role`, `sha256`, `embedded`) | смеш. | Нет | `1..*` | `MIN` | `REQUIRED` |
| `provenance/source-mapping.json` | `mappings[].node_id`, `source`, `flow[]`, `state_history[]` | смеш. | Нет | `0..*` | `FULL` | `PROPOSED` |
| `provenance/corrections-summary.jsonl` | `event_id`, `node_id`, `timestamp`, `actor_kind`, `field`, `summary` | JSONL | Нет | `0..*` | `EXT` | `RECOMMENDED` |
| `reports/readiness-report.json` | `production_readiness`, `metrics_groups` (7 групп `A6`), `consumer_warnings[]`, `missing_capabilities[]` | смеш. | Нет | `1` | `MIN` | `REQUIRED` |
| `search.db` | SQLite FTS5 (`STORE`) | binary | — | `0..1` | `OPT` | `PROPOSED` (`OD-03`) |

---

## 11. Эталонный пример структуры `.bpkg` (технический справочник)

> **Примечание:** ниже приведён **иллюстративный макет** на примере *«Попова Г. Н., Алексеев С. Ю. Машиностроительное черчение: Справочник», 1987*. Неизвестные поля (издательство, ISBN, тираж) оставлены `null` — выдумывать их запрещено. Хеши `sha256` и ID показаны как примеры формата.

**`package-meta.json` (фрагмент):**
```json
{
  "format_version": "1.0.0",
  "package_kind": "production",
  "completeness_tier": "full",
  "brn_variant_compat": null,
  "production_readiness": "working",
  "book_id": "popova-alekseev-1987-drawing",
  "package_revision": 1,
  "created_at": "2026-12-27T10:00:00Z",
  "producer": { "name": "BRN", "version": "0.x-example" },
  "capabilities": [
    "source_pdf", "full_text", "toc", "page_map",
    "tables_structured", "tables_crops",
    "formulas_structured", "formulas_crops", "assets_catalog", "figures",
    "semantic_descriptions", "provenance_mapping"
  ]
}
```

**`passport/metadata.json` (фрагмент):**
```json
{
  "schema_version": "1.0.0",
  "book_id": "popova-alekseev-1987-drawing",
  "missing_fields_policy": "preserve_null_never_fabricate",
  "bibliographic": {
    "title": "Машиностроительное черчение: Справочник",
    "subtitle": null,
    "authors": ["Попова Г. Н.", "Алексеев С. Ю."],
    "year": 1987,
    "publisher": null,
    "city": null,
    "edition": null,
    "isbn": null,
    "other_identifiers": [],
    "original_language": "ru",
    "additional_languages": [],
    "writing_direction": "ltr",
    "page_count": null,
    "human_verified": false
  },
  "publication_types": [
    { "value": "handbook", "custom_label": null, "source": "title_page_explicit", "confidence": 1.0, "verification_status": "auto_extracted" }
  ],
  "subject_domains": [
    { "value": "mechanical_engineering", "topics": ["машиностроительное черчение"], "custom_label": null, "source": "bibliographic_index", "confidence": 0.9, "verification_status": "unverified" }
  ],
  "genre": null,
  "bibliographic_classifications": [
    { "scheme": "BBK", "raw_value": "30.11я2", "normalized_value": "30.11я2", "source": "source_pdf_page", "source_page_index": 1, "verification_status": "unverified" },
    { "scheme": "UDK", "raw_value": "744.3 (035)", "normalized_value": "744.3(035)", "source": "source_pdf_page", "source_page_index": 1, "verification_status": "unverified" }
  ],
  "reconstruction_passport": {
    "disclaimer": "Цифровая реконструкция. При сомнениях авторитетным является исходный source.pdf.",
    "primary_source_rule": "original_pdf_is_authoritative",
    "produced_at": "2026-12-27T10:00:00Z",
    "producer_name": "BRN",
    "producer_version": "0.x-example",
    "methods_summary": ["example_placeholder"]
  }
}
```

**`content/book-source.json` (пример заглушки нераспознанной формулы — НЕ теряется!):**
```json
{
  "node_id": "frm_04_12_3d8f11",
  "reading_order": 148,
  "kind": "formula",
  "role_tag": "object",
  "parent_node_id": "sec_ch04_s02_a1b2c3",
  "heading_level": null,
  "numbering_label": "(4.12)",
  "effective_text": null,
  "raw_text": null,
  "anchors": [
    {
      "kind": "region_anchor",
      "page_index": 84,
      "segment_index": 0,
      "coordinate_space": "display_normalized_top_left",
      "bbox": [0.18, 0.41, 0.82, 0.49]
    }
  ],
  "semantic_title": null,
  "semantic_description": null,
  "structure_ref": { "kind": "formula", "ref_id": "frm_04_12_3d8f11", "file": "structures/formulas.json", "entry_present": true, "parse_state": "crop_only" },
  "asset_refs": ["assets/formulas/frm_04_12_3d8f11.png"],
  "status": {
    "reliability_status": "UNCERTAIN",
    "processing_state": "OCR_REQUIRED",
    "auto_check": { "status": "warning", "checks": ["formula_crop_present"], "checked_at": "2026-12-27T10:00:00Z" },
    "human_verification": { "status": "not_reviewed", "verified_at": null, "reviewer_role": null, "note": null }
  }
}
```

**`navigation/page-map.json` (пример повёрнутого скана):**
```json
{
  "page_index": 84,
  "printed_page_label": "85",
  "width_pt": 595.0,
  "height_pt": 842.0,
  "rotation_deg": 90,
  "media_box": [0, 0, 842.0, 595.0],
  "crop_box": null,
  "coordinate_space": "display_normalized_top_left",
  "coverage_class": "image_only",
  "node_ids": ["frm_04_12_3d8f11"]
}
```

---

## 12. Каталог проектов JSON Schema (Draft 2020-12)

Проектные схемы размещены в новом изолированном каталоге [`schemas/production-bpkg-v1.0.0-draft/`](../../schemas/production-bpkg-v1.0.0-draft/README.md) (существующий каталог `schemas/README.md` и схемы BRN M0.2 **не изменялись**):

| Файл схемы | Целевой файл `.bpkg` | Уровень |
| :--- | :--- | :---: |
| `common.defs.schema.json` | Общие `$defs` (ID, SHA-256, `bbox`, `region_anchor`, `StatusEnvelope`) | Общий |
| `package-meta.schema.json` | `package-meta.json` | `MIN` |
| `book-source.schema.json` | `content/book-source.json` | `MIN` |
| `page-map.schema.json` | `navigation/page-map.json` | `MIN` |
| `passport-metadata.schema.json` | `passport/metadata.json` | `MIN` |
| `sources.schema.json` | `provenance/sources.json` | `MIN` |
| `readiness-report.schema.json` | `reports/readiness-report.json` | `MIN` |
| `tables.schema.json` | `structures/tables.json` | `FULL` |
| `formulas.schema.json` | `structures/formulas.json` | `FULL` |
| `assets-catalog.schema.json` | `assets/catalog.json` | `FULL` |
| `source-mapping.schema.json` | `provenance/source-mapping.json` | `FULL` |
| `id-aliases.schema.json` | `navigation/id-aliases.json` | `FULL (rev>1)` |
| `relations-ext.schema.json` | `relations.json` *(предложение M0.2+ с `evidence_anchor`)* | `MIN/EXT` |

---

## 13. Критерии автоматической приёмки `.bpkg` в ABB (`REQUIRED`)

Все проверки делятся на **жёсткие отказы** (`REJECT`, сборка блокируется) и **предупреждения** (`WARN`, сборка продолжается с записью в отчёт и баннер при необходимости).

### 13.1. Безопасность и целостность контейнера (`Fail Closed`)
- **`REJECT_UNSAFE_ZIP`:** путь с `..`, ведущий `/`, `\`, `./`, `//`, дубликаты записей, симлинки, шифрование, метод ≠ `STORE`/`DEFLATE`, превышение квоты zip-bomb.
- **`REJECT_WORKSPACE_ARCHIVE`:** `package_kind != "production"` (например, `.brn-workspace.zip`).
- **`REJECT_MISSING_SOURCE_PDF`:** отсутствует `source.pdf`, не читается как валидный PDF или сохранён не методом `STORE` *(доп. правило: не-`STORE` для `source.pdf` — минимум `WARN_SOURCE_PDF_COMPRESSED` или `REJECT`, уточняется при реализации)*.
- **`REJECT_INTEGRITY_MISMATCH`:** несоответствие `package-integrity.json` (self-hash, отсутствует файл в списке, лишний файл в ZIP, не совпал `sha256` или `size_bytes`) либо расхождение `source_pdf_sha256` между `manifest.json`, `package-integrity.json` и `provenance/sources.json`.
- **`REJECT_UNSUPPORTED_VERSION`:** `format_version.MAJOR != abb.supportedMajor`, либо `abb_runtime_version < manifest.min_runtime_version`.

### 13.2. Валидация схем и уровня комплектности
- **`REJECT_SCHEMA_INVALID`:** любой обязательный JSON-файл не проходит соответствующую Draft 2020-12 схему.
- **`REJECT_MISSING_REQUIRED_FILE`:** отсутствует обязательный файл для заявленного `completeness_tier` (`minimal` / `full` / `extended`).
- **`REJECT_CAPABILITY_MISMATCH`:** в `package-meta.json → capabilities[]` заявлена возможность (напр. `tables_structured`), но соответствующий файл отсутствует или пуст без объяснения.
- **`REJECT_WORKING_NOT_ALLOWED`:** `production_readiness == "working"` при запуске без явного флага `--allow-working` (зависит от `OD-06`).

### 13.3. Инварианты содержимого, ID, геометрии и честности
- **`REJECT_TRUNCATED_TEXT`:** `text_truncation_policy != "never_truncate"` или обнаружено несоответствие `content/book-source.json` (пустой при наличии текстовых страниц без статуса `NOT_PROCESSED`/`OCR_REQUIRED`).
- **`REJECT_DUPLICATE_OR_BROKEN_ID`:** дубли `node_id` / `reading_order`, битые ссылки `parent_node_id`, `toc.json → node_id`, `relations.json → source_node_id`/`target_node_id`, `structure_ref.ref_id`.
- **`REJECT_INVALID_BBOX`:** `x0 >= x1`, `y0 >= y1`, выход за `[0..1]`, `page_index < 0` или `>= page_count`, неполный `page-map.json` (количество записей ≠ `page_count`).
- **`REJECT_INVALID_STATUS_INVARIANT`:** `CHECKED` без `PROCESSED` + `confirmed` + `verified_at != null` (`A2`), либо `LOST` с `EXTRACTION_ERROR`/`OCR_ERROR`/`RECONCILIATION_ORPHANED` (`A3`).
- **`REJECT_MISSING_FALLBACK_CROP`:** в уровне `full`/`extended` у таблицы/формулы со статусом `!= CHECKED` (или `math_format` не `latex_verified`/`mathml`) отсутствует `asset_crop_path` либо файл отсутствует в ZIP.
- **`WARN_MISSING_OPTIONAL_METADATA`:** отсутствуют `isbn`, `publisher`, `edition`, `year`, `BBK`/`UDK` (`null`/`[]`) — **никогда не является `REJECT`**.
- **`WARN_UNVERIFIED_OBJECTS`:** доля `UNCERTAIN`/`OCR_REQUIRED`/`LOST` объектов (выносится в паспорт и отчёт о сборке).
- **`WARN_LEGACY_SEQUENTIAL_IDS`:** обнаружен шаблон хрупких ID `^p\d+_(b|img)\d+$` только в режиме совместимости M0.2 (для новых `production`-пакетов v1.0+ — `REJECT`).
- **`WARN_LATEX_HEURISTIC_ONLY`:** формулы с `math_format: "latex_heuristic"` — ABB обязан отображать их через кроп оригинала.
- **`WARN_UNKNOWN_EXTENSION_FIELD`:** встречено `x_*` поле (игнорируется без сбоя); при `pkg.MINOR > abb.supportedMinor` — `WARN_NEWER_MINOR_FIELD`.

---

## 14. Оставшиеся решения, требующие утверждения владельца

| ID | Вопрос | Статус |
| :--- | :--- | :---: |
| **`OD-03`** | **Поиск (SQLite FTS5):** принять ли рекомендацию, что BRN передаёт только полный текст/структуру, а **ABB самостоятельно строит FTS5** (оставляя `search.db` в `.bpkg` опциональным переносимым индексом)? | `OPEN` |
| **`OD-06`** | Допустима ли сборка черновиков `production_readiness: "working"` по флагу `--allow-working` с баннером ограничений? | `OPEN` |
| **`OD-07`** | Утвердить передачу требований `GAP-01..GAP-15`, `GAP-17`, `GAP-21` и `ISS-01..ISS-12` (плюс эту спецификацию после проверки) в план BRN. | `OPEN` |
| **`SD-01`** | **Связь `production_lite` и `minimal`:** оставить `completeness_tier` отдельным от BRN `variant`, либо официально сопоставить `production_lite` ⇄ `minimal` / `production_full` ⇄ `full`? | `PROPOSED / OPEN` |
| **`SD-02`** | **Размещение файлов:** подтвердить `passport/metadata.json` (единый паспорт) и корневой `search.db` (совместимость с M0.2), либо перенести их. | `PROPOSED / OPEN` |
| **`SD-03`** | **Формула неизвестных полей:** утвердить правило `additionalProperties: false` + явный префикс расширений `x_*` vs полностью открытые `additionalProperties: true` в новых JSON-файлах. | `PROPOSED / OPEN` |
| **`SD-04`** | **`relations.json` и `evidence_anchor` (`ISS-09`):** разрешить расширение `relations.schema.json` (M0.2.1 / M2) полем `evidence_anchor`. | `PROPOSED / OPEN` |
| **`SD-05`** | **Обязательность `source.pdf` как `STORE`:** трактовать сжатый `DEFLATE` `source.pdf` как `REJECT` или как `WARN` (с переупаковкой на стороне ABB). | `PROPOSED / OPEN` |
| **`SD-06`** | **Эталонный пакет и автотесты:** после утверждения спецификации выпустить реальный эталонный `.bpkg` (включая примеры неполной формулы, сложной таблицы и повёрнутой страницы) и набор тестов приёмки. | `PROPOSED / OPEN` |
| **`OD-01`, `OD-02`, `OD-04`, `OD-05`** | Стек Android, язык CLI ABB, модель API-ключей ИИ, префикс `applicationId` и release-keystore. | `OPEN — DEFERRED` |
