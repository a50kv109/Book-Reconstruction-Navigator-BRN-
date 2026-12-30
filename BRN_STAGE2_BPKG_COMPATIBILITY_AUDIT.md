# BRN — STAGE 2: Аудит совместимости расширений `x_*` и предложений с `BPKG v1.0.0`
## BRN Stage 2 BPKG Compatibility Audit

> **Статус:** Независимая проверка совместимости контракта (READ-ONLY)  
> **Объект проверки:** `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` и все упоминания `BPKG` / `x_*` в 6 документах Stage 1 против `BPKG_V1_0_0_PROPOSAL/schemas/*.schema.json`, `BPKG_V1_0_0_COMPATIBILITY_POLICY.md`, замороженных схем `schemas/bookpackage/` (M0.2), текущего кода `src/lib/bpkg/` и `ABB_SANDBOX/`.  
> **Статус `BPKG v1.0.0`:** По-прежнему **`PROPOSED` / `CORRECTION PASS WITH WARNINGS`** — в рамках Stage 2 контракт **не утверждается** и **не изменяется**.  
> **Главный вывод:** Механизм `x_*` в `BPKG v1.0.0` **технически позволяет** безопасно переносить экспериментальные данные без поломки валидации, **но** текущие JSON-примеры Stage 1 **невалидны** (14, 13 и 31 ошибка в `Ajv2020`), в `passport/metadata.json` поля `x_*` **никак не валидируются** внутри (`{}` — пропускается даже запрещённый `overall_percent: 100` и `reviewer: "bot_ai"`), а **сохранение `x_*` при round-trip в ABB не проверялось** из-за отсутствия исходного кода ABB в этом окружении.

---

## 1. Ответы на 7 обязательных вопросов экспертизы `x_*` в `BPKG v1.0.0`

### 1.1. На каких уровнях схем `BPKG v1.0.0` разрешён `patternProperties: "^x_[a-z0-9_]+$"` и где он отклонён?

Проверено по фактическим файлам `BPKG_V1_0_0_PROPOSAL/schemas/*.schema.json`:

| Схема | Уровни, где `^x_[a-z0-9_]+$` **разрешён** | Ограничение значения `x_*` | Ограничения на ключи |
| :--- | :--- | :--- | :--- |
| `passport-metadata.schema.json` | Корень (стр. 8), `bibliography` (стр. 25), `classification` (стр. 42), `bibliographic_classifications[]` (стр. 53), словарь `bibliographic_classifications[].source` (стр. 61) | **`{}` — вообще БЕЗ проверки содержимого!** | Строго строчные латинские буквы, цифры, `_` (`^x_[a-z0-9_]+$`). `x_CamelCase` **отклоняется** |
| `package-meta.schema.json` | Корень (стр. 8), элементы `capabilities[]` (стр. 125), `producer` (стр. 133), `paths` (стр. 145) | **`{}` — без проверки содержимого** на объектах; строка `^x_[a-z0-9_]+$` в `capabilities[]` | `additionalProperties: false` блокирует любые нестандартные ключи без `x_` (например, `package_id`) |
| `readiness-report.schema.json` | Корень (стр. 9), `metrics` (стр. 67), все 7 групп `metrics.*` (стр. 82, 94, 118, 144, 157, 169, 184), `diagnostics` (стр. 197), `diagnostics.missing_page_gaps[]` (стр. 210) | **Рекурсивная защита `a6SafeValue`** (`common.defs.schema.json:20-36`) + `propertyNames: noForbiddenAggregateScoreKey` (`:13-19`) | Вложенные ключи типа `overall_score`, `overall_percent`, `readiness_percent`, `total_score`, `quality_percent` **блокируются на любой глубине** |
| `book-source.schema.json` | Корень (стр. 8), `blocks[]` (стр. 28), `table_summary` (стр. 81), `formula_summary` (стр. 93), `figure_summary` (стр. 103) | **`{}` — без проверки содержимого** | Запрещены любые неизвестные ключи без `x_` |
| `page-map.schema.json` | Корень (стр. 8), `pages[]` (стр. 20), `toc_navigation[]` (стр. 58) | **`{}` — без проверки содержимого** | Запрещены любые неизвестные ключи без `x_` |
| `sources.schema.json` | Корень (стр. 8), `sources[]` (стр. 34) | **`{}` — без проверки содержимого** | Роль `"external_catalog"` и `"manual_notes"` уже допустимы в `sources[].role` (стр. 55) |
| `common.defs.schema.json` | `autoCheck` (стр. 112), `humanVerification` (стр. 125), `statusEnvelope` (стр. 138), `pageAnchor` (стр. 198), `regionAnchor` (стр. 210), `textAnchor` (стр. 224), `coverProvenance` (стр. 248) | **`{}` — без проверки содержимого** | В `humanVerification` нет поля `reviewer_kind`; `reviewer` проверяется только как непустая строка |

**Ключевой вывод:** Между схемами существует **асимметрия безопасности**. `readiness-report.schema.json` защищает `x_*` рекурсивно от подмены метрик `A6`, тогда как `passport-metadata.schema.json`, `package-meta.schema.json`, `book-source.schema.json`, `page-map.schema.json` и `sources.schema.json` используют пустую под-схему `{}`. Кроме того, во всех схемах `x_*` чувствителен к регистру: любой ключ с заглавной буквой (например, `x_ClassificationResolver`) **отвергается** `additionalProperties: false`.

---

### 1.2. Эмпирические результаты проверки `Ajv2020` (фактические прогоны)

Ниже зафиксированы результаты прямых проверок JSON-примеров из `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` и контрольных кейсов `x_*`:

| № | Проверяемый JSON | Схема / режим `Ajv2020` | Результат | Подробности |
| :---: | :--- | :--- | :---: | :--- |
| 1 | `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §3 (`passport/metadata.json`) | `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json` (`strict: true`) | **`VALID: false` (14 ошибок)** | Запрещённые/несуществующие ключи `bibliographic`, `reconstruction_passport`, `target_audience`, `reading_level`, `content_features`, `suggested_shelf`; отсутствуют обязательные `missing_fields_policy`, `bibliography`, `source_pdf_sha256`, `reconstruction_disclaimer` и `classification.{publication_types, subject_domains, topics, bibliographic_classifications}` |
| 2 | Тот же §3 (`passport/metadata.json`) | `ABB_SANDBOX/abb-upstream/schemas/production-bpkg-v1.0.0-draft/passport-metadata.schema.json` (`strict: false`) | **`VALID: false` (13 ошибок)** | Доказывает, что Stage 1 смешал несовместимые поля **из двух разных схем** (BRN `PROPOSED` и ABB upstream draft) и добавил выдуманные ключи |
| 3 | `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §4 (`package-meta.json`) | `BPKG_V1_0_0_PROPOSAL/schemas/package-meta.schema.json` (`strict: true`) | **`VALID: false` (31 ошибка)** | Отсутствуют 9 обязательных полей (`package_kind`, `production_readiness`, `package_revision`, `created_at`, `source_pdf_included`, `source_pdf_sha256`, `search_db_included`, `relations_format`, `quote_hash_policy`); запрещённое поле `package_id`; невалидный элемент `"dual_page_view"` в `capabilities[]`; отсутствуют обязательные `"source_pdf"`, `"full_text"`, `"page_map"` |
| 4 | Корректный v1.0.0 `passport/metadata.json` + валидные нижнерегистровые `x_classification_resolver` и `x_multidimensional_passport` | `BPKG_V1_0_0_PROPOSAL/schemas/passport-metadata.schema.json` (`strict: true`) | **`VALID: true` (0 ошибок)** | Сам механизм `x_*` работает штатно, если соблюдаются базовые обязательные поля v1.0.0 |
| 5 | `x_ClassificationResolver` (заглавная буква) в `readiness-report.json` и `passport/metadata.json` | Соответствующие v1.0.0 схемы (`strict: true`) | **`VALID: false`** | Регулярное выражение `^x_[a-z0-9_]+$` отвергает CamelCase |
| 6 | `x_classification_resolver: { overall_score: 0.98 }` в `readiness-report.json` | `readiness-report.schema.json` (`strict: true`) | **`VALID: false`** | Рекурсивная защита `a6SafeValue` перехватывает вложенные запрещённые ключи `A6` |
| 7 | `x_classification_resolver: { overall_percent: 100, status: "checked", reviewer: "bot_ai", note: 12345 }` в `passport/metadata.json` | `passport-metadata.schema.json` (`strict: true`) | **`VALID: true` (0 ошибок)** | **Опасная дыра:** из-за `{}` в `patternProperties` в `passport/metadata.json` можно пронести запрещённый `%` готовности, устаревший статус `"checked"`, бота в `reviewer` и произвольные неверные типы — валидатор **промолчит** |

---

### 1.3. Проверка ссылки Stage 1 на политику совместимости

В `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §5 п. 2 указано: *«В `BPKG_V1_0_0_COMPATIBILITY_POLICY.md` (§3.2) закреплено обязательное требование к ABB по сохранению `x_*`»*.  
**Фактическая проверка документа `BPKG_V1_0_0_PROPOSAL/BPKG_V1_0_0_COMPATIBILITY_POLICY.md`:**
- В §3 (`Классификация изменений`) подраздела `§3.2` **не существует** (там только `PATCH`, `MINOR`, `MAJOR`).
- Фактическое требование round-trip сохранения `x_*` записано в **§1 п. 4** (строка 11) и продублировано в таблице **§2** (строка 18).
- Дополнительно, §5 Stage 1 утверждает *«Импортёр ABB не падает»* — это **не доказано** фактическим кодом (см. §1.4 ниже).

---

### 1.4. Проверка `round-trip` (импорт → пересохранение → экспорт) в ABB

- **Статус: НЕ ПРОВЕРЕНО / НЕПОДТВЕРЖДЕНО (`UNVERIFIED`).**
- В текущем репозитории исходный код ABB / Android Runtime **отсутствует**:
  - `android-runtime/README.md` — заглушка;
  - `ABB_SANDBOX/` содержит только документацию, черновые схемы (`abb-upstream/schemas/production-bpkg-v1.0.0-draft/`) и скрипты проверки.
- Следовательно, **нельзя утверждать**, что при реальном импорте в Kotlin/Compose/Room импортёр ABB:
  1. не отбросит неизвестные `x_*` поля при десериализации в строгие `data class` (частая причина потери расширений в `kotlinx.serialization` / Moshi / Gson при включённом `ignoreUnknownKeys = true`);
  2. сохранит все `x_*` без искажения типов (например, `integer` vs `float`, порядок ключей, `null` vs отсутствие поля) при пересборке/экспорте;
  3. не упадёт на новых значениях `x_*` в расширяемом массиве `capabilities[]` или `bibliographic_classifications[].source`.

**Вывод:** До проведения реального round-trip теста на живом импортёре ABB пункт «гарантии обратной совместимости с ABB» в `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` §5 является **декларацией, а не проверенным фактом**.

---

### 1.5. Текущая готовность самого BRN к экспорту `BPKG v1.0.0` и `x_*`

По фактическому коду `src/lib/bpkg/` и `server.ts`:

| Компонент BRN | Фактическое поведение сегодня | Блокирует ли Stage 1 |
| :--- | :--- | :---: |
| `server.ts:1297-1308` (`/api/bpkg/build/:bookId`) | Не передаёт `passportOverrides` в экспортёр | **Да** (поля паспорта всегда `null`/`[]`) |
| `src/lib/bpkg/productionExporter.ts:686-693` | Жёстко пишет `human_review: { confirmed: 0, rejected: 0, ... }` | **Да** (реальные решения оператора не попадают в отчёт) |
| `src/lib/bpkg/productionExporter.ts` | Всё ещё пишет `format_version` и `kind: "page"` вместо `schema_version` и `kind: "page_anchor"` | **Да** (расхождение с `BPKG v1.0.0 PROPOSED`) |
| `src/lib/bpkg/bpkgBuilder.ts:21` | `BRN_PRODUCER_VERSION = '0.1.0-m1.5'` (в Stage 1 указано `"1.1.0-alpha"`) | Средний (дрейф версий) |
| `src/lib/bpkg/bpkgBuilder.ts:225-229` | Явно бросает ошибку для `production_full` | **Да** (пример §4 Stage 1 невыполним) |
| `src/lib/bpkg/schemaAjvValidator.ts:84-99` | Работает в режиме `strict: false, allowUnionTypes: true` и проверяет **только 6 замороженных M0.2 схем** | **Да** (BRN вообще не валидирует выгружаемые `BPKG v1.0.0` схемы!) |
| `schemas/bookpackage/classification.schema.json:43-62` и `bpkgBuilder.ts:31-79` | Уже генерирует `classification.json` с `ui_profile` как **массивом** (`string[]`), а не строкой | **Да** (прямой конфликт имён `ui_profile` с Stage 1) |

---

### 1.6. Сценарный мысленный прогон `BRN → BPKG → ABB → Reader` *(моделирование, НЕ реальный прогон!)*

> **Дисклеймер:** Книга «Машиностроительное черчение» (Попова Г. Н., Алексеев С. Ю., 1987, `book_5a1235f128f9df15`) и живой код ABB **отсутствуют** в данном контейнере. Ниже — исключительно **структурная трассировка контракта** для этого класса технической справочной литературы.

1. **BRN (внутреннее извлечение → `research.json`):**
   - На титуле / обороте титула обнаруживаются текстовые строки (кандидаты `Fact`): ББК, УДК, авторский знак (Хавкиной), выходные данные, возможный ISBN (для советских книг ≤ 1987 г. часто отсутствует — честный `null`).
   - Внешний поиск (`Lookup`) сопоставляет индекс с эталонными таблицами **с обязательной фиксацией редакции/года таблиц** (например, 1987 г. vs соврем. таблицы РГБ). При расхождении редакций выставляется явный конфликт.
   - `Inference` предлагает многомерные признаки книги (без перезаписи исходного `Fact` и **без** `status: "confirmed"`).
   - `Recommendation` формирует предложение по UI-модулям ABB (например, просмотрщик чертежей и таблиц).
2. **Упаковка в `.bpkg` (если оставаться в `BPKG v1.0.0 PROPOSED`):**
   - Базовый `passport/metadata.json` содержит **строго валидные** поля `v1.0.0`: `schema_version`, `book_id`, `missing_fields_policy: "preserve_null_never_fabricate"`, `bibliography` (`year`, `isbn: null`, ...), `classification` (`publication_types`, `subject_domains`, `topics`, `bibliographic_classifications[]` с `system` + `raw_value` + `source`), `cover`, `source_pdf_sha256`, `reconstruction_disclaimer`.
   - `sources.json` регистрирует исходный PDF (`primary_original`) и — при наличии — записи внешних каталогов (`role: "external_catalog"`).
   - Расшифровка и 4-уровневая цепочка помещаются **в одно** каноническое расширение (например, `x_brn_research_summary`), проходящее внутренний валидатор BRN **до** упаковки (потому что схема `passport-metadata.schema.json` сама его не проверяет!).
   - `package-meta.json` сохраняет `package_variant: "production_lite"`, `completeness_tier: "minimal"`, обязательные `source_pdf`, `full_text`, `page_map` в `capabilities[]`, и не использует несуществующий `"dual_page_view"`.
   - `classification.json` (если остаётся M0.2-слой) сохраняет `ui_profile` как **массив**; строковое имя пресета (если нужно) передаётся под **другим** именем (например, `recommended_reader_preset`).
3. **ABB (импорт) → *зона риска `UNVERIFIED`*:**
   - Принимает `source.pdf`, `book-source.json`, `page-map.json`, `passport/metadata.json`.
   - Неизвестное `x_brn_research_summary` должно сохраниться как raw JSON blob / extension bag без потери при пересохранении.
   - Потребитель **не** обязан доверять `x_brn_research_summary.recommendations[]` — он выбирает активные модули сам на основе возможностей пакета (`capabilities[]`) и собственных правил.
4. **Reader (отображение):**
   - Показывает `printed_page_label` (с честным `null` на немых страницах) и привязку к `page_index`.
   - Для любой не проверенной человеком записи классификации отображает статус `not_reviewed` / `proposal`, а не `confirmed`.
   - Сохраняет кнопку/доступ к исходному `source.pdf` как единственному авторитетному источнику.

---

### 1.7. Оценка предложения о переходе к `BPKG v1.1.0`

**Вердикт: ПРЕЖДЕВРЕМЕННО. Сначала закрыть `BPKG v1.0.0`, не открывать `v1.1.0` параллельно.**

Причины:
1. **`BPKG v1.0.0` сам ещё не утверждён** — его статус `PROPOSED` / `CORRECTION PASS WITH WARNINGS`. Нельзя планировать `MINOR v1.1.0` поверх незафиксированной базы `1.0.0` и называть схемы «утверждёнными» (см. `CON-MED-01`).
2. **Не разрешён фундаментальный раскол между BRN `PROPOSED` и `ABB_SANDBOX` draft:**
   - `bibliography` (BRN) vs `bibliographic` (ABB upstream draft);
   - `system` (BRN) vs `scheme` (ABB upstream draft);
   - `ui_profile` как `string[]` (M0.2 `classification.json`) vs `string` (Stage 1).
3. **Нет ни одного реального сквозного теста `BRN → BPKG → ABB` с `x_*`**, а также не проверены 248-страничная книга и кириллические/апострофные правки `search.db`.
4. **Открытая дыра валидации `x_*`:** если переносить структуры Stage 1 в `v1.1.0`, их нужно выносить **не** как безразмерный `{}`, а как **строгие именованные под-схемы** (с `additionalProperties: false`, запретом `overall_percent`, проверкой `reviewer_kind` и обязательным `edition_version` у каталога).
5. **Ожидаемое место для `x_*` на переходный период:** до утверждения `v1.0.0` — только **отдельный внутренний файл BRN `research.json`** (для хранения черновиков и очереди задач) и **опциональный строго валидируемый со стороны BRN** `x_brn_*` снэпшот в `passport/metadata.json` **только** для экспериментального обмена.

---

## 2. Матрица несовместимостей Stage 1 ↔ `BPKG_V1_0_0_PROPOSAL` ↔ `ABB draft`

| Поле / концепция | `BRN_BPKG_CLASSIFICATION_INTEGRATION_PROPOSAL.md` | `BPKG_V1_0_0_PROPOSAL` (BRN) | `ABB_SANDBOX` upstream draft | Статус |
| :--- | :--- | :--- | :--- | :---: |
| Блок библиографии | `bibliographic` | `bibliography` | `bibliographic` | **Конфликт** |
| Год издания | `publication_year` | `year` | `year` | **Конфликт** |
| Код классификатора | `scheme` | `system` | `scheme` | **Конфликт** |
| Внешний блок `reconstruction_passport` | Есть (с `primary_source_rule`) | Нет (`reconstruction_disclaimer` на корне) | Нет | **Выдумано Stage 1** |
| `missing_fields_policy` | Отсутствует | Обязателен (`const: "preserve_null_never_fabricate"`) | — | **Пропущено Stage 1** |
| `classification.target_audience`, `reading_level`, `content_features`, `suggested_shelf` | Внутри `classification` | Запрещены (`additionalProperties: false`) | — | **Конфликт** |
| `package_id` в `package-meta.json` | Есть | Запрещено (`additionalProperties: false`) | — | **Конфликт** |
| `capabilities: "dual_page_view"` | Есть | Запрещено (нет в `enum`, нет `x_`) | — | **Конфликт** |
| `capabilities: "source_pdf", "full_text", "page_map"` | Пропущены | Все 3 **обязательны** (`allOf contains`) | — | **Конфликт** |
| `package_variant: "production_full"` | Есть в примере | Схема допускает, но **код BRN бросает `Error`** | — | **Невыполнимо в BRN** |
| `ui_profile` | Строка (`"technical_handbook"`) | В M0.2 `classification.json` — **массив** `string[]` | — | **Прямая коллизия** |
| Имя `x_*` расширения | `x_multidimensional_passport` + `x_classification_resolver` (в §3 только второе) | Любой `^x_[a-z0-9_]+$`, но без валидации тела | Не подтверждено кодом | **Не согласовано** |

---

## 3. Условия, при которых `x_*` можно безопасно использовать на этапе экспериментов

1. **Единое пространство имён:** зафиксировать префикс `x_brn_*` и только нижний регистр (`^x_[a-z0-9_]+$`).
2. **Внутренняя строгая валидация до экспорта:** поскольку `passport-metadata.schema.json` допускает любой JSON внутри `x_*`, BRN обязан валидировать тело `x_brn_*` **своей отдельной Draft 2020-12 схемой** с `strict: true`, `additionalProperties: false` и рекурсивным `a6SafeValue`.
3. **Запрет подмены `A2 / D-05`:** внутри `x_brn_*` запрещено использовать статус `confirmed` без `reviewer_kind: "human"` (автоматические предложения хранить в отдельном поле `proposal_status`, не в `verification.status`).
4. **Запрет полагаться на `x_*` в базовом рендере:** ABB должен успешно открывать книгу, даже если `x_brn_*` полностью отсутствует или удалён.
5. **Отдельный тест на round-trip:** считать совместимость `x_*` доказанной **только** после автоматического теста `импорт → пересохранение → экспорт → побайтовое/структурное сравнение` на реальном импортёре ABB.
