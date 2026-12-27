# Матрица совместимости BRN ↔ ABB (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории BRN (после утверждения):** `docs/02_BOOKPACKAGE/BRN_ABB_COMPATIBILITY_MATRIX.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL`

## 1. Совместимость комплектаций и версий

| Профиль BRN | `package_kind` | `package_variant` | `completeness_tier` | Приёмка в ABB v1.x | Назначение |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `production_lite + minimal` | `"production"` | `"production_lite"` | `"minimal"` | **Да** *(цель Stage 1 после синхронизации)* | Полный текст, `source.pdf`, `toc`, `page-map`, паспорт, честные заглушки, опц. `search.db` |
| `production_full + full` | `"production"` | `"production_full"` | `"full"` | **Запланировано** *(Этап 2 / `DEFERRED`)* | Таблицы, формулы, `assets/catalog.json`, `source-mapping.json`, `id-aliases.json` |
| `production_full + extended` | `"production"` | `"production_full"` | `"extended"` | **Запланировано** *(`DEFERRED`)* | Доп. PDF-копии, `corrections-summary.jsonl`, граф связей, указатели |
| M0.2 `full` / `extended` (без `production`-слоя) | *(отсутствует)* | — | — | **Только диагностика / legacy** | Не выпускать как релиз ABB |
| M0.2 `compact` или `.brn-workspace.zip` | `"workspace"` / `compact` | — | — | **`REJECT`** | Запрещено инвариантами A1 / A4 |

## 2. Матрица возможностей (`capabilities[]` ↔ файлы пакета)

| Capability | Уровень | Обязательные файлы и требования при объявлении | Поведение ABB при отсутствии |
| :--- | :---: | :--- | :--- |
| `source_pdf` | `MIN` | `source.pdf` (`STORE`, `%PDF-`, совпадение SHA-256) | **`REJECT_MISSING_SOURCE_PDF`** |
| `full_text` | `MIN` | `content/book-source.json` (`never_truncate`, `raw_text_hash` + `quote_hash` с обязательным `target_text_layer` без автоподмены слоя) | **`REJECT_TRUNCATED_TEXT`** / **`REJECT_RAW_TEXT_HASH_MISMATCH`** / **`REJECT_QUOTE_HASH_UNVERIFIABLE`** / **`REJECT_QUOTE_HASH_MISMATCH`** |
| `toc` | `MIN` | `toc.json` (непустые `title`, устойчивые `node_id` по 7 единым правилам жизненного цикла) | **`REJECT_MISSING_REQUIRED_FILE`** / **`REJECT_STATUS_INVARIANT`** |
| `page_map` | `MIN` | `navigation/page-map.json` (ровно `page_count` записей `0..N-1`) | **`REJECT_MISSING_REQUIRED_FILE`** |
| `search_fts5` | `OPT` (`MIN`/`FULL`) | `search.db` (`STORE`, SQLite FTS5 v1.1.0: `metadata`, `documents`, `search_fts`) | ABB либо индексирует `book-source.json` (`OD-03`), либо отключает поиск с уведомлением |
| `tables_structured` / `tables_crops` | `FULL` *(Stage 2)* | `structures/tables.json` / `assets/tables/*` | В `minimal` — заглушки `structure_ref.parse_state = "absent"` |
| `formulas_structured` / `formulas_crops` | `FULL` *(Stage 2)* | `structures/formulas.json` / `assets/formulas/*` | В `minimal` — заглушки `structure_ref.parse_state = "absent"` |
| `assets_catalog` / `figures` | `FULL` *(Stage 2)* | `assets/catalog.json`, `assets/images/*` | В `minimal` — прямые ссылки `asset_refs[]` |
| *(Неизвестная обязательная capability)* | Любой | Не входит в известный реестр версии контракта | **`REJECT_UNSUPPORTED_CAPABILITY`** *(не игнорировать!)* |

## 3. Совместимость SemVer

| Условие версий (`pkg` vs `abb`) | Действие ABB |
| :--- | :--- |
| `pkg.MAJOR !== abb.supportedMajor` | **`REJECT_UNSUPPORTED_VERSION`** |
| `pkg.MAJOR === abb.supportedMajor && pkg.MINOR <= abb.supportedMinor` | Строгая проверка JSON Schema (`additionalProperties: false` + `^x_*`) |
| `pkg.MAJOR === abb.supportedMajor && pkg.MINOR > abb.supportedMinor` | Толерантный пропуск неизвестных *необязательных* полей (`WARN_NEWER_MINOR_FIELD`); неизвестные `capabilities[]` по-прежнему **запрещены (`REJECT`)** |
| `abb_runtime_version < manifest.min_runtime_version` | **`REJECT_UNSUPPORTED_VERSION`** |

## 4. Единые правила идентичности и область применимости (Stage 1 ↔ `DEFERRED`)

- **7 единых правил `node_id`:** детерминизм при `rev 1` (`geo_struct_hash`), сохранение при правках OCR/соседей, переезд между страницами при отрыве `delta >= 0.15`, **новые ID** при `split (1→N)` и **`merge (N→1)`** (без тихого переиспользования `old_id`) с записью в `id-aliases.json`, **запрет** авто-сохранения ID при неоднозначности (`UNCERTAIN` + `needs_review`), **запрет** авто-переноса закладок при неоднозначности/неразрешённом `split`.
- **Один источник — множество производных продуктов (`DEFERRED` профили):** один и тот же `.bpkg` может питать ABB и иные производные приложения; будущий `Book Processing Profile` регулирует глубину проверки на приёмке, не заставляя BRN отбрасывать уже надёжно извлечённые данные.
