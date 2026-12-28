# BRN ↔ ABB — Текущее состояние интеграции

> **Статус:** `BRN-ABB-INTEGRATION-REVIEW — ANALYSIS ONLY / FOR OWNER REVIEW`  
> **Дата среза:** `2026-12-28`  
> **Область:** фактическое состояние двух независимых станков — BRN (станок №1, рабочий репозиторий текущего контейнера) и ABB (станок №2, снимок [`../ABB_SNAPSHOT/`](../ABB_SNAPSHOT/) на коммите `f95bfb446c734b6be7aaac149da01c6fe1e8b33c`, `2026-12-28T16:11:38Z`).  
> **Правило разделения:** ниже строго разделены подтверждённые факты (проверенные по коду, JSON-схемам и эмпирическим прогонам) и открытые/проектные положения. Никакие производственные файлы BRN, схемы, PQA-документы и каталог `/ABB_SANDBOX/` не изменялись.

---

## 1. Таксономия статусов (единая для всех 5 документов обзора)

| Статус | Значение |
| :--- | :--- |
| `ALREADY IMPLEMENTED` | Работает в текущем коде BRN и подтверждено проверками / фикстурами. |
| `SUPPORTED WITH LIMITATIONS` | Реализовано частично или с техническими/контрактными ограничениями. |
| `REQUIRED CHANGE` | Обязательная доработка BRN после закрытия соответствующего решения владельца (`Gate 0`). |
| `PROPOSED` | Инженерное предложение (ABB `Draft rev. 3`, `PROP-*`, `MINOR 1.1+`, `Stage 2`), не утверждённое как обязательный контракт. |
| `OWNER DECISION REQUIRED` | Зависит от открытого решения владельца (`G0-*`, `PQA-OD-*`, `Input-Std-01b`, `UI-Adaptive-01b`, `Cover-Prov-01`). |
| `NOT APPLICABLE TO BRN` | Относится исключительно к внутреннему устройству ABB (Android UI, `Room`, APK, CLI-сборка). |

---

## 2. Срез состояния обоих репозиториев (подтверждённые факты)

### 2.1. BRN — станок №1 (текущий контейнер)
- **Состояние конвейера:** реализован `Stage 1` (`production_lite` + `minimal`, с опциональной `search.db`).
- **Ключевые модули (не модифицировались):**
  - `src/lib/bpkg/productionTypes.ts` — типы ортогональных осей, конвертов статусов и отчёта готовности.
  - `src/lib/bpkg/productionExporter.ts` — экспортер производственных слоёв `package-meta.json`, `content/book-source.json`, `navigation/page-map.json`, `passport/metadata.json`, `provenance/sources.json`, `reports/readiness-report.json`, `package-integrity.json`.
  - `src/lib/bpkg/productionValidator.ts` + `src/lib/bookPackageValidator.ts` — внутренний валидатор контейнера и семантики.
  - `src/lib/bpkg/safeZip.ts` — лимиты безопасности ZIP (`DEFAULT_ZIP_LIMITS`).
  - `src/lib/extraction/pdfExtractionEngine.ts`, `src/lib/extraction/textCoverageRouter.ts`, `src/lib/reader/readerBuilder.ts` — извлечение структуры, маршрутизация покрытия, сборка читательского представления и нормализация переносов.
  - `src/lib/jobs/jobProgressStore.ts` — механизм checkpoint/resume по чанкам страниц.
  - `docs/01_ARCHITECTURE/PRODUCTION_QUALITY_ASSESSMENT.md` (`0.2.1-draft`) и `PQA_ARCHITECTURE_RECONCILIATION.md`.
- **Результаты автоматической проверки BRN:**
  - `./node_modules/.bin/tsc --noEmit` — `PASS` (`EXIT:0`).
  - `npm test` — `PASS` (`61/61` тестов, `0` fail, `13,626.74 ms`).
- **Примечание об окружении:** в корне контейнера отсутствует `.git`, поэтому контрольная фиксация состояния выполнена через `EMPIRICAL_CHECK_RESULTS.json` и `SYNC_MANIFEST.json`.

### 2.2. ABB — станок №2 (снимок [`../ABB_SNAPSHOT/`](../ABB_SNAPSHOT/))
- **Точка снимка:** `https://github.com/a50kv109/Android-Book-Builder-ABB`, коммит `f95bfb446c734b6be7aaac149da01c6fe1e8b33c` (`2026-12-28T16:11:38Z`), каталог `.git` удалён. Предыдущий снимок `/ABB_SANDBOX/` (`4c4f97e7bec30d3b806a464e74c8ee30e93fef07`, `2026-12-27T11:00:40Z`) сохранён без изменений.
- **Фактическая зрелость кода ABB (по `ABB_0A0_FACTUAL_STATE_REPORT.md`):**
  - В ветке `main` (до добавления 4 документов `ABB-0a.0` коммитом `f95bfb44` был коммит `6303983796ee6f54ae830a8df7047c4150e55804` — `feat(reader): implement ABB Reader UI Concept 2.1 and cover provenance`) имеется **0 строк** кода Kotlin / Gradle / Room / `.bpkg`-импортёра / `verify-bpkg`.
  - Существующий прототип `Concept 2.1` — это React/Vite веб-SPA поверх статического `DEMO_BOOK` (проверка адаптивного макета, предупреждения о неполноте и происхождения обложки).
  - Поисковая спецификация `Book Search Core v1.0` (`PROP-06`) находится в отдельной ветке `proposal/book-search-core-v1` (`18f2190b47bb7d88b7031d710ba17425db30e983`).
- **Утверждённые решения ABB (`APPROVED BY OWNER`):** `ABB-D01..D05` (`2026-12-27`), `ABB-D06` / `G0-01` (`2026-12-27`), `ABB-D07` / `G0-02` (`2026-12-27`), `ABB-D08` / `G0-03` (`2026-12-28`), `ABB-D09` (`2026-12-28`), `ABB-D10` (`2026-12-28`).
- **Действующие JSON-схемы в ABB:** по-прежнему `schemas/production-bpkg-v1.0.0-draft/` (`Draft rev. 2`). Изменения `Draft rev. 3` существуют **только** в виде проектного предложения (`ABB_DRAFT_REV3_CHANGE_PROPOSAL.md`) и **не** утверждены до закрытия `Gate 0` (`G0-01b..G0-17`).

---

## 3. Текущий срез BRN по пяти техническим областям (A–E)

### A. Production Exporter (`productionExporter.ts` + `productionTypes.ts`)

| Возможность / инвариант | Статус | Подтверждённый факт |
| :--- | :---: | :--- |
| Неизменяемый `source.pdf` (`STORE`, SHA-256) | `ALREADY IMPLEMENTED` | В обоих тестовых пакетах `source.pdf` (`4,644,777` B) записан с ZIP method `0` (`STORE`), хэш `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6` совпадает во всех манифестах и отчётах. |
| Полный текст без обрезки (`never_truncate`) | `ALREADY IMPLEMENTED` | `283` блока, `blocksOver320Chars: 6`, `maxRawTextLength: 551`. |
| Точный 64-hex UTF-8 SHA-256 `quote_hash` (`D-04`) | `ALREADY IMPLEMENTED` | `quote_hash_policy: "sha256_exact_utf8_64hex"`; сверяется по точным байтам `raw_text`. |
| Раздельные `raw_text` и `normalized_text` | `SUPPORTED WITH LIMITATIONS` | `raw_text` и `normalized_text` (+ `normalized_text_sha256`) разделены; `dehyphenation_edits` вычисляется в `readerBuilder.ts`, но в `book-source.json` поблочно не выгружается (только счётчик в `readiness-report.json`). Нет поля `raw_text_hash` и `target_text_layer` (`G0-04`). |
| `page-map.json`: плотный `page_index`, поворот, `crop_box`, честный `media_box: null` | `ALREADY IMPLEMENTED` | `24/24` страниц `0..23`, `crop_box` заполнен на `24/24`, `media_box: null` на `24/24` (ограничение `pdfjs-dist`, зафиксировано в `pdfExtractionEngine.ts:696-697`). Поворот `0/90/180/270` покрыт в `stage1.test.ts`. |
| `parent_node_id`, `toc.json`, строгий `reading_order` | `ALREADY IMPLEMENTED` | `toc.json` содержит `11` верхнеуровневых разделов (`3,790` B), `reading_order` `0..282`. |
| `human_verification.status: "not_reviewed"` (`D-05` / `A2`) | `ALREADY IMPLEMENTED` | `0` автоматически подтверждённых (`confirmed`) блоков из `283`. |
| Корневой `relations.json` как массив M0.2 (`D-06`) | `ALREADY IMPLEMENTED` | `relations.json` (`2` B, `[]`, ZIP method `0`). |
| Опциональный `search.db` (SQLite FTS5 `v1.1.0`, `ё→е`) | `SUPPORTED WITH LIMITATIONS` | Включён в первый пакет (`319,488` B, method `0`, `237` документов, запрос `'механика'` → `2` попадания), чисто исключён во втором (`no_search.bpkg`). В `package-meta.json` помечен capability `"search_db"` вместо `"search_fts5"` (`G0-06`). |
| 7 независимых групп метрик без единого `%` (`A6`) | `SUPPORTED WITH LIMITATIONS` | В `readiness-report.json` ровно 7 групп без `overall_percent`, но 6 из 7 имён групп отличаются от ABB `Draft rev. 2`. |
| Совместимость JSON-полей с ABB `Draft rev. 2` | `REQUIRED CHANGE` | Прямая сверка `directRev2ContractAudit` зафиксировала расхождения во всех 6 JSON-файлах (подробно — в [`BRN_BPKG_COMPATIBILITY_MATRIX.md`](BRN_BPKG_COMPATIBILITY_MATRIX.md)). |

### B. Production Validator (`productionValidator.ts` + `bookPackageValidator.ts`)

| Проверка | Статус | Подтверждённый факт |
| :--- | :---: | :--- |
| Обязательные файлы `PRODUCTION_REQUIRED_FILES`, `relations.json` array (`D-06`) | `ALREADY IMPLEMENTED` | Проверяются структурно; оба эталонных пакета прошли `valid: true, production_valid: true, issuesCount: 0`. |
| `package_kind === 'production'`, ортогональные оси, `OD-06` (`working` отклонён без флага) | `ALREADY IMPLEMENTED` | Реализовано через `isSupportedProductionCombination` и `allowWorking`. |
| `A1` (`source.pdf` + совпадение SHA-256 по манифестам), `OD-03` (`search_db_included`) | `ALREADY IMPLEMENTED` | Подтверждено на обоих пакетах (`source_pdf_hash_matched: true`). |
| `never_truncate`, `sha256_exact_utf8_64hex` с пересчётом байтов `text`-якорей | `ALREADY IMPLEMENTED` | Проверяется прямо в `productionValidator.ts`. |
| Запрет `checked`, защита `confirmed`/`confirmed_lost`, валидация `bbox` `[0,1]`, плотный `page_index` | `ALREADY IMPLEMENTED` | Включено в `validateStatusEnvelope` и геометрические проверки. |
| Запрет `overall_percent`/`overall_score`/`readiness_percent`/`total_score`/`quality_percent` (`A6`) | `ALREADY IMPLEMENTED` | Проверяется явно. |
| JSON Schema Draft 2020-12 (`Ajv2020`), `additionalProperties`, `^x_*` | `REQUIRED CHANGE` | Не выполняется. (Исторически `ABB_SANDBOX` фиксировал `19,240`/`19,238` ошибок по rev. 2; в текущем контейнере `ajvRuntimeAvailable: false`.) |
| Запрет хрупких ID `p{page}_b{idx}`, проверка `raw_text_hash` и `target_text_layer` | `REQUIRED CHANGE` | Отсутствуют; сейчас `283/283` блока имеют `p{page}_b{idx}`/`p{page}_img{idx}`. |
| Проверка ZIP method `0` (`STORE`) именно для `source.pdf`, целостности SQLite/FTS5 в `search.db` | `SUPPORTED WITH LIMITATIONS` | `bpkgBuilder` пишет `store: true`, но сам `productionValidator.ts` не требует `method === 0` и не открывает `search.db` для проверки схемы/FTS5. |
| Проверка висячих `parent_node_id`, монотонности `reading_order`, существования `figure.asset_path`, сквозного `book_id` | `SUPPORTED WITH LIMITATIONS` | `book_id` сверяется только между `manifest` и `package-meta`; остальные перекрёстные инварианты не проверяются. |
| Обнаружение `missing_page_gaps`, `continuity_break`, утечек `AI Quarantine` | `PROPOSED` | Не реализовано; описано на уровне `PQA 0.2.1-draft` (`G0-12`/`G0-13`). |

### C. PQA и модель качества (`PQA 0.2.1-draft` vs `ABB-D06..D09` / `G0-03`)
- **Согласовано (`ALREADY IMPLEMENTED` на уровне принципов / `PROPOSED` на уровне полей):** сохранение неизменяемого `source.pdf`, запрет генерации текста ИИ, разделение `raw_text` и `effective_text`/`normalized_text`, запрет автоподстановки `CHECKED`, разделение `missing_page_gaps` и `OCR_REQUIRED`, отказ от единого `%` в `readiness-report.json` (`A6`).
- **Архитектурное расхождение для решения владельца (`OWNER DECISION REQUIRED`):**
  1. `ABB-D08` (`G0-03`, утверждено `2026-12-28`) вводит на стороне приёмки ABB порог `> 80%` / `≤ 80%` с явным согласием заказчика и обязательным раскрытием некалиброванности метода до `Gate 3`, тогда как BRN `A6` запрещает единый `%` в `readiness-report.json`, а `PQA 0.2.1-draft` запрещает маскировать дефекты формул/таблиц средним процентом прозы. Чистое разделение: BRN отдаёт **7 неагрегированных групп** (+ опциональный `reports/pqa-report.json` при одобрении `G0-12`), а решение `> 80% / ≤ 80%` рассчитывает ABB у себя (при этом формулы $C_{mat}/I_{sem}$ в `PROP-07` остаются `PROPOSED / UNCALIBRATED`).
  2. `ABB-D06` предусматривает мягкий фоновый маркер `RECONSTRUCTED` (в прототипе `Concept 2.1` — светло-лаймовый фон `bg-[#DDF5BE]`), тогда как `05_ANDROID_APP_SPEC.md:51` всё ещё упоминает «Синий / жёлтый» (`G0-14`), а `PQA 0.2.1-draft` запрещает вводить новые цвета шрифта поверх 4 статусных цветов `A2/A3` (требуя ортогональный значок `[↺]`). Само оформление UI относится к ABB (`NOT APPLICABLE TO BRN`), но контракт метаданных `is_reconstructed`/основания должен быть согласован (`OWNER DECISION REQUIRED`).

### D. Идентификаторы и происхождение данных (Provenance)
- **Факт (`REQUIRED CHANGE` после `G0-08`):** `pdfExtractionEngine.ts:436` формирует `p${pageIndex}_b${idx}`, строка `:588` — `p${pageIndex}_img${imageIdx}`; `readerBuilder.ts:279,336,397,540` пропускает их через `sanitizeId()`. В реальной фикстуре **`283/283`** блока используют `p{page}_b{idx}`/`p{page}_img{idx}`.
- **Внутренний конфликт в ABB (`OWNER DECISION REQUIRED`):** `18_` §5.1 допускает сохранять доминирующий старый ID при `merge` (`N → 1`), тогда как `PQA` §10 и предложение `G0-08` требуют строго новый `new_id` как при `split (1 → N)`, так и при `merge (N → 1)`.
- **Некалиброванные пороги (`PROPOSED`):** любые числовые пороги `IoU` / `Jaccard` / `norm_bbox_distance` / `0.15` из `PQA` §10.2 имеют статус `PROVISIONAL / UNCALIBRATED`. Метрика `TPASS` запрещена; автоперенос закладок при неоднозначности запрещён.
- **Отложенные артефакты (`PROPOSED` / `Stage 2` / `FULL`):** `navigation/id-aliases.json`, `provenance/source-mapping.json`, `structures/{tables,formulas}.json`, `assets/catalog.json`, `cover.png`, `provenance/search_effort.json`.

### E. Производственные ограничения (эмпирически измерено)
- **Лимиты размера и архива (`SUPPORTED WITH LIMITATIONS`):**
  - `DEFAULT_MAX_PDF_SIZE_BYTES = 52,428,800` B (50 MB); вход `50 MB + 1 B` отклонён с `FILE_TOO_LARGE`.
  - `DEFAULT_ZIP_LIMITS` (`src/lib/bpkg/safeZip.ts:25-30`): `maxEntries: 512`, `maxSingleFileBytes: 67,108,864` B (64 MB), `maxTotalUncompressedBytes: 134,217,728` B (128 MB), `maxCompressionRatio: 100`.
- **Измеренный масштаб на 50 MB PDF** (фикстура, дополненная до `52,428,800` B, `24` стр., `283` блока, `extractImages: false`, `includeSearchDb: false`):
  - Размер `.bpkg`: **`52,524,070` B** (`53,378,384` B без сжатия, `13` записей ZIP).
  - Время: **`3,484` ms** (`node v22.24.0`, `linux/x64`).
  - Память после прогона: **RSS `709.3` MB**, `heapUsed` `123.6` MB, `external` `187.4` MB (одновременное удержание `pdfBuffer` и `.bpkg` в ОЗУ).
- **Проекция роста JSON:** на 24 страницах `content/book-source.json` занимает **`583,510` B** и `nodes.json` — **`338,875` B** (суммарно `~922` KB, `~38.4` KB/стр.). Для книги на 500 страниц это даёт ориентировочно `~19` MB несжатого JSON ещё до учёта `source.pdf` и PNG-иллюстраций (допущение линейной экстраполяции; на 24-стр. книге с `7` PNG иллюстрации уже дали **`4,507,060` B**). Лимит `512` записей и `128 MB` несжатого архива станет узким местом для крупных иллюстрированных сканов.
- **Checkpoint/resume (`SUPPORTED WITH LIMITATIONS`):** `src/lib/jobs/jobProgressStore.ts` **уже реализован** (ограниченные чанки `10–25` страниц, по умолчанию `15`, атомарная запись `progress.json` в `storage/jobs/<book_id>/`, автоинвалидация по `source_sha256` / `processor_version` / `page_count`, тесты `m1_4_p0.test.ts` — `PASS`). Однако сам `extractPdfStructure` (`pdfExtractionEngine.ts:886-945`) пока выполняет синхронный проход по всем страницам в памяти через единый `loadingTask` (таймаут рендера Ghostscript — `60 s`) и не использует потоковый дисковый `Stage 1` экспорт.

---

## 4. Сводка текущего статуса

| Категория | Фактическое состояние |
| :--- | :--- |
| Готовность BRN `Stage 1` внутри собственных инвариантов | `ALREADY IMPLEMENTED` (`valid: true`, `61/61` тестов `PASS`, `tsc` `EXIT:0`). |
| Готовность BRN к прямой приёмке ABB `Draft rev. 2` | **Не готов** — системные расхождения имён/структуры полей во всех 6 JSON-файлах. |
| Готовность ABB к реальному импорту `.bpkg` | `NOT APPLICABLE TO BRN` — в ABB сейчас **0** строк кода валидатора/импортёра/Kotlin/APK. |
| Блокер перехода к правкам | Открытые решения владельца `Gate 0` (`G0-01b`, `G0-02b`, `G0-04`, `G0-05`, `G0-06`, `G0-08`, `G0-09`, `G0-10`, `G0-11`, `G0-14`, `G0-16`, `G0-17`). |
