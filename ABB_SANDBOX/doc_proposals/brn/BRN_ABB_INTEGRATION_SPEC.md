# BRN ↔ ABB Integration Specification (`DRAFT PROPOSAL`)

> **Целевое размещение в репозитории BRN (после утверждения):** `docs/02_BOOKPACKAGE/BRN_ABB_INTEGRATION_SPEC.md`  
> **Статус:** `PROPOSED FOR OWNER APPROVAL` (ориентир контракта BRN ↔ ABB v1.0, без изменений в коде BRN и upstream ABB)

## 1. Назначение и границы ответственности

**Book Reconstruction Navigator (BRN — Станок № 1)** отвечает за работу с исходными PDF/сканами, извлечение/OCR, реконструкцию текста и структур, сохранение происхождения (`provenance`) и выпуск самодостаточного `.bpkg`.  
**Android Book Builder (ABB — Станок № 2)** отвечает за приём `.bpkg`, проверку инвариантов (`Fail Closed`), импорт во внутреннюю модель приложения, сборку UI/навигации/поиска и компиляцию APK.

**Строгие границы BRN:**
- BRN **не** формирует Android-ресурсы (`res/`, Kotlin-код, APK, манифесты Android, закладки/заметки пользователя в `.bpkg`).
- BRN **не** опирается на внутреннюю БД (`book_content.db`, `Room`) и CLI-опции ABB.
- Передача между станками происходит **исключительно** через согласованный ZIP-контейнер `.bpkg` (плюс комплект передачи релиза, описанный ниже).

## 2. Режимы комплектации и разделение осей

1. **`package_kind`:** строго `"production"` для пакетов, передаваемых в ABB. Внутренние `.brn-workspace.zip` и M0.2 `compact` без `source.pdf` не считаются производственными и отклоняются ABB.
2. **Ортогональные оси комплектации:**
   - `package_variant`: `"production_lite"` (Этап 1) | `"production_full"` (Этап 2);
   - `completeness_tier`: `"minimal"` | `"full"` | `"extended"`.
   - Допустимые сочетания v1.0: `production_lite + minimal` (Этап 1), `production_full + full | extended` (Этап 2).
3. **Допуск к приёму vs состояние реконструкции:**
   - `production_readiness` (`"production" | "working"`): определяет пригодность контейнера к приёму ABB. Наличие отдельных страниц `OCR_REQUIRED` не делает завершённый `minimal`-пакет невалидным (`"production"` допустимо при наличии реального содержимого и честных предупреждений). `"working"` означает черновой/незавершённый прогон и принимается ABB только по явному флагу `--allow-working`.
   - `reconstruction_state` (`"complete" | "partial_ocr_required" | "ocr_required" | "incomplete"`): отражает полноту и качество реконструкции в `reports/readiness-report.json` рядом с `consumer_warnings[]` и 7 группами метрик.

## 3. Комплект передачи BRN → ABB

Помимо самого `.bpkg`, выпускной пакет передачи BRN для ABB сопровождается проверяемым описанием:
- `<book_id>.bpkg` (производственный ZIP-архив);
- версия контракта (`contract_version`, SemVer) и ссылка на спецификацию;
- комплект согласованных JSON Schema Draft 2020-12;
- отчёт приёмочной проверки (`ABB_SANDBOX` / `verify-production-bpkg`);
- перечень честных ограничений и незавершённых элементов реконструкции (`readiness-report.json`);
- памятка по параметрам импорта в ABB (в т.ч. режим `--allow-working` при `production_readiness: "working"`, наличие/отсутствие опциональной `search.db`).

## 4. Правила эволюции и независимости

- Замороженные корневые файлы M0.2 (`manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json` как массив `[]`, `package-integrity.json`) **сохраняют обратную совместимость**.
- Экспериментальные/производительские метаданные BRN вне ядра контракта оформляются только под префиксом `x_brn_*` (`^x_[a-z0-9_]+$`).
- Любое изменение схемы `.bpkg` проходит двустороннее согласование через `Contract Change Proposal` и проверяется в `ABB_SANDBOX` до обновления кода.
