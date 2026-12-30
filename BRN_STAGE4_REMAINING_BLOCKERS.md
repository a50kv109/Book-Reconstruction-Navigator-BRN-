# BRN — STAGE 4: Оставшиеся блокеры и вопросы владельцу
## BRN Stage 4 Remaining Blockers (Category D & External Dependencies)

> **Принцип остановки:** Всё, что требует изменения контракта `BPKG v1.0.0`, замороженных схем M0.2, архитектуры ABB или недоступных артефактов, **сознательно остановлено** и не подменялось временными обходными решениями.

---

## 1. Блокеры контракта `BPKG` и согласования с `ABB` (требуется решение владельца)

| ID | Проблема | Почему остановлено в Stage 4 | Что нужно от владельца |
| :--- | :--- | :--- | :--- |
| **`BLK-01`** | **Раскол схем `BPKG_V1_0_0_PROPOSAL` ↔ `ABB_SANDBOX` draft** (`9` ошибок по `passport`, `22` ошибки по `package-meta`) | Нельзя менять схемы в Stage 4; кодовая миграция `format_version → schema_version`, `bibliography` vs `bibliographic`, `system` vs `scheme`, `kind: "page" → "page_anchor"`, `search_db` vs `search_fts5` сломает текущий контракт | Выбрать единую каноническую спецификацию `BPKG v1.0.0` |
| **`BLK-02`** | **Невалидируемое тело `x_*` в `passport-metadata.schema.json`** (`{}` пропускает `overall_percent: 100`, `status: "checked"` и `agent + confirmed`) | Требуется изменение самой JSON Schema `BPKG v1.0.0` (или утверждение companion-схемы `v1.1.0`) | Решить, закрывать ли дыру в `v1.0.0` или выносить структуры в строгие под-схемы `v1.1.0` |
| **`BLK-03`** | **Сквозная передача пользовательского паспорта через API (`research.json`)** | `DualReaderView` → `server.ts` → `bpkgBuilder` **намеренно** не пробрасывает `passportOverrides` от клиента до утверждения серверного хранилища `research.json` (отдельно от `project.json`), прав оператора и `ClaimRevisionEvent` | Утвердить схему хранения `research.json`, `reviewer_kind: "human" | "agent" | "rule"` и решить, включается ли `research.json` / `x_brn_research` в `.bpkg` |
| **`BLK-04`** | **Захардкоженные нули `human_review` в `productionExporter.ts:686-693`** | Нет серверного журнала человеческих решений (`research.json`) | Зависит от **`BLK-03`** |
| **`BLK-05`** | **Коллизия `ui_profile` (`string` в Stage 1 vs `string[]` в M0.2 `classification.schema.json`)** | Нельзя менять замороженную M0.2 схему | Утвердить вариант Stage 3 (`ui_profile[]` в M0.2 + `recommended_reader_preset` + `advisory_only` модули) |
| **`BLK-06`** | **`productionValidator.ts` не требует `missing_fields_policy` и `subtitle`, а `schemaAjvValidator.ts` работает в `strict: false` только по M0.2** | Живой `productionExporter.ts` ещё не пишет `missing_fields_policy` и `schema_version` | Зависит от **`BLK-01`** |
| **`BLK-07`** | **Баги FTS5 `searchIndexBuilder.ts` (ASCII `'`, регистр кириллицы, кросс-апостроф)** | Не входили в тройку локальных исправлений Stage 4; требуют JS/ICU-нормализации и повторного теста на всех 25 кейсах | Выделить отдельную задачу после Stage 4 |
| **`BLK-08`** | **`detectPrintedPageLabels` в `readerBuilder.ts:215`** (видит только префиксы `стр./page/p.`) и `coverage_class: "blank"` vs `"unknown"` | Требует калибровки на реальном корпусе книг | Выделить отдельную задачу после Stage 4 |

---

## 2. Внешние блокеры (отсутствующие артефакты)

| ID | Отсутствующий артефакт | Влияние | Статус |
| :--- | :--- | :--- | :---: |
| **`EXT-01`** | Исходный код **ABB / Android Runtime** (Kotlin/Compose/Room) | Невозможно доказать импорт, отображение паспорта, отсутствие потери неизвестных `x_*` и повторный экспорт | **`BLOCKED`** |
| **`EXT-02`** | Книга **«Машиностроительное черчение», 1987 г.** (`book_5a1235f128f9df15`) | Невозможен реальный сквозной тест на 248-страничном техническом справочнике | **`BLOCKED`** |
| **`EXT-03`** | Исторические фикстуры в `BRN_ABB_SYNC_SANDBOX/BPKG_FIXTURES/` | Подтест `abbAware.test.ts:188-201` пропускает отсутствующие `.bpkg` через `continue` | **`MISSING IN WORKSPACE`** |
| **`EXT-04`** | OCR-движок в BRN (`ocr_engine_executed: false`) | Сканированные и повреждённые страницы не получают распознанный текст | **`NOT IMPLEMENTED`** |
| **`EXT-05`** | Реализация комплектации `production_full` (`bpkgBuilder.ts:225-229`) | В текущем коде доступен только `production_lite + minimal` | **`NOT IMPLEMENTED`** |
