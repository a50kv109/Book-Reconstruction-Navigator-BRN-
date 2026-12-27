# Журнал согласованных изменений контракта BRN ↔ ABB (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории BRN (после утверждения):** `docs/02_BOOKPACKAGE/BRN_ABB_CHANGELOG.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL`

## `[1.0.0-rc.1]` — Согласование Stage 1 BRN ↔ ABB Draft rev. 2 *(ожидает утверждения; Q1–Q6 не финализированы)*

### Контекст
- Проверены два реальных пакета Stage 1 (`production_lite + minimal` с `search.db` и без неё) в изолированной песочнице `ABB_SANDBOX` против upstream ABB (`4c4f97e7bec30d3b806a464e74c8ee30e93fef07`).
- Зафиксированы уточнения перед утверждением в `ABB_SANDBOX/BRN_ABB_JOINT_INTEGRATION_PLAN.md` и `ABB_SANDBOX/BRN_ABB_CONTRACT_RECONCILIATION.md`.

### Запланированные согласованные изменения (не применены до утверждения)
- **Решения Q1–Q6 *(предложены к утверждению владельцем)*:**
  - **Q1:** два обязательных независимых поля `package_variant` и `completeness_tier`.
  - **Q2:** разделение `production_readiness` (`"production" | "working"`) и `reconstruction_state` (`"complete" | "partial_ocr_required" | "ocr_required" | "incomplete"`).
  - **Q3 и Q3a (`raw_text_hash` vs `quote_hash` и выбор текстового слоя):** явное разделение блочного хеша `blocks[].raw_text_hash` (полный 64-hex SHA-256 точного UTF-8 `raw_text`, `computeFullQuoteHash`) и фрагментного `text_anchor.quote_hash` (64-hex SHA-256 среза `[char_start, char_end)` с `quote_hash_algorithm: "sha256_exact_utf8"`, **обязательным `target_text_layer: "raw_text" | "effective_text"`** без значения по умолчанию и без тихой автоподмены слоёв, опц. `source_block_id`, `segment_index`); при `raw_text === null` допускается явный `target_text_layer: "effective_text"`; сохранение legacy `32-hex` в M0.2 `nodes.json`.
  - **Q4:** `structure_ref` (`entry_present: false`, `parse_state: "absent"`) для неструктурированных таблиц/формул в `minimal`; `asset_refs[]` + `caption` для иллюстраций; отсутствие фиктивных структур.
  - **Q5:** `search.db` опциональна (`OD-03`), при включении документирована схема FTS5 v1.1.0 (`metadata`, `documents`, `search_fts`) и capability `"search_fts5"`.
  - **Q6:** сквозная поддержка `^x_[a-z0-9_]+$` на всех расширяемых вложенных объектах схем ABB, строгий отказ при неизвестных обязательных `capabilities[]`, толерантность только к новым необязательным полям внутри одного `MAJOR`.
- **Выравнивание форматов и архитектурные уточнения:**
  - принцип **«Один источник — множество производных продуктов»** и независимость контракта `.bpkg` от конкретного производителя и UI (для ABB, математических/инженерных сред, тренажёров, каталогов и ИИ-агентов);
  - `schema_version` для контентных/мета-файлов (при сохранении `format_version` в `package-meta.json`);
  - `effective_text` + сохранение `raw_text`; явный не-nullable `role_tag`;
  - 4-компонентный `StatusEnvelope` с односторонней импликацией **`CHECKED => PROCESSED + confirmed + verified_at != null`**, матрицей отклонения противоречий статусов и сохранением `basis_source_id`;
  - честный `media_box: pdfBox | null` без копирования `crop_box`;
  - пустые массивы классификации вместо фиктивного `"unknown"`;
  - **7 единых правил жизненного цикла `node_id`** в рамках **Page-Anchored Book Model**: детерминированный `rev 1` на `(entity_kind, page_index, quantized_bbox, structural_key)`, сохранение при опечатках OCR и межстраничном переезде при `score_1 - score_2 >= 0.15`, **новый ID** как для `split (1→N)`, так и для **`merge (N→1)`** в `navigation/id-aliases.json`, **запрет** авто-сохранения ID при неоднозначности (`UNCERTAIN` + `needs_review`) и **запрет** авто-переноса закладок при неоднозначном сопоставлении / неразрешённом `split`;
  - задел (`DEFERRED`) под опциональный `Typography Profile` (`font_catalog`, `page_typography`, `block_typography`) и модель **`Book Processing Profile` / `Demand-Driven Reconstruction`** (без отбрасывания надёжно извлечённых данных BRN);
  - приведение `passport/metadata.json`, `provenance/sources.json` и `reports/readiness-report.json` (с сохранением 7 групп счётчиков BRN) к единой схеме.

## `[0.1.0-m1.5]` — Базовое состояние перед согласованием
- Замороженный базовый слой M0.2 v1.0.0 (`manifest`, `classification`, `toc`, `nodes`, `relations` `[]`, `package-integrity`, `source.pdf`, `search.db` v1.1.0).
- Начальная реализация BRN Stage 0 + Stage 1 (`productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts` — 61/61 тестов BRN).
