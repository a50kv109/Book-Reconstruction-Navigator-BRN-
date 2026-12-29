# Независимый технический аудит `BPKG v1.0.0 PROPOSAL`

> **Статус документа:** `AUDIT REPORT / READ-ONLY`  
> **Объект аудита:** каталог `BPKG_V1_0_0_PROPOSAL/` (7 JSON-схем Draft 2020-12, 4 спецификации, `VALIDATION_REPORT.md`, 6 каталогов примеров)  
> **Среда проверки:** Node.js `v22.24.0`, Python `sqlite3 3.40.1`, `Ajv2020` (`strict: true` и `strict: false`), `ajv-formats`  
> **Вердикт:** **`AUDIT REQUIRES CORRECTIONS`**

---

## 1. Общий результат

Проект контракта `BPKG v1.0.0` архитектурно зрелый, устраняет ключевые системные конфликты между реальным выводом BRN и черновиком ABB Draft rev. 2 (`media_box: null`, `publication_types: []`, `role_tag: null`, `ocr_required`, `corrupted_text_layer`, разделение автопроверки и человека, единый `StatusEnvelope`, запрет `"checked"`), и **полностью покрывает** реальный пакет BRN `book_15d6c47d88431813` после 4 минимальных переименований/дополнений.

Однако **утверждать контракт в текущем виде нельзя**: независимая проверка выявила реальные дефекты строгой компиляции Draft 2020-12, обходы правила `A6` (единого `%` готовности), отсутствие ряда `if/then`-инвариантов, противоречия между документацией и схемами, рассинхрон метрик в 2 из 5 валидных наборов примеров и эмпирическую ошибку обработки украинского ASCII-апострофа в `search.db` (`buildSafeFtsQuery`).

---

## 2. Что фактически проверено

1. **Все 7 JSON-схем Draft 2020-12** (`common.defs.schema.json` + 6 производственных схем):
   - компиляция в `Ajv2020({ strict: true })` и `Ajv2020({ strict: false })`;
   - 13 целевых негативных/пограничных проб (обход `A6`, `x_*`, пустые/пробельные строки, `if/then`, `MINOR`-расширения, невалидная геометрия).
2. **Все примеры** в `BPKG_V1_0_0_PROPOSAL/examples/`:
   - 30 валидных JSON (5 наборов × 6 файлов) на соответствие схемам **и** на внутреннюю согласованность данных;
   - 7 негативных JSON-фикстур на точный список ошибок `Ajv2020` (+ проверка статуса 8-й фикстуры `bad_checksum.package-integrity.json`).
3. **Реальный пакет BRN `book_15d6c47d88431813.production_lite_minimal.bpkg`** (прямая сборка из `examples/fixtures/intro_mechanics_test_book.pdf`, 24 стр., 283 блока, 842 якоря), **включая** вариант `no_search`:
   - структура ZIP (21 запись), методы сжатия (`STORE = 0` vs `DEFLATE = 8`), `package-integrity.json`, тройная сверка SHA-256;
   - сырая проверка против `BPKG v1.0.0` с группировкой по уникальным корневым причинам;
   - временное in-memory 4-правильное преобразование с проверкой потери данных;
   - полная проверка ссылочной целостности (`page-map`, `parent_node_id`, `caption_node_id`, `toc_navigation`, `raw_text_hash`, `quote_hash`, `bbox`, `reading_order`, `human_verification.status`, `search.db`).
4. **Реальный тест `search.db` (SQLite FTS5 `v1.2.0`)**:
   - чтение реального `search.db` (`237` док.) через Node `node:sqlite` и Python `sqlite3 3.40.1`;
   - синтетический многоязычный набор (`ru` `ё`/`е`, `uk` `і`/`ї`/`є`/`ґ`, 3 варианта апострофа `'`, `’`, `ʼ`, дефисы и перенос строки, математика/греческий, фразы, BM25, исключение `running_header`, защита от FTS5-инъекций).
5. **Перекрёстная сверка документации** (`BPKG_V1_0_0_CONTRACT_PROPOSAL.md`, `BPKG_V1_0_0_FIELD_MAPPING.md`, `BPKG_V1_0_0_COMPATIBILITY_POLICY.md`, `BPKG_V1_0_0_SEARCH_DB_SPEC.md`, `VALIDATION_REPORT.md`, `docs/13_STAGE3/BPKG_V1_CONTRACT.md`) со схемами и исходным кодом BRN (`productionExporter.ts`, `searchIndexBuilder.ts`, `textNormalizer.ts`).

---

## 3. Сводка выявленных дефектов

| ID | Критичность | Область | Суть дефекта |
| :--- | :---: | :--- | :--- |
| **AUD-01** | **Блокер** | Схемы (`strict: true`) | `book-source.schema.json` (через `common.defs.schema.json#/allOf/0/if/properties/human_verification`) и `readiness-report.schema.json` (`#/not/anyOf/0`) **не компилируются** в `Ajv2020({ strict: true })` |
| **AUD-02** | **Блокер** | Правило `A6` | Запрет `overall_percent` / `total_score` действует только в корне `readiness-report.json`: **`metrics.source_integrity.overall_percent = 95`** и **`x_overall_percent = 95`** проходят схему |
| **AUD-03** | **Высокий** | `search.db` (`uk`) | `buildSafeFtsQuery` (`src/lib/bpkg/searchIndexBuilder.ts:85`) **удаляет ASCII-апостроф `'`**: `пам'ять` и `об'єкт` не находятся через FTS5 (только медленный `LIKE`, `rank=10`), а **`м'який` против `м’який` в тексте даёт 0 совпадений** |
| **AUD-04** | **Высокий** | Политика vs Схемы | `COMPATIBILITY_POLICY.md` называет `capabilities` и `classification.source` «открытыми словарями», но в схемах они заданы **закрытым `enum`** — пакет `1.1.0` с новым значением падает в `Ajv2020` |
| **AUD-05** | **Высокий** | Целостность инвариантов | Отсутствуют `if/then`-проверки: `production_readiness: "ready"` при `ocr_candidate_pages: 3`; `search_db_included: false` при `"search_db"` в `capabilities`; `production_lite` + `completeness_tier: "full"`; `ORIGINAL_COVER` с `has_original_pdf_cover: false` и `asset_path: null`; `primary_original` с `sha256: null`, `size_bytes: null`, `page_count: null` |
| **AUD-06** | **Средний** | `StatusEnvelope` | `reviewer: "   "` (одни пробелы) проходит `minLength: 1` при `human_verification.status = "confirmed"` |
| **AUD-07** | **Средний** | `x_*` политика | `diagnostics.missing_page_gaps[]` (`readiness-report.schema.json:70-77`) не имеет `patternProperties: { "^x_[a-z0-9_]+$": {} }` и отклоняет `x_note`, вопреки утверждению `COMPATIBILITY_POLICY.md:7` |
| **AUD-08** | **Средний** | Примеры | Рассинхрон метрик в `examples/full_valid/` (`blocks = 4`, но `readiness-report` пишет `total_nodes = 1`, `formulas/tables/figures = 0`) и `examples/empty_arrays/` (`blocks = 0`, но `readiness-report` пишет `total_nodes = 1`, `paragraphs = 1`) |
| **AUD-09** | **Низкий** | Документация | В `VALIDATION_REPORT.md:23` указано отсутствие только `source_pdf_sha256` в `missing_required.book-source.json`, фактически отсутствуют 3 поля (`source_pdf_sha256`, `text_truncation_policy`, `quote_hash_policy`). В `CONTRACT_PROPOSAL.md:59` завышено описание `contains` в `sources.schema.json`. В `common.defs.schema.json:7` не используется `$defs/semver`. |
| **AUD-10** | **Низкий** | `FIELD_MAPPING.md` | Формула вычисления `reliability_status` в ABB (`FIELD_MAPPING.md:61`) не покрывает `human_verification.status = "rejected"` и `processing_state = "failed" | "not_processed"` |

Подробные доказательства по каждому пункту — в `BPKG_V1_0_0_SCHEMA_AUDIT.md` и `BPKG_V1_0_0_BRN_COMPATIBILITY_AUDIT.md`.

---

## 4. Ограничения аудита (зафиксированы честно)

1. **Бинарник `book_5a1235f128f9df15.production_lite_minimal.bpkg` (`Посібник_динаміка.pdf`, 248 стр., 3 999 блоков) отсутствует** в данном контейнере. Прямой прогон на нём не выполнялся; утверждать его 100%-ную проверку нельзя.
2. **В репозитории ABB пока отсутствует `.bpkg`-импортёр** и Android-код сборки (интерфейс — React-прототип над `DEMO_BOOK`). Совместимость проверялась против схем и типов ABB, а не сквозного Android-приложения.
3. **В `/app/applet` отсутствует каталог `.git`** — невозможно проверить коммит/diff средствами git (целостность read-only подтверждена тем, что файлы создавались исключительно внутри `BPKG_V1_0_0_PROPOSAL/AUDIT/`).
4. **OCR-движки в контейнере отсутствуют** (`OcrFallbackProvider` возвращает `available: false`), поэтому сценарии с реальным OCR-текстом не проверялись.
5. **Опечатка в задании:** в п. 5.5 формулировки задания упомянуто имя `print_page_label`; фактическое имя поля и в коде BRN, и во всех схемах предложения — **`printed_page_label`**.

---

## 5. Итоговый вердикт

**`AUDIT REQUIRES CORRECTIONS`**

Причины: наличие 2 ошибок компиляции `Ajv2020({ strict: true })`, обход запрета `A6` во вложенных `metrics.*` и `x_*`, противоречие между политикой «открытых словарей» и закрытыми `enum`, отсутствие базовых `if/then`-инвариантов, рассинхрон примеров `full_valid`/`empty_arrays` и реальная проблема с украинским ASCII-апострофом в `search.db`. Контракт **не требует перепроектирования** — достаточно точечных правок, перечисленных в `BPKG_V1_0_0_FINAL_READINESS.md`, и принятия 3 решений владельца (`BPKG_V1_0_0_OWNER_DECISIONS.md`).
