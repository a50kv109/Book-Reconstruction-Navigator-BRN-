# 18. Целевая проверка согласованности спецификации `Production BookPackage` v1.0

> **Статус документа:** `DRAFT REVIEW / PROPOSALS` (**НЕ УТВЕРЖДЕНО** владельцем проекта)  
> **Объект проверки:** [`17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md`](./17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md) (`DRAFT`) и каталог [`schemas/production-bpkg-v1.0.0-draft/`](../../schemas/production-bpkg-v1.0.0-draft/README.md) (13 JSON Schema Draft 2020-12)  
> **Ограничение этапа:** BRN, существующие схемы M0.2, документ № 17, файлы в `schemas/` и программный код **не изменялись**. Все исправления ниже оформлены как **конкретные предложения (`PROPOSED`)** для следующей редакции (`17 draft-2` и `schemas/production-bpkg-v1.0.0-draft2`). Открытые решения владельца (`OD-01..OD-07`, `SD-01..SD-06`) **не утверждаются**.

---

## Сводка обнаруженных дефектов (по приоритету)

| Уровень | Кол-во | Ключевые находки |
| :--- | :---: | :--- |
| **P0 (Противоречие контракта)** | 3 | 1) Не определена семантика `structure_ref.available` и `file` для нераспознанных формул/таблиц (+ пропуск `"formulas_structured"` в примере `full`). 2) `additionalProperties: false` ломает обратную совместимость при `MINOR`-обновлениях стандартных полей. 3) Риск ложного `CHECKED`/`verified` (A2) в `passport/metadata.json` и `relations.json` + отсутствие перекрёстных проверок в `StatusEnvelope` (`CHECKED` + `OCR_ERROR`, `LOST` + `EXTRACTION_ERROR`). |
| **P1 (Существенный пробел)** | 5 | 4) Нет схем для 4 файлов уровня `EXT` и неоднозначен корневой формат `relations-ext.schema.json`. 5) Не заданы система координат `media_box`/`crop_box` и правила обрезки за пределами `crop_box`. 6) Нет проверяемого алгоритма повторного сопоставления ID и ограничений `id-aliases.json` (`from_revision < to_revision`, запрет циклов). 7) В `package-meta.schema.json` нет связки `capabilities` ↔ `completeness_tier` и закрытого списка ключей `paths`. 8) Расхождение doc 17 §9.4 с фактическими схемами по `patternProperties: "^x_*"` на вложенных объектах. |
| **P2 (Уточнения перед заморозкой)** | 3 | 9) Смешение `MAJOR`-проверки и неравенства `>=` для `min_runtime_version`. 10) Нет BCP 47 валидации `blocks[].language` и проектной модели многоязычного чтения ABB. 11) Расхождения обязательности `semantic_title`/`semantic_description`/`raw_text` между §2.8, §7, §10 и схемами. |

---

## 1. Полнота JSON Schema

Проверка всех файлов из дерева `.bpkg` (док. 17 §1.2) против каталога `schemas/production-bpkg-v1.0.0-draft/`:

| Файл `.bpkg` | Уровень | Статус схемы | Вывод и предложение |
| :--- | :---: | :---: | :--- |
| `package-meta.json` | `MIN` | ✅ Есть | **Доработать:** закрыть ключи `paths`, добавить `if/then` проверки `capabilities` vs `completeness_tier`. |
| `content/book-source.json` | `MIN` | ✅ Есть | **Доработать:** BCP 47 на `language`, `file` nullable при `available: false`, согласовать `semantic_*`/`raw_text`. |
| `navigation/page-map.json` | `MIN` | ✅ Есть | **Доработать:** явно зафиксировать систему координат `media_box`/`crop_box`. |
| `passport/metadata.json` | `MIN` | ✅ Есть | **Доработать:** заменить/уточнить `verification_status` под `A2` (см. §6), добавить `if/then` для `custom`/`CUSTOM`. |
| `provenance/sources.json` | `MIN` | ✅ Есть | **Доработать:** добавить `contains` / правило валидатора `primary_source_id ∈ sources[]` и `role="primary_pdf"`. |
| `reports/readiness-report.json` | `MIN` | ✅ Есть | **Доработать:** уточнить запрет единого итогового `overall_percent` внутри `counts` (`A6`). |
| `structures/tables.json` | `FULL` | ✅ Есть | **Доработать:** правило `table_id == node_id`, `asset_crop_path` при `reliability_status != CHECKED`. |
| `structures/formulas.json` | `FULL` | ✅ Есть | **Доработать:** правило `formula_id == node_id`, `math_format == "none"` для заглушек, `asset_crop_path` без `latex_verified`/`mathml`. |
| `assets/catalog.json` | `FULL` | ✅ Есть | **OK** *(добавить в валидатор проверку `asset_path` на уникальность и наличие в `package-integrity.json`)*. |
| `provenance/source-mapping.json` | `FULL` | ✅ Есть | **OK** *(уточнить проверку, что `node_id` существует в `book-source.json`)*. |
| `navigation/id-aliases.json` | `FULL (rev>1)` | ✅ Есть | **Доработать:** `from_revision < to_revision`, запрет `old_id == new_id` и циклов. |
| `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `package-integrity.json` | `MIN` | ⚠️ Внешнее исключение (M0.2) | **Документированное исключение:** валидируются оригинальными схемами BRN M0.2 v1.0.0 (с учётом `ISS-01..ISS-12`); не копируются во избежание расхождения. |
| `relations.json` | `MIN: []` / `EXT` | ⚠️ **Неоднозначно** | `relations-ext.schema.json` задаёт объект `{ schema_version, book_id, relations: [...] }`, тогда как M0.2 описывается без явного указания совместимости корневого формата. **Нужно зафиксировать:** в v1.0 либо это *новый* путь/обёртка с `MAJOR`-совместимой проверкой, либо точное совпадение с корневой структурой M0.2 `relations.schema.json` (+ опц. `evidence_anchor` в M0.2.1). |
| `content/concepts.json` | `EXT` | ❌ **Нет схемы** | **Пробел (`P1`):** описан в док. 17 §2.18, но отсутствует в каталоге схем и в таблице §10. Добавить `concepts.schema.json` (или пометить как `OUT_OF_SCOPE_V1_0`). |
| `navigation/indexes.json` | `EXT` | ❌ **Нет схемы** | **Пробел (`P1`):** отсутствует в каталоге схем и в §10. Добавить `indexes.schema.json` (или `OUT_OF_SCOPE_V1_0`). |
| `provenance/corrections-summary.jsonl` | `EXT` | ❌ **Нет схемы** | **Пробел (`P1`):** нужна схема строки `correction-event.schema.json` (JSONL валидируется построчно). |
| `reports/quality-report.json` | `EXT` | ❌ **Нет схемы** | **Пробел (`P1`):** отсутствует в каталоге схем и в §10. Добавить `quality-report.schema.json`. |
| `content/book.md`, `source.pdf`, `search.db`, `assets/*`, `provenance/sources/*.pdf` | разн. | Бинарный / MD | **Документированное исключение:** JSON Schema не применяется; проверяются по MIME/магическим байтам, SHA-256 и методу `STORE`. |

---

## 2. Согласованность примеров док. 17 §11 со схемами (включая `structure_ref.available`)

### 2.1. Разбор всех 4 примеров

| Пример | Формально проходит схему? | Обнаруженные дефекты / неоднозначности |
| :--- | :---: | :--- |
| **Snippet 1 (`package-meta.json`)** | ✅ Синтаксически | **`P0`:** `completeness_tier: "full"`, но в `capabilities` указаны `tables_structured` и `formulas_crops`, и **отсутствует `"formulas_structured"`** — тогда как Snippet 3 указывает `structure_ref: { file: "structures/formulas.json", available: true }`. Непонятно, считается ли `structures/formulas.json` с нераспознанной заглушкой признаком `formulas_structured`. |
| **Snippet 2 (`passport/metadata.json`)** | ✅ Синтаксически | **`P0` (A2):** `publication_types[0]` имеет `"verification_status": "verified"` при `bibliographic.human_verified: false` — риск перепутать автоправило с проверкой человеком! **`P2`:** `bibliographic.page_count: null` (допустимо по схеме, но не задана перекрёстная сверка `!= null => == manifest.page_count == page-map.page_count`). |
| **Snippet 3 (`book-source.json` блок)** | ⚠️ Фрагмент без обёртки | Приведён голый элемент `blocks[i]` (надо явно подписать «фрагмент `blocks[i]`»). **`P0`:** `effective_text: null, raw_text: null`, при этом `structure_ref.available: true` без определения, что именно означает `available`! |
| **Snippet 4 (`page-map.json` стр. 84)** | ⚠️ Фрагмент без обёртки | Приведён голый элемент `pages[i]`. Математика верна (`media_box: [0,0,842,595]` + `rotation_deg: 90` → `width_pt: 595, height_pt: 842`), но не указана система координат `media_box`. |

### 2.2. Точное исправление семантики `structure_ref.available` (`PROPOSED`, `P0`)

**Проблема:** сейчас одно булево поле `available` смешивает *два разных факта*: (а) существует ли запись в `structures/formulas.json` / `tables.json`, и (б) удалось ли распознать само выражение/ячейки. Кроме того, `book-source.schema.json` требует `file: relativePath` (**не nullable!**) даже когда `available: false` в уровне `minimal`, где `structures/formulas.json` физически отсутствует!

**Предлагаемое решение для `draft-2`:**
```json
"structure_ref": {
  "kind": "formula",
  "ref_id": "frm_04_12_3d8f11",
  "file": "structures/formulas.json",   // null в minimal, если файла нет!
  "entry_present": true,                // вместо двусмысленного "available"
  "parse_state": "crop_only"            // "full" | "partial" | "crop_only" | "unparsed" | "absent"
}
```
Тогда:
- **Нераспознанная формула в `minimal`** (файла `structures/formulas.json` нет): `file: null`, `entry_present: false`, `parse_state: "absent"`, но блок сохраняет `node_id`, `anchors[]`, `status` и опц. `asset_refs: ["assets/formulas/...png"]`.
- **Нераспознанная формула в `full`** (запись-заглушка в `structures/formulas.json` есть с `math_format: "none"`, `raw_text: null`, `asset_crop_path: "assets/formulas/...png"`): `file: "structures/formulas.json"`, `entry_present: true`, `parse_state: "crop_only"`. `capabilities` различают `"formulas_crops"` (есть кропы) и `"formulas_structured"` (есть `structures/formulas.json`, **либо** уточнить: `"formulas_structured"` означает *есть валидный файл со структурированными формулами*, а не только заглушками).
- Аналогично для таблиц: `"full"` (все ячейки), `"partial"` (часть строк/сомнительные объединения), `"crop_only"`, `"unparsed"`, `"absent"`.

---

## 3. Согласованность уровней `minimal`, `full`, `extended`

1. **Пропущенная матрица `completeness_tier → required capabilities` (`P1`):** в `package-meta.schema.json` сейчас можно указать `completeness_tier: "full"` с `capabilities: ["source_pdf"]`. Нужно ввести обязательное правило приёмки:
   - `minimal` **требует** минимум: `["source_pdf", "full_text", "toc", "page_map"]`;
   - `full` **добавляет** (как минимум при наличии объектов соответствующего типа, либо пустые корректные файлы `[]` с объявленными возможностями): `assets_catalog`, `provenance_mapping` (+ `tables_structured`/`tables_crops` если в книге есть таблицы, `formulas_structured`/`formulas_crops` если есть формулы, `id_aliases` при `package_revision > 1`);
   - `extended` **добавляет**: `corrections_summary` (+ `aux_pdf_sources` если использованы доп. копии, `relations_graph` если есть связи, `concepts`/`indexes` если есть указатели).
2. **`semantic_title` / `semantic_description` (`P2`):** в док. 17 §7 для `full` указано `REQUIRED (nullable)`, но в `book-source`, `tables`, `formulas` и `assets-catalog` схемах эти поля **не входят** в `required`. Нужно либо сделать их `OPT (nullable)` в §7, либо добавить в `required` для `full` (предложение: оставить **nullable** и требовать явного `null` только в `tables`/`formulas`/`assets-catalog` на уровне `full`, а в обычных текстовых `blocks[]` `book-source.json` оставить опциональными — экономит размер!).
3. **`raw_text` (`P2`):** в §2.8 указан `FULL (REQUIRED если была правка)`, в §10 — `RECOMMENDED`, в схеме — необязательный. Предложение: единая формула — `raw_text` **опционален** для неизменённых блоков, **`REQUIRED`** если `effective_text` отличается от исходного извлечения/OCR (контроль в `source-mapping` / валидаторе).
4. **Кропы в `minimal` без `assets/catalog.json` (`P1`):** §7 разрешает `assets/formulas/*` и `assets/tables/*` в `minimal` без `assets/catalog.json`. Зафиксировать правило валидатора: отсутствие `assets/catalog.json` в `minimal` **не является ошибкой** — при этом каждый файл из `book-source.json → asset_refs[]` обязан присутствовать в `package-integrity.json` и в ZIP.
5. **Гарантированный поиск в `minimal` (`OD-03`):** явно прописать обе ветки до утверждения `OD-03`: при варианте (В — ABB строит FTS5 сам) поиск гарантирован из `full_text` без `search.db`; при варианте (А — не строить в ABB) поиск в `minimal` без `search.db` **отключается с баннером**.

---

## 4. Однозначность координат и тестовые случаи (`rotation`, `crop_box`, multi-region)

### 4.1. Уточнение определений для `draft-2` (`REQUIRED`, `P1`)
- **`media_box` и `crop_box` в `page-map.json`:** выражены в **сыром PDF User Space** — пункты (`pt = 1/72"`), начало координат в **левом нижнем углу**, **до** применения `/Rotate`, формат `[x0, y0, x1, y1]` (`x0 < x1`, `y0 < y1`). При `crop_box: null` используется `media_box`.
- **`width_pt` и `height_pt` в `page-map.json`:** размеры **отображённой страницы** после `crop_box` и поворота `rotation_deg` (при `90`/`270` ширина и высота меняются местами).
- **`bbox` в `region_anchor`:** `display_normalized_top_left` — левый верхний угол отображённой страницы `(0, 0)`, правый нижний `(1, 1)`, после `crop_box` и `/Rotate` по часовой стрелке.
- **Правило обрезки (clipping):** если исходный прямоугольник выходит за пределы `crop_box`, BRN обязан **обрезать** его по `crop_box` до нормализации (не допуская значений `< 0` или `> 1`); если после обрезки площадь нулевая — якорь отбрасывается (заменяется на `page_anchor` + warning).
- **Повторение `x0 < x1, y0 < y1`:** JSON Schema Draft 2020-12 не выражает сравнение двух элементов массива — проверка **обязательна** в программном валидаторе (`REJECT_INVALID_BBOX`).

### 4.2. Математически проверенные тестовые случаи (`T1..T9`)

| ID | Исходный PDF (`crop_box`, `rot` CW) | Сырой прямоугольник `[rx0,ry0,rx1,ry1]` | Ожид. `dispW × dispH` | Ожид. `bbox` (`display_normalized_top_left`) | Ожид. пиксели (пример) |
| :-: | :--- | :--- | :---: | :---: | :--- |
| **T1** | `[0, 0, 600, 800]`, **`0°`** | `[60, 640, 300, 720]` | `600 × 800` | `[0.1, 0.1, 0.5, 0.2]` | `@1200×1600`: `[120, 160, 600, 320]` |
| **T2** | `[0, 0, 800, 600]`, **`90°`** | `[80, 360, 400, 480]` | `600 × 800` | `[0.6, 0.1, 0.8, 0.5]` | `@1200×1600`: `[720, 160, 960, 800]` |
| **T3** | `[0, 0, 600, 800]`, **`180°`** | `[60, 640, 300, 720]` | `600 × 800` | `[0.5, 0.8, 0.9, 0.9]` | `@1200×1600`: `[600, 1280, 1080, 1440]` |
| **T4** | `[0, 0, 800, 600]`, **`270°`** | `[80, 360, 400, 480]` | `600 × 800` | `[0.2, 0.5, 0.4, 0.9]` | `@1200×1600`: `[240, 800, 480, 1440]` |
| **T5** | `crop [50, 50, 550, 750]`, **`0°`** *(ненулевой origin)* | `[100, 540, 350, 680]` | `500 × 700` | `[0.1, 0.1, 0.6, 0.3]` | `@1000×1400`: `[100, 140, 600, 420]` |
| **T6** | `media [0,0,842,595]`, `crop [21, 15, 821, 515]`, **`90°`** | `[101, 265, 501, 415]` | `500 × 800` | `[0.5, 0.1, 0.8, 0.6]` | `@1000×1600`: `[500, 160, 800, 960]` |
| **T7** | `crop [50, 50, 550, 750]`, **`0°`** *(выход за край)* | `[0, 600, 300, 780]` → clip `[50,600,300,750]` | `500 × 700` | `[0.0, 0.0, 0.5, 0.2143]` | `@1000×1400`: `[0, 0, 500, 300]` |
| **T8** | **Абзац через границу страниц** (стр. 10 → 11) | 2 `region_anchor`: `segment_index: 0` (`page_index: 10`, низ правой колонки) + `segment_index: 1` (`page_index: 11`, верх левой колонки) | — | Каждый `bbox` валидируется независимо; `segment_index` строго `0, 1, ...` без дублей | Переход «к началу» → `segment_index: 0`; подсветка активной стр. фильтрует по `page_index` |
| **T9** | **Двухколоночная таблица/блок** на одной стр. | 2 `region_anchor` с одинаковым `page_index`, но `segment_index: 0` (левая кол.) и `1` (правая кол.) | — | Обе рамки подсвечиваются одновременно на одной странице | ABB рисует 2 прямоугольника; `reading_order` блока остаётся единственным |

---

## 5. Устойчивость ID и проверяемый алгоритм повторного сопоставления

В док. 17 §3.2 была указана только цель стабильности ID. Ниже — **предлагаемый детерминированный алгоритм** (`PROPOSED`, `P1`) для BRN при выпуске `package_revision: N -> N+1` и правила проверки `id-aliases.json`:

### 5.1. Пятипроходный алгоритм сопоставления (`old_blocks` ↔ `new_blocks`)
Нормализация текста `norm(s)`: NFKC, `ё → е`, нижний регистр, схлопывание пробелов и мягких переносов.
1. **Проход 1 — Точное совпадение (1:1):** одинаковые `kind` + одинаковый `quote_hash(norm(effective_text))` + одинаковый `page_index` + перекрытие `bbox` **`IoU >= 0.50`** → **сохранить `old_id`** (alias не нужен).
2. **Проход 2 — Сдвиг OCR / мелкие правки (1:1):** одинаковый `kind` + `page_index` (или `±1` стр.) + **`IoU >= 0.60`** + токен-сходство `Jaccard >= 0.70` (или `numbering_label` совпадает для `formula`/`table`/`heading`) → **сохранить `old_id`**, зафиксировать смену `quote_hash` в `state_history`.
3. **Проход 3 — Обнаружение разделения (1 → N, `split`):** один `old` имеет `containment(old, new_i) >= 0.40` с `>= 2` новыми блоками одного `kind`, суммарно покрывающими `>= 0.75` области `old` → всем `new_i` присвоить **новые ID**, в `id-aliases.json` записать `N` строк `(old_id -> new_id_i, reason: "split", confidence)`.
4. **Проход 4 — Обнаружение объединения (N → 1, `merge`):** `>= 2` старых блоков имеют `containment(old_i, new) >= 0.40` с одним `new`, покрывая `>= 0.75` его области → присвоить `new` **новый ID** (либо сохранить доминирующий при политике BRN), записать `N` строк `(old_id_i -> new_id, reason: "merge", confidence)`.
5. **Проход 5 — Несопоставленные остатки:** новые блоки получают новые ID; исчезнувшие `old_id` **не переиспользуются** (аудит в `corrections-summary.jsonl`; при ошибочной потере — `processing_state: "RECONCILIATION_ORPHANED"`).

### 5.2. Дополнительные инварианты `id-aliases.json` (`REQUIRED` для `draft-2`)
- `from_revision < to_revision` (в схеме сейчас не проверяется!).
- `old_id != new_id` (запрет тривиальных самоссылок).
- **Запрет циклов** в объединённом графе алиасов между ревизиями (напр. `A -> B -> A`).
- **Цепочки ревизий (`rev1 -> rev2 -> rev3`):** ABB разрешает алиасы транзитивно до актуального `node_id` (при `split` предлагает выбор пользователю вместо молчаливой привязки к случайному куску).
- **Непротиворечивость `p{page}_b{idx}`:** в док. 17 §3.1 написано *«запрещено»*, а в §13.3 стоит `WARN_LEGACY_SEQUENTIAL_IDS`. Предлагаемое разграничение: **`REJECT`** для новых `production`-пакетов `format_version >= 1.0.0`, **`WARN`** только в режиме совместимости с legacy M0.2.

---

## 6. Согласованность `StatusEnvelope` и статусов A2–A3

### 6.1. Матрица допустимости комбинаций (`PROPOSED`, `P0`)

| `reliability_status` | Допустимые `processing_state` | Обяз. `human_verification.status` | Правило / проверка |
| :--- | :--- | :--- | :--- |
| **`CHECKED`** | **Только** `PROCESSED` | **Только** `confirmed` *(и `verified_at != null`!)* | `CHECKED` + любая техн. ошибка / `not_reviewed` / `rejected` → **`REJECT_INVALID_STATUS_INVARIANT`** (`A2`) |
| **`RECOGNIZED`** | `PROCESSED` | `not_reviewed` \| `needs_review` | При `rejected` — **запрещено** (`REJECT` / должно перейти в `UNCERTAIN` или `RECONSTRUCTED`) |
| **`RECONSTRUCTED`** | `PROCESSED` | `not_reviewed` \| `confirmed` \| `needs_review` | Требует `raw_text` или записи в `source-mapping.json → flow[]` (`WARN` если нет) |
| **`UNCERTAIN`** | `PROCESSED` \| `OCR_REQUIRED` \| `EXTRACTION_ERROR` \| `OCR_ERROR` \| `NOT_PROCESSED` \| `RECONCILIATION_ORPHANED` | любой *(кроме противоречия)* | Безопасное состояние для всех сомнительных/необработанных объектов |
| **`LOST`** | `PROCESSED` \| `NOT_PROCESSED` *(с `note` о дефекте оригинала!)* | `confirmed` \| `needs_review` *(предложение: не ставить `LOST` чисто автоматически!)* | **`A3`:** `LOST` + `EXTRACTION_ERROR`/`OCR_ERROR` → **`REJECT_INVALID_STATUS_INVARIANT`** (техническая ошибка не равна дефекту оригинала!) |

Дополнительно для `auto_check`: при `status: "passed"` массив `checks[]` не должен быть пустым (`WARN` / правило валидатора), а `checked_at` не может быть `null`.

### 6.2. Расхождение в `passport/metadata.json` и `relations.json` (`P0`)
Оба файла сейчас используют legacy-enum `verificationStatus: "verified" | "unverified" | "ambiguous"` **без** разделения `auto_check` и `human_verification` (`A2`). В примере № 2 (`passport/metadata.json`) стоит `verification_status: "verified"` при `human_verified: false`!  
**Предложение для `draft-2`:** в `passport/metadata.json` заменить `"verified"` на явные значения **`"auto_extracted"` | `"human_confirmed"` | `"unverified"` | `"ambiguous"`** (либо добавить `human_verification` рядом) — тогда никто в ABB не покажет зелёный значок «проверено человеком» без реальной проверки!

---

## 7. Аудит политики `x_*` и `additionalProperties`

Автоматическая проверка всех 13 схем выявила **реальное расхождение** с заявлением док. 17 §9.4:

- **`patternProperties: { "^x_[a-z0-9_]+$": {} }` добавлен ТОЛЬКО на корневые объекты и элементы массивов верхнего уровня**, но **отсутствует** на всех вложенных объектах:
  - `package-meta.schema.json`: `producer`
  - `book-source.schema.json`: `list_meta`, `dehyphenation_edits[]`, `structure_ref`
  - `common.defs.schema.json`: `pageAnchor`, `regionAnchor`, `textAnchor`, `autoCheck`, `humanVerification`, `statusEnvelope`
  - `passport-metadata.schema.json`: `bibliographic`, `other_identifiers[]`, `publication_types[]`, `subject_domains[]`, `bibliographic_classifications[]`, `reconstruction_passport`
  - `tables.schema.json`: `rows[][]` (`TableCell`)
  - `formulas.schema.json`: `variables[]`
  - `source-mapping.schema.json`: `source`, `flow[]`, `state_history[]`
  - `id-aliases.schema.json`: `aliases[]`
  - `readiness-report.schema.json`: `metrics_groups`, `consumer_warnings[]`, `metricGroup`
- **Предложение для `draft-2` (`SD-03`):**
  1. Последовательно добавить `patternProperties: { "^x_[a-z0-9_]+$": {} }` **на все** расширяемые объекты (или **только** на корневые/entity-объекты — и честно записать это в §9.4!).
  2. Закрепить префиксы пространств имён: `x_brn_*`, `x_abb_*`, `x_ext_*`, `x_vendor_*`.
  3. Добавить лимиты защиты парсера: макс. глубина вложенности `x_*` (напр. `6`) и макс. размер значения (напр. `64 КБ`), чтобы расширение не раздувало `.bpkg`.
  4. Ключи без префикса `x_`, неизвестные данной версии схемы, — см. критическое правило `MINOR`-версионирования в §8 ниже!

---

## 8. Правила версионирования и обратной совместимости

### 8.1. Найденное противоречие (`P0`): `additionalProperties: false` vs `MINOR`-обновление
Если в `v1.1.0` (`MINOR`) в `book-source.json` появится новое *опциональное стандартное поле* (без префикса `x_`), то старый ABB (валидирующий по схеме `1.0.0` с `additionalProperties: false`) **отклонит валидный `MINOR`-пакет** с `REJECT_SCHEMA_INVALID`! Это нарушает SemVer.

**Предлагаемое решение для `draft-2`:**
- Ввести **два режима валидации** по соотношению `(pkgMajor.pkgMinor)` и `(abbSupportedMajor.abbSupportedMinor)`:
  1. **`pkgMajor != abbSupportedMajor`:** жёсткий отказ (`REJECT_UNSUPPORTED_VERSION`).
  2. **`pkgMajor == abbSupportedMajor` и `pkgMinor <= abbSupportedMinor`:** **строгая** проверка схемы (`additionalProperties: false` ловит опечатки в ключах).
  3. **`pkgMajor == abbSupportedMajor` и `pkgMinor > abbSupportedMinor`:** **толерантная** проверка — проверяются все известные поля, обязательные типы и `if/then`-инварианты, а неизвестные *необязательные* поля пропускаются с `WARN_NEWER_MINOR_FIELD` (и сохраняются в сыром виде/журнале приёмки, не ломая сборку!).

### 8.2. Разделение трёх версий (`P2`)
| Поле | Что версионирует | Правило проверки в ABB |
| :--- | :--- | :--- |
| `package-meta.format_version` | Весь контракт `Production BookPackage` | `pkg.MAJOR == abb.supportedMajor` (+ режим `MINOR` выше) |
| `<file>.schema_version` | Конкретный JSON-файл *(может отставать в пределах `MAJOR`)* | `file.MAJOR == format.MAJOR` *(для M0.2 файлов — независимый `M0.2 1.x`)* |
| `manifest.min_runtime_version` | Минимальная версия рантайма ABB | **`abb_runtime_version >= min_runtime_version`** (SemVer-сравнение, а **не** равенство `MAJOR`, как неточно указано в док. 17 §13.1!) |

---

## 9. Минимальный набор автоматических тестов приёмки `.bpkg` (`TC-01..TC-24`)

| ID | Сценарий теста (фикстура ZIP) | Ожидаемый результат |
| :-: | :--- | :--- |
| `TC-01` | Корректный `minimal` с `source.pdf`, полным текстом, `page-map`, `passport` (без ISBN/ББК/УДК) | **PASS** (`WARN_MISSING_OPTIONAL_METADATA` допустим) |
| `TC-02` | Корректный `full` (таблицы с ячейками/единицами/примечаниями, формулы, кропы, `catalog`, `source-mapping`) | **PASS** |
| `TC-03` | Корректный `extended` (доп. PDF, `corrections-summary.jsonl`, `relations`, `concepts`, `indexes`) | **PASS** |
| `TC-04` | Пакет без `source.pdf` (или legacy `compact`) | **REJECT** (`REJECT_MISSING_SOURCE_PDF`) |
| `TC-05` | `.brn-workspace.zip` (`package_kind: "workspace_archive"`) | **REJECT** (`REJECT_WORKSPACE_ARCHIVE`) |
| `TC-06` | ZIP с `../evil.json`, `/abs.json`, `a\b.json` или дубликатом записи | **REJECT** (`REJECT_UNSAFE_ZIP`) |
| `TC-07` | Zip-bomb (`DEFLATE` ratio `> limit`) | **REJECT** (`REJECT_UNSAFE_ZIP`) |
| `TC-08` | `source.pdf` сжат методом `DEFLATE` | **WARN** / **REJECT** *(зависит от `SD-05`)* |
| `TC-09` | Несовпадение `sha256` или лишний файл вне `package-integrity.json` / self-hash | **REJECT** (`REJECT_INTEGRITY_MISMATCH`) |
| `TC-10` | `manifest.source_pdf_sha256 != provenance/sources.json[primary].sha256` | **REJECT** (`REJECT_INTEGRITY_MISMATCH`) |
| `TC-11` | `text_truncation_policy: "excerpt_320"` или отсутствует `book-source.json` | **REJECT** (`REJECT_TRUNCATED_TEXT` / `REJECT_MISSING_REQUIRED_FILE`) |
| `TC-12` | `capabilities: ["tables_structured"]`, но `structures/tables.json` отсутствует | **REJECT** (`REJECT_CAPABILITY_MISMATCH`) |
| `TC-13` | `production_readiness: "working"` без флага `--allow-working` / с флагом | **REJECT** / **PASS + banner** (`OD-06`) |
| `TC-14` | `reliability_status: "CHECKED"` при `human_verification.status: "not_reviewed"` | **REJECT** (`REJECT_INVALID_STATUS_INVARIANT`) |
| `TC-15` | `reliability_status: "LOST"` при `processing_state: "OCR_ERROR"` | **REJECT** (`REJECT_INVALID_STATUS_INVARIANT`) |
| `TC-16` | Нераспознанная формула в `full` (`math_format: "none"`) **без** `asset_crop_path` / **с** кропом | **REJECT** (`REJECT_MISSING_FALLBACK_CROP`) / **PASS** |
| `TC-17` | Нераспознанная формула в `minimal` (заглушка `entry_present: false`, `anchors[]`, опц. кроп) | **PASS** (объект не потерян!) |
| `TC-18` | Вырожденный `bbox` `[0.5, 0.2, 0.5, 0.8]` или значение `1.05` / `page_index == page_count` | **REJECT** (`REJECT_INVALID_BBOX`) |
| `TC-19` | Страницы с `rotation_deg = 0/90/180/270` и ненулевым `crop_box` (тесты `T1..T7`) + multi-region (`T8..T9`) | **PASS** (точные пиксельные рамки) |
| `TC-20` | Дубль `node_id` / `reading_order` или битый `parent_node_id` / `toc.json → node_id` | **REJECT** (`REJECT_DUPLICATE_OR_BROKEN_ID`) |
| `TC-21` | `package_revision: 2` (`full`) с `id-aliases.json`: корректный vs цикл `A->B->A` / `from >= to` | **PASS** / **REJECT** |
| `TC-22` | Поле `x_vendor_note` на объекте vs опечатка `bok_id` в `package-meta.json` (`1.0.0`) | **PASS (`WARN`)** / **REJECT** |
| `TC-23` | `format_version: "1.2.0"` с новым необязательным полем при ABB `1.0.0` vs `2.0.0` | **PASS (`WARN_NEWER_MINOR_FIELD`)** / **REJECT** |
| `TC-24` | Импорт отдельного слоя переводов ABB поверх `book-source.json` (`en` + `de` для одного `node_id`) | **PASS** (`effective_text`, `anchors`, `source.pdf` неизменны) |

---

## 10. Будущее расширение: многоязычное чтение ABB (`PROPOSED`, вне обязательного ядра BRN v1.0)

**Принципиальная граница (`REQUIRED`):** BRN **не обязан** производить переводы. Переводы создаются **ABB** или внешней подключённой системой перевода и хранятся **отдельно** от оригинальной реконструкции книги (5-я сущность рядом с оригиналом, реконструкцией, данными читателя и ответами ИИ).

### 10.1. Что уже заложено в v1.0 (достаточно для старта)
- **Исходный язык книги:** `manifest.language`, `manifest.languages[]`, `passport/metadata.json → bibliographic.original_language`, `additional_languages[]`, `writing_direction`.
- **Язык отдельного блока:** nullable `content/book-source.json → blocks[].language` *(предложение: добавить BCP 47 проверку и опциональный `writing_direction` override для смешанных вставок, напр. арабская/еврейская цитата в русском тексте)*.

### 10.2. Проектная модель слоя переводов (собственность ABB, **НЕ** внутри обязательного BRN `.bpkg` v1.0)
Отдельный пакет/таблицы `Room` (`translation_sets` + `block_translations`):
- **`translation_sets`** (`translation_set_id`, `book_id`, `source_pdf_sha256`, `source_lang`, `target_lang` BCP 47, `translator_kind`: `"human"|"machine"|"hybrid"`, `provider_name`, `created_at`, `label`).
- **`block_translations`** (`translation_set_id`, `source_node_id`, `target_lang`, `translated_text`, `source_quote_hash`, `verification_status`: `"unreviewed"|"human_confirmed"|"needs_review"`, `updated_at`).
- **Несколько переводов одного блока:** первичный ключ `(translation_set_id, source_node_id)` допускает одновременно `en (machine)`, `en (human)`, `de (machine)` для одного `node_id`!
- **Сохранение структуры и оригинала:** переводы ссылаются на `source_node_id` и **никогда** не перезаписывают `effective_text`, `raw_text`, `reading_order`, `parent_node_id`, `toc.json` и `anchors[]`.
- **Защита от устаревания:** при обновлении `.bpkg` ABB сверяет `source_quote_hash` (через `id-aliases.json` при смене ID) и помечает изменённые абзацы как `stale_translation`.
- **Исключение для печатных билингв (`EXT`, не v1.0):** если сама *бумажная книга* изначально напечатана на двух языках (параллельный текст), оба языка являются оригиналом и входят в `book-source.json` с разными `blocks[].language` (+ опциональная связь `parallel_of` в `relations.json`).

**Обоснование, почему переводы не добавляются в обязательный BRN v1.0:** переводы являются производным слоем, зависят от выбора читателя/задачи, могут обновляться независимо от реконструкции оригинала и не должны утяжелять производственный контракт `.bpkg`.

---

## 11. Конкретные предложения правок для следующей редакции (`17 draft-2` и схемы)

*(Ни одна правка ниже **ещё не применена** — требуется рассмотрение владельцем):*

1. **`book-source.schema.json` + док. 17 §2.8 / §11:** заменить `structure_ref.available` на `entry_present` + `parse_state`, сделать `file` nullable при `entry_present: false`, добавить BCP 47 паттерн на `blocks[].language` и опциональный `writing_direction`, согласовать обязательность `raw_text`/`semantic_*`.
2. **`package-meta.schema.json` + док. 17 §7 / §11:** добавить `"formulas_structured"` в пример `full` (или явно определить правило заглушек), закрыть ключи `paths`, добавить `if/then` обязательных `capabilities` по `completeness_tier`.
3. **`common.defs.schema.json` + док. 17 §6:** усилить `statusEnvelope` (`CHECKED => processed & confirmed & verified_at!=null`; `LOST` не совместим с `OCR_ERROR`/`EXTRACTION_ERROR`); в `passport/metadata.json` заменить `"verified"` на `"auto_extracted"` / `"human_confirmed"`.
4. **`id-aliases.schema.json` + док. 17 §3:** описать 5-проходный алгоритм §5.1, запретить `from_revision >= to_revision`, `old_id == new_id` и циклы; разграничить `REJECT` (новые пакеты) vs `WARN` (legacy M0.2) для `p{page}_b{idx}`.
5. **`page-map.schema.json` + док. 17 §4:** зафиксировать сырой PDF User Space (bottom-left, pre-`/Rotate`) для `media_box`/`crop_box`, правило обрезки по `crop_box` и эталонные тесты `T1..T9`.
6. **Новые схемы `EXT` (или явное `OUT_OF_SCOPE_V1_0`):** решить судьбу `concepts.json`, `indexes.json`, `corrections-summary.jsonl`, `quality-report.json` и снять неоднозначность корня `relations-ext.schema.json`.
7. **Политика `x_*` и `MINOR`-совместимость:** добавить `patternProperties: "^x_[a-z0-9_]+$"` на все расширяемые вложенные объекты (или честно сузить область действия в §9.4), ввести 3-режимное правило SemVer из §8.1 и исправить проверку `min_runtime_version` на `>=`.
8. **Многоязычный задел ABB:** закрепить слой переводов как **отдельную** схему/таблицу ABB (`§10.2`), не добавляя переводы в обязательный BRN v1.0.
