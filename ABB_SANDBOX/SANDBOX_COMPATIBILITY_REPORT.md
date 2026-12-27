# Отчёт о совместимости BRN Stage 1 → `ABB_SANDBOX`

**Дата проверки:** 2026-12-27  
**Режим работы:** только изоляция и диагностика (код BRN и спецификации/схемы ABB **не изменялись**, Этап 2 BRN **не запускался**).

---

## 1. Размещение и реальная изоляция `ABB_SANDBOX`

- **Каталог песочницы:** `ABB_SANDBOX/` внутри корневого каталога проекта BRN.
- **Состав каталога:**
  - `ABB_SANDBOX/UPSTREAM_MANIFEST.json` — зафиксированные метаданные upstream-репозитория ABB и границ изоляции.
  - `ABB_SANDBOX/abb-upstream/` — дословная неизменённая копия контрактных файлов ABB (`README.md`, `CHANGELOG.md`, `docs/03_BOOKPACKAGE_CONTRACT/*.md`, `docs/10_DECISIONS/*.md`, `schemas/README.md`, `schemas/production-bpkg-v1.0.0-draft/*`).
  - `ABB_SANDBOX/package.json`, `ABB_SANDBOX/package-lock.json`, `ABB_SANDBOX/node_modules/` — собственные изолированные зависимости (`ajv@^8.17.1`, `ajv-formats@^3.0.1`). Корневые `package.json`, `bun.lock`, `tsconfig.json` BRN не затрагивались.
  - `ABB_SANDBOX/inbox/` — входной буфер `.bpkg`-артефактов, переданных со Станка № 1 (BRN).
  - `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` — автономный скрипт проверки на стандартных модулях Node.js (`node:fs`, `node:zlib`, `node:crypto`, `node:sqlite`) и `ajv` из `ABB_SANDBOX/node_modules/` (без единого импорта из `src/` или `node_modules/` BRN).

### Границы изоляции (честно по факту)
- **Изолировано:**
  - Зависимости (`ABB_SANDBOX/node_modules/` отдельно от корневого `node_modules/`).
  - Конвейер сборки BRN: `vite build`, `scripts/packaging/build-linux-packages.mjs`, упаковка `.bpkg` (`src/lib/bpkg/bpkgBuilder.ts`) и `tsc --noEmit` (`npm run lint`) не включают и не затрагивают `ABB_SANDBOX/`.
  - `src/App.tsx` и `vite.config.ts` из ABB намеренно **не** переносились, поскольку корневой `tsconfig.json` BRN использует `"exclude": ["dist"]` с `"allowJs": true`, а сами эти файлы в upstream ABB являются пустыми шаблонами без логики.
- **НЕ изолировано (ограничения среды):**
  - В контейнере нет отдельной ВМ/ОС: `ABB_SANDBOX` и BRN находятся на одной файловой системе под одним процессом ОС.
  - В контейнере отсутствуют Android SDK, Gradle и эмулятор Android.

---

## 2. Источник ABB, перенесённые компоненты и фактическое состояние

- **Репозиторий:** `https://github.com/a50kv109/Android-Book-Builder-ABB` (ветка `main`).
- **Зафиксированный commit SHA:** `4c4f97e7bec30d3b806a464e74c8ee30e93fef07`
- **Tree SHA:** `fd20226ff46713f9ca4ead217c1d380c44e62d33`
- **Дата и сообщение коммита:** `2026-12-27T11:00:40Z` — `"docs: update Production BookPackage spec to v1.0 draft rev. 2"`

### Что реально есть в upstream ABB на этом коммите
На коммите `4c4f97e7bec30d3b806a464e74c8ee30e93fef07` **рабочего кода приложения ABB ещё нет**:
- В `CHANGELOG.md` (строка 22) прямо зафиксировано: *«Программный код, Android-проект и прототипы не создавались»*.
- `src/App.tsx` в upstream ABB представляет собой пустую заглушку AI Studio (`116` байт); Kotlin/Gradle, парсер `.bpkg`, `book_content.db`, BNE, PDF-вьюер и экран чтения отсутствуют.
- Реальным машинопроверяемым артефактом приёмки ABB на данном коммите является комплект из **13 JSON Schema Draft 2020-12** (+ `README.md`, итого 14 файлов) в `schemas/production-bpkg-v1.0.0-draft/` и спецификации `docs/03_BOOKPACKAGE_CONTRACT/16..19*.md` (причём схемы помечены как `DRAFT / PROPOSED` — *Draft 1.0.0 rev. 2*).
- **Фиктивный «эрзац-ридер ABB» в песочнице не создавался.** Вместо него `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` проверяет оба переданных `.bpkg` на двух уровнях:
  1. независимая контейнерная и смысловая приёмка (ZIP, `STORE`, SHA-256, `source.pdf`, полнота текста, `reading_order`, `toc.json`, `page-map.json`, `bbox`, статусы человека, `search.db` через `node:sqlite`);
  2. строгая валидация 6 файлов `MIN`-уровня через `Ajv2020` по 7 схемам `ABB Draft 2020-12 rev. 2` (`common.defs`, `package-meta`, `book-source`, `page-map`, `passport-metadata`, `sources`, `readiness-report`).

---

## 3. Способ передачи `.bpkg` из BRN в `ABB_SANDBOX`

Два реальных `production_lite + minimal` пакета собраны напрямую конвейером BRN Stage 1 (`runExtraction` → `buildReaderDocument` → `buildBpkg` в `src/lib/bpkg/bpkgBuilder.ts`) из эталонной книги `examples/fixtures/intro_mechanics_test_book.pdf` (24 страницы, SHA-256 `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`) и скопированы в `ABB_SANDBOX/inbox/`:

1. `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.bpkg` — **`9,568,343` байт**, `21` файл в ZIP (вариант **с** `search.db`).
2. `ABB_SANDBOX/inbox/book_15d6c47d88431813.production_lite_minimal.no_search.bpkg` — **`9,248,712` байт**, `20` файлов в ZIP (вариант **без** `search.db`).

Повторная проверка выполняется командой:
```bash
npm --silent --prefix /app/applet/ABB_SANDBOX run verify
```

---

## 4. Результаты интеграционной проверки (`PASS` / `PARTIAL` / `FAIL`)

### 4.1. `PASS` — что подтверждено на реальных данных (оба `.bpkg`)

| Проверка | Фактический результат (оба пакета) | Статус |
| :--- | :--- | :---: |
| Безопасная распаковка ZIP | Безопасные UTF-8 пути без `..`, `\`, ведущих `/` и дубликатов; методы только `0` (`STORE`) и `8` (`DEFLATE`). | **PASS** |
| Контроль целостности (`package-integrity.json`) | `algorithm: "sha256"`, self-hash отсутствует; все `20` / `19` перечисленных файлов совпали по SHA-256 и `size_bytes` (`errors: []`). | **PASS** |
| Обязательный оригинал `source.pdf` (инвариант A1) | Присутствует в обоих пакетах; сжатие `STORE` (`method === 0`); заголовок `%PDF-` валиден; тройная сверка SHA-256 (`manifest.json` == `package-integrity.json` == `provenance/sources.json` == `15d6c47d8843...`) пройдена (`tripleShaMatch: true`). | **PASS** |
| Идентификация производственного пакета | `package_kind: "production"`, `package_variant: "production_lite"`, `completeness_tier: "minimal"`, `production_readiness: "ocr_required"`. | **PASS** |
| Полный текст без обрезки 320 симв. | `content/book-source.json`: `283` блока, `blocksOver320Chars: 6`, `maxRawTextLength: 551`, `text_truncation_policy: "never_truncate"`. | **PASS** |
| Порядок чтения и оглавление | `readingOrderStrictlyIncreasing: true` (`0..282`), `toc.json` содержит `11` корневых разделов. | **PASS** |
| Геометрия якорей и карта страниц | `pageMapCount: 24` (покрыты все `24` страницы `0..23`), все `bbox` в `[0..1]` с `x0 < x1` и `y0 < y1` (`anchorGeometryInUnitRange: true`). | **PASS** |
| Инварианты статусов человека (A2 / D-05 / Q3) | `humanConfirmedCount: 0` (ни один автоматический блок не помечен как `confirmed`). | **PASS** |
| Переносимый поиск `search.db` (оба варианта) | В пакете с `search.db`: метод `STORE`, `schema_version: "1.1.0"`, SQLite FTS5 (`search_fts`, `documents`) открывается независимо, `docsCount: 237`, запрос `'механика'` вернул `2` хита (`p2_b2`, `p2_b3`). В пакете `no_search.bpkg`: `search.db` корректно отсутствует. | **PASS** |

---

### 4.2. `PARTIAL` — данные есть, но требуется согласование политики или доработка

| Область | Фактическое наблюдение | Где это в коде / схемах | Почему `PARTIAL` |
| :--- | :--- | :--- | :--- |
| Последовательные `node_id` (`p2_b2` и др.) | Все `283` блока в `book-source.json` имеют `node_id` вида `p{page}_b{idx}` (`sequentialNodeIdsCount: 283`). | BRN: `src/lib/extraction/pdfExtractionEngine.ts`, `src/lib/bpkg/productionExporter.ts:73-75` <br> ABB: `schemas/production-bpkg-v1.0.0-draft/common.defs.schema.json:19-23` | Регулярному выражению `^[A-Za-z0-9._:-]{1,128}$` они соответствуют, но в `description` ABB и разделе 6 документа `19_` ID вида `p12_b3` прямо запрещены политикой (префиксы `sec_`, `blk_`, `tbl_`, `frm_` и устойчивость при `rev > 1`). |
| `media_box: null` при наличии `crop_box` | На всех `24` страницах `page-map.json` поле `crop_box` заполнено (`[0, 0, 419.53, 603.78]` и др.), а `media_box: null` (`nullMediaBoxPagesCount: 24`). | BRN: `src/lib/extraction/pdfExtractionEngine.ts:697-698`, `src/lib/bpkg/productionExporter.ts:329-330` <br> ABB: `schemas/production-bpkg-v1.0.0-draft/page-map.schema.json:55-62` | `pdfjs-dist` в текущей реализации BRN отдаёт только эффективный `page.view` (`crop_box`). Схема ABB разрешает `null` для `crop_box`, но **требует** `[4 числа]` для `media_box`, что даёт `24` ошибки схемы. |
| Схема таблиц `search.db` не формализована в ABB | BRN выпускает M0.2 SQLite FTS5 (`metadata`, `documents`, `search_fts`), а в ABB контракт `search.db` (имена таблиц vs `OD-03`) ещё не закреплён JSON/SQL-схемой. | BRN: `src/lib/bpkg/searchIndexBuilder.ts:117-145` <br> ABB: `docs/03_BOOKPACKAGE_CONTRACT/19_BRN_PRODUCTION_PACKAGE_REQUIREMENTS.md:32, 174` | Сама БД в песочнице работает и ищет, но приёмщик ABB должен либо знать схему M0.2 (`documents` + `search_fts`), либо строить собственный индекс из `book-source.json` (`OD-03`). |

---

### 4.3. `FAIL` — несовместимость по строгой схеме `ABB Draft 2020-12 rev. 2` (`Ajv2020`)

Валидация через `Ajv2020` **провалилась на всех 6 новых JSON-файлах `MIN`-уровня** (в обоих `.bpkg`).  
Причина системная: код BRN Stage 1 (`productionTypes.ts` / `productionExporter.ts`) реализовывал более раннюю согласованную структуру Этапа 0/1, тогда как в upstream ABB к коммиту `4c4f97e7` вышла переработанная спецификация `v1.0.0-draft rev. 2` с иными именами ключей, перечислениями (enums), жёстким `additionalProperties: false` (с разрешением только `^x_[a-z0-9_]+$`) и иной вложенностью объектов.

| Файл в `.bpkg` | Схема ABB (`abb-upstream/schemas/production-bpkg-v1.0.0-draft/`) | Ошибок (`с search.db` / `без`) | Точные причины несовместимости (`BRN Stage 1` → `ABB Draft rev. 2`) | Источники в BRN и ABB |
| :--- | :--- | :---: | :--- | :--- |
| `package-meta.json` | `package-meta.schema.json` | **21** / **19** | 1) `additionalProperties: false` отклоняет поля BRN: `package_variant` (ABB ждёт `brn_variant_compat`), `source_pdf_included`, `source_pdf_sha256`, `search_db_included`, `relations_format`, `quote_hash_policy`, `human_verification_enum`, `producer.extraction_version` (ABB ждёт опц. `build_ref`).<br>2) `production_readiness`: BRN пишет `"ocr_required"` (допустимы `"ready" \| "working" \| "ocr_required" \| "incomplete"`), ABB требует enum `["production", "working"]`.<br>3) `capabilities`: ABB требует обязательное наличие `"toc"`, вместо `"search_db"` ожидает `"search_fts5"`, а значения `"passport"`, `"provenance"`, `"readiness_report"` отсутствуют в enum `capabilities`. | BRN: `src/lib/bpkg/productionTypes.ts:24, 233-254`; `src/lib/bpkg/productionExporter.ts:367-398`<br>ABB: `package-meta.schema.json:7-84` |
| `content/book-source.json` | `book-source.schema.json` + `common.defs.schema.json` | **19 060** / **19 060** | 1) Корень: BRN пишет `format_version`, ABB требует `schema_version`; `additionalProperties: false` отклоняет `source_pdf_sha256`, `quote_hash_policy`.<br>2) Блоки: BRN пишет `normalized_text` + `raw_text`, ABB требует `effective_text` и запрещает `page_index`, `printed_page_label`, `normalized_text`, `normalized_text_sha256`, `source_block_ids`, `table_summary`, `formula_summary`, `figure_summary` (вместо них опц. `structure_ref` / `asset_refs`).<br>3) `role_tag`: BRN ставит `null` (`237` блоков), ABB требует строковый enum (`"body"`, `"running_header"`, ... — `null` запрещён).<br>4) `anchors[]`: BRN использует `kind: "page" \| "region" \| "text"`, ABB требует `"page_anchor" \| "region_anchor" \| "text_anchor"`; у `pageAnchor` запрещены `segment_index`, а у `textAnchor` (`additionalProperties: false`) запрещены `printed_page_label`, `source_block_id`, `quote_hash_algorithm`, `segment_index`.<br>5) `status` (`StatusEnvelope`): структура полностью расходится — ABB требует `reliability_status` (`RECOGNIZED \| CHECKED \| RECONSTRUCTED \| UNCERTAIN \| LOST`), UPPERCASE `processing_state` (`PROCESSED`, `OCR_REQUIRED`, ...), `auto_check: { status, checks, checked_at }` (вместо `{ geometry, encoding_warning, classification_source, notes }`) и `human_verification: { status, verified_at, reviewer_role, note }` (вместо `{ status, reviewer, reviewed_at, basis_source_id, note }`). | BRN: `src/lib/bpkg/productionTypes.ts:47-110, 206-294`; `src/lib/bpkg/productionExporter.ts:102-137, 251-285, 400-407`<br>ABB: `book-source.schema.json:11-135`; `common.defs.schema.json:54-182` |
| `navigation/page-map.json` | `page-map.schema.json` + `common.defs.schema.json` | **122** / **122** | 1) Корень: `format_version` вместо `schema_version`.<br>2) Страницы (`24` стр.): `media_box: null` отвергается (`media_box` обязан быть `[x0,y0,x1,y1]`).<br>3) `coverage_class`: BRN пишет `"digital_text" \| "scanned_page" \| "corrupted_text_layer" \| "mixed_page" \| "unknown"`, ABB требует `["text_layer", "ocr_layer", "hybrid", "image_only", "blank", "unprocessed"]`.<br>4) Отвергаются поля BRN на странице: `recommended_action`, `has_text_layer`, `has_encoding_warning`. | BRN: `src/lib/bpkg/productionTypes.ts:298-319`; `src/lib/bpkg/productionExporter.ts:323-338, 409-414`<br>ABB: `page-map.schema.json:11-72` |
| `passport/metadata.json` | `passport-metadata.schema.json` | **12** / **12** | 1) `format_version` вместо `schema_version`; отсутствует `missing_fields_policy: "preserve_null_never_fabricate"`.<br>2) Имена и структура секций: `bibliographic` (с `original_language`) вместо `bibliography` (с `language`); корневые `publication_types` (`minItems: 1`, массив объектов с `verification_status`), `subject_domains` (массив объектов) и `bibliographic_classifications` вместо обёрнутых в `classification: { ... }`; объект `reconstruction_passport { disclaimer, primary_source_rule, produced_at, producer_name, producer_version, methods_summary }` вместо строки `reconstruction_disclaimer` и `source_pdf_sha256`. | BRN: `src/lib/bpkg/productionTypes.ts:327-348`; `src/lib/bpkg/productionExporter.ts:416-439`<br>ABB: `passport-metadata.schema.json:11-145` |
| `provenance/sources.json` | `sources.schema.json` | **14** / **14** | 1) `format_version` вместо `schema_version`; отсутствует обязательный корень `primary_source_id`.<br>2) Запись источника: `role: "primary_original"` вместо `"primary_pdf"`; `archive_path` / `included_in_archive` / `file_name` вместо `file_path` / `embedded` / `description`. | BRN: `src/lib/bpkg/productionTypes.ts:350-365`; `src/lib/bpkg/productionExporter.ts:441-456`<br>ABB: `sources.schema.json:11-45` |
| `reports/readiness-report.json` | `readiness-report.schema.json` | **11** / **11** | 1) `format_version` вместо `schema_version`; отсутствуют обязательные `completeness_tier`, `metrics_groups`, `consumer_warnings`, `missing_capabilities`.<br>2) `production_readiness`: `"ocr_required"` вместо `"production" \| "working"`.<br>3) Отвергаются поля BRN `source_pdf_sha256`, `metrics`, `warnings`, `errors`. В `metrics_groups` ABB ожидает 7 групп (`source_integrity`, `text_completeness`, `structure_and_toc`, `special_objects`, `grounding_and_links`, `verification_coverage`, `metadata_and_classification`) в формате `{ status, counts, notes }`. | BRN: `src/lib/bpkg/productionTypes.ts:370-427`; `src/lib/bpkg/productionExporter.ts:459-516`<br>ABB: `readiness-report.schema.json:11-81` |

---

### 4.4. Что нельзя проверить в контейнере (требует рантайма ABB и Android-среды)

Ниже перечислены проверки, которые **невыполнимы** до появления реального кода ABB и/или Android-окружения:
1. Импорт `.bpkg` штатным CLI/приёмщиком ABB в `book_content.db` и генерация `brn-feedback-report.json`.
2. Рендеринг reflow-текста, оглавления, паспорта книги и заглушек нераспознанных таблиц/формул в Android UI.
3. Интерактивный переход «блок текста / глава → точная страница `source.pdf`» с наложением `bbox`-подсветки и учётом `crop_box` / `rotation_deg` на реальном PDF-движке Android.
4. Работа полнотекстового поиска в UI приложения (как из `search.db`, так и с переиндексацией из `book-source.json`).
5. Сохранение пользовательских закладок, заметок и позиции чтения в `Room` при переоткрытии и обновлении книги.
6. Сборка и запуск подписанного APK на Android-устройстве или эмуляторе.

---

## 5. Предложения по минимальному исправлению (без внесения правок)

Для перехода к зелёной совместимости между BRN Stage 1 и контрактом ABB `v1.0.0-draft rev. 2` достаточно выполнить следующие точечные действия (только после утверждения владельцем):

1. **Сначала зафиксировать расхождения контракта (BRN ↔ ABB, `OD-07` / `SD-01..SD-03`):**
   - Подтвердить базой контракта **ABB `schemas/production-bpkg-v1.0.0-draft/*.schema.json` (rev. 2)** либо зафиксировать точечные правки в самих схемах ABB перед подгонкой BRN.
   - Уточнить два мелких момента в схемах ABB:
     - `page-map.schema.json`: либо разрешить `media_box: oneOf [pdfBox, null]` (пока `pdfjs-dist` в BRN отдаёт только `crop_box`), либо извлекать сырой `/MediaBox` в `pdfExtractionEngine.ts`.
     - `package-meta.schema.json`: согласовать, как различать `production_readiness = "production"` vs `"ocr_required"` (например, `production_readiness: "working"` при наличии OCR-кандидатов, либо расширение enum / пометка через `consumer_warnings`), и проверить полный состав `capabilities[]`.
     - `book-source.schema.json`: разрешить ли `role_tag: null` или выставлять `"body"` / `"object"` по умолчанию, и нужно ли передавать `table_summary`/`formula_summary` в `minimal` через `x_brn_*` или только через `structure_ref` в `full`.
2. **Привести `src/lib/bpkg/productionTypes.ts`, `productionExporter.ts` и `productionValidator.ts` к согласованной версии схем:**
   - Выровнять имена ключей и форматы: `schema_version` (в контентных файлах), `effective_text` (без усечения), `role_tag`, `anchors[].kind` (`page_anchor` / `region_anchor` / `text_anchor` и допустимые поля каждого типа), `StatusEnvelope` (`reliability_status`, UPPERCASE `processing_state`, `auto_check`, `human_verification`).
   - Перевести `navigation/page-map.json` на enum `coverage_class` из ABB (`text_layer`, `ocr_layer`, `hybrid`, `image_only`, `blank`, `unprocessed`) и убрать лишние неподдерживаемые поля (или вынести их под `x_*`).
   - Выровнять `passport/metadata.json` (`missing_fields_policy`, `bibliographic`, непустой `publication_types: [{ value: "unknown", ... }]` при отсутствии данных, `reconstruction_passport`), `provenance/sources.json` (`primary_source_id`, `role: "primary_pdf"`, `file_path`, `embedded`, `description`) и `reports/readiness-report.json` (`completeness_tier`, `metrics_groups`, `consumer_warnings`, `missing_capabilities`).
   - Заменить последовательные `node_id` (`p{page}_b{idx}`) на устойчивые `node_id` по согласованной политике идентификаторов.
3. **Расширить тесты BRN и песочницу:**
   - Добавить в `src/lib/bpkg/stage1.test.ts` валидацию экспортированных JSON-файлов BRN непосредственно по утверждённым JSON Schema Draft 2020-12.
   - Повторно прогнать `ABB_SANDBOX/scripts/verify-production-bpkg.mjs` до получения `0` ошибок `Ajv2020` на всех 6 файлах в обоих вариантах `.bpkg` (`с search.db` и `без search.db`).
