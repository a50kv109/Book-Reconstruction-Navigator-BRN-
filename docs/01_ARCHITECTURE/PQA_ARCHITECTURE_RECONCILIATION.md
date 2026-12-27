# Согласование архитектуры Production Quality Assessment (PQA) с действующими решениями BRN и контрактом ABB

**Статус документа:** `PROPOSED — FOR OWNER REVIEW`  
**Дата:** 27 декабря 2026 г.  
**Связанная спецификация:** [`PRODUCTION_QUALITY_ASSESSMENT.md`](./PRODUCTION_QUALITY_ASSESSMENT.md)  
**Область действия:** Инвентаризация реального состояния репозитория, устранение противоречий между концепцией PQA, утверждёнными решениями `A1–A9` / `BRN-DEC-01..10`, Stage 1 кодом (`src/lib/bpkg/*`) и спецификациями `ABB_SANDBOX`. Код, JSON Schema, `.bpkg` и `ABB_SANDBOX/abb-upstream/` **не изменялись**.

---

## 1. Инвентаризация фактического состояния репозитория

На момент составления документа непосредственно по файлам на диске подтверждены следующие факты:

1. **Утверждённые решения BRN (`A1–A9` и `BRN-DEC-01..10`):**
   - В [`docs/05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md`](../05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md) (разд. 15.1 и §7.2) зафиксированы утверждённые владельцем решения **`A1–A9`**: обязательность `source.pdf` (`A1`), строгая привязка зелёного `CHECKED` только к проверке человеком по оригиналу (`A2`), строгое значение красного `LOST` только для дефекта самого оригинала (`A3`), разделение `.bpkg` и `.brn-workspace.zip` (`A4`), мягкий лимит 10 книг (`A5`), 7 независимых групп метрик без единого взвешенного процента (`A6`), учёт доп. PDF (`A7`), сменный OCR (`A8`) и резервный статус `backend/` (`A9`).
   - В [`docs/00_PROJECT/DECISIONS_LOG.md`](../00_PROJECT/DECISIONS_LOG.md) до настоящего согласования были отражены `BRN-DEC-01..10` и `BRN-PROP-01..05`, но не были сведены `A1–A9` и предложения `PQA` / `BRN ↔ ABB`.
2. **Контракт M0.2 и валидация:**
   - Замороженные 6 JSON Schema в `schemas/bookpackage/*.schema.json` и [`docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`](../02_BOOKPACKAGE/SCHEMA_ISSUES.md) (`ISS-01..ISS-12`) не изменялись.
   - [`docs/02_BOOKPACKAGE/VALIDATION_RULES.md`](../02_BOOKPACKAGE/VALIDATION_RULES.md) описывает 3 уровня валидации; на уровне 3 допускалось участие опциональной LLM без явной оговорки о карантине и запрете авто-`CHECKED`.
   - [`docs/06_VERIFICATION/QUALITY_GATES.md`](../06_VERIFICATION/QUALITY_GATES.md) фиксирует ворота этапов `M0.2.1`, `M0.3`, `M1–M4` без противоречий с PQA.
3. **Фактический код Stage 1 BRN (`src/lib/bpkg/productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts`):**
   - Реализует `production_lite + minimal`: полный текст без обрезки 320 симв., 64-hex `SHA-256` по точному UTF-8 `raw_text`, запрет значения `checked` внутри `human_verification.status` (`not_reviewed` для всех авто-блоков), контроль `A1` (`source.pdf`), массив `relations.json` (`D-06`), опциональность `search.db` (`OD-03`) и явный запрет ключей `overall_percent` / `overall_score` / `readiness_percent` / `total_score` / `quality_percent` в `readiness-report.json` (`productionValidator.ts:38-44`).
   - **Честные расхождения фактического Stage 1 с целевой версией `ABB Draft rev. 2` / `rev. 3`:** в коде Stage 1 пока используются `production_readiness: "ready" | "working" | "ocr_required" | "incomplete"` (вместо `"production" | "working"`), `normalized_text` (вместо `effective_text`), `StatusEnvelope` без поля `reliability_status` и с lowercase `processing_state`, объект `metrics` (вместо `metrics_groups: { status, counts, notes }`), порядковые идентификаторы `p{page}_b{idx}` и прежний список `capabilities` (`"passport"`, `"search_db"` вместо `"toc"`, `"search_fts5"`). Всё это зафиксировано как ожидающие утверждения задачи синхронизации в `ABB_SANDBOX/BRN_ABB_CONTRACT_RECONCILIATION.md`, код сейчас **не менялся**.
4. **`ABB_SANDBOX` и `abb-upstream` (`Draft rev. 2`, коммит `4c4f97e7...`):**
   - `ABB_SANDBOX/abb-upstream/docs/10_DECISIONS/DECISIONS_LOG.md` полностью наследует правила `A1–A7`.
   - В документах `ABB_SANDBOX/BRN_ABB_JOINT_INTEGRATION_PLAN.md`, `BRN_BPKG_PRODUCTION_CONTRACT.md` и `BRN_BPKG_CONSUMER_SPEC.md` ранее фигурировал неопределённый скалярный порог `T_pass` в правилах перепривязки `rev N → N+1`.

---

## 2. Реестр обнаруженных противоречий и способы их устранения

| Код | Суть противоречия (где обнаружено) | Как устранено в согласованной документации | Статус |
| :-: | :--- | :--- | :---: |
| **R1** | **Переопределение цветовой легенды `A2/A3` в PQA `v0.1.0-draft`:** прежняя редакция §7 допускала **зелёный** цвет для машинной постобработки без человека (`specialist_postprocessed`), объединяла `CHECKED` с `RECOGNIZED` в «обычный текст» и смешивала **красный** (`LOST` по `A3`) с гипотезами ИИ и ошибками экстракции. | Полностью восстановлена утверждённая легенда `A2/A3`: **обычный** = `RECOGNIZED` (не проверен человеком), **зелёный** = `CHECKED` (только человек по оригиналу), **жёлтый** = `UNCERTAIN`, **синий/жёлтый** = `RECONSTRUCTED`, **красный** = `LOST` (только дефект оригинала), **серо-оранжевый** = тех. состояния. Гипотезы ИИ (`[AI?]`) и спец-обработка (`[⊕]`) вынесены в **отдельный слой метаданных (`AI Quarantine`)** без изменения цветов `A2`. | Согласовано с `A2/A3` |
| **R2** | **Конфликт числового индекса PQA с решением `A6` и `productionValidator.ts`:** `A6` запрещает единый взвешенный процент в `readiness-report.json`, а в PQA `v0.1.0-draft` фигурировал `effective_score` / `uncapped_score`. | `reports/readiness-report.json` неприкосновенен и хранит **только 7 групп метрик без единого %** (`A6`). В предлагаемом отдельном отчёте **`reports/pqa-report.json`** оценка опирается на 3 оси, статусы 7 измерений, профильные вердикты (`SUITABLE` … `NOT_SUITABLE`) и `blockers[]`. Вопрос о самом `pqa-report.json` и допустимости в нём вспомогательного профильного индекса с капами вынесен в `NEEDS_OWNER_DECISION`. | Согласовано (`A6` сохранён); `pqa-report` — `NEEDS_OWNER_DECISION` |
| **R3** | **Неопределённый универсальный порог `TPASS` (`T_pass`):** использовался в `BRN_ABB_JOINT_INTEGRATION_PLAN.md` (§3.4), `BRN_BPKG_PRODUCTION_CONTRACT.md` (§2.5) и `BRN_BPKG_CONSUMER_SPEC.md` (§3.7) без формулы, шкалы и диапазонов. | Задача разделена на **(1) детерминированное создание `node_id`** и **(2) межревизионное сопоставление**. Неопределённый `TPASS` удалён из PQA и согласованных проектных документов песочницы; вместо него введены **7 явных сценарных правил** (`unchanged`, `ocr_correction`, `neighbor_changed`, `moved`, `split: 1→N`, `merge: N→1`, `ambiguous`) и строгий запрет авто-переноса ID/закладок при неоднозначности. | Согласовано на уровне предложений (`PROPOSED`) |
| **R4** | **Отсутствие явного механизма разрывов при пропущенных страницах:** в `readiness-report.json` и `book-source.schema.json` не было модели `missing_page_gaps[]` и `continuity_break` для 2–4 пропущенных страниц. | В PQA закреплены: запрет выдумывать текст, сохранение плотного `page_index` и подлинного `printed_page_label`, запрет тихой склейки предложений через пропуск, явное событие **`continuity_break`**. Добавление в схемы `.bpkg` отнесено к `NEEDS_OWNER_DECISION` (`x_brn_*` vs `MINOR 1.1`). | `PROPOSED` / `NEEDS_OWNER_DECISION` |
| **R5** | **Изоляция ИИ-предложений (`AI Quarantine`) vs `book-source.schema.json` v1.0:** действующие схемы v1.0 и Stage 1 не имеют отдельного поля `ai_proposals[]`, а в `VALIDATION_RULES.md` §3 роль LLM была описана без явного карантина. | Закреплены 4 жёстких запрета `AI Quarantine` (не менять `raw_text`, не выдавать гипотезу за факт, не ставить `CHECKED`, не скрывать неопределённость) и 6 отдельных текстовых уровней; уточнён `VALIDATION_RULES.md` §3; расширение схемы отнесено в `NEEDS_OWNER_DECISION`. | `PROPOSED` / `NEEDS_OWNER_DECISION` |
| **R6** | **Отсутствие `A1–A9` и предложений PQA в главном `docs/00_PROJECT/DECISIONS_LOG.md`:** ключевые утверждённые правила `A1–A9` лежали только в `docs/05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT...`, создавая риск разрыва контекста. | В `docs/00_PROJECT/DECISIONS_LOG.md` добавлена прямая сводка утверждённых `A1–A9` (со ссылкой на первоисточник) и отдельный перечень новых предложений `BRN-PROP-06..11` со статусами `PROPOSED` / `NEEDS_OWNER_DECISION`. | Согласовано (документация) |
| **R7** | **Локальный снимок `ABB_SANDBOX/abb-upstream/docs/`:** отсутствует файл `14_BOOK_CLASSIFICATION_AND_PROFILING.md` (доступен только по перекрёстным ссылкам из `13_`, `17_` и `DECISIONS_LOG.md`). | Факт зафиксирован честно; при следующем обновлении upstream-копии необходимо сверить точные словари 5 профилей с документом `14_`. | Внешнее ограничение |

---

## 3. Сводная таблица «Было → Стало»

| Область | Было (до согласования PQA) | Стало (единая позиция в документации) |
| :--- | :--- | :--- |
| **Цель оценки качества** | Смешение локального сопоставления узлов (`TPASS`) с пригодностью всей книги; риск воспринимать неполную книгу как брак. | Чёткое разделение 3 осей: *(1) Полнота исходника*, *(2) Качество реконструкции BRN (7 измерений)*, *(3) Пригодность для профиля 1–5*. Пропуск 2–4 стр. в романе допускает выпуск с предупреждениями. |
| **Легенда цветов (`A2/A3`)** | В PQA `v0.1.0-draft` зелёный цвет допускался для авто-постобработки, красный включал гипотезы ИИ, `RECOGNIZED` смешивался с `CHECKED`. | Строго сохранена утверждённая легенда `A2/A3`: обычный = `RECOGNIZED`, зелёный = только `CHECKED` человеком, жёлтый = `UNCERTAIN`, синий/жёлтый = `RECONSTRUCTED`, красный = только `LOST` в оригинале, серо-оранжевый = тех. сбои/ожидание OCR. |
| **Гипотезы ИИ и спец-обработка** | Смешивались с цветами `A2` без выделенного слоя метаданных. | Выделен изолированный слой **`AI Quarantine`** (`[AI?]`, ссылка на исходник, причина, статус, проверка человеком) и различение **6 состояний текста**; ИИ не меняет `raw_text` и не ставит `CHECKED`. |
| **Пропуски страниц и связанность** | Отсутствовала формализация разрыва речи через отсутствующую страницу. | Запрет синтеза страниц и тихой склейки; сохранение фактических `page_index` и `printed_page_label`; явный маркер **`continuity_break`** и классификация пропусков. |
| **Метрики и решение `A6`** | В PQA `v0.1.0-draft` фигурировали балльные `effective_score` с риском конфликта с `A6`. | `readiness-report.json` неприкосновенен (7 групп без единого %, `A6`). PQA вынесен в отдельный предлагаемый `reports/pqa-report.json` (`NEEDS_OWNER_DECISION`) на базе статусов, профильных вердиктов и блокеров. |
| **Идентификаторы и `TPASS`** | В 3 документах песочницы использовался неопределённый порог `T_pass`. | Неопределённый `T_pass` убран; разделены создание детерминированного `node_id` (`rev 1`) и 7 сценарных правил сопоставления (`rev N → N+1`) с запретом авто-переноса ID/закладок при неоднозначности. |

---

## 4. Что потребует изменений в схемах и коде на будущих этапах (НЕ выполняется сейчас)

| Компонент | Необходимые изменения после утверждения владельцем |
| :--- | :--- |
| **JSON Schema ABB (`Draft rev. 3`)** | Синхронизация `Q1–Q6` (`package_variant`, `reconstruction_state`, `target_text_layer` в `textAnchor`, `media_box: pdfBox \| null`, снятие `minItems: 1` у `publication_types`, `^x_*` на вложенных объектах); при утверждении `PQA-OD-01/02` — опциональная схема `reports/pqa-report.schema.json` и поддержка `continuity_break` / `ai_proposals` в `MINOR 1.1` (или через `x_brn_*` в `1.0`). |
| **Stage 1 BRN (`src/lib/bpkg/productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts`)** | Приведение к согласованному контракту `ABB Draft rev. 3` (`effective_text`, 4-частный `StatusEnvelope` с `reliability_status` и `UPPERCASE processing_state`, `metrics_groups`, `production_readiness: "production" \| "working"` + `reconstruction_state`, `"toc"` / `"search_fts5"` / `paths{}`). |
| **Генератор идентификаторов (`pdfExtractionEngine.ts` / `readerBuilder.ts`)** | Замена порядковых `p{page}_b{idx}` на детерминированный `node_id` (`rev 1`); последующая реализация 7 сценарных правил перепривязки и `id-aliases.json` (`Stage 2`). |
| **Новые модули PQA (после `Шаг 0`)** | Изолированные детерминированные модули: детектор `missing_page_gaps`, детектор `continuity_break`, оценщик 5 профилей литературы с блокерами, хранилище `AI Quarantine` и набор юнит-тестов (сценарии Примеров A и B). |
