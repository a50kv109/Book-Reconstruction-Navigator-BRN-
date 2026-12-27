# 16. Проверка производственного контракта `Production BookPackage` (BRN → ABB)

**Статус документа:** `CONTRACT VALIDATION REPORT` (`PROPOSED` — не является принятым решением и не изменяет схемы BRN)  
**Дата проверки:** 2026-12-27  
**Проверенный источник BRN:** [`a50kv109/Book-Reconstruction-Navigator-BRN-`](https://github.com/a50kv109/Book-Reconstruction-Navigator-BRN-), коммит **`e985fce`** (`0.1.0-m1.5`)  
**Доступные примеры `.bpkg` в репозитории BRN:** **0 файлов** (`examples/fixtures/` содержит только исходный эталон `intro_mechanics_test_book.pdf`, 24 стр., 4.64 МБ, и `intro_mechanics_test_book.meta.json`; `.bpkg` собирается только динамически внутри тестов).  
**Проверенная база ABB:** `03_INPUT_CONTRACT_BPKG.md`, `13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md`, `14_BOOK_CLASSIFICATION_AND_PROFILING.md`, `15_ARCHITECTURAL_CONTINUITY_AUDIT.md`, `GAP-01..GAP-21`, схемы M0.2 v1.0.0 (`schemas/bookpackage/*.schema.json`) и фактический код `src/lib/bpkg/bpkgBuilder.ts`, `bpkgReader.ts`, `searchIndexBuilder.ts`, `safeZip.ts`, `readerRecovery.ts`.

---

## 1. Краткий итог (Ответ на главный вопрос)

> **Если завтра ABB получит `.bpkg`, сформированный текущим кодом BRN (`e985fce`), сможет ли он без дополнительной реконструкции оригинала создать полноценное, автономное и удобное для навигации приложение конкретной книги?**

**НЕТ.** Текущий `.bpkg` (профиль M0.2 `full`, формируемый `bpkgBuilder.ts`) является *обзорно-поисковым пакетом*, а не полноценным производственным полуфабрикатом:
- В нём **нет полного текста книги** (`nodes.json` хранит только `text_excerpt.slice(0, 320)`).
- В нём **нет строк таблиц** (только `headers` и `row_count`) и **нет полноценных формул** (`raw_text ≤ 320` + эвристика `latex_hint ≤ 140` без кропов).
- В нём **нет** паспорта реконструкции, профилей `production_full`/`production_lite`, раздельных статусов A2–A3, обложки, каталога ассетов, `rotation_deg`, графа связей (`relations.json` всегда `[]`), стабильных `node_id`, семантических названий объектов и индексов **ББК/УДК**.

**Кто обязан предоставить недостающие данные:**
- **BRN** обязан сформировать и положить в `.bpkg` всё, что требует анализа оригинала: полный текст, структуру, ячейки таблиц (с единицами и примечаниями), формулы (и их кропы), иллюстрации/схемы/обложку, привязки `bbox` + `rotation_deg`, стабильные ID/алиасы, семантические описания (`semantic_title`/`semantic_description`), связи, библиографию, ББК/УДК, `provenance` и статусы A2–A3.
- **ABB** обязан самостоятельно и детерминированно построить на этапе сборки/импорта: `book_content.db`, `thumbnails/`, обратные индексы быстрого перехода (страница ↔ объект, реестры по типу), нормализованные веса отображения под профиль книги, стек возврата (`back-stack`) и рантайм-движок `BNE` (без повторного OCR и без реконструкции!).

---

## 2. Проверка 12 ключевых вопросов контракта

| Контрольный вопрос | Факт на `e985fce` | Вердикт | Что требуется (ссылка на GAP) |
| :--- | :--- | :---: | :--- |
| **Полный текст без повторного OCR?** | `bpkgBuilder.ts` обрезает `text_excerpt` до 320 симв.; `readerRecovery.ts` подтверждает нехватку текста; `search.db` не хранит `body` заголовков и структуру. | ❌ **Нет** | `GAP-01` (`content/book-source.json` с полными `raw_text` и `effective_text`) |
| **Переход к странице и области `source.pdf` из любого объекта?** | Есть `page_anchor` и `region_anchor` (`normalized_bbox`), но нет `rotation_deg`/`coverage` и `page-map.json`; в M0.2 открыты `ISS-01`/`ISS-02`. | ⚠️ **Частично** | `GAP-05`, `GAP-12` (`ISS-01`, `ISS-02`) |
| **Стабильные ID при повторной обработке?** | `pdfExtractionEngine.ts` выдаёт порядковые `p{page}_b{idx}`, `p{page}_img{idx}`; при OCR/новой версии ID сдвигаются. | ❌ **Нет** | `GAP-09` (устойчивые ID + `id-aliases.json`) |
| **Формулы: выражение, кроп, номер, координаты, связи?** | Есть `bbox` и `raw_text ≤ 320` + `latex_hint ≤ 140`; нет полного текста, проверенного LaTeX/MathML, номера формулы, кропа и связей с поясняющим текстом. | ❌ **Нет** | `GAP-03`, `GAP-08`, `GAP-17` |
| **Таблицы: строки, столбцы, ячейки, объединения, единицы измерения?** | Сохраняются только `headers` и `row_count`; нет `rows`, `rowspan`/`colspan`, единиц измерения, примечаний к таблице и PNG-кропа. | ❌ **Нет** | `GAP-02` *(уточнение субполей: `units`, `footnotes`)* |
| **Иллюстрации: изображения, подписи, координаты, ссылки на упоминания?** | Есть `page_NNN_img_M.png`, `bbox`, опц. `caption` (часто `null`); нет обложки, векторных схем, `assets/catalog.json` и связей с упоминаниями в тексте. | ⚠️ **Частично** | `GAP-07`, `GAP-08` |
| **Семантика (`semantic_title`, `semantic_description`)?** | Нет в M0.2 и нет в коде BRN (есть только `title` разделов и редкий `caption` у `figure`). | ❌ **Нет** | `GAP-17` |
| **Готовые отношения между главами, понятиями, формулами, таблицами, рисунками?** | `relations.json` валиден по схеме, но **всегда пуст (`[]`)**; нет файла `concepts.json` / связей терминов. | ❌ **Нет** | `GAP-08` (`ISS-09`) |
| **Поиск: что даёт BRN, а что строит ABB?** | BRN уже выпускает `search.db` (SQLite FTS5 `v1.1.0`, `unicode61`, `yo_folded`, `bm25`). Обратные индексы реестров/объектов и (при решении `OD-03`) переиндексацию готового текста может строить ABB. | ✅ **База есть** | `GAP-10` / `OD-03` |
| **Provenance: цепочка `SOURCE → FLOW → STATE`?** | В `.bpkg` нет `provenance/*`; в дорожной карте BRN описаны `sources.json`, `source-mapping.json`, `corrections-summary.jsonl`, но без полной явной схемы `FLOW + STATE history`. | ❌ **Нет** | `GAP-04`, `GAP-06`, `GAP-21` |
| **Классификация: разделены ли тип, область и ББК/УДК?** | В M0.2 `classification.json → categories[]` смешивает тип и область; ББК/УДК отсутствуют во всём BRN; `year` нет в M0.2; `publisher`/`isbn`/`edition` не заполняются. | ❌ **Нет** | `GAP-13`, `GAP-14`, `GAP-15` |
| **Устойчивая работа с неполными/непроверенными объектами?** | Принципы A2–A3 и fallback-стратегия зафиксированы в доках, но в `.bpkg` нет полей `reliability_status`/`processing_state` и кропов для непроверенных формул/таблиц. | ⚠️ **Частично** | `GAP-02`, `GAP-03`, `GAP-06` |

---

## 3. Матрица ответственности и контракта (10 функциональных групп)

Обозначения:
- **Required Level:** `MIN` (минимальный производственный пакет), `FULL` (полный), `EXT` (расширенный), `OPT` (если есть в оригинале). Во всех производственных уровнях **`source.pdf` обязателен**.
- **Producer:** `BRN` (обязан сформировать BRN) · `ABB` (детерминированно строит ABB при импорте) · `SHARED` (совместный контракт) · `EXT-OPT` (необязательное расширение).

| Data Group | Field / Object | Package File | Required Level | Producer | Consumer | Current Schema (M0.2) | Current Implementation (`e985fce`) | Gap | Recommendation |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- | :--- | :---: | :--- |
| **01. Оригинал и библиография** | `source.pdf` (оригинал без потерь, `STORE`) | `source.pdf` | `MIN` | `BRN` | ABB PDF-вьюер, сверка | Только `full`/`ext` *(нет в `compact`)* | ✅ В `full`/`ext` | — | Отклонять любой пакет без `source.pdf` (A1) |
| **01. Оригинал и библиография** | `book_id`, `source_pdf_sha256`, `title`, `authors[]`, `language`, `languages[]`, `page_count`, `schema_version`, `min_runtime_version` | `manifest.json` | `MIN` | `BRN` | ABB intake, `applicationId`, локаль | ✅ Есть (`ISS-03`, `ISS-08`) | ✅ Пишется *(при отсутствии языка → `['und']`)* | `GAP-12` | Закрыть `ISS-03`, `ISS-08` в M0.2.1 |
| **01. Оригинал и библиография** | `year`, `publisher`, `city`, `edition`, `isbn`, `other_identifiers[]` (nullable, без выдумывания) | `passport/metadata.json` *(и опц. `manifest.json`)* | `MIN` *(nullable)* / `FULL` | `BRN` | Карточка книги, цитирование | `year` нет; остальные опц. в `manifest` | ❌ `bpkgBuilder` не пишет `year`/`publisher`/`isbn`/`edition` | `GAP-15` | Включить в схему паспорта и экспортировать из BRN |
| **01. Оригинал и библиография** | `publication_types[]`, `subject_domains[]`, `topics[]`, `genre?` (строго раздельно!) | `passport/metadata.json` *(или `profile/book-profile.json`)* | `MIN` *(допустим `unknown`)* | `BRN` | Профилирование единого движка ABB | ⚠️ Смешано в `classification.json → categories[]` | ❌ Только `educational`/`reference` | `GAP-13` | Разделить 3 уровня, сохранив M0.2 `classification.json` |
| **01. Оригинал и библиография** | `bibliographic_classifications[]` (`BBK`/`UDK`/`DDC`/`LCC`/`GRNTI`/`CUSTOM`, `raw_value`, `normalized_value?`, `source`, `verification_status`) | `passport/metadata.json` | `OPT` / `FULL` *(если есть в книге)* | `BRN` | Паспорт, каталогизация, профиль | ❌ Нет | ❌ 0 упоминаний во всём BRN | `GAP-14` | Сохранять оригинальное написание (напр. `30.11я2`, `744.3 (035)`) |
| **01. Оригинал и библиография** | `package_kind`, `completeness_tier`, `production_readiness`, `capabilities[]`, `format_version` | `package-meta.json` | `MIN` | `BRN` | ABB gatekeeper (отсев `workspace_archive`) | ❌ Нет | ❌ Нет | `GAP-04` | Обязательный паспорт контейнера на входе ABB |
| **02. Полный текст книги** | Все текстовые блоки: `effective_text`, `raw_text`, `kind`, `role_tag`, `dehyphenation_edits[]` *(не обрезка 320!)* | `content/book-source.json` | `MIN` *(`raw_text`: `FULL`)* | `BRN` | ABB Reflow-чтение, копирование, AI-контекст | ❌ Только `text_excerpt` | ❌ `slice(0, 320)` | `GAP-01` | Блокер P0: полный текст без усечения |
| **02. Полный текст книги** | `page_index`, `printed_page_label`, `bbox` `[0..1]`, `reading_order` | `content/book-source.json` + `nodes.json → anchors[]` | `MIN` | `BRN` | Синхронизация Reflow ⇄ PDF | ⚠️ `anchors[]` есть (`ISS-01`, `ISS-02`); нет `reading_order` | ⚠️ Нет `reading_order`, нет `rotation_deg` | `GAP-01`, `GAP-05`, `GAP-12` | Закрыть `ISS-01`/`ISS-02`, выгружать `reading_order` и `rotation_deg` |
| **02. Полный текст книги** | `content/book.md` (производный экспорт) | `content/book.md` | `EXT` | `BRN` *(или `EXT-OPT`)* | Экспорт/внешний AI | ❌ Нет | ❌ Нет | `GAP-04` | Опционально в `extended`; ABB может читать прямо из `book-source.json` |
| **03. Структура и оглавление** | Иерархия `part → chapter → section → subsection → paragraph → object` (`parent_node_id`, `heading_level`, `numbering_label?`) | `content/book-source.json` | `MIN` | `BRN` | Навигация, хлебные крошки, структура | ❌ В `nodes.json` нет `parent_node_id`/`heading_level` | ❌ Потеряно при маппинге в `text_block` | `GAP-01` | Передавать явное дерево/ссылки `parent_node_id` |
| **03. Структура и оглавление** | Дерево оглавления (`node_id`, `title`, `printed_page_label?`, `children[]`) | `toc.json` | `MIN` | `BRN` | Экран оглавления | ✅ Есть (`ISS-11`) | ✅ `toM02Toc()` | `GAP-12` | Закрыть `ISS-11` (пустой `title`, дубли ID) |
| **03. Структура и оглавление** | Стабильные `object_id`/`node_id` + таблица пересопоставления `old → new` | `navigation/id-aliases.json` | `MIN` *(стаб. ID)* / `FULL` *(aliases)* | `BRN` | Ссылки, закладки при перевыпуске | ⚠️ Формат есть, стабильность не задана | ❌ Порядковые `p{page}_b{idx}` | `GAP-09` | Устойчивые ID + `id-aliases.json` при `revision > 1` |
| **04. Формулы** | `formula_id`/`node_id`, `equation_number?`, `display_mode`, `raw_text` *(полный)*, `latex?`/`mathml?`, `math_format`, `verification_status` | `structures/formulas.json` *(или внутри `book-source.json`)* | `FULL` | `BRN` | Оффлайн-рендеринг (KaTeX), поиск по формулам | ❌ Только произвольный `metadata` | ❌ `raw_text ≤ 320` + `latex_hint ≤ 140` | `GAP-03` | Отделить эвристику от проверенного LaTeX/MathML |
| **04. Формулы** | Исходное изображение/кроп формулы (`assets/formulas/<id>.png` / `.svg`) | `assets/formulas/*` | `FULL` *(обяз. fallback при непроверенном LaTeX)* | `BRN` | Безошибочный показ формул | ❌ Нет | ❌ Нет | `GAP-03`, `GAP-07` | Не требовать идеального LaTeX любой ценой — всегда прикладывать кроп |
| **04. Формулы** | Связь формулы с поясняющим текстом/упоминаниями | `relations.json` | `FULL` / `EXT` | `BRN` | Нелинейная навигация BNE | ✅ Схема есть (`ISS-09`) | ❌ Всегда `[]` | `GAP-08` | Связывать через `references`/`explains`/`illustrates` |
| **05. Таблицы** | `table_id`/`node_id`, `table_number?`, `caption`, `headers[]`, `rows[][]`, `row_span`/`col_span`, `continued_from`, **единицы измерения (`units`) и примечания (`notes`/`footnotes`)** | `structures/tables.json` *(или внутри `book-source.json`)* | `FULL` | `BRN` | Нативная таблица, скролл, копирование | ❌ Нет | ❌ Только `headers` + `row_count` | `GAP-02` | Включить ячейки, объединения, единицы и примечания к таблице |
| **05. Таблицы** | Изображение/кроп оригинальной таблицы | `assets/tables/*` | `FULL` | `BRN` | Гарантированный fallback для сложных таблиц | ❌ Нет | ❌ Нет | `GAP-02`, `GAP-07` | Обязательно прикладывать кроп, особенно для неполных/спорных таблиц |
| **06. Иллюстрации и схемы** | Изображения исходного качества (`images/*`), обложка (`cover.*`), `caption`, `number?`, `alt_text?`, `bbox`, `sha256` | `assets/images/*`, `assets/cover.*`, `assets/catalog.json` | `FULL` | `BRN` | Реестр иллюстраций, Adaptive Icon, доступность | ⚠️ Только `asset_path`/`caption` (нет каталога) | ⚠️ Только `page_NNN_img_M.png`, без обложки и схем | `GAP-07` | Формализовать `assets/catalog.json`, упаковывать обложку и схемы |
| **06. Иллюстрации и схемы** | Миниатюры для быстрого списка (`thumbnails/`) | Внутри runtime-ресурсов APK *(не обязательно в `.bpkg`!)* | `OPT` *(вне `.bpkg`)* | **`ABB`** | Быстрая прокрутка галереи | — | — | — | **Не нагружать BRN:** ABB детерминированно генерирует миниатюры из `assets/` |
| **07. Навигационный индекс** | Поисковый индекс полного текста (`search.db`, SQLite FTS5, `yo_folded`, `bm25`) | `search.db` *(корень для совместимости с M0.2)* | `FULL` *(реком. и в `MIN`, см. `OD-03`)* | `BRN` *(или `SHARED` по `OD-03`)* | Мгновенный оффлайн-поиск | ✅ Опц. в M0 | ✅ Работает (`v1.1.0`) | `GAP-10` | Утвердить `OD-03` для `minimal`/`production_lite` |
| **07. Навигационный индекс** | Обратные индексы реестров (`page-map.json`: страница → узлы + `rotation_deg` + `coverage`) | `navigation/page-map.json` | `MIN` | `SHARED` *(страничные метаданные — `BRN`; обратный индекс — может `ABB`)* | Обратный переход PDF → текст, оверлеи | ❌ Нет | ❌ `rotation`/`coverage` не выгружаются | `GAP-05` | BRN обязан передать `rotation_deg` + `coverage`; карту `page → nodes` ABB может построить и сам |
| **07. Навигационный индекс** | Быстрые индексы формул, таблиц, рисунков, глав для BNE + `book_content.db` | Внутри ресурсов APK *(не в `.bpkg`!)* | `MIN` *(в APK)* | **`ABB`** | Реестры, фильтрация, стек возврата BNE | — | — | — | **Зона ABB:** строится детерминированно из `content/` + `structures/` + `toc.json` |
| **07. Навигационный индекс** | Предметный / алфавитный указатель, глоссарий понятий и терминов (`concepts.json` / `indexes.json`) | `content/concepts.json` / `navigation/indexes.json` | `EXT` *(важно для справочников/словарей)* | `BRN` | Навигация по терминам и понятиям | ⚠️ Только типы узлов `term`/`definition` | ❌ Нет | `GAP-08` | Опционально для справочников, энциклопедий и словарей |
| **08. Семантические связи** | `semantic_title` и `semantic_description` на таблицах, формулах, рисунках, схемах | В `structures/*.json`, `assets/catalog.json` или `book-source.json` | `FULL` *(если достоверно известно)* | `BRN` | Поиск по смыслу (*«что это» ≠ «где это»*), `ObjectContextPackage` | ❌ Нет | ❌ Нет | `GAP-17` | Разрешать `null`, не выдумывать при отсутствии |
| **08. Семантические связи** | Направленные связи (`references`, `defines`, `illustrates`, `contains`) и перекрёстные ссылки | `relations.json` | `MIN`: `[]` / `EXT`: граф | `BRN` | Нелинейная навигация «глава → формула → таблица → рисунок» | ✅ Схема есть (`ISS-09`) | ❌ Всегда `[]` | `GAP-08` | Решить `evidence_anchor` (`ISS-09`); наполнение M2+ |
| **09. Provenance и достоверность** | Реестр источников (`sources.json`), поэлементное происхождение (`source-mapping.json`), доп. копии (`provenance/sources/*.pdf`) | `provenance/*` | `MIN`: `sources.json` / `FULL`: `source-mapping` / `EXT`: доп. PDF + `corrections-summary.jsonl` | `BRN` | Аудит достоверности, сравнение копий (A7) | ❌ Нет | ❌ Нет | `GAP-04`, `GAP-21` | Включить `SOURCE + FLOW + STATE history` для сложных объектов |
| **09. Provenance и достоверность** | Статусы A2–A3 (`reliability_status`, `processing_state`, раздельные `auto_check` и `human_verification`) | В узлах `content/book-source.json` + сводка в `readiness-report.json` | `MIN` | `BRN` | Честная индикация, работа с частичными/непроверенными данными | ⚠️ Только M0.2 | ⚠️ Только M0.2 | `GAP-06` | `auto_check: passed` ≠ `CHECKED`; `OCR_REQUIRED` ≠ `LOST` |
| **09. Provenance и достоверность** | Контроль целостности файлов (`sha256`, `size_bytes`, без self-hash) | `package-integrity.json` | `MIN` | `BRN` *(проверяет `ABB`)* | Безопасная приёмка (`Fail Closed`) | ✅ Есть (`ISS-07`, `ISS-10`) | ✅ Работает | `GAP-12` | Закрыть `ISS-07`, `ISS-10` |
| **10. Паспорт и профиль книги** | Дисклеймер, версии BRN/движков, `production_readiness`, **7 групп метрик (A6)**, `consumer_warnings[]` | `passport/metadata.json` + `reports/readiness-report.json` | `MIN` | `BRN` | Стартовая карточка, экран Паспорта и честных ограничений | ❌ Нет | ⚠️ `reconstructionReport.ts` только внутренний | `GAP-04` | Обязательно в каждом `Production BookPackage` |
| **10. Паспорт и профиль книги** | Характеристика назначения книги, охват тем/задач, рекомендованный навигационный профиль (`ui_profile` + приоритеты) | `classification.json` + `passport/metadata.json` *(или `profile/book-profile.json`)* | `FULL` / `OPT` | `BRN` *(выбор UI в рантайме — `ABB`)* | Выбор акцентов единого движка BNE | ✅ `ui_profile` в `classification.json` | ⚠️ Детерминированный эвристический набор | `GAP-13` | Не дублировать два паспорта; опциональные поля без выдумывания |
| **10. Паспорт и профиль книги** | Потоковый контейнер для больших книг (`> 128 МБ` / `> 512` записей) | Уровень ZIP | `FULL` *(для 300–800 стр.)* | `SHARED` | Приёмка крупных сканов/учебников | — | ⚠️ `safeZip.ts`: лимит 512 записей / 128 МБ в RAM | `GAP-11` | Перевести на потоковый ZIP в обоих станках |

---

## 4. Чёткое разделение ответственности (BRN vs ABB)

| Категория | Что делает **BRN** (Станок № 1) | Что делает **ABB** (Станок № 2) |
| :--- | :--- | :--- |
| **Обязательная генерация** | `source.pdf`, полный текст (`raw_text` + `effective_text`), иерархия, `toc.json`, ячейки таблиц (+ единицы/примечания/кроп), формулы (+ кроп + LaTeX если есть), иллюстрации/схемы/обложка + `catalog.json`, `anchors` + `rotation_deg`, стабильные ID + `id-aliases.json`, `semantic_title`/`semantic_description`, `relations.json`, библиография + ББК/УДК, `provenance`, статусы A2–A3, паспорт, 7 групп метрик, `package-integrity.json`, `search.db` *(если `FULL`)* | Проверка безопасности ZIP и SHA-256 (`Fail Closed`), валидация схем и комплектности, `brn-feedback-report.json`, построение `book_content.db`, `thumbnails/`, обратных индексов (реестры таблиц/формул/иллюстраций/страниц), профиль UI единого движка, рантайм **BNE** (поиск, переходы, `back-stack`, `UNRESOLVED`, `ObjectContextPackage`), `Room` (закладки, заметки, позиция, AI-ответы), сборка и подпись APK |
| **Запрещено** | Собирать Android-ресурсы, APK, хранить личные закладки читателя внутри `.bpkg`, выдумывать отсутствующие ББК/УДК/LaTeX | Повторять OCR, разбирать текстовый слой PDF, восстанавливать таблицы/формулы/оглавление, повышать статус достоверности, менять `source.pdf` или смешивать ответы ИИ с текстом книги |
| **Работа с неполными данными** | Не скрывать пробел: приложить PNG-кроп, `bbox` и честный статус (`UNCERTAIN` / `OCR_REQUIRED` / `LOST`) | Не падать и не выдумывать: показать доступные данные + кроп оригинала + кнопку «Открыть в PDF» + явный статус ограничения |

---

## 5. Проверка трёх уровней комплектности единого `.bpkg`

- **`minimal` (минимальный производственный пакет):** `package-meta.json`, `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` (допустимо `[]`), **`source.pdf` (обязательно)**, `package-integrity.json`, **`content/book-source.json` (полный текст + иерархия + статусы A2–A3)**, `navigation/page-map.json` (минимум `rotation_deg` + `coverage`), `passport/metadata.json` (библиография, тип издания, ББК/УДК при наличии, дисклеймер), `provenance/sources.json`, `reports/readiness-report.json`. *(Позволяет собрать честное автономное приложение для чтения и сверки с оригиналом.)*
- **`full` (полный производственный пакет):** всё из `minimal` **плюс** `search.db` (FTS5), `structures/tables.json` (+ `assets/tables/*`), `structures/formulas.json` (+ `assets/formulas/*`), `assets/catalog.json` + `assets/cover.*` + `assets/images/*`, `semantic_title`/`semantic_description`, `provenance/source-mapping.json`, `navigation/id-aliases.json` (при `revision > 1`).
- **`extended` (расширенный производственный пакет):** всё из `full` **плюс** `provenance/sources/<copy_id>.pdf` (A7), `provenance/corrections-summary.jsonl`, `content/book.md`, `reports/quality-report.json`, наполненный граф `relations.json`, `content/concepts.json` / `navigation/indexes.json`.

---

## 6. Рекомендуемая согласованная структура `.bpkg` (без противоречия M0.2)

*(Предложение `PROPOSED`, объединяет совместимость с M0.2, дорожной картой BRN и пожеланиями владельца — без создания дублирующих файлов):*

```text
book-package.bpkg  (единый ZIP; source.pdf, search.db, assets/* — методом STORE)
├── package-meta.json                  # [MIN] package_kind="production", completeness_tier, production_readiness, capabilities[]
├── manifest.json                      # [MIN, M0.2] техпаспорт и версии
├── classification.json                # [MIN, M0.2] обратная совместимость + ui_profile
├── toc.json                           # [MIN, M0.2] иерархия оглавления
├── nodes.json                         # [MIN, M0.2] реестр узлов и якоря (без дубля полного текста)
├── relations.json                     # [MIN: [] / EXT: граф] направленные связи и перекрёстные ссылки
├── search.db                          # [FULL, STORE] SQLite FTS5 (корень — совместимо с M0.2 bpkgBuilder.ts)
├── source.pdf                         # [MIN, STORE] обязательный неизменённый оригинал (A1)
├── package-integrity.json             # [MIN, M0.2] SHA-256 всех файлов кроме самого себя
│
├── content/
│   ├── book-source.json               # [MIN] полный текст, порядок чтения, parent_node_id, role_tag, статусы A2–A3
│   ├── concepts.json                  # [EXT] понятия, термины, определения (если выделены)
│   └── book.md                        # [EXT] производная Markdown-проекция
├── structures/
│   ├── tables.json                    # [FULL] ячейки, объединения, единицы измерения, примечания, ссылки на кропы
│   └── formulas.json                  # [FULL] полный raw_text, latex/mathml, номер, статус, ссылка на кроп
├── navigation/
│   ├── page-map.json                  # [MIN] rotation_deg, coverage, printed_page_label, node_ids[]
│   ├── id-aliases.json                # [FULL, rev>1] пересопоставление старых node_id → новых
│   └── indexes.json                   # [EXT] предметный / алфавитный указатели
├── assets/
│   ├── catalog.json                   # [FULL] реестр ресурсов + SHA-256 + semantic_title/description
│   ├── cover.<png|webp>               # [FULL, если есть] обложка
│   ├── images/                        # [FULL] иллюстрации и схемы (совместимо с legacy page_NNN_img_M.png)
│   ├── tables/                        # [FULL] PNG-кропы таблиц
│   └── formulas/                      # [FULL] PNG/SVG-кропы формул
├── passport/
│   └── metadata.json                  # [MIN] библиография (year/publisher/isbn/edition), тип, область, ББК/УДК, дисклеймер
├── provenance/
│   ├── sources.json                   # [MIN] основной + реестр доп. копий (SHA-256, роль)
│   ├── source-mapping.json            # [FULL] SOURCE + FLOW + STATE history на уровне объектов
│   ├── corrections-summary.jsonl      # [EXT] существенные правки человека
│   └── sources/                       # [EXT] физические доп. копии PDF (A7)
└── reports/
    ├── readiness-report.json          # [MIN] 7 групп метрик (A6) + consumer_warnings[]
    └── quality-report.json            # [EXT] постраничная диагностика
```

> **Почему `thumbnails/` и `search-index/`-дубли не включены внутрь `.bpkg`:**  
> `thumbnails/` детерминированно строятся ABB из `assets/` (экономия веса пакета); переносимый полнотекстовый индекс уже существует в корне как `search.db` (совместимо с M0.2); `profile/book-profile.json` можно не выделять отдельно, пока профиль целиком помещается в `passport/metadata.json` + `classification.json` (см. раздел 8).

---

## 7. Сводное сопоставление с `GAP-01..GAP-21` (без дублирования)

- **Контракт сырья (BRN → `.bpkg`):** `GAP-01` (полный текст/иерархия), `GAP-02` (таблицы + ячейки + единицы/примечания + кропы), `GAP-03` (формулы + кропы + полный `raw_text`/LaTeX), `GAP-04` (схемы и экспорт `package-meta`, `passport`, `provenance/*`, `readiness-report`), `GAP-05` (`rotation_deg`, `coverage`, `page-map`), `GAP-06` (статусы A2–A3), `GAP-07` (обложка, схемы, `catalog.json`), `GAP-08` (`relations.json` / `ISS-09`), `GAP-09` (стабильные ID / `id-aliases.json`), `GAP-10` (`search.db` в `minimal`), `GAP-11` (лимиты потокового ZIP), `GAP-12` (`ISS-01..ISS-12` M0.2), `GAP-13` (разделение типа/области), `GAP-14` (ББК/УДК и др.), `GAP-15` (`year`/`publisher`/`isbn`/`edition`), `GAP-17` (`semantic_title`/`semantic_description`), `GAP-21` (`SOURCE + FLOW + STATE history`).
- **Внутренняя архитектура ABB (не требует изменений BRN):** `GAP-16` (`BNE` + `back-stack`), `GAP-18` (`NOT_FOUND`/`UNRESOLVED`/`PHYSICAL_RESOLUTION_FAILURE`), `GAP-19` (`ObjectContextPackage` и шаблон цитирования), `GAP-20` (эпистемический статус документов ABB).
- **Новые GAP не потребовались:** все недостающие элементы (включая единицы измерения/примечания таблиц как часть `GAP-02` и `concepts.json` как перспективное расширение `GAP-08`) укладываются в уже зарегистрированные `GAP-01..GAP-21`.

---

## 8. Открытые решения для владельца проекта

1. **Контрактные решения (приоритет сейчас — до реализации BRN и ABB):**
   - **`OD-07`:** утвердить перечень `GAP-01..GAP-15`, `GAP-17`, `GAP-21` для включения в этапы BRN.
   - **`OD-03`:** `search.db` в уровне `minimal` — (А) требовать от BRN, (Б) отключать поиск, или (В) разрешить ABB детерминированно индексировать готовый `book-source.json`.
   - **`OD-06`:** разрешать ли сборку из `production_readiness: "working"` по явному флагу `--allow-working`.
   - **Выбор размещения файлов (новое уточнение, не принято):** хранить библиографию + тип + область + ББК/УДК внутри единого `passport/metadata.json` *(рекомендация, меньше дублирования)* либо выделить отдельный `profile/book-profile.json`; аналогично — оставлять `search.db` в корне (совместимость с M0.2) или переносить в `navigation/search-index/`.
   - **Концепция `BNE`:** подтвердить выделение `Book Navigation Engine` (с `back-stack` и `UNRESOLVED`) как общей прослойки ABB.
2. **Отложенные решения по реализации (после стабилизации контракта `.bpkg`):**
   - **`OD-01`** (стек Android), **`OD-02`** (язык CLI ABB), **`OD-04`** (модель ключей ИИ), **`OD-05`** (префикс `applicationId` и release-keystore).
