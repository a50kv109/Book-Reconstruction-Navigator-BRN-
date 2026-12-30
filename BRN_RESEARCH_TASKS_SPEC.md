# BRN — Спецификация исследовательских заданий и действий по верификации
## Research Tasks & Verification Actions Specification (BRN Stage 1)

> **Статус документа:** Архитектурная спецификация (PROPOSAL для этапа BRN Stage 1)  
> **Область применения:** Управление задачами исследования, распределение работы между фоновыми агентами и человеком-оператором, аудит решений и фиксация доказательной базы.  
> **Принцип:** Никаких невидимых правок. Каждое изменение свойств книги фиксируется как результат выполнения явного типизированного задания с доказательствами.

---

## 1. Назначение подсистемы Research Tasks

При автоматической обработке книги в BRN возникают точки неопределённости: неоднозначные библиотечные шифры, сложные многостраничные таблицы, повреждённые текстовые слои, неопределённое происхождение обложки или сложные чертежи.

Вместо того чтобы:
- тихо «придумывать» недостающие данные;
- или, наоборот, аварийно останавливать весь конвейер при малейшем сомнении,

BRN генерирует **типизированные исследовательские задания (`ResearchTask`)**.  
Задания формируют очередь работы для оператора и интеллектуальных фоновых агентов, сохраняя полную трассируемость от обнаруженного факта до итогового решения.

---

## 2. Типология исследовательских заданий (`task_type`)

В BRN выделяются 8 базовых классов исследовательских задач:

| Код типа | Наименование задачи | Условие триггера | Кто может выполнять | Приоритет |
| :--- | :--- | :--- | :--- | :---: |
| **`CLASSIFICATION_VERIFY`** | Верификация классификационных шифров | Обнаружен ББК/УДК, отсутствующий в эталонном справочнике, либо конфликт с аннотацией | Агент (поиск) / Оператор | **P1** |
| **`COVER_PROVENANCE_CHECK`** | Проверка происхождения обложки | Первая страница PDF имеет низкую плотность текста или является шмуцтитулом | Оператор | **P1** |
| **`PRELIMINARY_PAGES_AUDIT`** | Аудит предварительных страниц (Blind Folios) | На первых 1–4 страницах отсутствуют напечатанные номера страниц | Агент (правило) / Оператор | **P2** |
| **`DRAWING_FIGURE_CLASSIFY`** | Классификация графики высокого разрешения | Извлечено растровое/векторное изображение > 800px без подписи: чертёж vs рисунок vs схема | Агент (CV) / Оператор | **P2** |
| **`TABLE_STRUCTURE_AUDIT`** | Проверка целостности таблицы | Многостраничная таблица или низкая уверенность разделения колонок (`unparsed_lines`) | Оператор | **P1** |
| **`FORMULA_LATEX_AUDIT`** | Верификация математической формулы | Распознана формула со статусом `is_verified: false` или сложной нотацией | Агент (LaTeX) / Оператор | **P3** |
| **`TOC_AMBIGUITY_RESOLVE`** | Разрешение коллизий оглавления | Название в оглавлении не совпадает с заголовком на странице, либо расхождение номеров | Оператор | **P1** |
| **`CORRUPTED_LAYER_TRIAGE`** | Трибунал повреждённого текста | Страница классифицирована как `corrupted_text_layer` (битая кодировка) | Оператор | **P0** |

---

## 3. Модель жизненного цикла исследовательского задания

Каждое задание проходит строгий конечный автомат состояний:

```
                ┌─────────────────────────────────────────────────────────┐
                │                                                         │
                ▼                                                         │
         [1. PROPOSED]  ─── (Взятие в работу) ───►  [2. IN_PROGRESS]       │
                │                                         │               │
     (Авто-закрытие правилом)                (Формирование гипотезы)       │
                │                                         │               │
                ▼                                         ▼               │
         [6. AUTO_CLOSED]                     [3. RESOLVED_BY_AGENT]      │
                                                          │               │
                                              (Рецензирование человеком)   │
                                                          │               │
                               ┌──────────────────────────┴───────────────┤
                               ▼                                          ▼
                      [4. CONFIRMED_HUMAN]                       [5. REJECTED_HUMAN]
```

1. **`PROPOSED`:** Задание сгенерировано анализатором при обнаружении неоднозначности или дефекта.
2. **`IN_PROGRESS`:** Назначено оператору или запущено на обработку фоновым агентом.
3. **`RESOLVED_BY_AGENT`:** Агент нашёл подтверждающие факты (например, нашёл карточку книги в каталоге РГБ) и предложил решение.
4. **`CONFIRMED_HUMAN`:** Оператор просмотрел доказательную базу и утвердил решение (записывается в `StatusEnvelope`).
5. **`REJECTED_HUMAN`:** Оператор отклонил гипотезу агента и ввёл ручную верификацию.
6. **`AUTO_CLOSED`:** Закрыто автоматически, если при более глубоком анализе контента неопределённость снялась детерминированно.

---

## 4. Спецификация контракта структуры данных `ResearchTask`

```ts
export type ResearchTaskType =
  | 'CLASSIFICATION_VERIFY'
  | 'COVER_PROVENANCE_CHECK'
  | 'PRELIMINARY_PAGES_AUDIT'
  | 'DRAWING_FIGURE_CLASSIFY'
  | 'TABLE_STRUCTURE_AUDIT'
  | 'FORMULA_LATEX_AUDIT'
  | 'TOC_AMBIGUITY_RESOLVE'
  | 'CORRUPTED_LAYER_TRIAGE';

export type ResearchTaskPriority = 'P0_CRITICAL' | 'P1_HIGH' | 'P2_NORMAL' | 'P3_LOW';

export type ResearchTaskStatus =
  | 'PROPOSED'
  | 'IN_PROGRESS'
  | 'RESOLVED_BY_AGENT'
  | 'CONFIRMED_HUMAN'
  | 'REJECTED_HUMAN'
  | 'AUTO_CLOSED';

export interface EvidenceAnchor {
  source_id: string;
  page_index: number;
  printed_page_label: string | null;
  node_id?: string;
  bbox?: [number, number, number, number];
  raw_text_snippet?: string;
}

export interface ProposedResolution {
  proposal_id: string;
  created_by: 'agent_classification_v1' | 'agent_ocr_repair' | 'human_operator';
  created_at: string; // RFC 3339
  summary: string;
  patch_data: Record<string, unknown>;
  confidence: number; // 0.0 .. 1.0
  evidence_citations: string[];
}

export interface TaskResolution {
  status: 'confirmed' | 'rejected' | 'modified';
  reviewer: string;
  reviewed_at: string; // RFC 3339
  applied_patch: Record<string, unknown>;
  audit_note: string;
}

export interface ResearchTask {
  task_id: string; // e.g. "task_cls_01", "task_cov_01"
  book_id: string;
  task_type: ResearchTaskType;
  priority: ResearchTaskPriority;
  status: ResearchTaskStatus;
  created_at: string;
  updated_at: string;
  title: string;
  description: string;
  anchors: EvidenceAnchor[];
  proposals: ProposedResolution[];
  resolution: TaskResolution | null;
}
```

---

## 5. Пример задачи на испытательном образце («Машиностроительное черчение»)

```json
{
  "task_id": "task_cls_bbk_30_11",
  "book_id": "book_5a1235f128f9df15",
  "task_type": "CLASSIFICATION_VERIFY",
  "priority": "P1_HIGH",
  "status": "CONFIRMED_HUMAN",
  "created_at": "2026-12-29T11:42:00Z",
  "updated_at": "2026-12-29T11:46:12Z",
  "title": "Семантическая верификация индекса ББК 30.11я2",
  "description": "Распознан индекс ББК на обороте титульного листа. Требуется подтверждение расшифровки определителя 'я2' и соответствия профилю справочника.",
  "anchors": [
    {
      "source_id": "source_pdf_primary",
      "page_index": 1,
      "printed_page_label": null,
      "bbox": [0.08, 0.05, 0.28, 0.09],
      "raw_text_snippet": "ББК 30.11я2\nП58"
    }
  ],
  "proposals": [
    {
      "proposal_id": "prop_agent_01",
      "created_by": "agent_classification_v1",
      "created_at": "2026-12-29T11:43:10Z",
      "summary": "Разложить на ББК 30 (Техника) + 30.11 (Черчение) + я2 (Справочные издания). Рекомендовать профиль technical_handbook.",
      "patch_data": {
        "ui_profile": "technical_handbook",
        "capabilities": ["zoomable_drawings", "complex_tables_viewer"]
      },
      "confidence": 0.98,
      "evidence_citations": [
        "Средние таблицы ББК (РГБ, 2021), раздел 30.11",
        "Аннотация: 'Приведены справочные сведения по выполнению чертежей...'"
      ]
    }
  ],
  "resolution": {
    "status": "confirmed",
    "reviewer": "operator_andrii",
    "reviewed_at": "2026-12-29T11:46:12Z",
    "applied_patch": {
      "ui_profile": "technical_handbook",
      "capabilities": ["zoomable_drawings", "complex_tables_viewer"]
    },
    "audit_note": "Подтверждено. Издание полностью является справочником по чертежам ЕСКД."
  }
}
```

---

## 6. Интеграция с кодовой базой BRN

1. **Хранение в проекте книги (`src/lib/project/bookProjectStore.ts`):**
   В структуру `BookProject` добавляется поле `research_tasks: ResearchTask[]`, сохраняемое в локальном хранилище проекта.
2. **Экспорт в BPKG:**
   Завершённые и подтверждённые задачи формируют секцию `human_verification` в `content/book-source.json` и отчёт `reports/readiness-report.json`, гарантируя, что ни один подтверждённый человеком факт не будет потерян при сборке APK.
