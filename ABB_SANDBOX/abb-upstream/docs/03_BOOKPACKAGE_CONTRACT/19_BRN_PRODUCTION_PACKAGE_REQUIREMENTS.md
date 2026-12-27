# 19. Технические требования к производственному ZIP-пакету BRN → ABB (`.bpkg`)

> **Статус документа:** `DRAFT — HANDOFF SPECIFICATION FOR BRN` (готово к рассмотрению владельцем перед передачей в работу по BRN; решения `OD-03`, `OD-06`, `OD-07`, `SD-01..SD-06` не утверждены автоматически)  
> **Назначение:** единое, практическое и самодостаточное техническое задание для Станка № 1 (**BRN**), описывающее состав, формат и правила проверки производственного пакета `.bpkg`, из которого Станок № 2 (**ABB**) собирает автономное Android-приложение **без повторного OCR, разбора PDF и реконструкции книги**.  
> **Связанные документы:** [`17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md`](./17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md) (`DRAFT rev. 2`), [`18_SPECIFICATION_CONSISTENCY_REVIEW.md`](./18_SPECIFICATION_CONSISTENCY_REVIEW.md), проекты JSON Schema Draft 2020-12 в [`schemas/production-bpkg-v1.0.0-draft/`](../../schemas/production-bpkg-v1.0.0-draft/README.md).  
> **Базовый ориентир по BRN:** коммит `e985fce` (`0.1.0-m1.5`), без внесения правок в репозиторий BRN.

---

## 1. Главный принцип контракта

1. **BRN подготавливает и структурирует книгу** (полный текст, оглавление, таблицы, формулы, иллюстрации, ссылки на страницы `source.pdf`, паспорт и честные статусы). ABB **не** выполняет OCR, не парсит текстовый слой PDF, не восстанавливает таблицы/формулы и не повышает статусы достоверности.
2. **ABB использует готовые данные** для чтения, навигации (дерево, поиск, реестры объектов, переходы к оригиналу PDF), сохранения личных закладок/заметок и сборки APK.
3. **Независимость от инструментов BRN:** ABB безразлично, каким способом распознан текст (PDF text layer, OCR, ручная правка). Контракт описывает только результат и его происхождение.
4. **Единый формат `.bpkg`:** не создавать несовместимые ZIP-архивы. Все производственные пакеты используют `package_kind: "production"` и **обязательно** содержат неизменённый **`source.pdf`**. Внутренний архив `.brn-workspace.zip` и legacy `compact` без `source.pdf` отклоняются.

---

## 2. Предлагаемая структура производственного ZIP-пакета `.bpkg`

Без дублирующих паспортов, каталогов и индексов (`PROPOSED`):

```text
book-package.bpkg  (ZIP UTF-8; source.pdf, assets/*, search.db — метод STORE)
├── package-meta.json              # [MIN]  Паспорт контейнера, версия, уровень, capabilities[]
├── manifest.json                  # [MIN]  Технический манифест M0.2 (обратная совместимость)
├── classification.json            # [MIN]  Обратная совместимость M0.2 (+ ui_profile)
├── toc.json                       # [MIN]  Иерархическое оглавление (M0.2)
├── nodes.json                     # [MIN]  Лёгкий реестр узлов/якорей M0.2 (БЕЗ полного текста)
├── relations.json                 # [MIN: []] Направленные связи (M0.2; наполнение — опционально/M2+)
├── source.pdf                     # [MIN, STORE] ОБЯЗАТЕЛЬНЫЙ неизменённый оригинал книги (A1)
├── search.db                      # [OPT, STORE] Необязательный переносимый SQLite FTS5 (OD-03)
├── package-integrity.json         # [MIN]  SHA-256 и размеры ВСЕХ файлов архива (без self-hash)
│
├── content/
│   └── book-source.json           # [MIN]  ПОЛНЫЙ текст книги, порядок чтения, иерархия, статусы A2–A3
│
├── structures/
│   ├── tables.json                # [FULL] Таблицы: шапки, строки, объединения, единицы, примечания
│   └── formulas.json              # [FULL] Формулы: внутренний ID, печатный номер, текст/LaTeX, кроп
│
├── navigation/
│   ├── page-map.json              # [MIN]  Геометрия каждой страницы PDF, rotation_deg, coverage, node_ids[]
│   └── id-aliases.json            # [FULL при rev>1] Пересопоставление old_id -> new_id
│
├── assets/
│   ├── catalog.json               # [FULL] Единый реестр файлов в assets/ (SHA-256, размеры, привязки)
│   ├── cover.<png|webp|jpg>       # [FULL, если есть] Обложка издания
│   ├── images/                    # [FULL] Иллюстрации, схемы, чертежи
│   ├── tables/                    # [FULL*] PNG-кропы таблиц (*в MIN допустимы для нераспознанных)
│   └── formulas/                  # [FULL*] PNG/SVG-кропы формул (*в MIN допустимы для нераспознанных)
│
├── passport/
│   └── metadata.json              # [MIN]  Библиография, тип, область, ББК/УДК (если есть), дисклеймер
│
├── provenance/
│   ├── sources.json               # [MIN]  Основной source.pdf + реестр/SHA-256 доп. копий (A7)
│   └── source-mapping.json        # [FULL] Происхождение на уровне объектов (SOURCE + FLOW + STATE)
│
└── reports/
    └── readiness-report.json      # [MIN]  7 групп метрик готовности (A6) + consumer_warnings[]
```

> **Резерв вне обязательного контракта v1.0 (`OUT_OF_SCOPE_V1_0`):** файлы `content/concepts.json`, `content/book.md`, `navigation/indexes.json`, `provenance/corrections-summary.jsonl`, `provenance/sources/*.pdf` и `reports/quality-report.json` зарезервированы под расширенный уровень (`extended`), но **не требуются** для реализации первой производственной связки BRN → ABB.

---

## 3. Обязательность файлов: `minimal` vs `full`

| Файл | `minimal` | `full` | Назначение для ABB |
| :--- | :---: | :---: | :--- |
| `source.pdf` (`STORE`) | **Обязателен** | **Обязателен** | Режим «Оригинал PDF», сверка спорных мест |
| `package-meta.json` | **Обязателен** | **Обязателен** | Версия контракта, уровень, `capabilities[]`, отсев `.brn-workspace.zip` |
| `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (`[]`), `package-integrity.json` | **Обязательны** | **Обязательны** | Совместимость M0.2, оглавление, проверка SHA-256 |
| `content/book-source.json` | **Обязателен** | **Обязателен** | Полный текст для чтения и поиска, структура, заглушки нераспознанных формул/таблиц |
| `navigation/page-map.json` | **Обязателен** | **Обязателен** | Все страницы PDF (`0..page_count-1`), `rotation_deg`, `crop_box`, обратный индекс |
| `passport/metadata.json` | **Обязателен** | **Обязателен** | Библиография, тип, область, ББК/УДК (`nullable`), дисклеймер |
| `provenance/sources.json` | **Обязателен** | **Обязателен** | Подтверждение `source.pdf` и метаданных доп. копий (`A7`) |
| `reports/readiness-report.json` | **Обязателен** | **Обязателен** | 7 групп метрик (`A6`) и предупреждения для пользователя |
| `assets/formulas/*`, `assets/tables/*` для нераспознанных объектов | Рекомендуется | **Обязательны** | Гарантированный показ непроверенных/сложных объектов без потери |
| `structures/tables.json`, `structures/formulas.json` | — *(заглушки в `book-source`)* | **Обязательны** | Нативные таблицы, формулы с печатными номерами и ссылками |
| `assets/catalog.json`, `assets/images/*`, `assets/cover.*` *(если есть)* | — | **Обязательны** | Реестр иллюстраций, обложка/иконка, контроль SHA-256 |
| `provenance/source-mapping.json` | — | **Обязателен** | Трассировка происхождения и смен состояния объектов |
| `navigation/id-aliases.json` | — | **Обязателен при `rev > 1`** | Сохранение закладок читателя при перевыпуске книги |
| `search.db` (`STORE`) | Опц. (`OD-03`) | Опц. (`OD-03`) | Переносимый FTS5-индекс *(рекомендация: строить в ABB из `book-source.json`)* |

**Что получает читатель:**
- **`minimal`:** чтение всего доступного текста (без обрезки 320 симв.), оглавление, копирование, переход к точному месту `source.pdf`, видимые заглушки нераспознанных формул/таблиц, паспорт и (при утверждении `OD-03` в пользу ABB) оффлайн-поиск.
- **`full`:** всё из `minimal` **плюс** нативные таблицы (строки, объединения, единицы, примечания + кропы), формулы (печатный номер, полный текст/LaTeX или кроп), иллюстрации/схемы/обложка, семантические подписи (если известны), происхождение и перенос закладок при обновлениях.

> Примечание: связь названий `production_lite`/`production_full` (из дорожной карты BRN) с `minimal`/`full` оставлена на решение владельца (`SD-01`); в `package-meta.json` предусмотрено опциональное поле `brn_variant_compat`.

---

## 4. Требуемые данные и поля основных JSON-файлов

> **Правило неизвестных данных:** если значения нет в книге (например, ISBN, издательство, год, ББК, УДК, печатный номер формулы), пишется `null` или `[]`. **Запрещено** выдумывать значения или писать `"N/A"`, `"unknown"`, `1900`, `""`. Отсутствие ISBN, ББК или УДК **не является ошибкой**.

1. **`package-meta.json`:** `format_version` (SemVer), `package_kind: "production"`, `completeness_tier` (`"minimal"|"full"|"extended"`), `production_readiness` (`"production"|"working"`), `book_id`, `package_revision` (`>=1`), `created_at` (RFC 3339), `producer { name, version }`, `capabilities[]` (минимум `source_pdf`, `full_text`, `toc`, `page_map`), опц. `paths` (только известные роли).
2. **`content/book-source.json` (главный файл, политика `"never_truncate"`):**
   - `blocks[]`: `node_id`, `reading_order` (`0..N-1`), `kind` (`chapter`/`section`/`heading`/`paragraph`/`list_item`/`footnote`/`table`/`formula`/`figure`/`scheme` и др.), `role_tag` (`body`/`running_header`/`running_footer`/`page_number`/`footnote`/`object` и др.), `parent_node_id` (`string|null`), `heading_level` (`1..6|null`), `numbering_label` (`string|null`), `effective_text` (**полный**, без обрезки; `null` допустим для нетекстовых/необработанных объектов), опц. `raw_text` (**обязателен**, если `effective_text` редактировался), опц. `language` (BCP 47), опц. `writing_direction`, `anchors[]`, `structure_ref` (`{ kind, ref_id, file: string|null, entry_present: boolean, parse_state: "full"|"partial"|"crop_only"|"unparsed"|"absent" }`), `asset_refs[]`, `status` (`StatusEnvelope`: `reliability_status`, `processing_state`, `auto_check`, `human_verification`).
   - **Запрещено** заменять полный текст обрезкой `text_excerpt` (320 симв.). `nodes.json` остаётся лёгким реестром M0.2.
3. **`structures/tables.json`:** `table_id` (`== node_id`), `table_number`, `caption`, `semantic_title`/`semantic_description` (`nullable`), `headers[][]`, `rows[][]` (`{ text, row_span, col_span, is_header?, unit?, confidence? }` — **строки не отбрасывать!**), `column_units[]`, `notes[]` (примечания/сноски), `continued_from_table_id`, `continued_on_pages[]`, опц. `mention_node_ids[]`, `asset_crop_path` (**обязателен**, если таблица не проверена человеком или неполная), `anchors[]`, `status`.
4. **`structures/formulas.json`:** см. раздел 5 ниже — `formula_id` (`== node_id`), `equation_number`, `text_anchor_node_id`, `mention_node_ids[]`, `display_mode` (`"block"|"inline"`), `raw_text` (полный, без обрезки 140/320 симв.; `null` допустим при `math_format: "none"`), `math_format` (`"none"|"raw_text"|"latex_heuristic"|"latex_verified"|"mathml"`), опц. `latex`/`mathml`, `semantic_title`/`semantic_description`, `asset_crop_path` (**обязателен** без `latex_verified`/`mathml` или если `!= CHECKED`), `anchors[]`, `status`.
5. **`navigation/page-map.json`:** строго **все** страницы `0..page_count-1`: `page_index`, `printed_page_label`, `width_pt`/`height_pt` (после `crop_box` и `rotation_deg`), `rotation_deg` (`0|90|180|270` CW), `media_box`/`crop_box` (сырой PDF User Space, `pt`, левый нижний угол, до `/Rotate`), `coordinate_space: "display_normalized_top_left"`, `coverage_class`, `node_ids[]`.
6. **`assets/catalog.json`:** `asset_path`, `kind` (`cover`/`figure`/`scheme`/`table_crop`/`formula_crop`/`other`), `mime_type`, `sha256`, `size_bytes`, `width_px`, `height_px`, `node_id`, `caption`, `alt_text`, `semantic_title`, `semantic_description`, `anchors[]`, `status`.
7. **`passport/metadata.json`:** `missing_fields_policy: "preserve_null_never_fabricate"`, `bibliographic` (`title`, `authors[]`, `year`, `publisher`, `city`, `edition`, `isbn`, `other_identifiers[]`, `original_language`, `additional_languages[]`, `writing_direction`, `page_count`, `human_verified`), **3 раздельных уровня классификации**: `publication_types[]`, `subject_domains[]` (`+ topics[]`), `bibliographic_classifications[]` (`BBK`/`UDK`/`DDC`/`LCC`/`GRNTI`/`OECD`/`CUSTOM` с сохранением оригинального `raw_value`, напр. `"30.11я2"`, `"744.3 (035)"`), статус проверки в паспорте (`human_confirmed` / `auto_extracted` / `unverified` / `ambiguous`), `reconstruction_passport` (`disclaimer`, `primary_source_rule: "original_pdf_is_authoritative"`, версии производителя).
8. **`provenance/sources.json`:** `primary_source_id` + `sources[]` (обязательна запись `role: "primary_pdf"`, `file_path: "source.pdf"`, `embedded: true`, `sha256 == manifest.source_pdf_sha256`).
9. **`provenance/source-mapping.json` (`FULL`):** `mappings[]` — `{ node_id, source, flow[], state_history[] }`.
10. **`reports/readiness-report.json`:** `production_readiness`, `completeness_tier`, 7 независимых групп метрик (`A6`, **без** единого взвешенного `%`), `consumer_warnings[]`, `missing_capabilities[]`.
11. **`navigation/id-aliases.json` (`FULL`, при `rev > 1`):** `aliases[]` — `{ old_id, new_id, entity_kind, reason, confidence, from_revision, to_revision }` (`from_revision < to_revision`, `old_id != new_id`, без циклов).

**Правила статусов (`A2` / `A3`):** `CHECKED` допустим **только** при `processing_state == "PROCESSED"` + `human_verification.status == "confirmed"` + `verified_at != null`. `LOST` означает **только** дефект самого оригинала (несовместим с `EXTRACTION_ERROR`, `OCR_ERROR`, `RECONCILIATION_ORPHANED`). `auto_check: "passed"` **никогда** не переводится в `CHECKED`.

---

## 5. Практическое правило для математических формул

Для текущей задачи ABB достаточно **простой и надёжной модели** — без систем доказательства математической эквивалентности, без классификации математической идентичности и без лишних слоёв экспертизы:

1. **Четыре обязательных элемента распознанной формулы:**
   - **внутренний ID** (`formula_id`, совпадает с `node_id` основного блока формулы);
   - **печатный номер** (`equation_number`, напр. `"(4.12)"`, если он напечатан в книге; иначе `null`) — это **отдельное поле**, однозначно связанное с `formula_id`, а не замена ID;
   - **ссылка на оригинал PDF** (`anchors[]`: 0-based `page_index` + нормализованный `bbox`);
   - **связь с нормализованным текстом** (`node_id` / опц. `text_anchor_node_id`).
2. **Никакого дублирования формул при повторных упоминаниях:** если формула повторно упоминается в тексте, в указателе формул или в сводном перечне в конце книги, эта запись ссылается на **тот же самый `formula_id`** (через `mention_node_ids[]` в `formulas.json` и/или `structure_ref.ref_id` в `book-source.json`), а не создаёт новую независимую формулу.
3. **Две формы чтения для пользователя:**
   - *нормализованный цифровой текст* (и при наличии `latex_verified`/`mathml` или PNG/SVG-кропа формулы);
   - *оригинальный `source.pdf`* (неизменённый, сохранён в пакете).
   Читатель сам выбирает форму и может в один шаг перейти от формулы в цифровом тексте к точному месту оригинальной страницы.
4. **Нераспознанная формула не теряется:** даже в `minimal` она остаётся в `book-source.json` с `node_id`, `anchors[]`, статусом и (если возможно) PNG-кропом. В `full` кроп **обязателен**, если нет `latex_verified`/`mathml`.

---

## 6. Идентификаторы, связи и координаты оригинала PDF

- **Идентификаторы:** ASCII `^[A-Za-z0-9._:-]{1,128}$` (реком. префиксы `sec_`, `blk_`, `tbl_`, `frm_`, `fig_`, `sch_`, `rel_`, `src_`). Порядковые ID вроде `p12_b3`, `p12_img0` **запрещены** для новых `production`-пакетов v1.0+. При обновлении книги (`rev -> rev+1`) совпадающие объекты сохраняют старый ID (5-проходное сопоставление по `quote_hash` / `page_index` / `bbox IoU` — см. док. 18 §5.1); при split/merge записывается `navigation/id-aliases.json`.
- **Связи объектов:** иерархия — `parent_node_id` + `heading_level` + `reading_order`; оглавление — `toc.json → node_id`; страницы ↔ объекты — `navigation/page-map.json → node_ids[]` и `blocks[].anchors[]`; таблицы/формулы — `structure_ref.ref_id` + `mention_node_ids[]`; графика — `asset_refs[]` + `assets/catalog.json → node_id`; перекрёстные ссылки — `relations.json`.
- **Координаты PDF (`anchors[]`):** `page_index` 0-based; `coordinate_space: "display_normalized_top_left"` (начало в **левом верхнем углу** отображённой страницы **после** `crop_box` и `rotation_deg` по часовой стрелке); `bbox = [x0, y0, x1, y1]` в `[0..1]`, строго `x0 < x1`, `y0 < y1`. Выход за пределы `crop_box` BRN обязан обрезать до нормализации. Объекты на нескольких страницах/колонках используют несколько `region_anchor` с `segment_index: 0, 1, ...`. Проверенные тесты `T1..T9` — в док. 18 §4.2.
- **Многоязычное чтение (задел):** оригинальный текст книги не заменяется; BRN **не обязан** переводить книгу и не включает переводы в пакет v1.0. Достаточные точки расширения: язык книги (`manifest`/`passport`) и опц. `blocks[].language` (BCP 47) + `blocks[].writing_direction`. Будущие переводы будут создаваться и храниться отдельно на стороне ABB по ключу `(translation_set_id, source_node_id)`.

---

## 7. Упаковка, целостность ZIP и проверки приёмки в ABB

### 7.1. Требования к упаковке ZIP
- UTF-8, разделитель только `/`; запрещены `..`, ведущий `/`, `\`, `./`, `//`, дубликаты, симлинки, шифрование; методы только `STORE (0)` и `DEFLATE (8)`.
- **`STORE` (без сжатия):** `source.pdf`, `search.db` (если есть), растровые `assets/*`.
- **Потоковое чтение:** лимиты RAM M0.2 (`512` записей / `128 МБ`) неприемлемы для больших книг (300–800 стр.); использовать потоковую обработку с квотами против zip-bomb.
- **`package-integrity.json`:** SHA-256 и размер всех файлов архива, кроме самого себя (self-hash запрещён). Тройная сверка: `manifest.source_pdf_sha256 == package-integrity["source.pdf"].sha256 == provenance/sources.json[primary].sha256`.

### 7.2. Критерии приёмки в ABB (автоматический входной контроль)

| Решение ABB | Условие |
| :--- | :--- |
| **`REJECT`** (`REJECT_UNSAFE_ZIP`) | Небезопасный путь, дубликат записи, симлинк, шифрование, недопустимый метод сжатия, превышение квоты zip-bomb |
| **`REJECT`** (`REJECT_WORKSPACE_ARCHIVE`) | `package_kind != "production"` |
| **`REJECT`** (`REJECT_MISSING_SOURCE_PDF`) | Нет `source.pdf` или файл не является валидным PDF |
| **`REJECT`** (`REJECT_INTEGRITY_MISMATCH`) | Расхождение SHA-256 / размера / лишний или отсутствующий файл в `package-integrity.json` / self-hash |
| **`REJECT`** (`REJECT_UNSUPPORTED_VERSION`) | `format_version.MAJOR != abb.supportedMajor` или `abb_runtime_version < manifest.min_runtime_version` |
| **`REJECT`** (`REJECT_SCHEMA_INVALID` / `REJECT_MISSING_REQUIRED_FILE` / `REJECT_CAPABILITY_MISMATCH`) | Ошибка Draft 2020-12 схемы, отсутствует обязательный файл уровня или объявленная `capability` не подтверждена файлом |
| **`REJECT`** (`REJECT_WORKING_NOT_ALLOWED`) | `production_readiness == "working"` без флага `--allow-working` (`OD-06`) |
| **`REJECT`** (`REJECT_TRUNCATED_TEXT`) | `text_truncation_policy != "never_truncate"` или пустой `book-source.json` при текстовых страницах без статуса `NOT_PROCESSED`/`OCR_REQUIRED` |
| **`REJECT`** (`REJECT_DUPLICATE_OR_BROKEN_ID`) | Дубли `node_id` / `reading_order`, битые ссылки `parent_node_id`, `toc`, `relations`, `structure_ref.ref_id`, `mention_node_ids`, циклы или `from >= to` в `id-aliases.json` |
| **`REJECT`** (`REJECT_INVALID_BBOX`) | `x0 >= x1`, `y0 >= y1`, выход за `[0..1]`, неверный `page_index`, число страниц в `page-map.json` ≠ `page_count` |
| **`REJECT`** (`REJECT_INVALID_STATUS_INVARIANT`) | `CHECKED` без `PROCESSED` + `confirmed` + `verified_at != null` (`A2`), либо `LOST` с `EXTRACTION_ERROR`/`OCR_ERROR`/`RECONCILIATION_ORPHANED` (`A3`) |
| **`REJECT`** (`REJECT_MISSING_FALLBACK_CROP`) | В `full` у таблицы/формулы со статусом `!= CHECKED` (или без `latex_verified`/`mathml`) отсутствует `asset_crop_path` или файл в ZIP |
| **`WARN`** (сборка **разрешена**) | Отсутствуют ISBN/издательство/год/ББК/УДК (`null`/`[]`), `latex_heuristic` (показ через кроп), `x_*` расширения, более новый `MINOR` внутри того же `MAJOR`, доля `UNCERTAIN`/`OCR_REQUIRED`/`LOST` |

---

## 8. Нерешённые вопросы (требуют решения владельца, не закрыты автоматически)

1. **`OD-03`** — поиск: строит ли ABB индекс SQLite FTS5 самостоятельно из `book-source.json` (рекомендация), делая `search.db` в `.bpkg` необязательным?
2. **`OD-06`** — разрешать ли сборку черновиков `production_readiness: "working"` по флагу `--allow-working` с баннером ограничений?
3. **`OD-07`** — утвердить передачу данного ТЗ (`19_`), пробелов `GAP-01..GAP-15`, `GAP-17`, `GAP-21` и `ISS-01..ISS-12` в план разработки BRN.
4. **`SD-01`** — сопоставлять ли `production_lite`/`production_full` с `minimal`/`full` официально или держать раздельно?
5. **`SD-02`..`SD-05`** — подтвердить размещение `passport/metadata.json` и корневого `search.db`, политику `x_*` + толерантного `MINOR`, формат `relations-ext.schema.json` для M2+ и реакцию на `DEFLATE`-сжатый `source.pdf` (`WARN` vs `REJECT`).
6. **Отложено на этап реализации ABB:** `OD-01` (стек Android), `OD-02` (язык CLI), `OD-04` (API-ключи опционального ИИ), `OD-05` (`applicationId` и release-keystore).
