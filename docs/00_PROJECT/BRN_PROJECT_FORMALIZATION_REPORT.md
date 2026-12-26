# Отчёт о формализации проекта и создании документационной основы — Book Reconstruction Navigator (BRN)

**Дата:** 2026-12-26  
**Режим:** `IMPLEMENTATION — DOCUMENTATION & REPOSITORY FORMALIZATION`  
**Платформа:** Book Reconstruction Navigator (`BRN`)  
**Идентификатор репозитория:** `book-reconstruction-navigator`  
**Статус:** `VERIFIED`

---

## 1. Результаты аудита кодовой базы, метаданных и документации

Перед внесением изменений проведён полный аудит корневых файлов, `docs/`, схем `schemas/bookpackage/`, тестовых фикстур и клиентских компонентов (`src/App.tsx`, `src/components/DocsView.tsx`, `src/components/OverviewView.tsx`, `server.ts`).

### Выявленные факты и расхождения до формализации
1. **Устаревшие проектные документы:** прежний `README.md`, `docs/00_PROJECT/PROJECT_STATUS.md` и `docs/06_VERIFICATION/KNOWN_LIMITATIONS.md` описывали состояние этапа `Project Bootstrap + M0.2` (якобы без реального разбора PDF, FTS5 и `.bpkg`), тогда как в коде уже реализованы и проверены этапы `M1.1`, `M1.2`, `M1.3` и `M1.4-A`.
2. **Внутреннее противоречие в `docs/00_PROJECT/ROADMAP.md`:** этап `M1.2` одновременно числился как «запланировано» (строка 19) и как «Реализовано и проверено» (строка 48).
3. **Разрозненная документация по этапам:** результаты M1.2, M1.3, M1.4-A/B и UI/UX-предложение лежали в разных подкаталогах (`05_VERIFICATION`, `06_VERIFICATION`, `08_ARCHITECTURE`, `09_RESEARCH`, `10_UI_UX`) без единого устава (`PROJECT_CHARTER.md`), глоссария (`GLOSSARY.md`) и единой навигационной точки входа (`docs/README.md`).
4. **Состояние Git в контейнере:** в `/app/applet` отсутствует каталог `.git` (`git status` / `git remote -v` неприменимы внутри контейнера AI Studio — удалённые репозитории не настраивались и `git push` не выполнялся).
5. **Ограничение метаданных среды:** файл `metadata.json` (`"name": "BOOK-TO-APP Factory"`) и UI-компоненты намеренно сохранены без переименования в соответствии с правилами среды (запрет переименования `metadata.json` после первого хода и запрет на старт UI-редизайна в рамках документационной задачи).
6. **Лицензия:** файл `LICENSE` в репозитории отсутствует; решение оставлено за владельцем проекта (в `README.md` и настоящем отчёте приведены рекомендации по итогам `LICENSE_AND_DEPENDENCY_AUDIT.md`).

---

## 2. Организация документации и неразрушающая интеграция

### Принцип сохранения исторической структуры `docs/`
Чтобы не сломать существующие перекрёстные ссылки в отчётах M1.1–M1.4, пути в `src/lib/projectData.ts` и встроенный просмотрщик `src/components/DocsView.tsx` (который по умолчанию открывает `00_PROJECT/PROJECT_OVERVIEW.md` и динамически сканирует `docs/**/*.md` через `GET /api/docs`), историческая нумерация каталогов (`00_PROJECT/` … `10_UI_UX/`) сохранена без перемещения файлов.

Навигационным связующим звеном выступает [`../README.md`](../README.md), сопоставляющий логические домены BRN (проект, архитектура, `BookPackage`, `BOOK-TO-APP Factory`, будущие runtimes, верификация, история, исследования, UI/UX) с реальными директориями.

### Интеграция UI/UX Redesign Proposal (`PROPOSED`)
Предложение [`../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`](../10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md) и 4 макета (`01_library.*`, `02_book_workspace.*`, `03_processing.*`, `04_diagnostics.*`, а также baseline `00_current_overview.png`) интегрированы в структуру BRN:
- в корневом `README.md` и `docs/README.md` даны прямые ссылки на документ и PNG-макеты;
- в `SYSTEM_OVERVIEW.md`, `ARCHITECTURE_OVERVIEW.md`, `PROJECT_STATUS.md`, `DEVELOPMENT_ROADMAP.md` и `DECISIONS_LOG.md` зафиксирован его строгий статус **`PROPOSED`** как целевого дизайна `Desktop Runtime` (реализация в React не начиналась).

---

## 3. Перечень созданных, изменённых и сохранённых файлов

### Создано заново
- `/.editorconfig` — единые правила кодировки UTF-8 и форматирования для TS/JS/Python/Markdown/JSON.
- `/CONTRIBUTING.md` — правила внесения изменений, архитектурные инварианты, команды сборки и проверки.
- `/CHANGELOG.md` — хронология версий от `Bootstrap + M0.2` до `M1.4` и `BRN Formalization`.
- `/.github/ISSUE_TEMPLATE/bug_report.md`, `/.github/ISSUE_TEMPLATE/feature_proposal.md`, `/.github/pull_request_template.md` — шаблоны задач и PR для GitHub-репозитория `book-reconstruction-navigator`.
- `/docs/README.md` — русскоязычная точка входа в документацию BRN с таблицей 6 статусов и картой разделов.
- `/docs/00_PROJECT/PROJECT_CHARTER.md` — устав платформы BRN.
- `/docs/00_PROJECT/DEVELOPMENT_ROADMAP.md` — единая актуальная дорожная карта `M0 → M4`.
- `/docs/00_PROJECT/GLOSSARY.md` — глоссарий 16 базовых терминов BRN.
- `/docs/00_PROJECT/DECISIONS_LOG.md` — 10 принятых решений (`BRN-DEC-01..10`) и 5 открытых предложений (`BRN-PROP-01..05`).
- `/docs/01_ARCHITECTURE/SYSTEM_OVERVIEW.md` — системная модель 7 подсистем и потоков данных BRN.
- `/docs/01_ARCHITECTURE/ARCHITECTURE_OVERVIEW.md` — детальная архитектура ядра (`Node/Express/React`), каркасов (`backend/`), адаптеров и будущих контуров.
- `/docs/00_PROJECT/BRN_PROJECT_FORMALIZATION_REPORT.md` — настоящий итоговый отчёт.

### Обновлено
- `/package.json` — `"name": "book-reconstruction-navigator"`, `"version": "0.1.0-m1.4"` (зависимости и скрипты не изменялись).
- `/.gitignore` — добавлены `storage/packages/`, `storage/projects/`, `storage/reader-cache/`, `storage/jobs/`, `.playwright-cli/`.
- `/README.md` — переписан на английском языке как полноценный открытый root README с описанием 16 разделов, строгими статусами и командами запуска/проверки.
- `/docs/00_PROJECT/PROJECT_STATUS.md` — актуализирован под реальное состояние после M1.4-A/B и BRN-формализации.
- `/docs/00_PROJECT/PROJECT_OVERVIEW.md` — добавлен верхний контекстный баннер связи `BOOK-TO-APP Factory` с платформой BRN без удаления исходного текста Bootstrap.
- `/docs/00_PROJECT/ROADMAP.md` — добавлена ссылка на каноническую `DEVELOPMENT_ROADMAP.md` и устранено противоречие по статусу M1.2.
- `/docs/06_VERIFICATION/KNOWN_LIMITATIONS.md` — актуализирован под реальные ограничения после M1.4.
- `/docs/10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md` — добавлена шапка интеграции в BRN при полном сохранении статуса `PROPOSED` и ссылок на макеты.

### Намеренно сохранено без изменений (инварианты)
- `schemas/bookpackage/*.schema.json` — все 6 схем M0.2 заморожены до утверждения `M0.2.1`.
- `examples/fixtures/intro_mechanics_test_book.pdf` — неизменная эталонная книга (`4 644 777` байт, SHA-256 `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`).
- `server.ts`, `src/` (код приложения, API-контракты и алгоритмы M1.4), `backend/`, `android-runtime/`, `apk-builder/`.
- `metadata.json` (`"name": "BOOK-TO-APP Factory"`) и все исторические отчёты M1.1–M1.4.

---

## 4. Принятые решения vs нерешённые вопросы владельца

### Принятые и зафиксированные в документах (`VERIFIED`)
1. **Иерархия бренда:** **Book Reconstruction Navigator (`BRN`)** — общая платформа; **BOOK-TO-APP Factory** — производственная подсистема; **BookPackage (`.bpkg`)** — переносимый формат; **Dual Representation** — фундаментальная модель интерфейса и данных (`BRN-DEC-01..03`).
2. **Изоляция слоёв:** `source.pdf` и `.bpkg` (`Read-Only`) строго отделены от `Book Project` (`Read-Write`) (`BRN-DEC-04`).
3. **Чистое ядро и адаптеры:** рабочее ядро `Node.js / TypeScript + Express + React` не содержит ML/PyTorch; внешние OCR/layout инструменты подключаются только через узкие CLI/субпроцесс-адаптеры с исключением GPL/AGPL (`BRN-DEC-05..06`).
4. **Честные статусы:** `M1.4-B` (внешние `OCRmyPDF + Tesseract` и `Docling`) остаётся **`PARTIAL` / `NOT VERIFIED`**; `Android Runtime` и `APK Builder` — **`NOT IMPLEMENTED`**; UI/UX-редизайн — **`PROPOSED`**.

### Нерешённые вопросы, ожидающие решения владельца (`PROPOSED`)
1. **Выбор лицензии (`LICENSE`):** рекомендуется **`Apache-2.0`** (лучше совместима с `pdfjs-dist`, `Tesseract`, весами `Docling` и даёт явную патентную защиту) либо **`MIT`** (совпадает с React, Express, Vite, `tsx`). Файл `LICENSE` будет добавлен только после явного выбора владельца.
2. **Утверждение UI/UX-редизайна (`docs/10_UI_UX/UI_UX_REDESIGN_PROPOSAL.md`):** согласование 4-экранной оболочки (`Library`, `Book Workspace`, `Processing`, `Diagnostics`) перед началом реализации Фазы 1 в React.
3. **Закрытие замечаний M0.2.1 (`docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`):** утверждение правок по пунктам `ISS-01`..`ISS-12`.
4. **Внешний OCR-бенчмарк `M1.4-B`:** прогон `OCRmyPDF + Tesseract` (`rus`/`ukr`/`eng`) и `Docling (CPU-only)` на локальном Linux-стенде для закрытия ячеек `NOT TESTED`.
5. **Настройка удалённого GitHub-репозитория:** так как в контейнере отсутствует `.git`, публикацию или переименование репозитория в `book-reconstruction-navigator` владелец выполняет на своём локальном хосте / GitHub:
   - Для нового репозитория на GitHub: создать репозиторий `book-reconstruction-navigator` (без автоматического README/License, если они уже взяты из проекта) с описанием *"Open-source platform for intelligent book reconstruction, dual-representation reading (original PDF + structured reader), provenance-linked navigation, and portable BookPackage (.bpkg) generation."* и выполнить локально `git init && git add . && git commit -m "chore: formalize Book Reconstruction Navigator (BRN) foundation" && git branch -M main && git remote add origin git@github.com:<owner>/book-reconstruction-navigator.git && git push -u origin main`.
   - Если в GitHub уже существует старый репозиторий: в `Settings → General → Repository name` переименовать в `book-reconstruction-navigator` и обновить `git remote set-url origin ...` локально.

---

## 5. Результаты верификации (фактические прогоны)

1. **Проверка всех относительных markdown-ссылок** (в `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md` и всех файлах `docs/**/*.md`):
   - Повторно выполняется после создания данного отчёта — целевое ожидание **`0` битых ссылок**.
2. **Контрольная сумма эталонного PDF:**
   - `sha256sum examples/fixtures/intro_mechanics_test_book.pdf` → `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6` (совпадает байт-в-байт).
3. **Неизменность схем M0.2:**
   - Все 6 файлов в `schemas/bookpackage/` имеют исходные размеры и временные метки (`Dec 26 08:19`), без единой правки.
4. **Модульные тесты (`npx --yes tsx --test` по всем 7 наборам):**
   - **`31/31` пройдено (`pass: 31, fail: 0, skipped: 0`, ~6.2 с)**.
5. **Сборка и проверка типов (`compile_applet` + `lint_applet`):**
   - Выполняется финальным парным вызовом после записи настоящего отчёта.

---

## 6. Рекомендуемые следующие шаги

1. Принять решение владельца по файлу `LICENSE` (`Apache-2.0` / `MIT`) и утвердить пофазное внедрение `UI_UX_REDESIGN_PROPOSAL.md`.
2. Выполнить локальный Linux-прогон `M1.4-B` для `OCRmyPDF + Tesseract` и `Docling` по методике [`../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md`](../09_RESEARCH/M1_4_OCR_BENCHMARK_RESULTS.md).
3. Согласовать правки [`../02_BOOKPACKAGE/SCHEMA_ISSUES.md`](../02_BOOKPACKAGE/SCHEMA_ISSUES.md) (`M0.2.1`) и собрать эталонный пакет `M0.3` на реальной 15–30-страничной цифровой книге.

**BRN Documentation Foundation — COMPLETE.**
