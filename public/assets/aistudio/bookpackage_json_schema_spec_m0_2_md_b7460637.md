# BOOK-TO-APP Factory — Реализация JSON Schema контракта `BookPackage` (M0.2)

**Статус документа:** Формальный контракт данных (JSON Schema Draft 2020-12)  
**Версия схемы:** `1.0.0`  
**Основание:** `BOOKPACKAGE_CONTRACT_SPEC_M0.md` + решения владельца проекта от этапа M0.1.

---

## 1. Реализованные решения и уточнения модели

Все решения владельца проекта зафиксированы в шести схемах:

| № | Решение / Уточнение | Как реализовано в схемах |
|---|---|---|
| 1 | **Поддержка нескольких языков** | В `manifest.schema.json` добавлены обязательный `language` (основной язык, BCP-47) и `languages` (непустой массив уникальных кодов языков содержимого). |
| 2 | **`package-integrity.json`** | Сделан обязательным для `full` и `extended` (и поддерживается для `compact`). Проверяется при первом открытии и изменении пакета; кэширование результата в Runtime разрешено. |
| 3 | **`source_pdf_sha256` в `Compact`** | Поле остаётся обязательным 64-hex SHA-256 во всех профилях: оно **идентифицирует оригинальный документ**, но не требует обязательного наличия `source.pdf` внутри `compact`. |
| 4 | **Разделение статусов проверки (B)** | Статус `verification_status` (`verified`, `unverified`, `ambiguous`) отделён от факта наличия страницы. Добавлено опциональное поле `anchor_check` (`passed`, `failed`, `not_checked`) для технической проверки координат/страницы и `semantic_review` (`human_confirmed`, `llm_proposed`, `heuristic`, `not_reviewed`) для подтверждения содержания. |
| 5 | **`semantic_anchor` vs `relations.json` (C)** | `semantic_anchor` в `nodes.json` используется **только для логической локализации** объекта (где он проявляется или к какому понятийному узлу привязан внутри текста, `target_node_id` + `locator_hint`), а `relations.json` — **для направленных смысловых отношений** между двумя полноценными узлами (`references`, `defines`, `illustrates`, `contains`). |
| 6 | **Исключение самохэширования (D)** | В `package-integrity.schema.json` запрещён ключ `package-integrity.json` (через `not` / `propertyNames`) и запрещены небезопасные пути (`../`, абсолютные пути, `\\`). |

---

## 2. Комплект шести JSON Schema (Draft 2020-12)

Созданы следующие файлы схем:
1. `manifest.schema.json` — паспорт книги, языки, версии (`schema_version`, `min_runtime_version`), профиль (`compact` / `full` / `extended`), `source_pdf_sha256`.
2. `classification.schema.json` — многометочная классификация (`categories[]` с `tag`, `confidence`, `source`), `uncertainty_flags[]` и `ui_profile[]`.
3. `toc.schema.json` — рекурсивное дерево иерархии оглавления (только `node_id`, `title`, опц. `printed_page_label`, `children[]` — **без дублирования якорей**).
4. `nodes.schema.json` — реестр типизированных объектов книги с `node_id`, `type`, `verification_status`, опциональными `anchor_check`, `semantic_review` и массивом `anchors[]` (4 независимых типа через `oneOf`).
5. `relations.schema.json` — направленные связи между узлами (`relation_id`, `source_node_id`, `target_node_id`, `type`, `verification_status`).
6. `package-integrity.schema.json` — контрольные суммы SHA-256 и размеры всех файлов пакета (с защитой от path traversal и исключением самого `package-integrity.json`).

---

## 3. Правила межфайловой проверки (не входят в JSON Schema)

JSON Schema проверяет **только уровень 1** (структуру, типы, диапазоны, форматы). Следующие проверки **обязан** выполнять отдельный детерминированный валидатор (Python / TS / Kotlin):

1. **Ссылочная целостность TOC → Nodes:** каждый `node_id` из `toc.json` обязан присутствовать в `nodes.json`.
2. **Ссылочная целостность Relations → Nodes:** оба поля `source_node_id` и `target_node_id` в `relations.json` обязаны существовать в `nodes.json` (а также `target_node_id` внутри `semantic_anchor`).
3. **Физическая проверка PDF:** каждый `page_index` в `page_anchor` / `region_anchor` / `text_anchor` обязан удовлетворять `0 <= page_index < total_pages_in_source_pdf` (если `source.pdf` присутствует в пакете).
4. **Существование ресурсов:** каждый `asset_path` в `nodes.json` и `cover_path` в `manifest.json` обязан реально существовать внутри ZIP-контейнера.
5. **Контроль целостности (`package-integrity.json`):**
   - фактический SHA-256 и `size_bytes` каждого файла внутри `.bpkg` совпадают с записью в `package-integrity.json`;
   - ни один файл (кроме самого `package-integrity.json`) не отсутствует в карте хэшей;
   - при `package_profile` = `full` или `extended` файл `source.pdf` **обязан** присутствовать, и его SHA-256 обязан совпадать с `manifest.json -> source_pdf_sha256`.
6. **Безопасность ZIP-архива:** отсутствие записей с `..`, начальным `/`, обратным слэшем `\`, дублирующимися путями и симлинками; защита от zip-bomb (ограничение коэффициента распаковки).

---

## 4. Тестовые примеры (воспроизводимые)

### 4.1. Корректные примеры (PASS для JSON Schema)

* **`manifest.json` (valid, `full`, двуязычная книга):**
  ```json
  {
    "book_id": "book_a1b2c3d4e5f60718",
    "title": "Введение в основы механики",
    "language": "ru",
    "languages": ["ru", "en"],
    "schema_version": "1.0.0",
    "min_runtime_version": "1.0.0",
    "package_profile": "full",
    "source_pdf_sha256": "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
    "created_at": "2026-12-26T08:00:00Z",
    "page_count": 20
  }
  ```
* **`classification.json` (valid):**
  ```json
  {
    "book_id": "book_a1b2c3d4e5f60718",
    "categories": [
      { "tag": "educational", "confidence": 0.92, "source": "llm" },
      { "tag": "technical", "confidence": 0.78, "source": "rule_based" }
    ],
    "ui_profile": ["reader_reflow", "reader_pdf", "toc", "figures_registry", "tables_registry", "search"]
  }
  ```
* **`toc.json` (valid):**
  ```json
  [
    {
      "node_id": "ch-01",
      "title": "Глава 1. Основные понятия",
      "printed_page_label": "3",
      "children": [
        { "node_id": "sec-01-01", "title": "1.1. Силы и векторы", "children": [] }
      ]
    }
  ]
  ```
* **`nodes.json` (valid — все 4 типа якорей, без принудительного `bbox` для главы):**
  ```json
  [
    {
      "node_id": "ch-01",
      "type": "chapter",
      "title": "Глава 1. Основные понятия",
      "verification_status": "verified",
      "anchor_check": "passed",
      "semantic_review": "human_confirmed",
      "anchors": [
        { "anchor_type": "page_anchor", "page_index": 2, "printed_label": "3" }
      ]
    },
    {
      "node_id": "fig-01",
      "type": "figure",
      "title": "Рис. 1. Схема сил",
      "verification_status": "verified",
      "anchor_check": "passed",
      "semantic_review": "llm_proposed",
      "asset_path": "assets/figures/fig-01.webp",
      "anchors": [
        { "anchor_type": "page_anchor", "page_index": 4 },
        { "anchor_type": "region_anchor", "page_index": 4, "bbox": [0.15, 0.25, 0.85, 0.60] }
      ]
    },
    {
      "node_id": "term-01",
      "type": "term",
      "title": "Ускорение",
      "verification_status": "ambiguous",
      "anchor_check": "passed",
      "semantic_review": "not_reviewed",
      "anchors": [
        { "anchor_type": "text_anchor", "page_index": 9, "char_start": 120, "char_end": 195 },
        { "anchor_type": "semantic_anchor", "target_node_id": "ch-01", "locator_hint": "mentioned_in_intro" }
      ]
    }
  ]
  ```
* **`relations.json` (valid):**
  ```json
  [
    {
      "relation_id": "rel-01",
      "source_node_id": "ch-01",
      "target_node_id": "fig-01",
      "type": "references",
      "verification_status": "verified"
    }
  ]
  ```
* **`package-integrity.json` (valid):**
  ```json
  {
    "algorithm": "sha256",
    "files": {
      "manifest.json": {
        "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        "size_bytes": 412
      },
      "source.pdf": {
        "sha256": "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
        "size_bytes": 1048576
      }
    }
  }
  ```

### 4.2. Некорректные примеры (FAIL на уровне JSON Schema)

* **Отсутствует обязательное поле:** `manifest.json` без `languages` или без `source_pdf_sha256` → **FAIL**.
* **Неверный тип/диапазон:**
  - `classification.json` с `confidence: 1.5` (допустимо `0.0..1.0`) → **FAIL**.
  - `nodes.json` с `page_index: -1` → **FAIL**.
  - `nodes.json` с `bbox: [0.2, 0.3, 1.4, 0.8]` (выход за `0.0..1.0`) → **FAIL**.
* **Некорректный якорь:** `region_anchor` без `bbox` или с лишним полем `char_start` (`additionalProperties: false`) → **FAIL**.
* **Недопустимый статус:** `verification_status: "approved"` (допустимы только `verified`, `unverified`, `ambiguous`) → **FAIL**.
* **Небезопасный путь / самохэш в `package-integrity.json`:** ключи `"../secret.txt"` или `"package-integrity.json"` → **FAIL**.

### 4.3. Примеры, проходящие JSON Schema, но отклоняемые межфайловым валидатором

1. `toc.json` ссылается на `"node_id": "ch-99"`, которого нет в `nodes.json`.
2. `nodes.json` содержит `page_index: 999`, тогда как в `source.pdf` всего 20 страниц.
3. `manifest.json` имеет `package_profile: "full"`, но в ZIP отсутствует `source.pdf`.
4. `package-integrity.json` содержит валидную по формату 64-hex строку, которая не совпадает с реальным SHA-256 файла `source.pdf`.

---

## 5. Отчёт о результатах M0.2 и готовность к M0.3

* **Что реализовано:** все 6 схем JSON Schema Draft 2020-12, поддержка нескольких языков, разделение `anchor_check` и `semantic_review`, защита от небезопасных путей в `package-integrity.schema.json`.
* **Ограничения / противоречия исходной спецификации:** в M0.1 не было явного разделения технической проверки якоря и подтверждения смысла — устранено в `nodes.schema.json`. Также `source_pdf_sha256` теперь явно трактуется как идентификатор оригинала во всех профилях, включая `Compact`.
* **Готовность к M0.3:** контракт данных полностью формализован. Можно переходить к **M0.3** — сборке первого реального эталонного `.bpkg` на небольшой цифровой книге (15–30 страниц) и написанию простого проверочного скрипта.