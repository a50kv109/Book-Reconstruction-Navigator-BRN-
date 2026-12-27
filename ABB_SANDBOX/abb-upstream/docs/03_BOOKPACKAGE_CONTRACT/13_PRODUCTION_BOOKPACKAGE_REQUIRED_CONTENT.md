# 13. Обязательный состав производственного ZIP-пакета `Production BookPackage` (`.bpkg`)

**Статус документа:** `PROPOSED SPECIFICATION` (требования потребителя — станка № 2 ABB — к входному сырью от станка № 1 BRN)  
**Исследованная база BRN:** `https://github.com/a50kv109/Book-Reconstruction-Navigator-BRN-`, коммит `e985fce` (`0.1.0-m1.5`)  
**Ключевое ограничение:** этот документ задаёт *контракт производственного сырья* без написания кода, без изменения репозитория BRN и без проектирования деталей UI Android-приложения.

---

## 1. Принцип единого контракта `.bpkg` (не два разных ZIP-формата)

Вместо создания несовместимых архивов для «минимальных» и «полных» книг вводится **один стандартизированный контракт `.bpkg`** (`package_profile: "extended"`, `package_kind: "production"`) с:
- **обязательным ядром**, без которого сборка любого приложения книги невозможна (включая **`source.pdf` во всех без исключения производственных вариантах**, решение владельца `A1`);
- **явным перечнем опциональных возможностей**, объявленных в `package-meta.json → capabilities[]` (и проверяемых по факту наличия файлов в архиве);
- **тремя уровнями комплектности** внутри одного формата:

| Уровень комплектности | Значение `completeness_tier` (предложение) | Соответствие терминам BRN | Что даёт станку ABB |
| :--- | :--- | :--- | :--- |
| **1. Минимальный производственный пакет** | `minimal` | Усиленный `production_lite` *(с полным текстом!)* | Самостоятельное автономное приложение для **полного чтения книги**, оглавления, копирования текста, закладок, просмотра оригинала `source.pdf`, перехода по привязкам и паспорта с честным статусом достоверности |
| **2. Полный производственный пакет** | `full` | `production_full` | Всё из `minimal` **плюс**: оффлайн-поиск `search.db` (FTS5), иллюстрации/схемы и обложка (`assets/`), таблицы с полной сеткой ячеек, формулы с кропами и/или проверенным LaTeX/MathML, полная библиография и классификация (ББК/УДК), расширенный `provenance` и 7 групп метрик |
| **3. Расширенный производственный пакет** | `extended` | `production_full` + доп. слои (Этап 5+) | Всё из `full` **плюс**: фактически использованные вспомогательные копии PDF (`provenance/sources/*.pdf`), история правок (`corrections-summary.jsonl`), направленные связи (`relations.json`), экспорт `content/book.md`, постраничная диагностика `quality-report.json`, будущие параллельные переводы |

> **Запрещённые входы для ABB:** `.brn-workspace.zip` (`workspace_archive`, внутренний сейв BRN) и legacy M0.2 `compact` без `source.pdf` **не являются** производственными пакетами ни одного из трёх уровней.

---

## 2. Предлагаемая структура единого ZIP-пакета `.bpkg`

Архитектура **сохраняет обратную совместимость** с обязательными файлами M0.2 v1.0.0 в корне архива (без ломки существующего `bpkgReader.ts` и схем M0.2) и размещает недостающие производственные данные в строгих подкаталогах.

Там, где отдельный файл создаёт лишнее дублирование (например, `navigation/anchors.json` против уже существующих `anchors[]`), ниже явно указано рациональное размещение.

```text
BookPackage.bpkg (единый ZIP; source.pdf, search.db и бинарные изображения — методом STORE)
│
├── package-meta.json                # [MIN] Идентификатор производственного пакета, вариант, уровень, capabilities[]
├── manifest.json                    # [MIN, M0.2] Техпаспорт книги, версии, языки, source_pdf_sha256, cover_path?
├── classification.json              # [MIN, M0.2] Профиль книги / UI-профиль (расширение под 3 уровня — см. док. 14)
├── toc.json                         # [MIN, M0.2] Иерархическое оглавление (только иерархия, title, node_id)
├── nodes.json                       # [MIN, M0.2] Индекс узлов M0.2 (типы, якоря M0.2, базовые статусы — без дубля полного текста)
├── relations.json                   # [MIN: [] / EXT: граф] Направленные связи между узлами (M0.2)
├── source.pdf                       # [MIN, STORE] ОБЯЗАТЕЛЬНЫЙ неизменённый основной PDF-оригинал (A1)
├── package-integrity.json           # [MIN, M0.2] SHA-256 и размеры ВСЕХ файлов архива (кроме самого себя)
│
├── content/                         # Полное содержание и структура (не обрезанные!)
│   ├── book-source.json             # [MIN] Полная модель книги: порядок чтения, иерархия, полный текст всех блоков,
│   │                                #       статусы A2–A3, привязки к страницам/bbox и ссылки на structures/assets
│   └── book.md                      # [EXT] Производная Markdown-проекция с якорями и YAML frontmatter
│
├── structures/                      # Специальные сложные объекты (отдельные файлы упрощают валидацию и ленивую загрузку!)
│   ├── tables.json                  # [FULL] Таблицы с полной структурой ячеек (headers, rows, colspan/rowspan, multi-page)
│   └── formulas.json                # [FULL] Формулы (raw_text, latex/mathml, display_mode, status, ссылка на кроп)
│
├── navigation/                      # Ускоренная навигация и устойчивые привязки
│   ├── page-map.json                # [MIN] Постраничная карта: page_index, printed_page_label, размеры, rotation_deg,
│   │                                #       coverage_class, список node_id на странице (для мгновенной синхронизации PDF ⇄ Reflow)
│   └── id-aliases.json              # [FULL/при переизвлечении] Таблица соответствия старых node_id → новых (для закладок)
│
├── assets/                          # Графические ресурсы
│   ├── catalog.json                 # [FULL] Единый реестр ресурсов (путь, kind, sha256, width, height, node_id, bbox)
│   ├── cover.<png|webp>             # [FULL, если есть] Обложка издания
│   ├── images/                      # [FULL] Иллюстрации, схемы, чертежи (совместимо с legacy assets/page_NNN_img_M.png)
│   ├── tables/                      # [FULL] PNG-кропы таблиц (обязательный fallback для сложных таблиц)
│   └── formulas/                    # [FULL] PNG/SVG-кропы формул (обязательный fallback для сложных формул)
│
├── metadata/                        # Библиография, классификация и паспорт
│   ├── metadata.json                # [MIN] Полный библиографический паспорт + тип издания + область + ББК/УДК + дисклеймер
│   └── reconstruction-status.json   # [MIN*] Сводка достоверности и техн. состояний (*допустимо встроить в metadata.json)
│
├── provenance/                      # Происхождение материалов
│   ├── sources.json                 # [MIN] Основной оригинал + метаданные и SHA-256 доп. копий PDF (A7)
│   ├── source-mapping.json          # [FULL] Трассировка каждого node_id → source_copy_id, extraction_method, engine, quote_hash
│   ├── corrections-summary.jsonl    # [EXT] Существенные исправления и решения, повлиявшие на итоговый текст
│   └── sources/                     # [EXT] Физические файлы фактически использованных доп. копий (<copy_id>.pdf)
│
├── search/                          # Поисковый слой
│   └── search.db                    # [FULL, STORE] SQLite FTS5 индекс (совместимо с legacy root search.db)
│
└── reports/                         # Контроль качества и готовности
    ├── readiness-report.json        # [MIN] 7 независимых групп метрик (A6) + production_readiness + consumer_warnings[]
    └── quality-report.json          # [EXT] Детальная постраничная диагностика (garbage_ratio, CER/WER при наличии)
```

> **Пояснение по двум точкам совместимости с M0.2:**  
> 1. **`search.db` vs `search/search.db`:** в фактическом коде BRN (`bpkgBuilder.ts`) файл лежит в корне (`search.db`). Чтобы не ломать существующий инструмент, **рекомендуется оставить `search.db` в корне** (или зафиксировать в `package-meta.json → paths.search_db`).  
> 2. **`navigation/anchors.json`:** *отдельный* файл якорей **не обязателен**, поскольку якоря уже живут в `nodes.json → anchors[]` и/или в `content/book-source.json`. Вынос в `navigation/page-map.json` решает именно *обратную* задачу — быстрый индекс «страница PDF → все узлы на ней + `rotation_deg` + `coverage`», без дублирования массивов `bbox`.  
> 3. **`metadata/metadata.json` vs `passport/metadata.json`:** в дорожной карте BRN (`BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md`) предложен путь `passport/metadata.json`. **ABB безразлично конкретное имя каталога (`passport/` или `metadata/`)**, главное — единый утверждённый путь без дублирования двух паспортов. Рекомендуется сохранить путь `passport/metadata.json` из уже утверждённого плана BRN (либо явно сопоставить в `package-meta.json`).

---

## 3. Полный реестр данных по 14 группам (требования vs фактический BRN `e985fce`)

Обозначения обязательности: **`MIN`** (минимальный пакет — обязательно всегда), **`FULL`** (полный пакет), **`EXT`** (расширенный пакет), **`OPT`** (опционально, если есть в оригинале).

### Группа 1. Оригинал книги и библиографические сведения

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `source.pdf` (оригинальный неизменённый PDF) | **`MIN`** | Просмотр первоисточника, сверка спорных фрагментов | Бинарный PDF (`STORE`) в корне | **Да** | ✅ Обязателен (A1) | ⚠️ Только `full`/`ext` *(нет в `compact`)* | ✅ В `full`/`ext` | Запретить выпуск без `source.pdf` для любого производственного варианта |
| `source_pdf_sha256`, `book_id`, `page_count` | **`MIN`** | Контроль целостности, детерминированный `applicationId` | JSON в `manifest.json` | В файле | ✅ | ✅ | ✅ | — |
| `title`, `authors[]`, `language`, `languages[]` | **`MIN`** | Имя приложения, карточка книги, шрифты/локаль | JSON в `manifest.json` + `metadata.json` | В файле | ✅ | ✅ *(есть `ISS-03`)* | ✅ | Закрыть `ISS-03` (`language ∈ languages`) в схеме M0.2.1 |
| `year` (год издания) | **`MIN`** *(nullable)* | Паспорт книги, фильтрация и библиографическая ссылка | `integer \| null` в `metadata.json` | В файле | ✅ `passport/metadata.json` | ❌ Нет в `manifest` | ❌ Не пишется | Добавить поле `year` (nullable + статус проверки) |
| `publisher`, `isbn`, `edition` | **`OPT`** *(nullable)* | Карточка библиографии и цитирование | `string \| null` в `manifest.json` / `metadata.json` | В файле | ✅ | ✅ Опц. в `manifest` | ❌ `bpkgBuilder` не заполняет | Реализовать извлечение/ручное заполнение и экспорт |
| `subtitle`, `series`, `volume`, `language_original`, `translator[]`, `city`, `print_run`, `identifiers[]` (DOI/ISSN и др.) | **`OPT`** | Полное описание издания (многотомники, переводы, периодика) | JSON в `metadata.json` | В файле | ❌ | ❌ | ❌ | Добавить расширяемый объект `bibliographic` с поддержкой `unknown`/`null` |
| `package_kind`, `completeness_tier`, `production_readiness`, `capabilities[]`, `format_version` | **`MIN`** | Безопасная приёмка ABB, отсев `.brn-workspace.zip` | JSON в `package-meta.json` | **Да** | ⚠️ `package_kind` и `variant` описаны | ❌ Нет | ❌ Нет | Создать JSON Schema и выгрузку `package-meta.json` |

### Группа 2. Полный цифровой текст книги

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`effective_text`** (полный актуальный текст *каждого* абзаца, заголовка, пункта списка, сноски, подписи) | **`MIN`** | **Основное Reflow-чтение**, копирование, контекст ИИ | JSON в `content/book-source.json` | **Да** *(единый с группой 3)* | ✅ Описан `content/book-source.json` | ❌ **Только `text_excerpt`!** | ❌ **`bpkgBuilder.ts` обрезает `slice(0, 320)`!** | **`GAP-01` (БЛОКЕР):** полный не обрезанный текст; запретить подмену `text_excerpt` |
| **`raw_text`** (исходный текст слоя/OCR до правок) | **`FULL`** | Сравнение «реконструкция vs оригинал» (`RECONSTRUCTED`) | В узле `content/book-source.json` | В файле | ✅ `original.raw_text` | ❌ Нет | ❌ Не выгружается | Хранить неизменяемый `raw_text` отдельно от `effective_text` |
| `role_tag` (`body` / `running_header` / `page_number` / `footnote` / `margin_note` / `epigraph` / `quote`) | **`MIN`** | Скрытие колонтитулов, правильная вёрстка сносок и цитат | В узле `content/book-source.json` | В файле | ⚠️ В M1.4 есть `running_header`/`page_number` | ❌ Нет | ❌ В `.bpkg` не выгружается | Выгружать `role_tag` в `book-source.json` (`GAP-01`, `GAP-05`) |
| `dehyphenation_edits[]` / `normalized_text` | **`EXT`** | Аудит переносов и поиск без порчи оригинала | В узле `content/book-source.json` | В файле | ⚠️ В M1.4 есть локально | ❌ Нет | ❌ В `.bpkg` не выгружается | Полезно для прозрачности правок |
| `content/book.md` (производная Markdown-версия) | **`EXT`** | Экспорт разделов в Markdown, лёгкий контекст для ИИ | Markdown + YAML frontmatter | **Да** | ✅ Описан | ❌ Нет | ❌ Нет | Реализация на Этапе 2 BRN |

### Группа 3. Иерархическая структура книги

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `reading_order` (глобальный монотонный индекс `0..N-1`) | **`MIN`** | Строгий порядок чтения всех блоков и сквозная прокрутка | `integer` в `content/book-source.json` | В файле | ⚠️ Есть в `ReaderBaseBlock` | ❌ Нет | ❌ В `nodes.json` нет явного порядка | Сделать обязательным полем каждого блока |
| `parent_node_id` / `parent_section_id` | **`MIN`** | Связь `книга → часть → глава → раздел → абзац → объект`, хлебные крошки | `string \| null` в `content/book-source.json` | В файле | ⚠️ Частично `section_title` | ❌ В `nodes.json` нет | ❌ Нет | Хранить строгую иерархию через ID (не строковый `section_title`) |
| `kind` (семантический тип блока: `heading`, `paragraph`, `list_item`, `numbered_item`, `caption`, `footnote`, `definition`, `table`, `formula`, `figure`, `scheme`, `appendix`, `bibliography_entry`, `note`) | **`MIN`** | Правильное отображение отступов, списков, заголовков, сносок, примечаний | Enum в `content/book-source.json` | В файле | ✅ | ⚠️ В `nodes.json` сведены к `text_block` | ❌ `heading`/`list`/`caption` сплющиваются в `text_block` *(только в `metadata.reader_kind`)* | Сохранять точный тип блока в `book-source.json` |
| `heading_level` (`1..6`) и `list_depth` / `list_marker` | **`MIN`** | Типографика заголовков и вложенных списков | В узле `content/book-source.json` | В файле | ⚠️ `level: 1\|2\|3` в `ReaderHeadingBlock` | ❌ Нет | ❌ Потерян при экспорте | Выгружать `heading_level` и параметры списков |
| `numbering_label` (напр., «§ 2.3», «п. 4.1.2», «Ст. 15») | **`FULL`** | Точная навигация в учебниках и нормативных изданиях | `string \| null` в узле | В файле | ❌ | ❌ | ❌ | Добавить для учебников/ГОСТов/справочников |

### Группа 4. Оглавление и навигационные данные

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| Иерархическое оглавление (`node_id`, `title`, `printed_page_label`, `children[]`) | **`MIN`** | Экран оглавления, быстрый переход к главе | JSON в `toc.json` | **Да** *(удобнее, чем вычислять на лету)* | ✅ | ✅ *(см. `ISS-11`)* | ✅ `toM02Toc()` | Закрыть `ISS-11` (запрет пустых пробелов и дублей `node_id`) |
| `toc_source` / `toc_verification_status` | **`FULL`** | Индикация неполного или спорного оглавления | В узле `toc` или `metadata`/`book-source` *(не ломая строгий `toc.json`!)* | В `book-source` / `reports` | ⚠️ Есть в `ReaderTocEntry` | ❌ `toc.schema.json` строгий (`additionalProperties: false`) | ❌ Отбрасывается при `toM02Toc()` | Вынести в `content/book-source.json` или `reports/readiness-report.json` |
| `navigation/page-map.json` (`page_index`, `printed_page_label`, `width_pt`, `height_pt`, `rotation_deg`, `coverage_class`, `node_ids[]`) | **`MIN`** | Мгновенный обратный переход **PDF → цифровой текст** и корректный поворот `bbox` | JSON в `navigation/page-map.json` | **Да** | ⚠️ Частично в `ReaderPageSummary` | ❌ Нет | ❌ Не выгружается в `.bpkg` | **`GAP-05`:** обязательный экспорт `page-map.json` |
| Предметный / алфавитный указатель, глоссарий, указатель терминов | **`OPT`** *(важно для справочников и словарей)* | Быстрый переход к термину / алфавитная навигация | Отдельный `navigation/indexes.json` или типизированные узлы `term`/`definition` | **Да** (опц.) | ❌ | ⚠️ Только типы узлов `term`/`definition` | ❌ | Предложение для справочников/словарей (см. док. 14) |

### Группа 5. Идентификаторы элементов и связи между ними

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`node_id`** (уникальный, желательно **устойчивый** при повторной реконструкции) | **`MIN`** | Ключ всего графа, закладок, заметок и ответов ИИ | `^[A-Za-z0-9._:-]{1,128}$` | Во всех файлах | ⚠️ Планируется Node Reconciliation | ✅ Формат задан | ⚠️ **Порядковые `p{page}_b{idx}` и `p{page}_img{idx}`!** | **`GAP-09`:** стабильные ID при переизвлечении/OCR |
| `navigation/id-aliases.json` (`old_node_id → new_node_id`, `reason`, `confidence`) | **`FULL`** *(при rev > 1)* | Автоматическое сохранение закладок пользователя при обновлении `.bpkg` | JSON | **Да** (если были переизвлечения) | ⚠️ Идея в разд. 10 дорожной карты | ❌ | ❌ | Добавить при реализации Node Reconciliation |
| `relations.json` (`relation_id`, `source_node_id`, `target_node_id`, `type`: `references`/`defines`/`illustrates`/`contains`, `verification_status`, `label?`) | **`EXT`** *(в `MIN` допустим `[]`)* | Перекрёстные ссылки («См. Рис. 3»), карточки определений | JSON в `relations.json` | **Да** | ✅ | ✅ *(см. `ISS-09`)* | ⚠️ **Всегда пустой `[]`** | Решить вопрос по `evidence_anchor` (`ISS-09`); наполнение в M2+ |

### Группа 6. Иллюстрации, обложка и другие графические объекты

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| Обложка (`assets/cover.png` или `.webp`) + `manifest.cover_path` | **`FULL`** *(если есть в книге)* | Иконка приложения (Adaptive Icon), сплэш, карточка книги | PNG / WebP (`STORE`) | **Да** | ⚠️ Упомянут `assets/` | ✅ Поле `cover_path` | ❌ **`bpkgBuilder` не копирует обложку** | **`GAP-07`:** упаковывать обложку и заполнять `cover_path` |
| Иллюстрации, схемы, чертежи (`assets/images/*` или `assets/page_NNN_img_M.png`) | **`FULL`** | Просмотр графики в Reflow и реестре иллюстраций | PNG / WebP (`STORE`) | **Да** | ✅ | ✅ `asset_path` | ⚠️ Только `page_NNN_img_M.png` | Добавить извлечение векторных схем и чертежей кропами |
| `assets/catalog.json` (`asset_path`, `kind`: `cover`/`figure`/`scheme`/`table_crop`/`formula_crop`, `sha256`, `width`, `height`, `mime_type`, `node_id`, `page_index`, `bbox`, `caption`) | **`FULL`** | Быстрый реестр, проверка целостности и привязки к узлам | JSON | **Да** | ✅ Заявлен в дорожной карте | ❌ Нет схемы | ❌ Нет | **`GAP-07`:** схема и экспорт `catalog.json` |
| `caption` и `alt_text` (описание для скринридера / поиска) | **`FULL`** *(при наличии)* | Подписи под рисунками, поиск по иллюстрациям, доступность | В узле `book-source.json` + `catalog.json` | В файле | ⚠️ `caption` есть | ✅ `caption` | ⚠️ `caption` часто `null` | Сохранять `caption` + опц. `alt_text` |

### Группа 7. Таблицы с полной структурой ячеек

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`structures/tables.json`** (`table_id`/`node_id`, `caption`, `headers[]`, `rows[][]`, `cells[]` с `row_span`, `col_span`, `cell_text`, `cell_confidence`, `raw_text`, `continued_from_table_id`, `continued_on_pages[]`, `page_index`, `asset_crop_path`) | **`FULL`** | Нативное отображение, горизонтальный скролл и копирование таблиц | JSON | **Да** *(экономит ОЗУ при чтении текста)* | ⚠️ Открытый вопрос № 3 (Этап 5) | ❌ Только произвольный `metadata` | ❌ **`bpkgBuilder.ts` отбрасывает `rows`!** *(пишет только `headers` и `row_count`)* | **`GAP-02` (Высокий):** схема структурированных таблиц с ячейками, `rowspan`/`colspan` и многостраничностью |
| PNG-кроп каждой таблицы (`assets/tables/<node_id>.png`) | **`FULL`** | Гарантированно точный визуальный fallback (особенно для сложных/пограничных таблиц) | PNG (`STORE`) | **Да** | ⚠️ Этап 5 | ❌ Нет | ❌ Нет | Обязательно прикладывать кроп для каждой таблицы с `verification ≠ CHECKED` или сложной сеткой |

### Группа 8. Математические формулы

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **`structures/formulas.json`** (`formula_id`/`node_id`, `equation_number?`, `display_mode`: `inline`/`block`, `raw_text` **без обрезки**, `latex?`, `mathml?`, `math_format`: `raw_text`/`latex_heuristic`/`latex_verified`/`mathml`, `verification_status`, `asset_crop_path?`, `page_index`) | **`FULL`** | Оффлайн-рендеринг формул (KaTeX) + нумерация и ссылки на уравнения | JSON | **Да** | ⚠️ Открытый вопрос № 3 (Этап 5) | ❌ Только произвольный `metadata` | ❌ **`raw_text.slice(0,320)` + `latex_hint ≤ 140` симв. (простая замена ~18 символов)!** | **`GAP-03` (Высокий):** убрать обрезку 140/320 симв., отделить эвристику от проверенного LaTeX/MathML |
| PNG/SVG-кроп формулы (`assets/formulas/<node_id>.png`) | **`FULL`** | Безошибочное отображение матриц, интегралов, дробей, сложных символов | PNG / SVG (`STORE`) | **Да** | ⚠️ Этап 5 | ❌ Нет | ❌ Нет | Обязательный fallback, пока нет проверенного LaTeX/MathML |

### Группа 9. Привязки цифровых элементов к страницам и областям оригинального PDF

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `page_anchor` (`page_index` 0-based, `printed_label?`) | **`MIN`** | Переход к точной странице `source.pdf` | В `nodes.json → anchors[]` и/или `book-source.json` | В файле | ✅ | ✅ | ✅ | Проверить `0 <= page_index < page_count` |
| `region_anchor` (`page_index`, `bbox: [x0, y0, x1, y1]` в `[0..1]`, display space) | **`MIN`** *(для текстовых/граф. блоков)* | Подсветка конкретного абзаца/формулы/таблицы на странице PDF | В `nodes.json → anchors[]` и/или `book-source.json` | В файле | ✅ | ⚠️ `ISS-02`: нет проверки `x1 > x0, y1 > y0` | ✅ | Закрыть `ISS-02`; документировать систему координат (display space с учётом `/Rotate`) |
| `text_anchor` (`page_index?`, `block_id?`, `char_start?`, `char_end?`, `quote_hash`) | **`MIN`** | Резервная перепривязка закладок и сверка цитат при изменении `node_id` | В `nodes.json → anchors[]` | В файле | ✅ | ⚠️ `ISS-01`: допускает пустой `text_anchor` | ✅ Генерируется | Закрыть `ISS-01`; сделать `quote_hash` обязательным для текстовых блоков |
| `rotation_deg` (`0/90/180/270`) + `coverage_class` страницы | **`MIN`** | Правильное наложение рамки `bbox` на повёрнутых сканах и предупреждение на страницах без текста | В `navigation/page-map.json` | В файле | ⚠️ В M1.4 есть в `ReaderPageSummary` | ❌ Нет | ❌ Не выгружается в `.bpkg` | **`GAP-05`:** экспортировать в `page-map.json` |

### Группа 10. Библиографическая классификация: ББК, УДК и другие индексы

*(Подробная архитектура — в [`14_BOOK_CLASSIFICATION_AND_PROFILING.md`](../04_BOOK_CLASSIFICATION/14_BOOK_CLASSIFICATION_AND_PROFILING.md))*

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Тип издания (`publication_types[]`)** | **`MIN`** *(допустимо `["unknown"]`)* | Выбор профиля Android-приложения (учебник/справочник/художественная/нормативная/словарь) | В `metadata.json` / `classification.json` | В файле | ❌ | ⚠️ Смешано с областью в `categories[]` | ❌ | **`GAP-13`:** отделить от тематики и классификаторов |
| **Тематическая область (`subject_domains[]`)** и предмет | **`FULL`** *(допустимо `[]`)* | Описание, группировка библиотеки, контекст для ИИ | В `metadata.json` / `classification.json` | В файле | ❌ | ⚠️ Смешано в `categories[]` | ❌ | **`GAP-13`:** отдельное поле |
| **Классификационные индексы (`bibliographic_classifications[]`)**: `scheme` (`BBK`/`UDK`/`DDC`/`LCC`/`CUSTOM`), **`raw_value`** (оригинальная запись, напр. `"30.11я2"`, `"744.3 (035)"`), `normalized_value?`, `source`, `verification_status` | **`OPT` / `FULL`** *(сохранять всегда, если есть в оригинале!)* | Библиографическая карточка, точный паспорт, каталогизация, профиль издания | В `metadata.json` | В файле | ❌ **0 упоминаний в BRN** | ❌ **Нет** | ❌ **Нет** | **`GAP-14`:** добавить расширяемый массив `bibliographic_classifications[]` |

### Группа 11. Статусы достоверности и результаты проверки

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| M0.2 статусы (`verification_status`, `anchor_check`, `semantic_review`) | **`MIN`** | Базовая совместимость с M0.2 | В `nodes.json` | В файле | ✅ | ✅ | ✅ | — |
| **Канонические статусы A2–A3:** `reliability_status` (`RECOGNIZED`/`CHECKED`/`RECONSTRUCTED`/`UNCERTAIN`/`LOST`), `processing_state` (`PROCESSED`/`NOT_PROCESSED`/`EXTRACTION_ERROR`/`OCR_REQUIRED`/`OCR_ERROR`/`RECONCILIATION_ORPHANED`), **раздельные** `auto_check` и `human_verification` | **`MIN`** *(если книга прошла через BRN)* | Честная цвето-символьная индикация без ложного «зелёного» статуса | В узлах `content/book-source.json` + сводка в `readiness-report.json` | В файле | ✅ Утверждено владельцем (A2, A3) | ❌ Нет | ❌ Нет | **`GAP-06`:** обязательная схема и экспорт полей A2–A3 |

### Группа 12. Происхождение материалов и паспорт реконструкции

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Паспорт цифровой реконструкции** (обязательный дисклеймер, `primary_source_rule: "original_pdf_is_authoritative"`, версии BRN и движков, методы извлечения/OCR) | **`MIN`** | Стартовая карточка и экран «Паспорт цифровой реконструкции» | JSON в `passport/metadata.json` *(или `metadata/metadata.json`)* | **Да** | ✅ Макет в разд. 8.2 | ❌ Нет | ❌ Нет | **`GAP-04`:** формализовать JSON Schema и экспорт |
| `provenance/sources.json` (основной оригинал + метаданные и SHA-256 всех использованных доп. копий, A7) | **`MIN`** | Доказательство происхождения материалов | JSON | **Да** | ✅ | ❌ Нет | ❌ Нет | **`GAP-04`** |
| `provenance/source-mapping.json` (`node_id → source_copy_id, method, engine, engine_version, quote_hash`) | **`FULL`** | Поэлементная трассировка происхождения | JSON | **Да** | ✅ | ❌ Нет | ❌ Нет | **`GAP-04`** |
| `provenance/corrections-summary.jsonl` (значимые правки человека) | **`EXT`** | Показ «что было в OCR vs после правки» | JSONL | **Да** | ✅ (опц. в lite) | ❌ Нет | ❌ Нет | Этапы 1–3 BRN |
| `provenance/sources/<copy_id>.pdf` (физические доп. копии) | **`EXT`** *(по A7 в `production_full`)* | Локальное сравнение спорного места со 2-й копией | PDF (`STORE`) | **Да** | ✅ (A7) | ❌ Нет | ❌ Нет | Этап 4 BRN |

### Группа 13. Полнотекстовый поисковый индекс

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `search.db` (SQLite FTS5, `documents` + `search_fts`, `yo_folded`, `bm25`, фильтр `kind`, исключение колонтитулов) | **`FULL`** *(реком. и в `MIN`)* | Мгновенный оффлайн-поиск без переиндексации в ABB | SQLite 3 (`STORE`) | **Да** | ✅ | ✅ Опц. в M0 | ✅ `v1.1.0` работает! | Уточнить `OD-03`: делать ли обязательным и для `minimal` |

### Группа 14. Дополнительные данные для автономной работы Android-приложения

| Элемент / поле | Обяз. | Функция ABB | Формат / размещение | Отдельный файл? | План BRN | Схема M0.2 | Код BRN (`e985fce`) | Что дополнить / изменить |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `reports/readiness-report.json` (7 независимых групп метрик без единого % + `production_readiness` + `consumer_warnings[]`) | **`MIN`** | Экран качества и баннер ограничений при `working` | JSON | **Да** | ✅ (A6) | ❌ Нет | ⚠️ Есть внутренний `reconstructionReport.ts`, не экспортируется | **`GAP-04`:** выгрузка 7 групп в `.bpkg` |
| `reports/quality-report.json` (постраничный `garbage_ratio`, оценки `CER`/`WER`) | **`EXT`** | Диагностика качества оригинала на экране «О книге» | JSON | **Да** | ✅ (опц. в lite) | ❌ Нет | ❌ Нет | Этапы 1–3 BRN |
| `min_runtime_version` и `schema_version` (SemVer) | **`MIN`** | Контроль совместимости при сборке и обновлении APK | В `manifest.json` | В файле | ✅ | ✅ | ✅ | — |
| `package-integrity.json` (`sha256` + `size_bytes` каждого файла без self-hash) | **`MIN`** | Приёмная верификация и контроль целостности на устройстве | JSON в корне | **Да** | ✅ | ✅ *(см. `ISS-07`, `ISS-10`)* | ✅ | Закрыть `ISS-07`, `ISS-10` в схеме |
| Параметры языка/письменности (RTL/LTR, скрипты, напр. `Cyrl`, `Latn`, `Arab`) | **`OPT`** | Выбор нужных оффлайн-шрифтов и направления текста в ABB | `languages[]` + опц. `writing_direction` в `metadata.json` | В файле | ⚠️ Есть `languages[]` | ⚠️ Нет `writing_direction` | ⚠️ `bpkgBuilder` пишет `['und']` если не распознал | Улучшить детекцию и добавить опц. `writing_direction` |

---

## 4. Четыре обязательные проверки «узких мест» сырья (аудит `e985fce`)

1. **Полный текст vs выдержки:** ❌ **Провал в текущем коде.** `src/lib/bpkg/bpkgBuilder.ts` (строки 142–159) обрезает `text_excerpt` до 320 символов. `src/lib/bpkg/readerRecovery.ts` прямо фиксирует, что M0.2 не содержит достаточно текста для восстановления читалки. **Требуется `content/book-source.json` (`GAP-01`).**
2. **Таблицы и формулы:** ❌ **Провал в текущем коде.** Для таблиц не выгружаются строки `rows` (только `headers` и `row_count`). Для формул — обрезанный `raw_text` (`≤ 320`) и примитивная подстановка символов (`buildSafeLatexHint`, `≤ 140` симв.). **Требуются `structures/tables.json`, `structures/formulas.json` и PNG-кропы (`GAP-02`, `GAP-03`).**
3. **Устойчивость идентификаторов при повторной реконструкции:** ❌ **Не обеспечена.** `pdfExtractionEngine.ts` присваивает порядковые ID (`p{page}_b{idx}`, `p{page}_img{idx}`), которые сдвигаются при любом изменении нарезки абзацев или запуске OCR. **Требуются устойчивые `node_id` и/или `navigation/id-aliases.json` (`GAP-09`).**
4. **Достаточность привязок от абзаца к странице и области PDF:** ⚠️ **Частично достаточно.** В `nodes.json` уже создаются `page_anchor`, `region_anchor` (`normalized_bbox` `[0..1]`), `text_anchor` (`quote_hash`). Однако не выгружается `rotation_deg` страницы, в схеме M0.2 остаются `ISS-01` (пустой `text_anchor`) и `ISS-02` (вырожденный `bbox`), а также нет обратного индекса `navigation/page-map.json` (`GAP-05`).

---

## 5. Итоговая сводка трёх уровней комплектности (быстрый чек-лист для BRN)

| Файл / компонент | `minimal` | `full` | `extended` |
| :--- | :---: | :---: | :---: |
| `package-meta.json` | ✅ | ✅ | ✅ |
| `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` *(пустой допустим)* | ✅ | ✅ | ✅ |
| `source.pdf` (`STORE`, неизменённый) | ✅ | ✅ | ✅ |
| `package-integrity.json` | ✅ | ✅ | ✅ |
| `content/book-source.json` *(полный текст + статусы A2–A3 + иерархия)* | ✅ | ✅ | ✅ |
| `navigation/page-map.json` *(включая `rotation_deg` и `coverage`)* | ✅ | ✅ | ✅ |
| `passport/metadata.json` *(библиография + ББК/УДК если есть + дисклеймер)* | ✅ | ✅ | ✅ |
| `provenance/sources.json` | ✅ | ✅ | ✅ |
| `reports/readiness-report.json` *(7 групп метрик без единого %)* | ✅ | ✅ | ✅ |
| `search.db` (SQLite FTS5, `STORE`) | ⚠️ реком. (`OD-03`) | ✅ | ✅ |
| `assets/catalog.json` + `assets/cover.*` + `assets/images/*` + `tables/*` + `formulas/*` | ❌ *(или базовые)* | ✅ | ✅ |
| `structures/tables.json` + `structures/formulas.json` | ❌ *(fallback в PDF)* | ✅ | ✅ |
| `provenance/source-mapping.json` | ❌ | ✅ | ✅ |
| `navigation/id-aliases.json` *(если `revision > 1`)* | ❌ | ✅ | ✅ |
| `provenance/sources/<copy_id>.pdf` *(использованные доп. копии, A7)* | ❌ | ❌ | ✅ |
| `provenance/corrections-summary.jsonl` | ❌ | ❌ | ✅ |
| `content/book.md` + `reports/quality-report.json` | ❌ | ❌ | ✅ |
| Наполненный `relations.json` *(перекрёстные ссылки)* + `navigation/indexes.json` | ❌ | ❌ *(если есть)* | ✅ |
