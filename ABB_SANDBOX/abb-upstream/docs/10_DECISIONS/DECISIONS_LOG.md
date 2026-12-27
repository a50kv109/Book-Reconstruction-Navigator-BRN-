# Журнал архитектурных решений ABB

---

## 1. Решения, утверждённые владельцем проекта

### 1.1. Методология совместного проектирования (ABB)

| ID | Решение | Статус | Источник |
| :--- | :--- | :---: | :--- |
| **ABB-D01** | **Параллельное проектирование контракта:** ABB проектируется как потребитель продукции BRN до завершения BRN, чтобы заранее определить точный состав `.bpkg`. | `APPROVED` | Указание владельца (2026-12-27) |
| **ABB-D02** | **Независимость станков:** ABB зависит только от документированного `.bpkg`, не обращается к внутреннему устройству BRN и не дублирует OCR/реконструкцию. | `APPROVED` | Указание владельца (2026-12-27) |
| **ABB-D03** | **Единый контракт `.bpkg` с уровнями комплектности:** не создавать несовместимые ZIP-форматы; использовать один контракт с обязательным ядром (`source.pdf` обязателен везде) и опциональными возможностями (`minimal` / `full` / `extended`). | `APPROVED` | Указание владельца (2026-12-27) |
| **ABB-D04** | **Обязательная классификация изданий:** различать три независимых уровня — тип издания, тематическую область и библиографическую классификацию (ББК, УДК и др.) с сохранением оригинального написания. | `APPROVED` | Указание владельца (2026-12-27) |
| **ABB-D05** | **Рабочий репозиторий архитектуры:** документация ABB ведётся в отдельном приватном репозитории `Android-Book-Builder-ABB` без написания кода и без правок BRN до отдельного разрешения. | `APPROVED` | Указание владельца (2026-12-27) |

### 1.2. Наследованные решения владельца из BRN (`A1–A9`, коммит `e985fce`)

ABB обязан соблюдать утверждённые владельцем правила первого станка (см. BRN `docs/05_VERIFICATION/BRN_ARCHITECTURE_ALIGNMENT_AND_REVISED_ROADMAP.md`, разд. 15.1):
- **A1:** основной `source.pdf` обязателен в каждом `Production BookPackage` (включая `production_lite`). Legacy M0.2 `compact` без `source.pdf` не является производственным пакетом.
- **A2:** `CHECKED` (зелёный) означает **только** проверку человеком по оригиналу; `auto_check` и `human_verification` хранятся раздельно.
- **A3:** `LOST` означает **только** подтверждённый дефект самого оригинала; технические ошибки получают `processing_state`.
- **A4:** `.bpkg` — производственный пакет; `.brn-workspace.zip` — внутренний сейв BRN (отклоняется ABB).
- **A6:** 7 независимых групп метрик готовности без единого взвешенного %.
- **A7:** в `production_full` фактически использованные доп. PDF включены физически; в `production_lite` — обязательны метаданные, происхождение и SHA-256.

---

## 2. Открытые решения, ожидающие выбора владельца (`OD-01` .. `OD-07`)

> **Важно:** ни одно из этих решений **не принято** самостоятельно. Реализация не начинается до их рассмотрения владельцем.

| ID | Вопрос | Варианты | Статус |
| :--- | :--- | :--- | :---: |
| **`OD-01`** | Стек Android-приложения | (А) Kotlin + Jetpack Compose + Material 3 *(рекомендация)* / (Б) Flutter (если нужен iOS) | `OPEN — DEFERRED` |
| **`OD-02`** | Язык CLI-оркестратора ABB | (А) TypeScript / Node.js 22 / (Б) Kotlin/JVM | `OPEN — DEFERRED` |
| **`OD-03`** | Поведение при отсутствии `search.db` в `minimal`/`production_lite` | (А) Отключать поиск / (Б) Требовать `search.db` от BRN / (В) Разрешить ABB только индексировать готовый `book-source.json` | `OPEN` |
| **`OD-04`** | Модель API-ключей для опционального внешнего ИИ | (А) Отложить в оффлайн-MVP / (Б) BYOK на устройстве / (В) Собственный прокси | `OPEN — DEFERRED` |
| **`OD-05`** | Префикс `applicationId` и хранение release-keystore | Задать доменный префикс и политику подписи | `OPEN — DEFERRED` |
| **`OD-06`** | Допустимость сборки черновиков `production_readiness: "working"` | (А) По флагу `--allow-working` с баннером / (Б) Только `"production"` | `OPEN` |
| **`OD-07`** | Передача `GAP-01..GAP-15` и `ISS-01..ISS-12` в план BRN | Утвердить объём и приоритет доработок контракта BRN | `OPEN — NEXT STEP` |

---

## 3. Инженерные предложения (`PROPOSED` — не утверждены как окончательные)

| ID | Предложение | Обоснование / ссылка | Статус |
| :--- | :--- | :--- | :---: |
| **PROP-01** | Сохранить совместимость с корневыми файлами M0.2 v1.0.0 (`manifest.json`, `toc.json`, `nodes.json`, `search.db`, `source.pdf`, `package-integrity.json`), вынося новые слои в `content/`, `structures/`, `navigation/`, `assets/`, `passport/`, `provenance/`, `reports/`. | [`13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md`](../03_BOOKPACKAGE_CONTRACT/13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md) | `PROPOSED` |
| **PROP-02** | Вынести `publication_types[]`, `subject_domains[]`, `topics[]` и `bibliographic_classifications[]` (ББК/УДК и др.) в `passport/metadata.json`, не ломая M0.2 `classification.json`. | [`14_BOOK_CLASSIFICATION_AND_PROFILING.md`](../04_BOOK_CLASSIFICATION/14_BOOK_CLASSIFICATION_AND_PROFILING.md) | `PROPOSED` |
| **PROP-03** | Использовать **три уровня отображения** сложных формул/таблиц: готовый PNG/SVG-кроп → оффлайн KaTeX / нативная таблица → переход к `source.pdf`. | [`07_TECH_STACK_COMPARISON.md`](../02_ARCHITECTURE/07_TECH_STACK_COMPARISON.md) | `PROPOSED` |
| **PROP-04** | Хранить резервную пару `(page_index, quote_hash)` рядом с `node_id` в пользовательских закладках до внедрения стабильных ID в BRN. | [`04_INTERNAL_BOOK_MODEL.md`](../02_ARCHITECTURE/04_INTERNAL_BOOK_MODEL.md) | `PROPOSED` |
| **PROP-05** | Включить `search.db` в стандартную комплектацию не только `full`, но и `minimal` (после решения `OD-03`). | [`13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md`](../03_BOOKPACKAGE_CONTRACT/13_PRODUCTION_BOOKPACKAGE_REQUIRED_CONTENT.md) | `PROPOSED` |
