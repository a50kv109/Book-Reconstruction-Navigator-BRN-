# Versioning, Extensions (`x_*`) & M0.2 Compatibility Policy (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории ABB (после утверждения):** `docs/03_BOOKPACKAGE_CONTRACT/BPKG_SCHEMA_VERSIONING.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL` (уточняет `18_SPECIFICATION_CONSISTENCY_REVIEW.md` §7–8 для ABB `Draft rev. 2 → rev. 3`)

---

## 1. Модель версионирования (SemVer `MAJOR.MINOR.PATCH`)

В производственном пакете действуют две согласованные версии:
1. **`package-meta.json → format_version`:** версия контейнера и совокупного контракта `.bpkg` (сейчас `"1.0.0"`).
2. **`schema_version` (в контентных и мета-файлах производственного слоя):** версия схемы конкретного файла (`"1.0.0"` в `book-source.json`, `page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`).

> **Важное разделение:** корневой `manifest.json` продолжает нести замороженную версию M0.2 (`format_version: "1.0.0"`), не смешиваясь с будущими минорными версиями производственного слоя.

---

## 2. Матрица совместимости при чтении пакета в ABB

Пусть `pkg` — `package-meta.json → format_version` (`M.m.p`), а `abb` — поддерживаемая приёмщиком версия контракта (`M_abb.m_abb.p_abb`):

| Соотношение версий | Режим валидации схем в ABB | Реакция на неизвестные **необязательные поля** | Реакция на неизвестную **`capability`** | Код / исход |
| :--- | :--- | :--- | :--- | :--- |
| **`M !== M_abb`** | Проверка не продолжается | Отклонение | Отклонение | **`REJECT_UNSUPPORTED_VERSION`** |
| **`M === M_abb` и `m <= m_abb`** | **Строгий режим** (`additionalProperties: false` + `^x_[a-z0-9_]+$`) | **`REJECT_SCHEMA_VIOLATION`** | **`REJECT_UNSUPPORTED_CAPABILITY`** | Ошибка приёмки |
| **`M === M_abb` и `m > m_abb`** | **Толерантный режим к минорным дополнениям** (`18_` §8.1) | Допускаются на **новых необязательных полях данных** с предупреждением **`WARN_NEWER_MINOR_FIELD`** | **ЗАПРЕЩЕНО игнорировать!** Если элемент `capabilities[]` неизвестен текущей версии ABB — **`REJECT_UNSUPPORTED_CAPABILITY`** | Защита от тихой потери данных |
| **`abb_runtime_version < min_runtime_version`** *(если указано)* | Не поддерживается | — | — | **`REJECT_UNSUPPORTED_VERSION`** |

### Почему нельзя игнорировать неизвестные `capabilities[]` при `m > m_abb`
Толерантность `MINOR` распространяется **только на второстепенные поля данных** (например, новое необязательное поле в `passport/metadata.json` или `readiness-report.json`). Если Станок № 1 объявил в `capabilities[]` новую активную способность (например, обязательный шифрованный слой или новый обязательный движок формул), молчаливое игнорирование привело бы к сборке неполноценной книги без предупреждения. Поэтому неизвестный токен в `capabilities[]` **всегда** ведёт к `REJECT_UNSUPPORTED_CAPABILITY`.

---

## 3. Пространства пользовательских/производительских расширений (`x_*`)

### 3.1. Допустимые префиксы и шаблон JSON Schema
Все поля расширений вне базового стандарта обязаны соответствовать регулярному выражению:
```json
"patternProperties": {
  "^x_[a-z0-9_]+$": {}
}
```
Рекомендованное деление пространств имён:
- **`x_brn_*`** — диагностические/вспомогательные поля Станка № 1 BRN (пример: `x_brn_extraction_version`, `x_brn_relations_format`, `x_brn_quote_hash_policy`, `x_brn_source_block_ids`, `x_brn_table_summary`, `x_brn_latex_hint`);
- **`x_abb_*`** — аннотации, ориентированные на будущий конвейер ABB;
- **`x_ext_*`** — общие экспериментальные расширения до включения в стандарт `MINOR`;
- **`x_vendor_*`** — сторонние совместимые инструменты.

### 3.2. Исправление дефекта `Draft rev. 2` (`18_` §7)
В `schemas/production-bpkg-v1.0.0-draft/*.schema.json` (`rev. 2`) `^x_[a-z0-9_]+$` был прописан только на верхнем корневом объекте схем и **отсутствовал** во многих вложенных объектах с `additionalProperties: false`.

В согласованной версии схем (`Draft rev. 3`) правило `patternProperties: { "^x_[a-z0-9_]+$": {} }` добавляется **единообразно на все расширяемые вложенные объекты**, а также вносятся согласованные уточнения `Q3a`/`node_id`:
- `common.defs.schema.json`: `statusEnvelope`, `autoCheck`, `humanVerification` (`+ basis_source_id`), `pageAnchor`, `regionAnchor`, `textAnchor` (**обязательный `target_text_layer: "raw_text" | "effective_text"`**, `quote_hash_algorithm: "sha256_exact_utf8"`, опц. `source_block_id`, `segment_index`, `printed_page_label`);
- `package-meta.schema.json`: `producer`, `paths`;
- `book-source.schema.json`: элемент `blocks[]` (`+ raw_text_hash`, `+ caption`), `list_meta`, `structure_ref`;
- `page-map.schema.json`: элемент `pages[]` (`media_box: oneOf [pdfBox, null]`, не оба `null` с `crop_box`);
- `passport-metadata.schema.json`: `bibliographic`, `classificationItem`, `reconstruction_passport`;
- `sources.schema.json`: элемент `sources[]`;
- `readiness-report.schema.json`: `metricGroup`, элемент `consumer_warnings[]` (`+ reconstruction_state`);
- `id-aliases.schema.json` *(`FULL`/`DEFERRED`)*: `merge` (`N→1`) и `split` (`1→N`) всегда создают **новые `new_id`** (`old_id != new_id`), плюс явный признак конфликта/неоднозначного сопоставления для запрета авто-переноса ID/закладок.

### 3.3. Ограничения безопасности на `x_*`
Чтобы `x_*` не превращался в канал неконтролируемого раздувания пакета или обхода контракта:
1. Поля `x_*` **никогда** не могут дублировать или переопределять обязательные инварианты ядра (`source.pdf`, `StatusEnvelope`, `raw_text`/`effective_text`, `anchors`).
2. Максимальная глубина вложенности значения под `x_*` — `8` уровней; суммарный объём `x_*` в одном JSON-файле не должен превышать разумный лимит приёмки (рекомендация: `< 5%` размера JSON-файла, и не хранит сырые бинарные блобы base64).
3. ABB **не обязан** обрабатывать какие-либо `x_*` поля; они не ломают валидацию и не вызывают предупреждений.

---

## 4. Правило обратной совместимости M0.2 и `relations.json` (`D-06`)

1. Корневые файлы M0.2 (`manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json`, `package-integrity.json`) остаются **замороженными** по схемам BRN `schemas/bookpackage/*.schema.json`.
2. **`relations.json`:** в `v1.0` остаётся корневым массивом M0.2 (`[]` для `minimal`), чтобы не ломать существующие валидаторы и инструменты BRN.
3. Предложенная в `ABB Draft rev. 2` обёртка `relations-ext.schema.json` (`{ schema_version, book_id, relations: [...] }`) для `v1.0` переводится в статус `DEFERRED`: при внедрении расширенных связей в `EXT` она должна размещаться по **отдельному пути** (например, `content/relations-ext.json`), не перезаписывая корневой `relations.json`.

---

## 5. Жизненный цикл правки схем (`Draft → Stable`)

- Изменения схем вносятся через двусторонний `Contract Change Proposal` (см. раздел о синхронизации двух репозиториев в `BRN_ABB_JOINT_INTEGRATION_PLAN.md`).
- Контракт `.bpkg` развивается как универсальный ресурс в логике **«Один источник — множество производных продуктов»**: будущие профили потребителей (**`Book Processing Profile`**, `DEFERRED`) и метаданные типографики (`Typography Profile`, `DEFERRED`) вводятся через `x_*` или `MINOR`-расширения без ломки базовых пакетов и без отбрасывания надёжно извлечённых данных BRN.
- Любое удаление обязательного поля, переименование поля или сужение допустимого `enum` требует увеличения `MAJOR` (после выхода стабильной `1.0.0`) или выпуска следующей предрелизной ревизии `v1.0.0-draft rev. N` до заморозки `1.0.0`.
- Добавление опционального поля или нового значения в опциональный enum допускает `MINOR` (`1.x.0`).
