# Инвентаризация исходных материалов

**Дата ревизии:** 2026-12-26  
**Правило:** зафиксированы только фактически полученные файлы. Отсутствующие материалы явно отмечены без предположений об их содержимом.

---

## 1. Фактически переданные файлы (вложения текущего сеанса)

Все 8 файлов находятся в каталоге `public/assets/aistudio/`. Шесть схем скопированы без изменений в `schemas/bookpackage/`.

| № | Файл вложения | Логическое имя | Назначение | Версия / Статус | Применимость к архитектуре |
|---|---|---|---|---|---|
| 1 | `bookpackage_contract_spec_m0_md_d7c2cc23.md` | `BOOKPACKAGE_CONTRACT_SPEC_M0.md` | Спецификация контракта `BookPackage` (M0.1): состав `.bpkg`, `node_id`, 4 якоря, статусы проверки, 3 уровня валидации, сценарий M0.3 | `1.0.0-draft` (черновик) | Высокая — основа `docs/02_BOOKPACKAGE/` |
| 2 | `bookpackage_json_schema_spec_m0_2_md_b7460637.md` | `BOOKPACKAGE_JSON_SCHEMA_SPEC_M0_2.md` | Описание реализации 6 схем M0.2, правил межфайловой проверки и тестовых примеров PASS/FAIL | `1.0.0` (формальный контракт на аудите) | Высокая — фиксирует решения владельца от M0.1 |
| 3 | `manifest_schema_json_08ddf8c7.md` | `manifest.schema.json` | JSON Schema паспорта книги (`book_id`, `language`, `languages`, версии, профиль, `source_pdf_sha256`) | `1.0.0` (на аудите M0.2.1) | Основная — `schemas/bookpackage/manifest.schema.json` |
| 4 | `classification_schema_json_74d53e4a.md` | `classification.schema.json` | JSON Schema многометочной классификации и `ui_profile` | `1.0.0` (на аудите M0.2.1) | Основная — `schemas/bookpackage/classification.schema.json` |
| 5 | `toc_schema_json_815bf681.md` | `toc.schema.json` | JSON Schema рекурсивного дерева оглавления без дублирования якорей | `1.0.0` (на аудите M0.2.1) | Основная — `schemas/bookpackage/toc.schema.json` |
| 6 | `nodes_schema_json_c5764a6a.md` | `nodes.schema.json` | JSON Schema реестра узлов, `anchor_check`, `semantic_review` и 4 типов якорей | `1.0.0` (на аудите M0.2.1) | Основная — `schemas/bookpackage/nodes.schema.json` |
| 7 | `relations_schema_json_d6867438.md` | `relations.schema.json` | JSON Schema направленных отношений (`references`, `defines`, `illustrates`, `contains`) | `1.0.0` (на аудите M0.2.1) | Основная — `schemas/bookpackage/relations.schema.json` |
| 8 | `package_integrity_schema_json_1c7e9299.md` | `package-integrity.schema.json` | JSON Schema карты SHA-256 и размеров всех файлов кроме самого `package-integrity.json` | `1.0.0` (на аудите M0.2.1) | Основная — `schemas/bookpackage/package-integrity.schema.json` |

### Важное уточнение по прошлому аудиту

В тексте задания упоминалось, что ранее не был получен отдельный файл `relations.schema.json`. **В текущем наборе вложений файл `relations.schema.json` фактически присутствует** (`relations_schema_json_d6867438.md`) и скопирован в `schemas/bookpackage/relations.schema.json`.

---

## 2. Обнаруженные противоречия между переданными материалами

| ID | Источники | Суть противоречия | Рекомендуемое решение |
|---|---|---|---|
| CONF-01 | `BOOKPACKAGE_CONTRACT_SPEC_M0.md` vs `relations.schema.json` | В таблице M0.1 для `relations.json` указано необязательное поле `evidence_anchor`. В фактической схеме `relations.schema.json` задано `additionalProperties: false` и поля `evidence_anchor` нет | Решить в M0.2.1: либо добавить опциональное `evidence_anchor`, либо официально удалить его из спецификации |
| CONF-02 | `BOOKPACKAGE_CONTRACT_SPEC_M0.md` vs `nodes.schema.json` | В M0.1 не было явного разделения `anchor_check` и `semantic_review`, а в `BOOKPACKAGE_JSON_SCHEMA_SPEC_M0_2.md` и `nodes.schema.json` оно введено | Считать приоритетной модель M0.2 (разделение сохранено в новой документации) |
| CONF-03 | `BOOKPACKAGE_CONTRACT_SPEC_M0.md` vs `manifest.schema.json` | В M0.1 `languages` было открытым вопросом, а в M0.2 оба поля `language` и `languages` сделаны обязательными | Считать приоритетной модель M0.2; добавить проверку `language ∈ languages` в M0.2.1 |
| CONF-04 | `BOOKPACKAGE_CONTRACT_SPEC_M0.md` vs `manifest.schema.json` | В M0.1 `package-integrity.json` помечался как «опционален для чтения», в M0.2 — обязателен для `full`/`extended` с разрешённым кэшированием проверки в Runtime | Зафиксировать обязательность для `full`/`extended` (уже принято в M0.2) |
| CONF-05 | `BOOKPACKAGE_JSON_SCHEMA_SPEC_M0_2.md` vs фактические схемы | Документ M0.2 утверждает о готовности контракта к M0.3, но фактический аудит схем подтверждает открытые технические пробелы (пустой `text_anchor`, `custom_tag`/`custom_type`, `bbox` геометрия, `language ∈ languages`, пути с `//` и `..`) | Не закрывать M0.2 до выполнения M0.2.1 (`docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`) |

---

## 3. Отсутствующие материалы (упомянуты в задании, но не приложены)

Следующие файлы и архивы **не переданы** в текущее рабочее пространство и не были прочитаны:

| Материал | Категория | Комментарий |
|---|---|---|
| `BOOK-TO-APP Independent Architecture Proposal` | Проектный документ | Отсутствует |
| `BOOK-TO-APP Architecture Review R2` | Проектный документ | Отсутствует |
| `BOOK-NAV` (ZIP) | Старый исследовательский репозиторий | Упомянут как источник идеи паспорта книги (`SOURCE`, `NAV.md`, `UTILITY.yaml`); исходный код отсутствует |
| `book-nav-classic-v5` (ZIP) | Старый исследовательский репозиторий | Упомянут как источник механизмов извлечения/поиска; исходный код отсутствует |
| `BOOK-NAV-Classic-V6` (ZIP) | Старый исследовательский репозиторий | Упомянут как кандидат навигационного ядра; исходный код отсутствует |
| `BOOK-NAV-CLASSIC-FINAL-RELEASE-2` (ZIP) | Старый исследовательский репозиторий | Упомянут как источник канонической модели и контрактов; исходный код отсутствует |
| `Document-Navigator-Classic-v2` (ZIP) | Старый исследовательский репозиторий | Упомянут как источник конвейера, проверок целостности и provenance; исходный код отсутствует |
| `Document-Navigator-Classic`, `AAM-Language-Kernels`, `SOL-2`, `SPU-Framework-Agentic`, `Atlas-Engineering-Patterns` | Второстепенные репозитории | Упомянуты в предварительном обзоре; не переданы и не требуются для MVP |
