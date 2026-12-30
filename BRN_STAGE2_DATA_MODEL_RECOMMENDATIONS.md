# BRN — STAGE 2: Рекомендации по целевой модели данных
## BRN Stage 2 Data Model Recommendations

> **Статус:** Архитектурная рекомендация (PROPOSAL / без изменения рабочего кода и схем BPKG)  
> **Назначение:** Устранить структурные дефекты, найденные в Stage 1 (`BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md`, `BRN_RESEARCH_TASKS_SPEC.md`, `BRN_EXTRACTION_QUALITY_DASHBOARD_SPEC.md`, `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md`), не ломая `BPKG v1.0.0 PROPOSED` и замороженные схемы M0.2.  
> **Принцип хранения:** Данные исследования книги хранятся в **отдельном файле `research.json`** (в каталоге данных книги рядом с `project.json`), а **не** внутри `src/lib/project/bookProjectStore.ts` (`project.json` остаётся строго для личных данных читателя: закладки, заметки, позиция чтения, настройки шрифта/темы).

---

## 1. Разделение идентификаторов, шифров хранения и тематических классификаторов

В Stage 1 (`BRN_BOOK_METADATA_CLASSIFICATION_SPEC.md` §2.1) `ISBN` смешан с тематическими классификаторами (`BBK`, `UDK`), а авторский знак (по таблицам Хавкиной) описан недостаточно строго. В целевой модели это **три разные сущности**:

| Сущность | Что описывает | Примеры | Может ли определять тему/жанр? | Особенности исторических изданий |
| :--- | :--- | :--- | :---: | :--- |
| **`identifiers[]`** (идентификаторы издания) | Уникальное обозначение конкретного издания / тиража / номера в базе | `ISBN-10`, `ISBN-13`, `ISSN`, `DOI`, `BZ` (номер Книжной палаты / Госкомпечати), `LCCN`, `OCLC` | **Нет** (только для точного поиска в каталоге) | У советских книг до ~1987–1988 гг. `ISBN` часто **отсутствует** — честный `null` / пустой массив |
| **`shelf_marks[]`** (расстановочные / библиотечные шифры) | Место книги на полке в конкретном фонде или алфавитный авторский знак | Авторский знак по таблицам Л. Б. Хавкиной (например, `П58`), локальный полочный шифр библиотеки | **Нет** (кодирует фамилию автора / заглавие, а не тему!) | **Нельзя** парсить `П58` как индекс ББК/УДК — обязательна отдельная детекция и защита от смешения |
| **`classifications[]`** (тематические и типологические классификаторы) | Тематика, дисциплина, тип/жанр издания по официальной таблице | `BBK`, `UDK`, `DDC`, `LCC`, `GRNTI`, `OECD`, `OTHER` | **Да** (как доказательство / подсказка, но не абсолютная истина) | Редакция таблиц **обязательна** (`edition_year` / `edition_label`): советская редакция ББК/УДК (например, 1987 г.) может расходиться с современным эталоном (например, РГБ 2021 г.) |

```ts
export interface EditionIdentifier {
  id: string;
  scheme: 'ISBN_10' | 'ISBN_13' | 'ISSN' | 'DOI' | 'OCLC' | 'LCCN' | 'BZ' | 'OTHER';
  raw_value: string;
  normalized_value: string | null;
  checksum_valid: boolean | null;
  source_fact_id: string;
}

export interface LibraryShelfMark {
  id: string;
  kind: 'author_mark_khavkina' | 'local_call_number' | 'cutter_number' | 'other';
  raw_value: string;
  table_hint: string | null; // например "Таблицы Хавкиной (двухзначные)" или null
  source_fact_id: string;
}

export interface ClassificationEntry {
  id: string;
  system: 'BBK' | 'UDK' | 'DDC' | 'LCC' | 'GRNTI' | 'OECD' | 'OTHER';
  raw_value: string;
  normalized_value: string | null;
  edition_label: string | null; // например "Средние таблицы ББК, ред. 2021" — null если неизвестно
  edition_year: number | null;
  source_fact_id: string;
}
```

---

## 2. Строгое разделение 4 уровней информации (и append-only история правок)

В Stage 1 `ClassificationRecord` смешивал `FACT`, `LOOKUP` и `INFERENCE` в одном объекте с одним флагом `verification`. Это делает невозможным понять, **что именно** проверил человек (текст с листа, таблицу классификатора или итоговый вывод).

В целевой модели **каждый уровень — отдельная сущность со своим ID**, связанная направленными ссылками `derived_from_ids[]`:

```ts
export type EvidenceSourceKind =
  | 'pdf_metadata'
  | 'source_pdf_page'
  | 'external_catalog'
  | 'rule_based'
  | 'agent_proposal'
  | 'human_input';

/** Уровень 1: Неизменяемый факт, физически извлечённый из источника или введённый как утверждение */
export interface ResearchFact {
  fact_id: string;
  level: 'fact';
  field_path: string; // например "classifications[0].raw_value" или "bibliography.year"
  source_id: string;  // ссылка на provenance/sources.json (primary_original или external_catalog)
  source_kind: EvidenceSourceKind;
  page_index: number | null;
  printed_page_label: string | null;
  bbox: [number, number, number, number] | null; // display_normalized_top_left
  raw_value: string; // НИКОГДА не перезаписывается при правке или споре
  extraction_method: 'native_pdf_text' | 'pdf_metadata' | 'ocr' | 'manual_transcription' | 'catalog_import';
  captured_at: string; // RFC 3339
  superseded_by_event_id: string | null;
}

/** Уровень 2: Результат обращения к внешнему справочнику / эталону (с обязательной версией!) */
export interface CatalogLookup {
  lookup_id: string;
  level: 'lookup';
  derived_from_fact_ids: string[];
  catalog_id: string;          // например "rgb_bbk_online", "viniti_udk_offline"
  catalog_name: string;
  edition_version: string | null; // null допустимо ТОЛЬКО с флагом unversioned_warning
  edition_year: number | null;
  query: string;
  lookup_mode: 'local_dictionary' | 'online_api' | 'manual_citation';
  match_kind: 'exact' | 'partial' | 'ambiguous' | 'not_found' | 'offline_unavailable' | 'version_mismatch';
  decoded_parts: Array<{
    code: string;
    meaning: string;
    part_role: 'subject_main' | 'subject_sub' | 'form_qualifier' | 'geo_qualifier' | 'time_qualifier' | 'language_qualifier' | 'common_aux' | 'unknown';
  }>;
  raw_excerpt: string | null;
  retrieved_at: string;
  snapshot_ref: string | null; // ссылка на кешированный ответ / локальный срез
}

/** Уровень 3: Интерпретация фактов и расшифровок (НИКОГДА не confirmed без человека!) */
export interface ClassificationInference {
  inference_id: string;
  level: 'inference';
  derived_from_fact_ids: string[];
  derived_from_lookup_ids: string[];
  target_dimension: 'subject_domain' | 'publication_type' | 'audience' | 'structure_pattern' | 'content_trait' | 'edition_identity';
  proposed_value: string;
  custom_label: string | null;
  method: 'deterministic_rule' | 'heuristic' | 'llm_proposal' | 'human_judgment';
  rationale: string;
  conflict_ids: string[]; // ссылки на обнаруженные противоречия между каналами
  // Честное основание вместо голословного 0.98:
  evidence_basis: 'exact_catalog_and_toc' | 'single_source_heuristic' | 'multi_source_consensus' | 'conflicting_sources' | 'manual_only';
  heuristic_score: number | null; // 0..1 только если задан документированной формулой, иначе null
  created_at: string;
}

/** Уровень 4: Инженерная рекомендация для ABB (НЕ обязательный приказ!) */
export interface AbbModuleRecommendation {
  recommendation_id: string;
  level: 'recommendation';
  derived_from_inference_ids: string[];
  derived_from_trait_ids: string[];
  recommended_module_id: string; // например "figures_registry", "complex_tables_viewer"
  priority: 'suggested' | 'strongly_suggested' | 'optional';
  rationale: string;
  note: 'advisory_only_abb_decides';
}

/** Append-only журнал пересмотров: оспоренные оригиналы сохраняются навсегда */
export interface ClaimRevisionEvent {
  event_id: string;
  target_level: 'fact' | 'lookup' | 'inference' | 'recommendation';
  target_id: string;
  action: 'create' | 'confirm' | 'reject' | 'mark_uncertain' | 'supersede' | 'reopen' | 'note_conflict';
  actor_kind: 'human' | 'agent' | 'rule';
  actor_id: string;
  previous_value: unknown; // сохраняет старое значение целиком (в отличие от Stage 1 applied_patch!)
  new_value: unknown;
  reason: string;
  basis_source_id: string | null;
  occurred_at: string;
}
```

**Жёсткое правило защиты `A2 / D-05`:**  
Событие `action: 'confirm'` или статус `confirmed` / `confirmed_lost` допустимы **исключительно**, когда `actor_kind === 'human'` (и `actor_id` не пустой). Предложение агента всегда остаётся `actor_kind: 'agent'` и может создать только `inference` или черновик задачи — **никогда** `confirmed`.

### 2.1. Формализация конфликтов между каналами (вместо одного булева флага)

Вместо разнобойных `has_conflict` / `conflict_detected` из Stage 1 вводится явный массив конфликтов:

```ts
export interface EvidenceConflict {
  conflict_id: string;
  field_path: string;
  severity: 'blocking' | 'warning' | 'info';
  competing_refs: Array<{
    level: 'fact' | 'lookup' | 'inference';
    id: string;
    value_summary: string;
    source_kind: EvidenceSourceKind;
  }>;
  conflict_kind: 'value_mismatch' | 'edition_table_drift' | 'ocr_vs_catalog' | 'multi_source_ambiguity' | 'missing_in_source';
  resolution_status: 'open' | 'resolved_by_human' | 'accepted_as_ambiguous';
  resolution_event_id: string | null;
}
```

---

## 3. Многомерный паспорт: отказ от жёсткого `ui_profile` и разделение фактов и рекомендаций

В Stage 1 одно строковое поле `ui_profile: "technical_handbook"` сталкивалось с массивом `ui_profile: string[]` в замороженном M0.2 `schemas/bookpackage/classification.schema.json`.

**Рекомендация:** Разделить многомерный паспорт на **независимые многозначные измерения с весовой ролью** (`primary | secondary | minor`), **сырые измеренные признаки содержимого** (`X / Y` без синтетических `%`) и **опциональный блок рекомендаций ABB** (Уровень 4):

```ts
export interface WeightedLabel {
  value: string;
  display_label: string;
  role: 'primary' | 'secondary' | 'minor';
  derived_from_inference_ids: string[];
  human_status: 'not_reviewed' | 'confirmed' | 'reconstructed' | 'uncertain' | 'rejected';
}

export interface ContentTraitMeasurement {
  trait_id: string;
  trait_kind: 'figures' | 'technical_drawings' | 'tables' | 'multi_page_tables' | 'formulas' | 'footnotes' | 'cross_references' | 'alphabetical_index' | 'chronology' | 'bilingual_parallel';
  detected_count: number;
  denominator_pages: number;     // всегда явный знаменатель (например, из total_pages_inspected)
  pages_with_trait: number;
  measurement_source: 'extraction_counters' | 'human_audit';
  notes: string | null;
}

export interface MultidimensionalPassport {
  passport_schema_version: '1.0.0-draft';
  subject_domains: WeightedLabel[];      // допускается несколько (например, "Черчение" primary + "Стандартизация" secondary)
  publication_types: WeightedLabel[];    // допускается несколько (например, "Справочник" primary + "Учебное пособие" secondary)
  audiences: WeightedLabel[];            // например, "Инженеры" + "Студенты"
  structure_patterns: WeightedLabel[];   // например, "Главы", "Алфавитный указатель", "Табличные приложения"
  content_traits: ContentTraitMeasurement[]; // сырые счётчики вместо drawing_density_score: 0.68!
  // Отдельный блок рекомендаций (НЕ конфликтует с M0.2 classification.json.ui_profile!):
  recommended_reader_preset: string | null; // опциональная строка-подсказка, например "technical_reference"
  recommended_abb_modules: AbbModuleRecommendation[]; // Уровень 4, advisory only
}
```

**Зачем это нужно:**
- Устраняет коллизию с M0.2 `classification.json.ui_profile` (массив остаётся массивом!).
- Честно поддерживает смешанные книги (например, учебник-справочник с задачами и стандартами).
- Заменяет непрозрачные оценки `drawing_density_score: 0.68` на проверяемые пары `(detected_count, pages_with_trait, denominator_pages)`.
- Решает проблему из Stage 1, где рекомендации ABB были замаскированы под «факт о книге».

---

## 4. Единый конечный автомат `ResearchTask` с DAG-зависимостями

В Stage 1 статусы задач противоречили друг другу (`CONFIRMED_HUMAN`, `AUTO_CLOSED`, `RESOLVED_BY_AGENT`, `CONFIRMED_BY_CATALOG`) и не поддерживали `FAILED`, `BLOCKED`, `PARTIAL`, `DEFERRED`, `REOPENED`, `SUPERSEDED`.

### 4.1. Разделение трёх независимых enum

1. **`TaskLifecycleState`** — состояние выполнения задачи в очереди (включая сбои и повторные открытия):
   `OPEN` → `IN_PROGRESS` → `NEEDS_HUMAN` | `WAITING_EXTERNAL` | `BLOCKED` | `PARTIAL` | `COMPLETED` | `FAILED` | `DEFERRED` | `REOPENED` | `SUPERSEDED` | `CANCELLED`
2. **`ReviewerKind`** — кто выполнил действие:
   `'human' | 'agent' | 'rule'`
3. **`HumanResolutionKind`** — решение человека (не смешивается с результатом каталога!):
   `'confirmed' | 'reconstructed' | 'uncertain' | 'confirmed_lost' | 'rejected'`

### 4.2. Допустимые переходы и DAG (защита от циклов)

- Зависимости между задачами хранятся как `depends_on_task_ids: string[]`.
- При добавлении/обновлении зависимости выполняется проверка ацикличности (DFS/топологическая сортировка). При обнаружении цикла (например, `COVER_PROVENANCE_CHECK ↔ CLASSIFICATION_VERIFY` или `OCR ↔ TABLE_REBUILD`) зависимость **отвергается** с ошибкой `TASK_DEPENDENCY_CYCLE`.
- Задача переходит в `BLOCKED`, пока хотя бы одна задача из `depends_on_task_ids[]` не находится в терминальном допустимом состоянии (`COMPLETED` или `SUPERSEDED`).
- Агент может перевести задачу **только** в `NEEDS_HUMAN`, `WAITING_EXTERNAL`, `PARTIAL`, `FAILED` или `COMPLETED` *(только для чисто технических задач поиска/нормализации, не для утверждения факта!)*. Статус `confirmed` / `confirmed_lost` в доказательной модели **недоступен** для `reviewer_kind !== 'human'`.
- Если перевыполняется извлечение или обнаруживается ошибка в уже закрытом решении, задача **не переписывается**, а получает переход `COMPLETED → REOPENED` (или создаётся новая задача со ссылкой `supersedes_task_id`, а старая уходит в `SUPERSEDED`).

### 4.3. Таблица маппинга `ResearchTask` → `StatusEnvelope.human_verification.status`

| Состояние / решение в `ResearchTask` | `reviewer_kind` | `StatusEnvelope.human_verification.status` | Примечание |
| :--- | :---: | :---: | :--- |
| Любое `OPEN`, `IN_PROGRESS`, `WAITING_EXTERNAL`, `BLOCKED`, `PARTIAL`, `FAILED`, `DEFERRED`, `NEEDS_HUMAN` | `agent` / `rule` / `null` | `not_reviewed` | Работа агента или сбой **не** считаются проверкой человеком |
| `COMPLETED` с решением каталога (`exact_match`) без участия человека | `agent` / `rule` | `not_reviewed` | Создаёт запись `Lookup`, но **не** меняет `human_verification` (исправляет `CONFIRMED_BY_CATALOG`!) |
| `COMPLETED` + `resolution: confirmed` | **`human`** | `confirmed` | Требуются `reviewer` (не пустой) и `reviewed_at`; `processing_state` должен быть `processed` |
| `COMPLETED` + `resolution: reconstructed` | **`human`** | `reconstructed` | Правка/восстановление текста или метаданных по источнику |
| `COMPLETED` + `resolution: uncertain` | **`human`** | `uncertain` | Недостаточно данных, требуется отображение предупреждения читателю |
| `COMPLETED` + `resolution: confirmed_lost` | **`human`** | `confirmed_lost` | Подтверждённая человеком утрата фрагмента/страницы в исходнике |
| `COMPLETED` + `resolution: rejected` | **`human`** | `rejected` | Отклонённый ложный объект/блок/вывод (отдельно от `uncertain`!) |
| `REOPENED` | `human` / `rule` | `not_reviewed` (с сохранением старого события в `ClaimRevisionEvent`) | Предыдущее подтверждение уходит в историю, не пропадает |
| `SUPERSEDED` / `CANCELLED` | любой | Без изменений (или берётся из `superseding_task_id`) | Старая задача не должна перезатирать актуальную |

---

## 5. Модель честной панели качества (без подмены `A6` процентами)

Чтобы не нарушать правило `A6`, дашборд качества строится **напрямую поверх уже существующих** `src/lib/reconstruction/reconstructionReport.ts` и `reports/readiness-report.json` (без изобретения параллельных процентов):

- **Карточки показывают сырые пары `X / Y` и перечни исключений**, например:
  - Целостность источника: `source_pdf: включён`, `SHA-256: подтверждён`, `страниц: N`.
  - Покрытие страниц текстом: `digital_text: A / N`, `scanned_page: B / N`, `corrupted_text_layer: C / N`, `mixed_page: D / N`, `unknown (вкл. пустые): E / N`.
  - Структура: `всего блоков`, разбивка по видам (`headings`, `paragraphs`, `tables`, `formulas`, `figures`), `неоднозначных пунктов оглавления`.
  - Якоря и геометрия: `пройдено / не пройдено / не проверено` (из `total_anchors`).
  - Кодировка: `блоков с предупреждением`, `страниц с предупреждением`, `правок дегифенации`.
  - Проверка человеком: `confirmed`, `reconstructed`, `uncertain`, `confirmed_lost`, `rejected`, `not_reviewed` — **отдельно** для *блоков книги* и *записей паспорта/исследования* (нельзя смешивать `14 / 22` задач с `14 / 1420` блоков!).
  - Статус OCR: `ocr_engine_executed: false` *(пока движок не встроен)*, `кандидатов на OCR: K / N`.
- **Полоса страниц (Page Strip):** переиспользует 7 статусов `reconstructionReport.ts` с фильтром по проблемным страницам.
- **Безопасность горячих клавиш оператора:** убрать привязку деструктивной клавиши **`Esc`** к `REJECTED` (`Esc` должен закрывать модальное окно / отменять ввод, а `REJECTED` требовать явного действия с подтверждением или `Ctrl+Shift+R` и обязательным `note`/причиной).

---

## 6. План хранения файлов на диске (без смешивания с `project.json`)

| Файл | Назначение | Кто пишет | Попадает ли в `.bpkg` v1.0.0? |
| :--- | :--- | :--- | :---: |
| `project.json` (`bookProjectStore.ts`) | Личные данные читателя (`bookmarks`, `notes`, `reader_preferences`, `toc_overrides`) | Читатель в UI | Нет (локально в BRN) |
| **`research.json`** *(новый)* | `facts[]`, `lookups[]`, `inferences[]`, `recommendations[]`, `conflicts[]`, `tasks[]`, `revision_events[]`, `passport_draft` | BRN backend + оператор | Нет целиком (только выжимка по решению владельца!) |
| `passport/metadata.json` | Канонический контракт BPKG для передачи ABB | `productionExporter.ts` | **Да** (опционально с валидированным `x_brn_*` снэпшотом) |
| `provenance/sources.json` | Реестр исходников (`primary_original`, `external_catalog`, `manual_notes`) | `productionExporter.ts` | **Да** |
| `reports/readiness-report.json` | 7 групп честных счётчиков `A6` (без процентов!) | `productionExporter.ts` | **Да** |
