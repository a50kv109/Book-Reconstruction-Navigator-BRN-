# Журнал согласованных изменений контракта BRN ↔ ABB (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории BRN (после утверждения):** `docs/02_BOOKPACKAGE/BRN_ABB_CHANGELOG.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL`

## `[1.0.0-rc.1]` — Согласование Stage 1 BRN ↔ ABB Draft rev. 2 *(ожидает утверждения)*

### Контекст
- Проверены два реальных пакета Stage 1 (`production_lite + minimal` с `search.db` и без неё) в изолированной песочнице `ABB_SANDBOX` против upstream ABB (`4c4f97e7bec30d3b806a464e74c8ee30e93fef07`).
- Зафиксирован полный разбор в `ABB_SANDBOX/BRN_ABB_CONTRACT_RECONCILIATION.md` и план в `ABB_SANDBOX/BRN_ABB_JOINT_INTEGRATION_PLAN.md`.

### Запланированные согласованные изменения (не применены до утверждения)
- **Решения Q1–Q6:**
  - **Q1:** раздельное обязательное хранение `package_variant` и `completeness_tier`.
  - **Q2:** разделение `production_readiness` (`"production" | "working"`) и `reconstruction_state` (`"complete" | "partial_ocr_required" | "ocr_required" | "incomplete"`).
  - **Q3:** `text_anchor` с полным 64-hex SHA-256 от точного UTF-8 `raw_text`, `quote_hash_algorithm: "sha256_exact_utf8"`, `source_block_id`, `segment_index`.
  - **Q4:** `structure_ref` (`entry_present: false`, `parse_state: "absent"`) для неструктурированных таблиц/формул в `minimal`; `asset_refs[]` + `caption` для иллюстраций; отсутствие фиктивных структур.
  - **Q5:** `search.db` опциональна (`OD-03`), при включении документирована схема FTS5 v1.1.0 (`metadata`, `documents`, `search_fts`) и capability `"search_fts5"`.
  - **Q6:** сквозная поддержка `^x_[a-z0-9_]+$` на всех расширяемых объектах, строгий отказ при неизвестных обязательных `capabilities[]`, толерантность только к новым необязательным полям внутри одного `MAJOR`.
- **Выравнивание форматов между станками:**
  - `schema_version` для контентных/мета-файлов (при сохранении `format_version` в `package-meta.json`);
  - `effective_text` + сохранение `raw_text`; явный не-nullable `role_tag`;
  - 4-компонентный `StatusEnvelope` (`reliability_status` + UPPERCASE `processing_state` + `auto_check` + `human_verification` с сохранением `basis_source_id`);
  - честный `media_box: pdfBox | null` без копирования `crop_box`;
  - пустые массивы классификации вместо фиктивного `"unknown"`;
  - устойчивые детерминированные `node_id` с поддержкой совместимости / таблицы соответствия;
  - приведение `passport/metadata.json`, `provenance/sources.json` и `reports/readiness-report.json` (с сохранением 7 групп счётчиков BRN) к единой схеме.

## `[0.1.0-m1.5]` — Базовое состояние перед согласованием
- Замороженный базовый слой M0.2 v1.0.0 (`manifest`, `classification`, `toc`, `nodes`, `relations` `[]`, `package-integrity`, `source.pdf`, `search.db` v1.1.0).
- Начальная реализация BRN Stage 0 + Stage 1 (`productionTypes.ts`, `productionExporter.ts`, `productionValidator.ts` — 61/61 тестов BRN).
