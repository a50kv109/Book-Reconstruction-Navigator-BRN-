# Журнал решений проекта (Decisions Log) — BRN

**Проект:** Book Reconstruction Navigator (`BRN`)  
**Дата:** 2026-12-26  
**Статус документа:** `VERIFIED`

Журнал объединяет утверждённые системные решения (включая историческую преемственность с [`ARCHITECTURE_DECISIONS.md`](ARCHITECTURE_DECISIONS.md)) и чётко отделяет от них предложения (`PROPOSED`), ожидающие согласования владельцем проекта.

---

## 1. Принятые решения (`VERIFIED` / `IMPLEMENTED`)

| ID | Решение | Статус | Обоснование и эффект |
| --- | --- | --- | --- |
| **BRN-DEC-01** | **Book Reconstruction Navigator (BRN)** — основное имя платформы (`book-reconstruction-navigator`), **BOOK-TO-APP Factory** — производственная подсистема внутри BRN | `VERIFIED` | Идентичность точно отражает интеллектуальную суть продукта (реконструкция структуры + навигация с привязкой к оригиналу), сохраняя роль Factory в производстве `.bpkg` и приложений. |
| **BRN-DEC-02** | **Dual Representation** (`Original` + `Reader`) с двусторонней привязкой по якорям как фундаментальный принцип | `VERIFIED` | Пользователь не теряет достоверность формул, таблиц и иллюстраций при удобном чтении, поиске и перестройке текста. |
| **BRN-DEC-03** | **BookPackage (`.bpkg`)** как независимый переносимый контракт (M0.2) между обработкой и клиентами чтения | `VERIFIED` | Разделяет жизненные циклы конвейера извлечения и целевых оболочек (Desktop / Android); пересборка клиента не требует переразбора PDF. |
| **BRN-DEC-04** | Чёткое разделение слоёв **BookPackage (Read-Only)** и **Book Project / User Data (Read-Write)** | `VERIFIED` | Закладки, заметки, позиция чтения (`last_char_offset`), настройки вида и ручные правки TOC хранятся в `storage/projects/<book_id>/project.json` и не нарушают SHA-256 целостность `.bpkg`. |
| **BRN-DEC-05** | **Node.js / TypeScript + Express + React/Vite** как активное рабочее ядро (Linux Desktop First); отказ от встраивания ML/PyTorch в ядро | `VERIFIED` | Подтверждено на этапах M1.1–M1.4: высокая скорость, потоковая передача PDF по HTTP Range, чистый `node:zlib` PNG-кроп и переносимый SQLite FTS5 (`node:sqlite`, совместимый с Python `sqlite3` и Android). |
| **BRN-DEC-06** | Узкие внешние адаптеры (CLI / субпроцесс / JSON) для опциональных движков `OCRmyPDF` и `Docling` без включения GPL/AGPL-кода | `VERIFIED` | Сохраняет лицензионную чистоту (`Verso`, `KOReader`, `BigOcrPDF` исключены из кодовой базы) и переносимость `.bpkg`. |
| **BRN-DEC-07** | Постраничная маршрутизация `textCoverageRouter` и чанковый checkpoint/resume (`storage/jobs/<book_id>/progress.json`) | `VERIFIED` | Позволяет честно выявлять сканы и дефекты вроде `\u0000` (стр. 6 эталона) и безопасно возобновлять длинные прогоны по чанкам 10–25 страниц. |
| **BRN-DEC-08** | Неразрушающая нормализация текста (дегифенация с аудитом смещений, тегирование колонтитулов `role_tag`, нормализация `ё → е` только в `search_body`) | `VERIFIED` | Сохраняет неизменный `raw_text` и повышает точность полнотекстового поиска FTS5 (`bm25()`, фильтр `node_type`) без скрытой потери исходных данных. |
| **BRN-DEC-09** | Динамические PNG-кропы формул и таблиц по `bbox` вместо хрупкого принудительного LaTeX-OCR по умолчанию | `VERIFIED` | Гарантирует точную визуальную проверку сложных обозначений прямо внутри Reader-панели. |
| **BRN-DEC-10** | Заморозка файлов `schemas/bookpackage/*.schema.json` до утверждения `M0.2.1`; целевой Android Runtime (M3) и APK Builder (M4) вынесены за стабильный `.bpkg` | `VERIFIED` | Предотвращает расхождение контракта с реализованными валидаторами и сборщиками; ранние решения `ADR-001`..`ADR-010` из `ARCHITECTURE_DECISIONS.md` сохраняют силу. |

---

## 2. Предложения, ожидающие решения владельца (`PROPOSED`)

| ID | Предложение | Статус | Документ с деталями | Что требуется для утверждения |
| --- | --- | --- | --- | --- |
| **BRN-PROP-01** | Переработка веб-прототипа в 4-экранную настольную оболочку (**Library**, **Book Workspace**, **Processing**, **Diagnostics**) | `PROPOSED` | [`../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`](../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md) | Подтверждение 4 макетов и пофазного плана внедрения владельцем проекта |
| **BRN-PROP-02** | Выбор итоговой конфигурации внешнего `OcrAdapter` (`OCRmyPDF + Tesseract` vs опциональный `Docling CPU-only`) | `PROPOSED` / `NOT VERIFIED` | [`../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md`](../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md) | Завершение бенчмарка `M1.4-B` на локальном Linux с `tesseract-ocr` и `ocrmypdf` |
| **BRN-PROP-03** | Закрытие 12 замечаний схемы M0.2 (`ISS-01`..`ISS-12`, включая `text_anchor`, `bbox`, `evidence_anchor` в `relations.schema.json`) | `PROPOSED` | [`../02_BOOKPACKAGE/SCHEMA_ISSUES.md`](../02_BOOKPACKAGE/SCHEMA_ISSUES.md) | Подтверждение правок схемы перед переходом к этапу `M0.2.1` |
| **BRN-PROP-04** | Выбор открытой лицензии репозитория (`Apache-2.0` или `MIT`) | `PROPOSED` | [`../09_RESEARCH/LICENSE_AND_DEPENDENCY_AUDIT.md`](../09_RESEARCH/LICENSE_AND_DEPENDENCY_AUDIT.md) | Явное решение владельца проекта перед созданием файла `LICENSE` |
| **BRN-PROP-05** | Принятие или уточнение правил классификации комбинированных нижних колонтитулов (`Стр. X из Y` внутри текстового блока) и отложенный аудит 5 отсутствующих архивов `BOOK-NAV*` | `PROPOSED` | [`../08_ARCHITECTURE/M1_4_ARCHITECTURE_CHANGES.md`](../08_ARCHITECTURE/M1_4_ARCHITECTURE_CHANGES.md), [`../07_HISTORY/SOURCE_MATERIALS.md`](../07_HISTORY/SOURCE_MATERIALS.md) | Повторная проверка при загрузке архивов и развитии эвристик P2 |

---

## Связанные документы

- Исходный ADR-реестр Bootstrap: [`ARCHITECTURE_DECISIONS.md`](ARCHITECTURE_DECISIONS.md)
- Устав проекта: [`PROJECT_CHARTER.md`](PROJECT_CHARTER.md)
- Аудит схем M0.2: [`../02_BOOKPACKAGE/SCHEMA_ISSUES.md`](../02_BOOKPACKAGE/SCHEMA_ISSUES.md)
