# BRN — STAGE 2: Независимая архитектурная экспертиза
## BRN Stage 2 Independent Architecture Audit

> **Статус:** Независимая техническая и архитектурная экспертиза (READ-ONLY)  
> **Объект проверки:** 6 проектных документов Stage 1 (`BRN_BOOK_RESEARCH_WORKFLOW_PROPOSAL.md`, `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md`, `BRN_RESEARCH_TASKS_SPEC.md`, `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md`, `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md`, `BRN_IMPLEMENTATION_ROADMAP.md`) в сопоставлении с **фактическим кодом** BRN, замороженными схемами M0.2, `BPKG_V1_0_0_PROPOSAL/` и `ABB_SANDBOX/`.  
> **Ограничения соблюдены:** рабочий код, схемы BPKG, экспортёр, архитектура ABB и исходные 6 документов Stage 1 **не изменялись**.  
> **Главный вывод экспертизы:** **КОНЦЕПЦИЯ ПРИГОДНА, НО РЕАЛИЗАЦИЯ ПО ТЕКУЩИМ ДОКУМЕНТАМ STAGE 1 НЕДОПУСТИМА.** Обнаружены критические ошибки: прямые нарушения инварианта `A2 / D-05` (агент присваивает статус `confirmed`), невалидные JSON-примеры BPKG (14 и 31 ошибка в `Ajv2020 strict: true`), дублирование уже существующих модулей (`classification.json`, `reconstructionReport.ts`), смешение ролей `ISBN` с классификаторами и подмена честных счётчиков `A6` вводящими в заблуждение процентами готовности.

---

## 1. Сверка проектных предложений с фактической реализацией BRN

Наличие описания в документации Stage 1 **не** считается реализацией. Ниже приведена доказательная матрица по фактическому коду репозитория.

### 1.1. Матрица готовности механизмов

| Механизм из документов Stage 1 | Фактический статус | Где реально находится в коде / схемах | Что есть на самом деле и чего нет |
| :--- | :---: | :--- | :--- |
| Приём PDF, SHA-256, метаданные PDF | **Реализовано** | `server.ts` (`/api/intake/upload`), `src/lib/pdfInspector.ts` | Работает; сохраняет оригинал PDF и `source_sha256` |
| Извлечение текста, блоков, изображений, `bbox` | **Реализовано** | `src/lib/extraction/pdfExtractionEngine.ts`, `structureClassifier.ts`, `coordinateNormalizer.ts` | Работает для цифровых PDF; **OCR-движок не встроен** (`ocr_engine_executed: false` в `productionExporter.ts:695`) |
| Классификация покрытия страниц (`digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`) | **Реализовано** | `src/lib/extraction/textCoverageRouter.ts` | Реализован и тестируется (`src/lib/m1_4_p0.test.ts`). Возвращает `'unknown'` для пустых страниц (значение `'blank'` из Stage 1 **отсутствует** в `textCoverageRouter.ts`) |
| Детекция колонтитулов и номеров страниц | **Реализовано частично** | `src/lib/reader/runningHeaderDetector.ts`, `src/lib/reader/readerBuilder.ts:209-226` | `runningHeaderDetector.ts` распознаёт `3`, `— 3 —`, `Стр. 3`, но `detectPrintedPageLabels` в `readerBuilder.ts:215` ищет **только** префиксы `стр./page/p.` — чистые цифры и римские числа теряются |
| Определение происхождения обложки (`ORIGINAL_COVER` / `NO_COVER`) | **Реализовано** | `src/lib/bpkg/productionExporter.ts:152-206` (`detectOriginalCover`) | Консервативный поиск только на `page_index === 0` (`width>=200`, `height>=200`, `area>=0.12`, без подписи «Рис. N»). **Не** проверяет «низкую плотность текста» или «шмуцтитул» (расхождение с `BRN_RESEARCH_TASKS_SPEC.md` §2) |
| Постраничный отчёт качества и прогресс | **Реализовано (дублируется Stage 1!)** | `src/lib/reconstruction/reconstructionReport.ts` (`GET /api/reconstruction/:bookId/report`), `src/lib/jobs/jobProgressStore.ts` | **Уже существует** 7-статусная постраничная модель (`observed`, `extracted`, `structured`, `anchors_passed`, `ambiguous`, `not_processed`, `rejected`). Документы Stage 1 её **не учли** |
| Многометочная классификация и `ui_profile` | **Реализовано (дублируется Stage 1!)** | `schemas/bookpackage/classification.schema.json`, `src/lib/bpkg/bpkgBuilder.ts:31-79` (`buildDeterministicClassification`) | **Уже существует** M0.2-файл `classification.json`, где `ui_profile` — **массив** модулей (`['reader_pdf', 'reader_reflow', 'toc', ...]`), а Stage 1 ввёл `ui_profile` как **одиночную строку** (`"technical_handbook"`) |
| 7 групп метрик готовности (`A6`) без общего `%` | **Реализовано** | `src/lib/bpkg/productionExporter.ts:644-710`, `src/lib/bpkg/productionValidator.ts:518-559` | **Но:** `human_review` жёстко захардкожен в `{ not_reviewed: N, confirmed: 0, rejected: 0, ... }` (`productionExporter.ts:686-693`); привязки к ручным решениям оператора нет |
| Экспорт `passport/metadata.json` | **Реализовано частично** | `src/lib/bpkg/productionExporter.ts:40-49, 600-624`, `server.ts:1297-1308` | **Критично:** `passportOverrides` объявлен в экспортёре, но `server.ts` `/api/bpkg/build/:bookId` **его не передаёт**! В реальном HTTP API `publisher`, `year`, `edition`, `isbn`, `publication_types`, `subject_domains`, `topics`, `bibliographic_classifications` всегда `null` / `[]` |
| Комплектация `production_full` | **Не реализовано** | `src/lib/bpkg/bpkgBuilder.ts:225-229` | Явно бросает `throw new Error('Комплектация production_full + full реализуется на Этапе 2...')`. Пример `package_variant: "production_full"` в Stage 1 сегодня **невыполним** |
| `StatusEnvelope` (`processing_state`, `auto_check`, `human_verification`) | **Реализовано** | `src/lib/bpkg/productionTypes.ts:47-202` | Жёстко запрещает `checked` и требует `reviewer` + `reviewed_at` для `confirmed` / `confirmed_lost`. **Но** нет проверки, что `reviewer` — человек, а не бот (`agent_auto_resolver_v1` пройдёт строковую проверку!) |
| Валидатор схем Ajv 2020 | **Реализовано частично** | `src/lib/bpkg/schemaAjvValidator.ts:84-99` | Работает в режиме `strict: false, allowUnionTypes: true` и проверяет **только 6 замороженных M0.2 схем**. Схемы `BPKG_V1_0_0_PROPOSAL/schemas/` рантаймом BRN **не** проверяются |
| Локальное хранилище проекта книги | **Реализовано (только для личных данных читателя)** | `src/lib/project/bookProjectStore.ts`, `src/types/dualRepresentation.ts:240-248` | Хранит `reader_preferences`, `toc_overrides`, `user_data` (`bookmarks`, `notes`, `last_page_index`). **Не** содержит `research_tasks`, `evidence`, `passport_overrides` |
| FTS5-индекс (`search.db`) | **Реализовано частично (опционально)** | `src/lib/bpkg/searchIndexBuilder.ts`, `bpkgBuilder.ts:212` | По умолчанию включён в UI, но опционален по `OD-03`. Имеет **3 открытых бага** с украинским апострофом и кириллическим `LIKE` (см. `CORRECTION_ROUND_1/SEARCH_DB_RETEST_REPORT.md`) |
| Подсистема `Classification Resolver` (парсинг ББК/УДК/авторского знака, справочники РГБ/ВИНИТИ) | **Только предложение** | Отсутствует во всём `src/`, `server.ts`, `backend/` | `grep` по `BBK|UDK|ББК|УДК|Хавкин|ClassificationResolver` даёт **0** реализаций в рабочем коде (только типы в `productionTypes.ts:344-348`) |
| Внешний поиск в каталогах (РГБ/РНБ/ВИНИТИ/Open Library) | **Только предложение** | Отсутствует | Нет ни HTTP-клиентов, ни кешей справочников, ни политик оффлайн-деградации |
| `ResearchTask` (очередь, конечный автомат, `EvidenceAnchor`, UI) | **Только предложение** | Отсутствует | `grep` по `ResearchTask|research_task` даёт **0** совпадений в `src/` и `server.ts` |
| `Pre-Flight Gate` (блокировка экспорта при открытых P0/P1) | **Только предложение** | Отсутствует | `POST /api/bpkg/build/:bookId` проверяет только наличие извлечения и `source.pdf`, не требует закрытия задач |
| Рабочее место оператора (4-уровневый виджет, радар, очередь задач) | **Только предложение** | `src/components/BookWorkspaceView.tsx`, `DualReaderView.tsx`, `DiagnosticsView.tsx` | Существует только `DualReaderView` (Original PDF ↔ Reflow + TOC + Search) и технический `DiagnosticsView` (система, схемы M0.2, доки, бэклог) |
| Импортёр ABB / Android Runtime (Kotlin/Compose/Room) | **Отсутствует в репозитории** | `android-runtime/README.md` (заглушка), `ABB_SANDBOX/` (только docs + draft schemas + scripts) | Реального кода ABB (`.kt`, `.java`, `.sql`) в этом окружении **нет** — проверить round-trip `x_*` в ABB невозможно |
| Книга «Машиностроительное черчение» (1987) как тестовый файл | **Отсутствует в контейнере** | В `examples/fixtures/` только `intro_mechanics_test_book.pdf` (24 стр.) | Все числовые значения по книге 1987 г. в Stage 1 (`248 стр.`, `1420 блоков`, `drawing_density_score: 0.68`, `operator_andrii`, даты `2026-12-29T11:45:00Z`) **не подтверждены реальными данными** |

### 1.2. Что дублирует существующие компоненты (архитектурный риск)

1. **`classification.json` (M0.2) vs `multidimensional_passport.ui_profile` (Stage 1):** два разных контракта с **одним и тем же именем поля** `ui_profile`, но разными типами (`string[]` vs `string`) и разными словарями.
2. **`reconstructionReport.ts` vs Quality Radar (Stage 1):** уже работающий постраничный отчёт с `confidence_states` полностью проигнорирован Stage 1.
3. **`bookProjectStore.ts` vs предлагаемое хранение `research_tasks`:** смешивает личные данные читателя (`bookmarks`, `notes`, `last_scroll_top`) с доказательной базой реконструкции книги (`research_tasks`, решения оператора).
4. **`productionExporter.ts` (`format_version`) vs `BPKG_V1_0_0_PROPOSAL` (`schema_version`):** Stage 1 строит примеры так, будто миграция `format_version → schema_version` и `kind: "page" → "page_anchor"` уже внедрена в BRN. В реальности код **всё ещё** пишет `format_version` и `kind: "page"`.

### 1.3. Что требует изменения архитектуры BRN, а что — контракта BPKG

- **Изменение архитектуры BRN (без смены контракта BPKG v1.0.0):**
  - Ввести отдельный файл состояния исследования (например, `research.json` рядом с `project.json`, не внутри него).
  - Пробросить `passportOverrides` из хранилища исследования в `server.ts:/api/bpkg/build/:bookId`.
  - Подключить реальный подсчёт `human_review` в `productionExporter.ts:686-693` вместо констант `0`.
  - Расширить `detectPrintedPageLabels` в `readerBuilder.ts` и синхронизировать его с `runningHeaderDetector.ts`.
  - Исправить 3 бага `searchIndexBuilder.ts` (апостроф, кириллический `LIKE`, кросс-апостроф).
- **Изменение контракта BPKG (`MINOR 1.1.0` или пересмотр `PROPOSED 1.0.0`):**
  - Полноценная передача типизированных расшифрованных записей классификатора (`decoded_parts`, `authority_source`, `edition_version`), 6D-паспорта (без дублирования `ui_profile`), структурированных `confidence` + `verification` + `provenance` для **полей паспорта** (в `v1.0.0` `StatusEnvelope` есть **только** на блоках `book-source.json`, но **не** на полях `passport/metadata.json`!).

---

## 2. Экспертиза четырёх каналов исследования и инварианта `ФАКТ → ПОИСК → УМОЗАКЛЮЧЕНИЕ → РЕКОМЕНДАЦИЯ`

### 2.1. Критические дефекты, найденные в Stage 1

1. **Прямое нарушение `A2 / D-05` — агент ставит `confirmed`!**  
   В `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §3.1 приведён пример:
   ```json
   "verification": {
     "status": "confirmed",
     "reviewer": "agent_auto_resolver_v1",
     "reviewed_at": "2026-12-29T11:45:00Z",
     "confidence": 0.95
   }
   ```
   Это **грубейшее нарушение** решения владельца `D-05 / A2`, закреплённого в `src/lib/bpkg/productionTypes.ts:8-9, 85`: автоматические проверки и агенты **никогда** не имеют права устанавливать `status: "confirmed"`. Более того, строгая проверка `nonEmptyTrimmedString` в `common.defs.schema.json` сама по себе **не защищает** от строки `"agent_auto_resolver_v1"` — нужен явный атрибут `reviewer_kind: "human" | "agent" | "rule"` (или запрет префикса / отдельная структура `agent_proposal` vs `human_verification`).

2. **Отсутствие модели истории изменений (Append-Only Event Log) и сохранения оспоренных значений:**  
   Документы Stage 1 описывают *текущий снимок* (`ClassificationRecord`, `TaskResolution.applied_patch`), но **не** описывают:
   - как сохраняется первоначальный `raw_index`, если оператор решил, что типография ошиблась или OCR прочитал цифру неверно;
   - как фиксируется цепочка правок (`v1: OCR "30.11я2" → v2: оператор "30.11я2 (опечатка в PDF стр. 2)" → v3: повторный прогон`);
   - кто именно и на каком основании (`basis_source_id`, `citation`) отменил предыдущее решение.  
   Поле `applied_patch: Record<string, unknown>` в `BRN_RESEARCH_TASKS_SPEC.md` **не** хранит предыдущее значение (`old_value`).

3. **Размытое определение `confidence`:**  
   В Stage 1 используются числа `0.98`, `0.99`, `0.95`, `0.92`, `<= 0.3`, но **не определена методика расчёта**. Это создаёт иллюзию статистической точности там, где на деле стоит произвольная эвристика.

4. **Противоречия между 4 каналами не формализованы:**  
   В `BRN_BOOK_RESEARCH_WORKFLOW_PROPOSAL.md` §5.3 упомянут `has_conflict: true` (`Evidence Conflict Matrix`), но **ни в одной** JSON-структуре `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` или `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` поля `has_conflict` нет (там появилось другое имя — `conflict_detected`). Правила арбитража между 4 каналами (например, *титульный лист PDF vs концевые данные PDF vs внешний каталог РГБ vs человек*) не заданы.

5. **Подмена уровней `ФАКТ → ПОИСК → УМОЗАКЛЮЧЕНИЕ → РЕКОМЕНДАЦИЯ`:**
   - В `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §3.1 **один объект** `ClassificationRecord` смешивает все 3 уровня (`raw_index` = FACT, `decoded_parts` + `authority_source` = LOOKUP, `inference` = INFERENCE) с **одним** полем `verification` — непонятно, что именно подтверждено человеком: правильность OCR строки `"30.11я2"`, точность таблицы РГБ 2021 г. или вывод `"handbook_reference"`!
   - В `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md` §2.2 показан несуществующий статус `CONFIRMED_BY_CATALOG`, смешивающий `Lookup` (результат поиска в каталоге) с `confirmed` (утверждение человеком).
   - В `BRN_BOOK_RESEARCH_WORKFLOW_PROPOSAL.md` §4 Фаза 3 и `BRN_RESEARCH_TASKS_SPEC.md` §5 утверждение `"Средние таблицы ББК, ред. 2021 г."` представлено как реальный результат `exact_match`, хотя в коде нет ни одного справочника ББК — это пример неразмеченной подстановки.

### 2.2. Требуемое исправление принципа 4 уровней

Каждый уровень должен быть **отдельным типизированным объектом** со своим ID, ссылкой на родителя (`derived_from_ids[]`), собственным `source_kind` и собственным статусом:
- **`Fact`** (`raw_claim_id`, `source_id`, `page_index`, `bbox`, `raw_text`, `extraction_method`, `ocr_confidence?`) — никогда не перезаписывается.
- **`Lookup`** (`lookup_id`, `fact_id`, `catalog_id`, `catalog_edition`, `query`, `match_kind: exact | partial | not_found | unavailable`, `raw_response_excerpt`, `retrieved_at`, `expires_or_snapshot_ref`) — может быть устаревшим или отсутствовать оффлайн.
- **`Inference`** (`inference_id`, `input_fact_ids[]`, `input_lookup_ids[]`, `method: rule_based | heuristic | llm | human`, `conclusion`, `confidence_basis`, `conflict_refs[]`) — не может иметь статус `confirmed` без отдельной человеческой записи.
- **`Recommendation`** (`rec_id`, `inference_ids[]`, `target: abb`, `proposed_capabilities[]`, `rationale`, `approval_state: proposed | accepted | rejected | deferred`) — всегда остаётся *предложением* для ABB, а не командой.

---

## 3. Экспертиза многомерной классификации (6 измерений) и библиографических шифров

### 3.1. Независимы ли предложенные 6 измерений?

**Нет — обнаружены прямые логические пересечения:**

| Измерение | Заявленная роль | Проблема пересечения / дефект |
| :--- | :--- | :--- |
| 1. Предметная область (`subject_domain`) | О чем книга | Единственное число `primary` в `§3.2` конфликтует с междисциплинарными книгами (напр., *биофизика*, *история техники*) |
| 2. Жанр / тип издания (`genre_publication_type`) | Форма издания | **Смешивает два разных стандарта:** *жанр* (роман, эссе, биография) и *вид издания по целевому назначению/форме* по ГОСТ 7.60 (`справочник`, `учебник`, `монография`, `задачник`). Также в `§3.2` опять одиночный `primary` — невозможно честно выразить *учебно-справочное пособие* без потери второго типа! |
| 3. Назначение и аудитория (`target_audience`) | Для кого книга | Частично дублирует измерение 2 (`textbook_higher_ed` уже содержит «для вузов», `engineers_and_designers` пересекается с `handbook_reference`). Нужно разделить *уровень подготовки* (`introductory`, `academic`, `professional`, `general`) и *цель чтения* (`systematic_study`, `quick_lookup`, `research`, `leisure`) |
| 4. Структурная организация (`structural_paradigm`) | Как устроена навигация | Поле `type: "hierarchical_chapters_with_tables"` **склеивает** структуру навигации (главы) с типологией контента (таблицы) — прямое пересечение с измерением 5! |
| 5. Типология контента (`content_peculiarities`) | Какие объекты внутри | В `§3.2` приведены нормализованные «scores» `0.68`, `0.74`, `0.32` **без формулы расчёта и без абсолютных счётчиков** (`сколько именно чертежей / таблиц / формул и на скольких страницах?`). Нельзя понять: `0.74` — это 74% страниц с таблицами или 74 таблицы? |
| 6. Профиль ABB (`ui_profile` + `capabilities`) | Как собрать APK | **Это НЕ независимое измерение книги, а производная рекомендация (Уровень 4)!** Включение его внутрь «паспорта книги» нарушает сам принцип 4 уровней и жёстко привязывает книгу к конкретной версии ABB. Кроме того, конфликтует с M0.2 `classification.json`, где `ui_profile` — **массив** модулей |

### 3.2. Многозначность, сборники и смешанные издания

- **Текущая модель Stage 1 не поддерживает полноценные смешанные издания:** поля `primary` (строка) в `subject_domain` и `genre_publication_type` вынуждают выбирать «главное», что искажает книги вроде *«Учебное справочное пособие по прикладной математике для инженеров»* или сборники статей разных авторов по разным темам.
- **Решение:** использовать **взвешенные массивы меток** с явным полем `role: "primary" | "secondary" | "minor"` (и возможностью нескольких `primary` для паритетных междисциплинарных изданий / сборников!).
- **Запрет жёсткой привязки к одному профилю ABB:** вместо строки `ui_profile: "technical_handbook"` BRN должен передавать **объективные признаки контента** (`content_traits`: плотности + точные счётчики + флаги) и **независимый список рекомендуемых возможностей** (`recommended_capabilities[]` как подсказки). ABB сам выбирает шаблон сборки (или комбинирует модули из Core + Capabilities Registry), не доверяя слепо одному ярлыку.

### 3.3. Разделение идентификации и классификации: ББК, УДК, авторский знак Хавкиной, ISBN

| Элемент | Истинная функция | Является ли тематическим классификатором? | Ошибка/пробел в Stage 1 |
| :--- | :--- | :---: | :--- |
| **ББК** | Иерархическая библиотечно-библиографическая классификация (тема + общие/специальные определители, в т.ч. формы `я2`) | **Да** (зависит от редакции таблиц: полные / средние / рабочие, РГБ и советские издания отличаются!) | Не учтена **разница редакций ББК** (для книги 1987 г. использовались советские таблицы ББК, а не редакция РГБ 2021 г. — значения индексов могут расходиться!) |
| **УДК** | Универсальная десятичная классификация (тема + общие/аналитические определители, в т.ч. `(035)`) | **Да** (тоже зависит от версии/расширений таблиц УДК!) | Не учтены составные знаки УДК: `:`, `/`, `+`, `""`, `=`, `(0...)` и риск неверного разбиения OCR |
| **Авторский знак Хавкиной** (`П58`) | Алфавитно-цифровой шифр **полочной расстановки** по первым буквам фамилии автора/заглавия | **Нет** | Stage 1 правильно требует не смешивать его с ББК/УДК, но в `ClassificationRecord` для него нет отдельной сущности, и в `bibliography` нет поля `shelf_mark` / `author_mark` |
| **ISBN / ISSN** | **Глобальный идентификатор издания / серии** (префикс GS1 + регистрационная группа страны/языка + код издательства + номер издания + контрольная цифра) | **НЕТ!** (Издательства часто выпускают разные жанры под одним ISBN-префиксом!) | В `BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §2.1 **ISBN помещён внутрь раздела «Анатомия библиотечных шифров»** рядом с ББК и УДК, без явного запрета использовать его для тематической или жанровой классификации. Также не упомянуто, что у советских книг до 1987 г. ISBN часто **отсутствовал** (вместо него были БЗ, номер издания, темплан, ИБ, код «И»). |

**Вывод:** жёстко разделить в модели данных:
1. **`identifiers[]`** (ISBN-10, ISBN-13, ISSN, DOI, OCLC, LCCN, БЗ/ИБ, номер госрегистрации) — **идентификация** экземпляра/издания.
2. **`shelf_marks[]`** (авторский знак Хавкиной, библиотечные шифры хранения, Cutter number) — **полочная расстановка**.
3. **`classifications[]`** (ББК, УДК, DDC, LCC, ГРНТИ, OECD) — **тематическая и типологическая классификация**.

---

## 4. Экспертиза `ResearchTask` (8 классов, зависимости, жизненный цикл)

### 4.1. Проверка всех 8 классов заданий из `BRN_RESEARCH_TASKS_SPEC.md`

| Класс | Триггер | Объект | Недостающие данные / пробел в Stage 1 | Риск / ошибка |
| :--- | :--- | :--- | :--- | :--- |
| `CLASSIFICATION_VERIFY` | Неизвестный ББК/УДК или конфликт с аннотацией | `classification_records[]` | Нет ссылки на конкретный `fact_id` / `field_path` паспорта; не указана политика таймаута внешнего каталога | Может зависнуть при оффлайн-режиме; нет статуса `BLOCKED_NO_NETWORK` |
| `COVER_PROVENANCE_CHECK` | «Низкая плотность текста на стр. 1 или шмуцтитул» | `passport.cover` | **Не соответствует реальному коду `detectOriginalCover`** (`productionExporter.ts:152-206`), который ищет картинку ≥200×200 и ≥12% площади на стр. 0! | Пропускает ситуацию «большая иллюстрация на обложке, но это не обложка, а фронтиспис» и создаёт ложные задачи на текстовых титулах |
| `PRELIMINARY_PAGES_AUDIT` | На первых 1–4 стр. нет `printed_page_label` | `pages[0..k]` | **Жёсткая эвристика «первые 1–4 стр.» противоречит собственному BRN Pagination Principle** (где нельзя зашивать фиксированное число ненумерованных страниц!). При текущем баге `DEF-BRN-PAG-01` сработает **на каждой книге** с чистыми цифрами `1, 2, 3`! | Лавина ложных задач (`task spam`) при каждом экспорте |
| `DRAWING_FIGURE_CLASSIFY` | Изображение `> 800px` без подписи | `blocks[kind=figure]` | Порог `> 800px` произволен (не учитывает DPI/долю страницы); нет целевого поля в BPKG v1.0.0 (`figure_summary` не имеет поля `figure_subtype: drawing | scheme | photo`) | Результат задачи **некуда** записать в BPKG v1.0.0 |
| `TABLE_STRUCTURE_AUDIT` | Многостраничная таблица или `unparsed_lines` | `blocks[kind=table]` | В BRN v1.0.0 (`production_lite`) нет `structures/tables.json` и `continued_from_table_id`! Неясно, как оператор редактирует структуру колонок | Задача не может быть честно закрыта с сохранением результата в BPKG v1.0.0 |
| `FORMULA_LATEX_AUDIT` | `is_verified: false` или сложная нотация | `blocks[kind=formula]` | Приоритет `P3`, но в технических книгах формула — ключевой контент; нет разделения `raw_text` vs `latex_hint` vs проверенный LaTeX | Оператор не видит, что именно меняет: распознавание оригинала или LaTeX-аппроксимацию |
| `TOC_AMBIGUITY_RESOLVE` | Расхождение TOC с заголовком или номером | `toc_navigation[]` | Не связана с уже существующим `toc_overrides` в `bookProjectStore.ts`! | Дублирование механизма ручной правки оглавления |
| `CORRUPTED_LAYER_TRIAGE` | `corrupted_text_layer` | `pages[i]` | Приоритет `P0`, но **OCR в BRN не реализован**! Оператор получает задачу `P0`, которую **технически нечем** выполнить в BRN (кроме ручной перепечатки всей страницы!), а `Pre-Flight Gate` **заблокирует экспорт** | **Deadlock экспорта!** |

### 4.2. Проверка циклических зависимостей и приоритетов

Обнаружены **3 потенциальных цикла / блокировки**:
1. **`CORRUPTED_LAYER_TRIAGE` ↔ `CLASSIFICATION_VERIFY`:** если оборот титула (`page_index: 1`) имеет повреждённый текстовый слой, `CLASSIFICATION_VERIFY` не может стартовать до расшифровки страницы, но `CORRUPTED_LAYER_TRIAGE` требует отсутствующего OCR → **бесконечное ожидание** без правила `PARTIAL / DEFERRED_TO_ABB`.
2. **`PRELIMINARY_PAGES_AUDIT` ↔ `TOC_AMBIGUITY_RESOLVE`:** разрешение сдвига страниц в оглавлении зависит от корректности `printed_page_label`, а проверка `printed_page_label` может ссылаться на оглавление. Выход: жёстко задать порядок DAG: `Coverage/Encoding → Pagination → Figures/Tables/Formulas → TOC → Classification → Pre-Flight Gate`.
3. **Несогласованность статусов завершения:** Stage 1 описывает 6 состояний в диаграмме (`PROPOSED`, `IN_PROGRESS`, `RESOLVED_BY_AGENT`, `CONFIRMED_HUMAN`, `REJECTED_HUMAN`, `AUTO_CLOSED`), 3 в `TaskResolution.status` (`confirmed | rejected | modified`), и не имеет состояний **`FAILED`**, **`PARTIAL`**, **`BLOCKED`**, **`DEFERRED`**, **`REOPENED`**, **`SUPERSEDED`**. Без них неудачная попытка агента (таймаут сети, ошибка парсинга) не может быть честно отражена!

### 4.3. Рекомендуемый единый жизненный цикл `ResearchTask`

`OPEN` → `IN_PROGRESS` → (`AWAITING_HUMAN` | `FAILED` | `BLOCKED` | `PARTIAL`) → (`CONFIRMED` | `MODIFIED` | `REJECTED` | `DEFERRED` | `AUTO_CLOSED`) → (при изменении входного PDF или правила: `REOPENED` / `SUPERSEDED`).  
Приоритизация:
- **P0 (`EXPORT_BLOCKER`):** только то, что **действительно нарушает целостность** (`source.pdf` повреждён, SHA-256 не сошёлся, `page-map` рассинхронизирован). *Не* блокировать экспорт рабочей книги `ocr_required` (для этого существует `production_readiness: "ocr_required"`!).
- **P1 (`QUALITY_HIGH`):** конфликт библиографии, `TOC` ambiguity, спорный `ORIGINAL_COVER`, нераспознанный ББК/УДК (не блокирует экспорт `working`/`ocr_required`, блокирует только статус `ready`).
- **P2 (`ENRICHMENT`):** уточнение подтипа иллюстраций, проверка `blind folios` (информационная, не ошибка!).
- **P3 (`OPTIONAL`):** LaTeX-проверка отдельных формул, предметный указатель.

---

## 5. Экспертиза панели качества (`BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md`)

### 5.1. Разделение 6 независимых понятий качества

Stage 1 **смешивает** разные уровни в 7 процентных полосах (`§3`):
- `[3. Structure Nodes] ████████████ 100% (1420 блоков, 120 табл, 84 черт, 0 битых связей)` — **количество обнаруженных блоков НЕ равно 100% полноты или правильности извлечения!** Возможно, на самом деле в книге 200 таблиц, а найдено только 120!
- `[7. OCR Status] ████████████ 100% (движок отработал, 0 непроверенных сканов)` — *выполнение процесса* не означает *правильность текста* (CER/WER неизвестен!).
- `[5. Encoding & Fonts] 95%` — **непонятно, что такое 95%** (95% страниц? 95% блоков? при `0 битых кодировок` почему не 100%?).
- `[6. Human Verification] 60% (14 подтверждено, 0 отклонено, 8 в очереди)` — `14 / 22` задач ≠ 60% всех блоков книги (`14 / 1420 = 0.99%`!). **Это классическая манипуляция знаменателем.**

Правильное разделение для панели качества BRN — **6 отдельных осей**, ни одна из которых не сводится к «100% готово» без знаменателя и методики:

| Ось | Что измеряет | Тип метрики | Объективно ли вычисляется автоматически? |
| :--- | :--- | :--- | :---: |
| 1. **Обнаружение (Detection)** | Сколько страниц/зон/объектов зафиксировано (`page_count`, `images`, `text_blocks`) | Счётчик | Да (только счётчик, **не** полнота — истинное число объектов в PDF неизвестно!) |
| 2. **Извлечение (Extraction)** | Есть ли текстовый слой, кроп, `raw_text`, SHA-256 (`digital_text_pages`, `ocr_candidate_pages`) | Счётчик + знаменатель | Да (`X из N страниц`) |
| 3. **Корректность извлечения (Correctness)** | Нет ли битой кодировки, потерь символов, неверного OCR | Гибрид | **Частично** (эвристика предупреждений — да; реальная точность символов — **только** человек или эталонная разметка!) |
| 4. **Структурная интерпретация (Structure)** | `toc_entries`, `toc_ambiguous`, `unparsed_lines`, `anchor_geometry passed/failed` | Гибрид | Частично (геометрия — да; правильность типа `table`/`heading`/`formula` — **только** эксперт!) |
| 5. **Проверка человеком (Human Review)** | Сколько **всего** блоков/страниц/полей проверено человеком (`confirmed`, `reconstructed`, `uncertain`, `confirmed_lost`, `rejected`, `not_reviewed`) | Точный счётчик | Да (только по **реальным** записям `reviewer_kind = "human"`, с честным знаменателем `total_nodes`!) |
| 6. **Готовность к экспорту (Export Readiness)** | Выполнение жёстких инвариантов контракта BPKG (`SHA-256`, `never_truncate`, `page-map`, `sources`, схемы) | Бинарный gate (`PASS`/`FAIL`) + `production_readiness` | Да |

### 5.2. Риски визуализации «Радар качества»

1. **Маскировка критических дефектов отдельных страниц:** усреднённое значение `80%` или `95%` по 248-страничной книге скрывает, что **все 8 формул и чертежей на стр. 84–90 полностью потеряны или нечитаемы**. Панель обязана показывать **мини-карту (strip / heatmap) по страницам** + точный список проблемных `page_index` (как уже реализовано в `reconstructionReport.ts` и `readinessReport.diagnostics`).
2. **Опасная горячая клавиша `Esc → Отклонить` (`BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md` §4):** в любом интерфейсе `Esc` означает «отменить/закрыть». Привязка необратимой (или меняющей статус) операции `REJECTED` к `Esc` неизбежно приведёт к случайным порчам разметки!
3. **Нарушение `A6` в самом визуальном языке:** замена одного общего `%` на семь произвольных `%`-полос без честного знаменателя создаёт **ложную точность**. Для BRN нужно показывать **`X / Y` с явной единицей измерения** (`210 / 248 стр.`, `14 / 1420 блоков проверено человеком`, `0 ошибок геометрии якорей`), а прогресс-бар разрешать только там, где знаменатель **достоверен и конечен** (например, страницы файла PDF).
4. **Неопределённое время «3 секунды»** и выдуманные данные на макете (`OCR выполнен Tesseract (ru+en)`) создают завышенные ожидания относительно фактического BRN.

---

## 6. Сценарии архитектурного испытания на 5 типах изданий *(МОДЕЛИРОВАНИЕ)*

> **Оговорка о честности данных:** исходные PDF для этих пяти типов книг в данном контейнере **отсутствуют** (кроме учебного 24-страничного `intro_mechanics_test_book.pdf`). Все сценарии ниже — **архитектурное моделирование**, а не результаты реального прогона.

| Тип издания | Что BRN извлечёт автоматически (текущий код) | Что потребует доп. исследования | Какие `ResearchTask` должны создаваться | Формирование паспорта (модель) | Что передаётся ABB и какие возможности могут понадобиться |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Художественная книга** (роман) | Текст глав, заголовки, `page_index`, `cover` (если есть на стр. 0), базовый `classification.json` | Жанр (роман/повесть/сборник), серия, переводчик, год оригинальной публикации, возрастная маркировка (только если есть в издании) | `COVER_PROVENANCE_CHECK`, `TOC_AMBIGUITY_RESOLVE` (часто нет явного оглавления), редко `CLASSIFICATION_VERIFY` (ББК `84`) | `domain: [literature]`, `publication_type: [fiction]`, `audience: [general]`, `structure: [linear_chapters]`, низкая плотность таблиц/формул | Базовое ядро ABB (`reader_reflow`, `reader_pdf`, `toc`, `search`, `bookmarks`). Доп. модули обычно не требуются (`footnotes` если есть примечания) |
| **2. Учебник** | Главы/параграфы, нумерованные пункты, подписи, формулы/таблицы (эвристика), `detected_languages` | Определитель `(075)`/`я7`, уровень (школа/вуз), наличие задач/ответов и связей «задача ↔ ответ» | `CLASSIFICATION_VERIFY`, `FORMULA_LATEX_AUDIT`, `TABLE_STRUCTURE_AUDIT`, `TOC_AMBIGUITY_RESOLVE`, `CORRUPTED_LAYER_TRIAGE` (для старых сканов) | `domain: [...]`, `publication_type: [textbook]`, `audience: [students_higher_ed]`, `structure: [hierarchical_lessons]`, `content_traits`: формулы + упражнения + определения | Core + `equations_registry`, `tables_registry`, `figures_registry`, `definitions_cards`, опц. `cross_references` |
| **3. Технический справочник** (напр., класс «Машиностроительное черчение», 1987) | Текст/сканы страниц, крупные изображения, табличные строки (`table_row`), `page-map` с `null` для blind folios | ББК/УДК (учёт **советской редакции 1987 г.!**), ГОСТы/ЕСКД, привязка подписей к чертежам, многостраничные таблицы, **отсутствие ISBN** | `CORRUPTED_LAYER_TRIAGE` (при плохом скане), `DRAWING_FIGURE_CLASSIFY`, `TABLE_STRUCTURE_AUDIT`, `CLASSIFICATION_VERIFY`, `PRELIMINARY_PAGES_AUDIT` (инфо) | `domain: [mechanical_engineering, engineering_graphics]`, `publication_type: [handbook]`, `audience: [engineers, technicians]`, `structure: [hierarchical_with_tables_and_index]` | Core + `figures_registry` + `zoomable_drawings` (критично для чертежей!), `tables_registry` (с кропом fallback!), `equations_registry`, `alphabetical_index` |
| **4. Научное издание** (монография / сборник статей) | Текст, формулы (эвристика), ссылки-цифры, заголовки, `languages` (часто `ru` + `en` в библиографии) | Разделение монография vs **сборник** (несколько авторов/тем!), DOI/ISSN, аппарат ссылок и списка литературы, формулы без искажений | `FORMULA_LATEX_AUDIT`, `CLASSIFICATION_VERIFY` (несколько ББК/УДК!), `TABLE_STRUCTURE_AUDIT`, `TOC_AMBIGUITY_RESOLVE` | `domain: [primary1, primary2...]` (мульти-метка!), `publication_type: [monograph | scientific_collection]`, `audience: [researchers]`, `content_traits`: формулы + библиография + сноски | Core + `equations_registry`, `tables_registry`, `figures_registry`, опц. `bibliography_links` и `footnotes_drawer` |
| **5. Смешанный тип** (учебно-справочное техническое издание) | Всё вышеперечисленное + повышенный уровень `ambiguous` в эвристиках `buildDeterministicClassification` (т.к. код сейчас выбирает **один** тег: либо `educational`, либо `reference`!) | Подтверждение **обеих** ролей (`textbook` + `handbook`), приоритет модулей, разнесение уроков и справочных таблиц | `CLASSIFICATION_VERIFY` (разрешить конфликт «учебник vs справочник»), `TABLE_STRUCTURE_AUDIT`, `DRAWING_FIGURE_CLASSIFY`, `FORMULA_LATEX_AUDIT` | `publication_type: [{value: textbook, role: primary}, {value: handbook, role: primary}]`, `audience: [students, engineers]`, `structure: [hybrid_chapters_and_reference_tables]` | Core + **композиция модулей** (`figures_registry` + `tables_registry` + `equations_registry` + `definitions_cards` + `toc`). **Нельзя** сводить к одному шаблону `ui_profile`! |

> **Наблюдение по сценарию 5:** существующий `src/lib/bpkg/bpkgBuilder.ts:47-61` при обнаружении признаков учебника **выбрасывает** категорию `reference` (тернарный оператор `looksEducational ? {tag: 'educational'} : {tag: 'reference'}`), хотя `schemas/bookpackage/classification.schema.json` допускает **массив** категорий! Это реальное ограничение кода BRN, которое нужно учитывать в дорожной карте.
