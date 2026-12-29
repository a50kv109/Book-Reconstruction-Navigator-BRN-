# Итоговая готовность `BPKG v1.0.0 PROPOSAL`

> **Статус:** `AUDIT REPORT / READ-ONLY`  
> **Вердикт аудита:** **`AUDIT REQUIRES CORRECTIONS`**

---

## 1. Готовность к утверждению контракта владельцем

**НЕ ГОТОВО к финальному утверждению «как есть».** Перед подписью владельца необходимо закрыть короткий список обязательных правок (без перепроектирования архитектуры) и зафиксировать 3 решения из `BPKG_V1_0_0_OWNER_DECISIONS.md`.

### Обязательные правки (блокеры утверждения)
1. **Починить строгую компиляцию Draft 2020-12 (`AUD-01`):**
   - `common.defs.schema.json`: добавить `"type": "object"` в `statusEnvelope.allOf[0..1].if.properties.human_verification` рядом с `"required": ["status"]`.
   - `readiness-report.schema.json`: переформулировать запрет `A6` так, чтобы схема компилировалась в `Ajv2020({ strict: true })` (либо явно зафиксировать, почему `strictRequired` отключается, и перенести проверку запрещённых ключей в строгий валидатор + `patternProperties`).
2. **Закрыть обход правила `A6` (`AUD-02`):** запретить `overall_percent`, `overall_score`, `readiness_percent`, `total_score`, `quality_percent` не только на корне, но и внутри `metrics.<group>` и `x_*` (в схеме и/или обязательном правиле валидатора + негативных тестах).
3. **Согласовать `COMPATIBILITY_POLICY.md` со схемами (`AUD-04`, `AUD-07`):**
   - добавить `patternProperties: { "^x_[a-z0-9_]+$": {} }` в `diagnostics.missing_page_gaps[]`;
   - определиться с `capabilities` и `classification.bibliographic_classifications[].source` (либо реально сделать открытыми/с `x_*`, либо убрать из текста слово «открытые словари»).
4. **Добавить базовые `if/then`-инварианты (`AUD-05`) и `\\S` для `reviewer` (`AUD-06`):**
   - `production_readiness === "ready"` ↔ `metrics.ocr_status.ocr_candidate_pages === 0`;
   - `search_db_included === false` ↔ `"search_db"` не входит в `capabilities`;
   - `package_variant` ↔ допустимые `completeness_tier`;
   - `cover.origin === "ORIGINAL_COVER"` ↔ `has_original_pdf_cover: true` и не-`null` `asset_path`/`source_pdf_page`;
   - `primary_original` в `sources.schema.json` ↔ не-`null` `sha256`, `size_bytes`, `page_count` (и привести `CONTRACT_PROPOSAL.md:59` в соответствие);
   - `human_verification.reviewer` при `confirmed`/`confirmed_lost` → `pattern: "\\S"` (отсечь строки из пробелов).
5. **Исправить рассинхрон в примерах и документации (`AUD-08`, `AUD-09`, `AUD-10`):**
   - синхронизировать `reports/readiness-report.json` в `examples/full_valid/` (`4` блока: `paragraph/formula/table/figure`) и `examples/empty_arrays/` (`0` блоков);
   - поправить описание `missing_required.book-source.json` в `VALIDATION_REPORT.md:23`;
   - дополнить формулу `reliability_status` в `FIELD_MAPPING.md:61` для `rejected`, `failed`, `not_processed`;
   - удалить неиспользуемый `$defs/semver` из `common.defs.schema.json` (или задействовать его явно).

### Необязательные улучшения (рекомендуются на этапе реализации)
1. **Исправить `buildSafeFtsQuery` (`AUD-03`):** в `src/lib/bpkg/searchIndexBuilder.ts:85` заменять ASCII-апостроф `'` на пробел (а не удалять), либо нормализовать апострофы единообразно — это вернёт украинским словам с `'` полноценный FTS5-поиск и устранит потерю `м'який` против `м’який`.
2. **Уточнить в `BPKG_V1_0_0_SEARCH_DB_SPEC.md`**, что:
   - многословные запросы работают как AND по мешку токенов (не строгая фраза);
   - математические запросы (`F = m·a`) требуют фильтрации/проверки по `LIKE`, чтобы избежать ложных FTS5-совпадений на одиночные буквы `F`, `m`, `a`.
3. **Убрать fallback на `toc_id` или явно зафиксировать правило в `page-map.json`**, когда `toc_navigation[].node_id` указывает на заголовок vs синтетический `toc_*`.
4. **Выполнить прямой прогон на реальном бинарнике `book_5a1235f128f9df15.production_lite_minimal.bpkg`** (248 стр., 3 999 блоков) на машине владельца сразу после внесения правок.
5. **Опционально сохранить `human_verification_enum` как `x_human_verification_enum`** при миграции BRN, если потребителям нужен самоописывающийся справочник внутри `package-meta.json`.

---

## 2. Можно ли переходить к экспериментальному `.bpkg`-импортёру в ABB?

**ДА — но с двумя условиями:**
1. Сначала внести обязательные правки пп. 1–5 в `BPKG_V1_0_0_PROPOSAL/` (это компактный набор точечных изменений схем, примеров и текста) и утвердить 3 решения владельца (`schema_version`, непрозрачный `node_id` для `1.0.0`, двухконтурная политика `x_*` / не-`x_`).
2. Запускать экспериментальный импортёр **в отдельной ветке/песочнице ABB** на реальных пакетах (`book_15d6c47d88431813` и локальный `book_5a1235f128f9df15`), **не** заменяя боевой код до прохождения сквозного теста: `ZIP safe extract → STORE + SHA-256 → Ajv2020 strict → mapping в Book IR → поиск (с учётом fix по апострофу) → сборка тестового экрана`.

**Параллельно** до правок схем начинать писать боевой (production) импортёр ABB **не рекомендуется**, иначе придётся переписывать тесты валидации `strict: true`, `if/then`-проверки и словари `capabilities`/`source`.

---

## 3. Проверка соблюдения режима `READ-ONLY`

В ходе данного аудита:
- рабочий код BRN (`src/`, `server.ts`, `package.json`, `README.md`) — **не изменялся**;
- репозиторий ABB — **не изменялся**;
- замороженные схемы M0.2 (`schemas/bookpackage/*.schema.json`) — **не изменялись**;
- документация `docs/13_STAGE3/` и существующие файлы `BPKG_V1_0_0_PROPOSAL/` (`schemas/`, `examples/`, верхнеуровневые `.md`) — **не изменялись**;
- временные каталоги `/tmp/brn_v1_audit*` — **удалены автоматически** в блоке `finally`;
- созданы исключительно 5 отчётных файлов в `BPKG_V1_0_0_PROPOSAL/AUDIT/`.
