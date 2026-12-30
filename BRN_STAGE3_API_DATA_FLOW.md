# BRN — STAGE 3: Поток данных паспорта через API и план исправления потерь
## BRN Stage 3 API Data Flow Audit (`Book Metadata → BPKG`)

> **Статус:** Диагностика и проект исправления (READ-ONLY — без изменения `server.ts`, `src/lib/bpkg/*` и `src/components/*`).  
> **Связь со Stage 2:** `RISK-TECH-01`, `RISK-TECH-04`, `RISK-TECH-05`, `DEC-B-08`, `CON-MED-04`.  
> **Новые точные находки Stage 3:** при сквозной трассировке дополнительно обнаружены пропущенная проверка `topics` в `productionValidator.ts:465`, отсутствие `subtitle` в `PassportMetadataDocument` (`productionTypes.ts:368-377`) и пустой `POST` без тела в `DualReaderView.tsx:928-930`.

---

## 1. Фактическая схема потока данных сегодня (где именно теряются поля)

```text
[1] Загрузка PDF (/api/intake/upload)
      └─ pdfInspector.ts:340-350
         Извлекает: title, author, subject, creator, producer
         ТЕРЯЕТСЯ #1: subject / keywords / publisher / year / edition / isbn / BBK / UDK не извлекаются в структуру паспорта

[2] Построение ReaderDocument
      └─ readerBuilder.ts
         Передаёт: title, authors[]
         НЕТ ХРАНИЛИЩА ИССЛЕДОВАНИЯ: bookProjectStore.ts (project.json) хранит ТОЛЬКО закладки, заметки, reader_preferences, toc_overrides

[3] Интерфейс пользователя (DualReaderView.tsx:922-930)
      └─ fetch(`/api/bpkg/build/${book_id}`, { method: 'POST' })
         ТЕРЯЕТСЯ #2: отправляется ПУСТОЙ POST без body (нет ни passportOverrides, ни includeSearchDb, ни allowWorking!)

[4] HTTP API (server.ts:1269-1308)
      └─ Читает из запроса только includeSearchDb и allowWorking
         buildBookPackageArchive({ ..., packageVariant: 'production_lite', completenessTier: 'minimal' })
         ТЕРЯЕТСЯ #3: passportOverrides НЕ читается ни из req.body, ни из файла на диске и НЕ передаётся в bpkgBuilder!

[5] Оркестратор сборки (src/lib/bpkg/bpkgBuilder.ts:179-196, 310)
      └─ Пробрасывает options.passportOverrides → buildProductionLiteLayer(...)
         ФАКТ: единственное место с non-undefined passportOverrides в репозитории отсутствует (grep нашёл только типы и тест с null!)
         ОГРАНИЧЕНИЕ: production_full бросает Error (bpkgBuilder.ts:225-229)

[6] Экспортёр (src/lib/bpkg/productionExporter.ts)
      ├─ ProductionPassportOverrides (:40-49) — ТЕРЯЕТСЯ #4: нет полей title, subtitle, authors, language, languages, x_brn_research!
      ├─ PassportMetadataDocument (:600-624) — пишет publisher/year/edition/isbn = null, массивы classification = []
      │  └─ ТЕРЯЕТСЯ #5: пишет format_version вместо schema_version, нет missing_fields_policy, нет subtitle (productionTypes.ts:368-377)
      └─ ReadinessReportDocument (:686-693) — ТЕРЯЕТСЯ #6: human_review жёстко захардкожен в { not_reviewed: N, confirmed: 0, ... }!

[7] Валидатор (src/lib/bpkg/productionValidator.ts & schemaAjvValidator.ts)
      ├─ productionValidator.ts:465 — ПРОПУСК #7: проверяет только ['publication_types', 'subject_domains', 'bibliographic_classifications'] — ЗАБЫТ 'topics'!
      ├─ productionValidator.ts:455-489 — не проверяет типы полей bibliography, missing_fields_policy, элементы bibliographic_classifications[] и x_*
      └─ schemaAjvValidator.ts:84-99 — проверяет ТОЛЬКО 6 замороженных M0.2 схем в режиме strict: false!
```

### Итог трассировки
На сегодняшний день в **любом** пакете `.bpkg`, собранном через живой HTTP API `POST /api/bpkg/build/:bookId`:
- `passport.bibliography.{publisher, year, edition, isbn}` **всегда `null`**;
- `passport.bibliography.subtitle` **вообще не существует** в типе `PassportMetadataDocument`;
- `passport.classification.{publication_types, subject_domains, topics, bibliographic_classifications}` **всегда `[]`**;
- `reports/readiness-report.json.metrics.human_review.{confirmed, reconstructed, uncertain, confirmed_lost, rejected}` **всегда `0`**;
- `BPKG_V1_0_0_PROPOSAL` схемы **не проверяются** ни на сборке, ни на верификации.

---

## 2. Целевой поток данных (после разрешения владельца на Волну 1)

```text
[1] Intake PDF + Extraction (неизменный source.pdf, SHA-256)
      └─ исходные pdf_metadata сохраняются как неизменяемый Fact (source_kind: 'pdf_metadata')

[2] Отдельное хранилище исследования книги: research.json
      └─ хранит facts[], lookups[], inferences[], recommendations[], conflicts[], tasks[], revision_events[], passport_draft
         (project.json остаётся строго для личных данных читателя!)

[3] Новые / расширенные эндпоинты (проект, НЕ реализовано):
      ├─ GET  /api/research/:bookId              → чтение research.json (включая passport_draft и очередь задач)
      ├─ POST /api/research/:bookId/decisions    → append-only ClaimRevisionEvent (с проверкой reviewer_kind === 'human' для confirmed!)
      └─ POST /api/bpkg/build/:bookId            → сервер САМ читает research.json с диска (НЕ доверяет слепому client body!)
                                                    и формирует типизированный ProductionPassportOverrides + агрегат human_review

[4] Экспортёр (productionExporter.ts)
      ├─ собирает полный passport/metadata.json (включая subtitle, missing_fields_policy, проверенные поля из research.json)
      ├─ опционально прикладывает компактный валидированный x_brn_research (по решению владельца S3-D-03)
      └─ считает human_review строго из реальных событий с reviewer_kind === 'human' (отдельно от задач!)

[5] Двухконтурный валидатор (schemaAjvValidator.ts + productionValidator.ts)
      ├─ Контур 1: Ajv2020({ strict: true }) по каноническим схемам BPKG v1.0.0 (после S3-D-01!)
      ├─ Контур 2: строгий валидатор x_brn_research (A2/D-05 + A6)
      └─ Кросс-проверки productionValidator.ts (включая topics, bibliography, missing_fields_policy, source_pdf_sha256, book_id)

[6] Атомарная запись .bpkg + package-integrity.json + self-verify
```

**Важное требование безопасности API:** `POST /api/bpkg/build/:bookId` должен брать подтверждённые поля паспорта и `human_review` из **серверного `research.json`**, а не принимать произвольные `reviewer: "human"` или `confirmed` напрямую из недоверенного тела запроса. При необходимости ручного переопределения параметров сборки разрешать только флаги (`includeSearchDb`, `allowWorking`, `includeResearchExtension`).

---

## 3. Точный перечень будущих изменений по файлам (без выполнения сейчас!)

| Файл | Что потребуется изменить (Волна 1) | Связь со Stage 2/3 |
| :--- | :--- | :--- |
| `src/lib/research/researchStore.ts` *(новый)* | Чтение/атомарная запись `research.json`, append-only журнал `ClaimRevisionEvent`, проверка `reviewer_kind === 'human'` и ацикличности DAG | `RISK-ARCH-03`, `RISK-INFO-01`, `RISK-INFO-04`, `S3-A-03`, `S3-A-06` |
| `src/lib/bpkg/productionTypes.ts` | Добавить `subtitle` (в `bibliography`), `missing_fields_policy`, синхронизировать `schema_version` / `kind: '*_anchor'` после решения `S3-D-01` | `S3-B-02`, `S3-D-01` |
| `src/lib/bpkg/productionExporter.ts` | Расширить `ProductionPassportOverrides` (`title`, `subtitle`, `authors`, `language`, `languages`, опц. `x_brn_research`); заменить хардкод нулей `human_review` (:686-693) реальным подсчётом | `RISK-TECH-01`, `DEC-B-08`, `S3-A-07` |
| `src/lib/bpkg/productionValidator.ts` | Добавить `'topics'` в массив проверки на стр. `:465`; добавить проверку типов `bibliography`, `missing_fields_policy`, `bibliographic_classifications[]` и запрет `confirmed` без `human` | Новая находка Stage 3, `RISK-INFO-01` |
| `src/lib/bpkg/schemaAjvValidator.ts` | Добавить отдельный `Ajv2020({ strict: true })` кэш для канонических `BPKG v1.0.0` схем и companion-схемы `x-brn-research` | `RISK-TECH-04`, `RISK-BPKG-01`, `S3-A-02` |
| `server.ts` | Подключить чтение `research.json` в `POST /api/bpkg/build/:bookId` (:1269-1308) и проброс `passportOverrides` + `humanReviewCounts` в `buildBookPackageArchive` | `RISK-TECH-01`, `S3-B-06` |
| `src/components/DualReaderView.tsx` | Передавать явные опции сборки в `POST /api/bpkg/build/:bookId` (:928-930) и показывать предупреждение, если паспорт содержит `null` / `not_reviewed` | `RISK-TECH-01`, `S3-B-06` |

---

## 4. Классификация решений (A / B / C / D)

- **A:** Серверный `research.json` как источник истины для `passportOverrides` при сборке `.bpkg`; запрет слепо доверять `reviewer`/`confirmed` из клиентского `POST`; добавление проверки `topics` в `productionValidator.ts:465`; замена хардкода `human_review = 0`.
- **B:** Определить окончательную форму контракта `POST /api/research/:bookId/decisions` и правила слияния `pdf_metadata` vs `manual_override` для `title`/`subtitle`/`authors` (`S3-B-02`, `S3-B-06`).
- **C:** После реализации Волны 1 выполнить интеграционный HTTP-тест `загрузка PDF → запись решения в research.json → POST /api/bpkg/build/:bookId → распаковка .bpkg → проверка каждого поля passport/metadata.json и readiness-report.json`.
- **D:** Выбрать каноническую схему (`schema_version` vs `format_version`, `bibliography` vs `bibliographic`) до правки `productionTypes.ts` и `productionExporter.ts` (`S3-D-01`), а также решить, экспортировать ли `x_brn_research` в `.bpkg` (`S3-D-03`).
