# BRN — Согласование архитектуры и пересмотренная дорожная карта производства цифровых книг

**Дата:** 27 декабря 2026 г.  
**Версия кодовой базы на диске:** `0.1.0-m1.5`  
**Режим работы:** только архитектурная документация. Исходный код, схемы `schemas/bookpackage/*.schema.json` (M0.2), исходные PDF, тесты и пользовательские данные **не изменялись**.  
**Предыдущие документы:**  
- `docs/05_VERIFICATION/BRN_STRATEGIC_ALIGNMENT_AUDIT.md`  
- `docs/05_VERIFICATION/BRN_FULL_STRATEGIC_ROADMAP.md`  
- `docs/05_VERIFICATION/ANTIGRAVITY_ENGINEERING_AUDIT.md`  
- `docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`

---

## 0. Классификация утверждений (строгое разделение фактов и предложений)

### 0.1. Подтверждённые факты о текущем коде (`0.1.0-m1.5`)
- Основной рабочий стек: **Node.js (>=22.14.0) + Express + TypeScript (`server.ts`) + React 19 / Vite 8**, движок извлечения `pdfjs-dist` (`6.5.438`) + Ghostscript (`10.02.1`), поиск на встроенном `node:sqlite` (FTS5). `backend/` (Python/FastAPI + PyMuPDF) — неактивный каркас без установленных зависимостей в текущей среде.
- **53** модульных и регрессионных теста в `src/**/*.test.ts` (подтверждены в `ANTIGRAVITY_ENGINEERING_AUDIT.md`; фактический `grep` по `src/` насчитывает `53` теста).
- Замороженные схемы `schemas/bookpackage/*.schema.json` (6 файлов, M0.2 v1.0.0) уже содержат:
  - `package_profile: { "enum": ["compact", "full", "extended"] }` (`manifest.schema.json:57`, `bookPackageValidator.ts:13`);
  - разрешение любых безопасных относительных путей в `package-integrity.schema.json:18` (кроме самого `package-integrity.json`);
  - `additionalProperties: true` в корне `manifest`, `classification`, `nodes` и `additionalProperties: false` в `relations`, `toc`, `package-integrity` (зафиксировано в `SCHEMA_ISSUES.md` как `ISS-06`).
- В `bpkgBuilder.ts:252` профиль `extended` пока собирается идентично `full` (`source.pdf`, `search.db`, `assets/page_NNN_img_M.png`, 6 JSON-файлов). В `nodes.json` сохраняется только `text_excerpt` (до `320` символов), `relations.json` всегда `[]`.
- `bpkgBuilder.ts:199` при отсутствии языка подставляет `'und'`, а `src/lib/extraction/bookPackageMapper.ts:35` (предпросмотр) всё ещё подставляет `'ru'`.
- `src/lib/extraction/pdfExtractionEngine.ts:436,588` генерирует порядковые ID: `p${pageIndex}_b${idx}` (блоки) и `p${pageIndex}_img${imageIdx}` (изображения); `readerBuilder.ts:336` задаёт ID таблицы как `sanitizeId(group[0].block_id)`.
- `src/lib/extraction/anchorService.ts` реализует `computeQuoteHash` (32 hex-символа SHA-256), сборку и проверку `page_anchor`, `region_anchor`, `text_anchor`; `semantic_anchor` намеренно не генерируется и не проверяется (`not_checked`).
- `src/lib/extraction/textCoverageRouter.ts` классифицирует страницы (`digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`, `unknown`), но реального OCR-движка нет (`ocrFallbackImplemented: false`).
- `src/lib/reconstruction/reconstructionReport.ts` строит честный `ProgressiveReconstructionReport` (API `GET /api/reconstruction/:bookId/report`), но в UI он не выводится как очередь задач.
- `src/lib/bpkg/safeZip.ts:25` работает целиком в памяти (`Buffer`) и имеет лимиты `maxEntries: 512`, `maxSingleFileBytes: 64 МБ`, `maxTotalUncompressedBytes: 128 МБ`, `maxCompressionRatio: 100`; `server.ts` использует `multer.memoryStorage()`.
- `src/lib/project/bookProjectStore.ts` хранит настройки Reader, позицию чтения, закладки, заметки и `toc_overrides` атомарно (`randomUUID().tmp` + `renameSync`).
- `src/lib/jobs/jobProgressStore.ts` ведёт постраничный checkpoint (чанки `10–25` стр.) с проверкой SHA-256 и `processor_version`.
- `src/lib/runtime/desktopPaths.ts` разделяет неизменяемые файлы программы (`resourcesDir`) и записываемые каталоги (`dataDir`, `cacheDir`, `configDir`).
- `MarkdownViewer.tsx` используется **только** в `DocsView.tsx` для проектной документации. Генератора Markdown для книг в коде нет.
- Физическая установка автономного `.deb` `0.1.0-m1.5` на Linux Mint 22.3 Cinnamon и живой GUI-проход (Chrome/Cinnamon) остаются `NOT VERIFIED`.

### 0.2. Принятые и утверждённые владельцем концептуальные требования
1. BRN — **первый производственный станок** линии выпуска цифровых знаний, производящий самостоятельный промежуточный продукт (**`Production BookPackage`**). Конечные приложения (Android-приложение, EPUB, веб-книга, база знаний) строятся **другими станками**, которые не повторяют OCR, разбор PDF и реконструкцию.
2. **Неизменный основной оригинал (`source.pdf`)** — **обязательная** составляющая **каждого** `Production BookPackage` (включая облегчённые производственные комплектации). Выпуск стандартного производственного пакета без основного PDF **запрещён**. Облегчённая комплектация может сокращать только дополнительные отчёты, подробную техническую историю и вспомогательные материалы. Существующий M0.2 `compact` (допускающий отсутствие `source.pdf`) **не считается** полноценным `Production BookPackage`.
3. **Жёсткое логическое разделение** между **`BRN Workspace Archive`** (сохранение/восстановление работы самого станка BRN) и **`Production BookPackage`** (передача готовой цифровой книги другим производственным станкам).
4. **Обязательный Паспорт цифровой реконструкции** с явным предупреждением о производной природе цифровой версии и приоритете оригинала.
5. **Разделение автоматической проверки и подтверждения человеком:** статус **`CHECKED`** (зелёный) означает **исключительно** проверку фрагмента человеком непосредственно по оригиналу (`human_verified`). Автоматическая проверка фиксируется отдельно и никогда автоматически не даёт `CHECKED`. Цвет — только дополнительный канал (обязательны значок и текст).
6. **Строгое значение `LOST`:** `LOST` устанавливается **только** при подтверждении, что информация отсутствует или нечитаема **в самом оригинале**. Ошибки extraction, OCR, сопоставления узлов и необработанные страницы получают отдельные технические состояния обработки (`processing_state`), а не `LOST`.
7. **Связь цифровых фрагментов с оригиналом** («Посмотреть в оригинале» → страница PDF + выделение области) и бережная стратегия перепривязки узлов при повторном извлечении без потери истории исправлений.
8. **Честная многомерная модель оценки качества (A6):** матрица из **7 независимых групп показателей** без единого взвешенного процента общей готовности. Целевая планка `93–95%` — ориентир для оценки текста и структуры, а не гарантия и не единая цифра.
9. **Два разных назначения и расширения контейнеров (A4):** **`.bpkg`** для `Production BookPackage` и **`.brn-workspace.zip`** для `BRN Workspace Archive` при сохранении совместимости со спецификацией M0.2 `extended` там, где это технически возможно (без создания конкурирующей схемы без доказанной необходимости).
10. **Мягкий лимит активных книг (A5):** мягкое предупреждение при превышении **10** активных книг без жёсткой блокировки.
11. **Политика дополнительных PDF (A7):** основной `source.pdf` обязателен во всех `Production BookPackage`; в `production_full` включаются использованные дополнительные экземпляры вместе с реестром происхождения; в `production_lite` физическое включение дополнительных PDF необязательно, но сведения о них, SHA-256 и происхождение сохраняются; `.brn-workspace.zip` сохраняет все исходные экземпляры и рабочие материалы.
12. **Сменная OCR-архитектура (A8):** `OCRmyPDF + Tesseract` утверждён как первоначальный базовый вариант для Linux Mint 22.3 за интерфейсом сменных адаптеров (с возможностью последующего сравнительного тестирования `Docling`, `Surya`, `Marker` и других движков).
13. **Роль `backend/` (A9):** Python/FastAPI-каркас остаётся резервным и не активируется в текущих этапах без конкретной архитектурной необходимости; основной конвейер BRN остаётся на Node.js/TypeScript.

### 0.3. Архитектурные предложения (требуют проверки на этапе реализации и тестов)
- Использование существующей спецификации M0.2 `extended` для обоих логических назначений (`.bpkg` и `.brn-workspace.zip`) без создания конкурирующей ZIP-схемы.
- Event-sourced ядро `Book Source Model` (`base_snapshot` + append-only `corrections.jsonl`) с проверкой ревизии производных проекций и тестами восстановления после сбоев.
- Многоступенчатый алгоритм пересопоставления узлов (node reconciliation) вместо опоры только на один `anchor_fingerprint`.
- Точные правила сериализации `production_full` и `production_lite` (с обязательным основным `source.pdf` в обоих вариантах) и механизм проверки целостности при импорте/экспорте.

### 0.4. Статус решений владельца и оставшихся открытых вопросов
Базовые решения **A1–A9** полностью утверждены владельцем проекта. Сводная таблица утверждённых решений и перечень оставшихся открытых технических вопросов — в **Разделе 15**.

### 0.5. Риски и вопросы, требующие дополнительного исследования
- Поведение `node:sqlite` + потокового ZIP на реальных сканах 300–500 стр. (`> 128 МБ` несжатых данных, `> 512` записей).
- Алгоритм перепривязки узлов при слиянии/разделении абзацев (`1 → N` и `N → 1`) после OCR или смены `EXTRACTION_VERSION`.
- Формат хранения и экспорта сложных таблиц (объединённые ячейки, многостраничные таблицы) и формул (дроби, матрицы, интегралы).
- Сравнительное тестирование OCR-адаптеров (`OCRmyPDF + Tesseract` против `Docling`, `Surya`, `Marker` и др.) на едином наборе реальных страниц после завершения базового адаптера (Этап 5).
- Физическая проверка автономного `.deb` (`0.1.0-m1.5`, встроенный Node.js `v22.23.2`, `Depends: ghostscript`) и GUI на Linux Mint 22.3.

---

## 1. Целевая архитектура BRN и исправление противоречия предыдущей дорожной карты

### Что было неточно в предыдущем документе (`BRN_FULL_STRATEGIC_ROADMAP.md`)
В предыдущем варианте Этапа 3 предлагалось складывать **в один и тот же** `.bpkg` (`extended`) одновременно и цифровую модель книги для внешних потребителей, и внутреннее состояние рабочего места BRN (позицию чтения, фильтры очереди, незавершённые операции, настройки UI, журнал перезапусков сервера).  
**Архитектурное противоречие:** это смешивало *продукт первого передела* (`BookPackage`) с *внутренним сейвом станка* (`Workspace Archive`). Внешний `Android Book Builder` не должен зависеть от внутренних файлов, очередей и настроек BRN.

Кроме того, два технических утверждения в предыдущей редакции были слишком категоричными и корректируются здесь:
1. Формулировка *«противоречащие версии книги структурно невозможны»* заменена на точную: *согласованность достигается через проверку `source_model_revision`, транзакционную атомарную запись и детерминированную свёртку `fold(base_snapshot, corrections.jsonl)` — и должна быть доказана тестами с имитацией сбоев*.
2. Опора только на `anchor_fingerprint` недостаточна при изменении границ абзацев — заменена на многоступенчатый **Node Reconciliation** (Раздел 10 ниже).

### Исправленная схема производственной линии

```text
  [СЫРЬЁ]                [ПЕРЕДЕЛ 1: BRN]                  [ПРОДУКТ ПЕРЕДЕЛА 1]         [ПЕРЕДЕЛ 2+: ВНЕШНИЕ СТАНКИ]
Исходные PDF /       ┌──────────────────────────┐        ┌──────────────────────┐       ┌──────────────────────────┐
сканы / несколько ──▶│  Исследование, OCR/извл.,│───────▶│ Production           │──────▶│ Android Book Builder     │
экземпляров книги    │  реконструкция, проверка │        │ BookPackage (.bpkg)  │   ┌──▶│ EPUB Builder             │
                     │  человеком, оценка       │        │ • Оригинал (обяз.)   │   ├──▶│ Web Book Builder         │
                     │  качества и provenance   │        │ • Реконструкция      │   └──▶│ Knowledge / AI Builder   │
                     └────────────┬─────────────┘        │ • Паспорт + статусы  │       └──────────────────────────┘
                                  │                      │ • Provenance         │        (не повторяют OCR,
                                  ▼                      └──────────────────────┘         разбор PDF и проверку!)
                     ┌──────────────────────────┐
                     │ BRN Workspace Archive    │
                     │ (.brn-workspace.zip)     │
                     │  внутренний сейв станка: │
                     │  очередь, Reader prefs,  │
                     │  все копии PDF, .tmp)    │
                     │  Экспорт ↔ Evict ↔ Импорт│
                     └──────────────────────────┘
```

---

## 2. Производственная модель и границы ответственности BRN

| Входит в зону ответственности BRN (передел 1) | НЕ входит в BRN (переделы 2+) |
| :--- | :--- |
| Приём и неизменяемое хранение одного или нескольких PDF-экземпляров | Генерация APK, выбор UI-шаблонов Android-приложения |
| Оценка качества исходников, формирование паспорта книги | Дизайн тем, викторин, карточек и сценариев обучения конечного приложения |
| Извлечение текста, структуры, таблиц, формул, иллюстраций, схем | Интерпретация смысла книги нейросетью *вместо* исходного текста |
| Распознавание сканов (OCR — на Этапе 5) и явная маркировка дефектов | Повторение OCR/анализа PDF в downstream-программах |
| Человеческая проверка, очередь решений, сохранение истории правок | Хранение пользовательских данных чтения конечных читателей |
| Выпуск `Production BookPackage` с оригиналом, provenance и статусами | Распространение или публикация готовых мобильных приложений |

---

## 3. Контракт `Production BookPackage` (публичный продукт)

`Production BookPackage` — **самодостаточный, независимый от внутренней архитектуры BRN** пакет, который может читать любой внешний станок, зная только спецификацию пакета. Внешний потребитель **не обязан** понимать React, Express, SQLite-кэш или пути Linux-хранилища BRN.

### Два уровня готовности производственного пакета
| Уровень (`production_readiness`) | Значение | Можно ли передавать в Builder? |
| :--- | :--- | :--- |
| **`working`** (рабочий) | Книга ещё реконструируется; есть `UNCERTAIN` / `UNRESOLVED` / необработанные страницы | **Да, с явным предупреждением** о неполноте и списком открытых проблем |
| **`production`** (для производства) | Пройдены обязательные проверки качества, паспорт подтверждён, критические дефекты либо устранены, либо явно зафиксированы как `LOST` (невосстановимо по вине оригинала) | **Да**, стандартный вход для создания производных продуктов |

### Рекомендуемые логические слои `Production BookPackage` поверх M0.2 `.bpkg`
В корне сохраняются все обязательные файлы M0.2 v1.0.0 (обратная совместимость), а расширенный производственный слой располагается в строгих подкаталогах, полностью перечисленных в `package-integrity.json`:

```text
BookPackage (.bpkg, package_profile = "extended" для Production BookPackage)
│
├── manifest.json                   # [M0.2] book_id, title, languages, source_pdf_sha256, schema_version, package_profile
├── classification.json             # [M0.2] категории книги и декларативный ui_profile
├── toc.json                        # [M0.2] дерево оглавления (ссылки на node_id)
├── nodes.json                      # [M0.2] реестр узлов + якоря + verification_status + semantic_review
├── relations.json                  # [M0.2] направленные связи между узлами (без выдуманных связей)
├── search.db                       # [M0.2] опциональный/стандартный переносимый SQLite FTS5 индекс
├── source.pdf                      # [ОБЯЗАТЕЛЬНО для ЛЮБОГО Production BookPackage] неизменённый основной PDF-оригинал
├── assets/                         # [M0.2 + расширение]
│   ├── page_NNN_img_M.png          #   извлечённые изображения (совместимо с M0.2)
│   ├── catalog.json                #   единый каталог: images / tables / formulas / diagrams + SHA-256 + bbox
│   ├── tables/                     #   PNG-кропы и CSV/структурные файлы таблиц (Этап 5)
│   ├── formulas/                   #   PNG-кропы формул + LaTeX (Этап 5)
│   └── diagrams/                   #   схемы и чертежи (Этап 5)
│
├── passport/
│   └── metadata.json               # Паспорт цифровой реконструкции + предупреждение пользователю + инструменты
│
├── content/
│   ├── book-source.json            # Полная структурированная цифровая модель (без обрезки text_excerpt 320!)
│   └── book.md                     # Производная Markdown-проекция с ревизией и якорями
│
├── provenance/
│   ├── sources.json                # Основной оригинал + дополнительные использованные экземпляры (SHA-256, роль)
│   ├── source-mapping.json         # Связь каждого node_id с source_copy_id, page_index, bbox, quote_hash, методом
│   └── corrections-summary.jsonl   # Существенные исправления и решения, повлиявшие на итоговый текст (без UI-шума)
│
├── reports/
│   ├── quality-report.json         # Многомерное качество исходника и реконструкции (книга / страница / объект)
│   └── readiness-report.json       # Вычисленные раздельные метрики готовности + production_readiness
│
├── package-meta.json               # package_kind: "production" | "workspace_archive", variant: "production_full" | "production_lite" | "workspace_full", format_version
└── package-integrity.json          # [M0.2] SHA-256 + size_bytes КАЖДОГО файла в архиве (включая source.pdf, кроме самого себя)
```

> **Примечание о дополнительных PDF (утверждено, A7):** основной `source.pdf` **обязателен всегда**. В `production_full` дополнительные экземпляры, реально использованные при реконструкции, включаются в `provenance/sources/<copy_id>.pdf` вместе с реестром `provenance/sources.json`. В `production_lite` дополнительные PDF могут не включаться физически, но сведения о них, SHA-256 и происхождение обязательно сохраняются в `provenance/sources.json`. В `BRN Workspace Archive` (`.brn-workspace.zip`) сохраняются все исходные экземпляры. См. **Раздел 15.1 (A7)**.

### Комплектации `Production BookPackage` и исключение M0.2 `compact` *(утверждено владельцем, A1, A4, A7)*
- **Полный `Production BookPackage` (`*.bpkg`, `variant: "production_full"`, базовый):** включает **обязательный `source.pdf`**, **фактически использованные дополнительные PDF** (`provenance/sources/<copy_id>.pdf` + `provenance/sources.json`), `content/book-source.json`, `content/book.md`, `passport/`, `assets/`, `provenance/` (включая `corrections-summary.jsonl`), `reports/` и `search.db`.
- **Облегчённый `Production BookPackage` (`*.bpkg`, `variant: "production_lite"`):** включает **обязательный `source.pdf`**, `content/book-source.json`, `toc.json`, `passport/metadata.json`, `provenance/source-mapping.json` и `provenance/sources.json` (с метаданными, происхождением и SHA-256 всех использованных дополнительных PDF), минимальный `reports/readiness-report.json` и базовые `assets/`, но **может сокращать или исключать** физические файлы дополнительных PDF, подробные вспомогательные отчёты, расширенную техническую историю (`corrections-summary.jsonl`) и `search.db`.
- **Существующий M0.2 `compact`:** допускает отсутствие `source.pdf` (для обратной совместимости старых M0.2-клиентов), поэтому **НЕ считается полноценным `Production BookPackage`**. При импорте или проверке готовности к передаче в производственные станки он маркируется как `non_production_legacy_compact` (и не может быть выпущен как стандартный `Production BookPackage`).

### 3.1. Матрица сквозной согласованности `source.pdf`, доп. копий и расширений по всем контрактам

| Контракт / слой | Расширение / `package_kind` | Требование к основному `source.pdf` | Дополнительные экземпляры PDF | Проверка / поведение при несоответствии |
| :--- | :--- | :--- | :--- | :--- |
| **`Production BookPackage` (`production_full`)** | `*.bpkg` (`production`) | **Обязателен** в корне (`source.pdf`) | **Включаются** реально использованные в `provenance/sources/<copy_id>.pdf` + реестр и SHA-256 | Сборка завершается ошибкой `PRODUCTION_SOURCE_PDF_REQUIRED`; выпуск блокируется |
| **`Production BookPackage` (`production_lite`)** | `*.bpkg` (`production`) | **Обязателен** в корне (`source.pdf`) | Физически могут опускаться; **обязательны** метаданные, происхождение и SHA-256 в `provenance/sources.json` | Сборка завершается ошибкой `PRODUCTION_SOURCE_PDF_REQUIRED`; без реестра доп. копий (если они использовались) пакет невалиден |
| **`BRN Workspace Archive` (`workspace_full`)** | `*.brn-workspace.zip` (`workspace_archive`) | **Обязателен** в корне (`source.pdf`) | **Все** исходные экземпляры книги + все рабочие материалы BRN | Ошибка сборки/восстановления; `evict` запрещён до полной верификации архива |
| **Паспорт (`passport/metadata.json`)** | оба `.bpkg` и `.brn-workspace.zip` | `sources.primary_file_included: true`, `primary_pdf_sha256` (64 hex), `primary_source_copy_id` совпадает | `auxiliary_copies[]` с `sha256`, `role`, `pages_used`, `included_in_package` | Невалидный производственный паспорт |
| **`manifest.json` (M0.2)** | `package_profile: "extended"` (или M0.2 `"full"`) | `source_pdf_sha256` побайтно совпадает с `source.pdf` | Фиксируются вне строгих полей M0.2 в `provenance/sources.json` | Отказ валидации `SOURCE_PDF_SHA_MISMATCH` / `SOURCE_PDF_REQUIRED` |
| **`package-integrity.json` (M0.2)** | все контейнеры M0.2 `extended` | Обязательная запись `"source.pdf": { "sha256", "size_bytes" }` без self-hash | Все физически включённые `provenance/sources/*.pdf` обязательно хэшируются здесь | Отказ валидации `UNLISTED_ARCHIVE_FILE` / `INTEGRITY_MISSING_FILE` |
| **Legacy M0.2 `compact`** | `*.bpkg` (`non_production_legacy_compact`) | ❌ Может отсутствовать (только обратная совместимость) | Не поддерживается | **Не является** `Production BookPackage`; импорт только со статусом `incomplete` |
| **Импорт в BRN** | `.bpkg` и `.brn-workspace.zip` | Для `production` и `workspace_archive`: строгая проверка наличия и SHA-256 `source.pdf`; для legacy `compact`: только с предупреждением | Проверка SHA-256 для всех физически включённых копий | Ошибка `400` для битого `production`/`workspace_archive`; честное предупреждение для legacy `compact` |
| **Контракт Android Book Builder** | Принимает **только** `*.bpkg` (`production`) | `source.pdf` **обязателен**; при отсутствии или несовпадении SHA-256 пакет отклоняется | В `production_full` доступны локально; в `production_lite` проверяются по реестру `provenance/sources.json` | `.brn-workspace.zip` и `non_production_legacy_compact` не принимаются как стандартный производственный вход |

---

## 4. Контракт `BRN Workspace Archive` (внутренний сейв станка)

`BRN Workspace Archive` предназначен **исключительно** для сохранения, освобождения места (`Export & Evict`) и полного восстановления рабочего процесса BRN. Он использует отдельное расширение **`.brn-workspace.zip`** (A4) поверх совместимой с M0.2 `extended` внутренней структуры (без создания конкурирующей схемы без доказанной необходимости) и явно помечается `package_kind: "workspace_archive"`, `variant: "workspace_full"` в `package-meta.json`.

### Распределение компонентов: общие vs только Workspace vs только Production

| Компонент | `Production BookPackage` (`.bpkg`) | `BRN Workspace Archive` (`.brn-workspace.zip`) | Замечание |
| :--- | :---: | :---: | :--- |
| `manifest.json`, `classification.json`, `toc.json`, `nodes.json`, `relations.json`, `package-integrity.json` | ✅ Обязательно | ✅ Обязательно | Базовый M0.2-слой (общий) |
| `source.pdf` (неизменяемый основной оригинал) | ✅ Обязательно | ✅ Обязательно | Обязателен для проверки достоверности (A1) |
| `provenance/sources/<copy_id>.pdf` (доп. экземпляры) | ✅ В `production_full` (фактически использованные); ⚙️ опц. в `production_lite` (но реестр + SHA-256 обяз.) | ✅ Все исходные экземпляры | Утверждено владельцем (A7) |
| `passport/metadata.json` | ✅ Обязательно | ✅ Обязательно | Паспорт цифровой реконструкции |
| `content/book-source.json`, `content/book.md` | ✅ Обязательно | ✅ Обязательно | Единая модель + проекция MD |
| `assets/*` + `assets/catalog.json` | ✅ Обязательно | ✅ Обязательно | Рисунки, кропы, схемы |
| `provenance/sources.json`, `source-mapping.json`, `corrections-summary.jsonl` | ✅ `sources.json` + `source-mapping.json` обяз.; `corrections-summary.jsonl` опц. в `production_lite` | ✅ Обязательно | История происхождения и правок |
| `reports/quality-report.json`, `readiness-report.json` | ✅ `readiness-report.json` обяз.; `quality-report.json` опц. в `production_lite` | ✅ Обязательно | Честные 7 групп метрик и ограничения (A6) |
| `search.db` (FTS5) | ✅ Стандартно (опц. в `production_lite`) | ⚙️ Пересобираемый кэш | Внешним станкам полезен, BRN умеет пересобрать |
| `workspace/decision-queue.json` | ❌ Нет | ✅ Только Workspace | Активная очередь, фильтры, курсор проверки |
| `workspace/corrections-full.jsonl` | ❌ Нет | ✅ Только Workspace | Включая отклонённые черновики/промежуточные шаги |
| `workspace/project.json` (`bookProjectStore`) | ❌ Нет | ✅ Только Workspace | Шрифт, тема, позиция чтения, личные закладки/заметки |
| `workspace/progress.json` (`jobProgressStore`) | ❌ Нет | ✅ Только Workspace | Постраничные checkpoint обработки чанков |
| `workspace/history.jsonl` | ❌ Нет | ✅ Только Workspace | Аудит операций BRN (загрузки, перезапуски, экспорты) |
| `workspace/archive-meta.json` | ❌ Нет | ✅ Только Workspace | `workspace_format_version`, `brn_app_version`, статус `eviction` |

### Как BRN формирует `Production BookPackage` (`.bpkg`) из рабочего проекта
1. Считывает актуальное состояние `effective_state = fold(base_snapshot, corrections.jsonl)` и проверяет `source_model_revision`.
2. Обновляет `content/book.md`, `nodes.json`, `toc.json`, `reports/*`, `passport/metadata.json` из одного снимка ревизии.
3. Проверяет наличие неизменного основного `source.pdf` и его совпадение с `source_pdf_sha256` (при отсутствии — **жёсткий отказ** выпуска для любого варианта: `production_full` и `production_lite`).
4. Отбрасывает всё из `workspace/*` (личные закладки, позицию чтения, фильтры очереди, историю перезапусков BRN).
5. Формирует `provenance/source-mapping.json`, `provenance/sources.json` (с происхождением и SHA-256 всех использованных копий). Для `production_full` дополнительно копирует фактически использованные вспомогательные PDF в `provenance/sources/<copy_id>.pdf` и включает `provenance/corrections-summary.jsonl`; для `production_lite` физические файлы доп. копий и подробная история могут опускаться.
6. Определяет `production_readiness: "working" | "production"` и выводит предупреждение пользователю, если есть `UNCERTAIN` / `LOST` / технические ошибки (`processing_state`) / необработанные страницы.
7. Подписывает `package-integrity.json` (включая `source.pdf` и все включённые `provenance/sources/*.pdf`) и выполняет обязательную повторную самопроверку архива.

### Как будущий Android Book Builder потребляет `Production BookPackage` (`.bpkg`)
1. Проверяет, что передан `.bpkg`, читает `package-meta.json` и проверяет `package_kind === "production"` (`.brn-workspace.zip` и legacy M0.2 `compact` без `source.pdf` **не принимаются** как стандартный производственный пакет).
2. Проверяет `package-integrity.json` (SHA-256 каждого файла), **обязательное наличие `source.pdf`** и совпадение с `manifest.source_pdf_sha256` и `passport.sources.primary_pdf_sha256`.
3. Читает `passport/metadata.json` → показывает пользователю обязательное предупреждение о цифровой реконструкции.
4. Читает `toc.json`, `content/book-source.json` (или `book.md`), `assets/catalog.json`, `provenance/source-mapping.json` → строит экраны чтения, поиска, таблиц, формул и кнопку «Посмотреть в оригинале».
5. Отображает значки, текст и цветовую индикацию **раздельно** для `auto_check`, `human_verification`, `reliability_status` и `processing_state`, а также **7 групп метрик** без единого взвешенного %. **Никакого OCR, разбора PDF-слоя или знания внутренностей BRN.**

---

## 5. Архитектура `Book Source Model` (уточнённая, проверяемая)

### Логический источник истины и гарантия согласованности
- **Неизменяемый вход:** `source.pdf` (SHA-256) + `extraction-result.json` (неизменяемый результат конкретного `EXTRACTION_VERSION`).
- **Логический источник истины:** `base_snapshot` (в `source-model.json`) + append-only журнал `corrections.jsonl`.
- **Материализованное состояние (`source-model.json`):** хранит `base_snapshot_sha256`, `last_applied_correction_seq` и `source_model_revision = sha256(base_snapshot_sha256 | last_applied_correction_seq)`.
- **Инвариант согласованности (проверяется при открытии и перед экспортом):**
  1. Если число валидных строк в `corrections.jsonl` > `last_applied_correction_seq` (например, сбой сразу после записи в JSONL, до перезаписи снимка) → **детерминированная до-свёртка (replay)** хвоста журнала в `source-model.json`.
  2. Если последняя строка `corrections.jsonl` оборвана (невалидный JSON из-за аварийного отключения питания) → карантин битой строки в `corrections.corrupt.log`, явное предупреждение пользователю, сохранение последней целой ревизии.
  3. Все производные файлы (`book.md`, `nodes.json`, `search.db`, `readiness-report.json`) содержат `source_model_revision`. Если ревизия не совпадает с текущей — проекция считается `stale` и **обязательно пересобирается** перед выпуском пакета.
- **Честная оговорка:** этот механизм обеспечивает согласованность **только** при корректной реализации атомарной записи (`fsync` + `renameSync`), проверке ревизий и покрытии fault-injection тестами (а не «магически по определению»).

---

## 6. Система provenance и истории исправлений

Каждый фрагмент `Book Source Model` хранит явную цепочку происхождения:
- **Откуда взято:** `source_copy_id` (`book_<sha16>`), `page_index`, `bbox` (display-space точки PDF), `normalized_bbox` (`[0..1]`), `printed_page_label`, `extraction_method` (`native_pdf_text` / `ocr_fallback`), `extraction_engine` + `engine_version`.
- **Что было в оригинале:** `original.raw_text` + `original.raw_text_sha256` (не перезаписывается никогда).
- **Что предложила система:** `proposals[]` (массив, не затирает предыдущие варианты: `dehyphenation_v1`, `ocr_tesseract`, `heuristic`, `llm_proposed` с обоснованием).
- **Что решил человек:** события в `corrections.jsonl` с `seq`, `correction_id`, `node_id`, `expected_raw_sha256`, `operation` (`CONFIRM` / `REJECT` / `EDIT` / `MARK_UNCERTAIN` / `MARK_LOST`), `before`, `after`, `status_after`, `origin` (`human` / `system`), `note`, `timestamp`.
- **Принцип для AI/LLM (в будущем):** интерпретация или пояснение нейросети хранится как **отдельный аннотационный слой** (`annotations` / `proposals`), и **никогда** автоматически не становится текстом книги без явного действия человека.

---

## 7. Формальная система статусов достоверности, технических состояний и доступная визуализация

**Главные правила (утверждено владельцем):**
1. Автоматическая проверка — даже полностью успешная — **никогда** не устанавливает статус `CHECKED` (зелёный статус человеческого подтверждения).
2. **`CHECKED`** означает **только** то, что человек проверил соответствующий фрагмент непосредственно по оригиналу.
3. **`LOST`** означает **только** подтверждённое отсутствие или нечитаемость информации **в самом оригинале**. Ошибки extraction, OCR, сопоставления узлов и необработанные страницы **никогда** не помечаются как `LOST`.

### 7.1. Раздельные поля хранения на каждом узле (четыре независимые оси)
```json
{
  "reliability_status": "RECOGNIZED | CHECKED | RECONSTRUCTED | UNCERTAIN | LOST",
  "processing_state": "PROCESSED | NOT_PROCESSED | EXTRACTION_ERROR | OCR_REQUIRED | OCR_ERROR | RECONCILIATION_ORPHANED",
  "auto_check": {
    "status": "not_run | passed | warning | failed",
    "method": "native_pdf_text | ocr_fallback | anchor_validation | coverage_router | dual_source_compare",
    "engine_version": "1.1.1",
    "checked_at": "2026-12-27T00:00:00Z",
    "details": []
  },
  "human_verification": {
    "status": "not_reviewed | checked | reconstructed | uncertain | confirmed_lost | rejected",
    "origin": "human_direct_original",
    "verified_by": null,
    "verified_at": null,
    "source_pdf_sha256": "<64 hex>",
    "extraction_version": "1.1.1",
    "note": null
  }
}
```
1. **Канонический статус достоверности (`reliability_status`):**
   - `RECOGNIZED` — получено автоматически (PDF text layer или OCR), **человеком по оригиналу ещё не проверялось** (даже при `auto_check.status === "passed"`!).
   - `CHECKED` — **человек** сверил фрагмент непосредственно по оригиналу (`human_verification.status === "checked"`) и подтвердил соответствие.
   - `RECONSTRUCTED` — повреждённый/искажённый фрагмент восстановлен по контексту или ручной правке с сохранением ссылки на исходный текст (`human_verification` хранит, подтверждено ли восстановление человеком).
   - `UNCERTAIN` — сохраняется сомнение (низкое качество скана, битая кодировка, неоднозначная таблица/формула, расхождение двух PDF-копий, сбой перепривязки узла).
   - `LOST` — **подтверждённый дефект оригинала**: информация физически отсутствует или нечитаема в самом исходном PDF (запрещено выдумывать текст!).
2. **Техническое состояние обработки (`processing_state`) — отдельно от `LOST`:**
   - `PROCESSED` — узел успешно прошёл этап извлечения/обработки.
   - `NOT_PROCESSED` — страница или блок ещё не обрабатывались.
   - `EXTRACTION_ERROR` — технический сбой движка извлечения PDF.
   - `OCR_REQUIRED` — скан или битый текстовый слой, ожидающий OCR (OCR не запускался).
   - `OCR_ERROR` — технический сбой OCR-движка.
   - `RECONCILIATION_ORPHANED` — после переизвлечения узел не удалось однозначно сопоставить со старым.
3. **Автоматическая проверка (`auto_check`)** хранится **отдельно** от человеческого подтверждения (`human_verification`).
4. **Человеческое подтверждение (`human_verification`)** обязательно фиксирует `origin`, `verified_by`, `verified_at`, проверяемый `source_pdf_sha256` и `extraction_version`.

### 7.2. Таблица визуализации (доступность для людей с нарушением цветовосприятия)

| Статус в UI (текст) | Цвет (дополнительно!) | Значок | Когда устанавливается | Отображение в Markdown / Android Builder |
| :--- | :--- | :---: | :--- | :--- |
| **Распознано** | Обычный (базовый) | `[A]` | Автоизвлечение PDF/OCR, в т.ч. при `auto_check: passed` (без проверки человеком!) | Обычный текст + метаданные «автоматически распознано, не проверено человеком» |
| **Проверено человеком** | Зелёный | `[✓]` | **Только** при `human_verification.status === "checked"` | Зелёная метка/полоса + `[✓] Проверено по оригиналу` (+ дата/версия источника) |
| **Реконструировано** | Синий (если подтверждено) / жёлтый (если нет) | `[↺]` | Восстановлено по контексту/правке; оригинал сохранён рядом | Пометка «Реконструировано — доступно сравнение с оригиналом» |
| **Неопределённо** | Жёлтый | `[?]` | Повреждённый слой, `mixed_page`, спорная таблица/формула, расхождение копий | Жёлтая полоса + кнопка «Посмотреть в оригинале» |
| **Утрачено (дефект оригинала)** | Красный | `[!]` | **Только** `confirmed_lost`: подтверждено, что в оригинале нечитаемо или отсутствует | Красная рамка + текст не додуман + ссылка на скан страницы |
| **Техн. состояние (`OCR_REQUIRED` / `*_ERROR` / `NOT_PROCESSED` / `ORPHANED`)** | Серо-оранжевый | `[⚙]` / `[⚠]` | Ошибки ПО, необработанная страница, ожидает OCR или перепривязки *(НЕ `LOST`!)* | Явное техническое уведомление с причиной, без обвинения оригинала |

### 7.3. Разрешённые переходы состояний
```text
[извлечение PDF/OCR] ──▶ RECOGNIZED   (processing_state: PROCESSED; auto_check: passed|warning;
                                       human_verification: not_reviewed — НИКОГДА не CHECKED!)
                     ──▶ UNCERTAIN    (corrupted_text_layer, mixed_page, table_row, formula, failed anchor)
                     ──▶ processing_state: NOT_PROCESSED | EXTRACTION_ERROR | OCR_REQUIRED | OCR_ERROR
                         (НИКОГДА автоматически не ставится LOST!)

RECOGNIZED ──[ТОЛЬКО человек сверил по оригиналу]──▶ CHECKED (human_verification.status = "checked")
           ──[найдено сомнение]────────────────────▶ UNCERTAIN
           ──[текст восстановлен с правкой]────────▶ RECONSTRUCTED

UNCERTAIN  ──[человек подтвердил по оригиналу]─────▶ CHECKED
           ──[человек внёс восстановление]─────────▶ RECONSTRUCTED
           ──[человек подтвердил дефект оригинала]─▶ LOST (human_verification.status = "confirmed_lost")

LOST       ──[найдена более чистая копия PDF]──────▶ RECOGNIZED / UNCERTAIN (с новым source_copy_id!)
           ──[реконструкция по контексту]──────────▶ RECONSTRUCTED (с явной пометкой источника)
```
**Маппинг к замороженному M0.2 (`nodes.schema.json`):**
- `CHECKED` (только `human_verification.status === "checked"`) → `verification_status: "verified"`, `semantic_review: "human_confirmed"`;
- `RECONSTRUCTED` → `verification_status: "verified" | "ambiguous"`, `semantic_review: "human_confirmed" | "heuristic"`;
- `RECOGNIZED` (включая `auto_check.status === "passed"` без человека!) → `verification_status: "unverified"`, `semantic_review: "heuristic" | "not_reviewed"`;
- `UNCERTAIN` / `LOST` / техн. ошибки → `verification_status: "ambiguous"`, `semantic_review: "not_reviewed" | "heuristic"`.  
Полные точные поля `reliability_status`, `processing_state`, `auto_check` и `human_verification` сохраняются в `content/book-source.json` и `metadata` узла.

---

## 8. Паспорт цифровой реконструкции (редакция текста и JSON-структура)

### 8.1. Окончательная редакция предупреждения пользователя
> **Паспорт цифровой реконструкции**
>
> Данная цифровая книга создана путём извлечения, распознавания, структурирования и реконструкции включённого оригинала. При подготовке цифровой версии соблюдается принцип максимальной точности передачи содержания, структуры и смысла исходного издания без произвольного переписывания текста.
>
> Вместе с тем исходный материал может содержать дефекты печати или сканирования, повреждения страниц, нечитаемые фрагменты, утраты текста или неоднозначную вёрстку, а автоматическое распознавание и эвристическое структурирование могут допускать ошибки. Поэтому цифровая реконструкция **не гарантирует** буквального стопроцентного соответствия оригиналу на каждом участке.
>
> Отдельные фрагменты помечены статусами достоверности (Распознано, Проверено, Реконструировано, Неопределённо, Утрачено). **Первичным источником является включённая в пакет оригинальная копия PDF** — при любых сомнениях следует обратиться к ней. Цифровая реконструкция служит производной рабочей версией для чтения, поиска, копирования и анализа.

### 8.2. Структура `passport/metadata.json`
```json
{
  "passport_schema_version": "1.0.0",
  "disclaimer": {
    "version": "1.0.0",
    "title": "Паспорт цифровой реконструкции",
    "text": "…(текст выше)…",
    "primary_source_rule": "original_pdf_is_authoritative"
  },
  "bibliographic": {
    "title": "",
    "authors": [],
    "edition": null,
    "year": null,
    "publisher": null,
    "isbn": null,
    "original_language": "und",
    "additional_languages": [],
    "page_count": 0,
    "human_verified": false
  },
  "sources": {
    "primary_source_copy_id": "book_<sha16>",
    "primary_pdf_sha256": "<64 hex>",
    "primary_file_included": true,
    "auxiliary_copies": [
      { "source_copy_id": "book_<sha16>", "sha256": "<64 hex>", "role": "comparison | backup | page_donor", "pages_used": [], "included_in_package": false }
    ],
    "conflict_policy": "no_auto_merge"
  },
  "pipeline": {
    "brn_version": "0.1.0-m1.5",
    "extraction_engine": "pdfjs_dist_node",
    "extraction_engine_version": "6.5.438",
    "extraction_version": "1.1.1",
    "ocr_engines_used": [],
    "methods_used": ["native_pdf_text"],
    "generated_at": "..."
  },
  "reconstruction_summary": {
    "production_readiness": "working | production",
    "counts_by_status": {
      "RECOGNIZED": 0,
      "CHECKED": 0,
      "RECONSTRUCTED": 0,
      "UNCERTAIN": 0,
      "LOST": 0
    },
    "processing_state_counts": {
      "PROCESSED": 0,
      "NOT_PROCESSED": 0,
      "EXTRACTION_ERROR": 0,
      "OCR_REQUIRED": 0,
      "OCR_ERROR": 0,
      "RECONCILIATION_ORPHANED": 0
    },
    "auto_check_passed_blocks": 0,
    "human_verified_blocks": 0,
    "total_blocks": 0,
    "known_limitations": [],
    "unresolved_issues_count": 0
  }
}
```

---

## 9. Многомерная модель оценки качества реконструкции (вместо одного процента)

Целевой ориентир владельца проекта — **`93–95%`** — фиксируется как **контрольная планка качества для оценки качества текста и структуры**, а **не** как гарантия для любой книги и **не** как единое число, скрывающее потерянную таблицу или формулу.

Модель строится как **7 независимых групп измерений без единого взвешенного процента общей готовности** *(утверждено владельцем, A6)* — покрывает все ранее предложенные 11 показателей и пригодна для внешних станков:

| Группа / измерение | Какие из 11 показателей входят | Конкретные поля / формулы | Ед. измерения | Условие готовности |
| :--- | :--- | :--- | :--- | :--- |
| **1. Паспорт и структура** | (1) Цифровой паспорт, (2) Оглавление и структура | `required_fields_filled / total_required`; `toc_resolved / toc_total`; `toc_human_verified / toc_total`; `toc_ambiguous` | шт. + % + флаг | Паспорт подтверждён; `toc_ambiguous = 0` |
| **2. Полнота извлечения** *(coverage)* | (3) Автоматическое извлечение текста | `pages_processed / page_count`; распределение `digital_text` / `scanned_page` / `corrupted_text_layer` / `mixed_page` / `unknown` | стр. + % | `pending = 0`, `failed = 0` *(не означает точность!)* |
| **3. Качество исходника и точность распознавания** *(quality / OCR)* | Качество слоя | `garbage_ratio` по страницам и книге; `OCR_REQUIRED` / `EXTRACTION_ERROR` / `OCR_ERROR` (отдельно от `LOST`!); подтверждённая доля `LOST`; (при наличии ручной выборки — оценка `CER/WER`) | % + кол-во стр. | Оценка явно отделена от полноты; тех. ошибки не смешаны с дефектами оригинала |
| **4. Степень человеческой проверки** *(verification)* | (4) Человеческая проверка текста | `human_verification.status === "checked"` (`CHECKED`) / `total_text_nodes`; **отдельно** `auto_check.status === "passed"` (не засчитывается в человеческую проверку!), `RECOGNIZED`, `RECONSTRUCTED`, `UNCERTAIN`, `LOST` | узлы + % | Показывается честно (может быть `0%` при `100%` извлечения и `100%` `auto_check: passed`) |
| **5. Сложные объекты** | (5) Таблицы, (6) Формулы, (7) Иллюстрации, (8) Схемы и чертежи | По каждому типу отдельно: `detected`, `with_asset_crop`, `structured`, `UNCERTAIN`, `LOST`, `CHECKED(human_verified)` | шт. + % (или `N/A` / `not_classified`) | `0` неклассифицированных или `N/A` после подтверждения |
| **6. Связность с оригиналом** *(grounding)* | Связи с `source.pdf` | `nodes_with_valid_region_anchor / total_nodes`; `anchor_failed`; `RECONCILIATION_ORPHANED` | узлы + % | `anchor_failed = 0`, `RECONCILIATION_ORPHANED = 0` |
| **7. Выпуск и открытые проблемы** | (9) Полнота реконструкции, (10) Готовность Markdown, (11) Общая сводка | `UNCERTAIN + LOST` (отдельно техн. ошибки `NOT_PROCESSED` / `OCR_REQUIRED` / `*_ERROR`); статус `book.md` (`missing` / `stale` / `warnings` / `current_and_clean`); `remaining_tasks`; `production_readiness` (`working`/`production`) | статус + счётчики | Прозрачная матрица без «магического» 100% |

Для **Android Builder** (и других станков) в `reports/readiness-report.json` публикуются все 7 групп и явный список предупреждений `consumer_warnings[]` (например: `["1 страница является кандидатом OCR", "3 таблицы не проверены вручную"]`).

---

## 10. Связь цифрового содержания с оригиналом и стратегия пересопоставления узлов

### Что уже есть в коде
- `anchorService.ts` создаёт и валидирует `page_anchor`, `region_anchor` (`normalized_bbox` `[0..1]` в display space с учётом `/Rotate`), `text_anchor` (`block_id`, `char_start`, `char_end`, `quote_hash`).
- `cropService.ts` режет PNG-фрагмент нужного участка страницы.
- `pdfExtractionEngine.ts:436,588` формирует **порядковые** ID `p{page}_b{idx}` и `p{page}_img{imageIdx}` — они **ломаются** при изменении числа или порядка блоков в новой версии экстрактора или после OCR.

### Почему одного `anchor_fingerprint` недостаточно
При повторном извлечении (новая версия `pdfjs-dist`, запуск OCR, улучшенная склейка абзацев) могут одновременно измениться:
1. границы абзаца (склейка `2 → 1` или разрезание `1 → 2`);
2. координаты `bbox` (сдвиг на несколько пунктов после deskew/OCR);
3. порядок блоков (`reading_order`);
4. отдельные символы текста (`quote_hash` меняется).

Жёсткое совпадение хэша в этих случаях **ложно разорвёт** связь с историей правок.

### Четырёхступенчатая стратегия Node Reconciliation (при переизвлечении)
При обновлении `extraction-result.json` для того же `source_sha256` старый узел `old` (и его правки из `corrections.jsonl`) сопоставляется с новыми узлами `new[]` **на той же странице** в 4 шага:

1. **Уровень 1 — Точное совпадение (`exact_match`):** совпали `node_id` **и** `raw_text_sha256` (или `image_sha256`). Правки переносятся автоматически без потерь.
2. **Уровень 2 — Совпадение контента и области (`moved_match`):** `node_id` сдвинулся, но `raw_text_sha256` (или нормализованный текст) совпал **и** `IoU(old.bbox, new.bbox) ≥ 0.65`. Создаётся явная запись перепривязки `relinked` в `history.jsonl` / `source-mapping.json`.
3. **Уровень 3 — Частичное/структурное совпадение (`fuzzy_or_split_merge`):** `IoU(bbox) ≥ 0.35` **или** токенное сходство (Jaccard/триграммы) ≥ `0.55`. Обрабатываются случаи **`1 → N` (разбиение)** и **`N → 1` (слияние)**. Автоматическая перезапись текста **запрещена**: правки помечаются как `candidate_relink` со статусом **`UNCERTAIN`** и отправляются в очередь решений для подтверждения человеком с показом «было / стало / кроп».
4. **Уровень 4 — Потерянное сопоставление (`orphaned`):** совпадений нет. Старая правка **никогда не удаляется и не применяется к чужому блоку**: она сохраняется в `orphaned_corrections[]`, а узел получает техническое состояние **`RECONCILIATION_ORPHANED`** (не `LOST`!) и учитывается в отчёте.

**Поведение команды «Посмотреть в оригинале» в Android Builder:**
1. Открывает страницу `page_index` включённого `source.pdf`.
2. Если `region_anchor` прошёл проверку (`anchor_check === 'passed'`) → подсвечивает прямоугольник `normalized_bbox` (с учётом `/Rotate` страницы).
3. Если координаты отсутствуют или `orphaned` → честно открывает страницу целиком с уведомлением *«Точная область фрагмента не подтверждена; показана исходная страница»*.

---

## 11. Безопасный экспорт, освобождение места (`Export & Evict`) и восстановление

Журналируемый конечный автомат (только для `BRN Workspace Archive`, расширение **`.brn-workspace.zip`**, A4):
`ACTIVE → ARCHIVE_BUILDING (.brn-workspace.zip.part) → fsync + rename → ARCHIVE_WRITTEN → повторное чтение С ДИСКА + проверка CRC-32 / SHA-256 / M0.2 extended / dry-parse → ARCHIVE_VERIFIED → подтверждение пользователя → EVICT_STAGING (rename в dataDir/.trash/<id>-<uuid>/) → повторная проверка доступности и SHA-256 архива → EVICT_COMMITTED`.

- При любом сбое до `ARCHIVE_VERIFIED`: удаляется только `.part`, исходный проект остаётся `ACTIVE`.
- При сбое в `EVICT_STAGING`: при следующем запуске BRN **не удаляет** `.trash/` автоматически, а предлагает откат в `ACTIVE` или завершение после перепроверки архива.
- При `Import`: распаковка в `dataDir/.importing/<id>-<uuid>/`, проверка SHA-256 и `workspace_format_version`, миграции, `409 Conflict` при несовпадении с существующим `book_id`, и только потом атомарное перемещение на рабочие пути.
- **Важно:** `Production BookPackage` (`.bpkg`) **не** запускает удаление рабочей копии (`evict`). Выпуск книги для Android Builder и освобождение рабочего диска — **две независимые операции**.

---

## 12. Модель совместимости с существующим M0.2 (`.bpkg` и `.brn-workspace.zip`)

1. **`compact` и `full` остаются нетронутыми:** схемы `schemas/bookpackage/*.schema.json` не меняются; старые архивы `compact`/`full` импортируются и экспортируются прежним кодом один в один. При этом существующий M0.2 `compact` без `source.pdf` **не считается** полноценным `Production BookPackage` (помечается `non_production_legacy_compact`).
2. **Два расширения поверх M0.2 `extended` без конкурирующей схемы (A4):** `Production BookPackage` (**`.bpkg`**, варианты `production_full` / `production_lite`, оба **обязательно с `source.pdf`**) и `BRN Workspace Archive` (**`.brn-workspace.zip`**, вариант `workspace_full`, все исходные экземпляры + рабочие материалы) используют совместимую спецификацию `package_profile: "extended"` (`manifest.schema.json:57`) с обязательным `package-meta.json` (`package_kind: "production" | "workspace_archive"`, `variant`, `format_version`) и строгим контролем SHA-256 в `package-integrity.json`. Конкурирующая схема не создаётся без доказанной необходимости.
3. **Учёт открытых замечаний `SCHEMA_ISSUES.md` (`ISS-01..ISS-12`):** новые производственные файлы размещаются в отдельных подкаталогах (`passport/`, `content/`, `provenance/`, `reports/`, `workspace/`), а не через произвольные поля в строгих `toc.json` и `relations.json` (`additionalProperties: false`, `ISS-06`).
4. **Текущие модули и 53 теста сохраняются:** `bookProjectStore` (настройки/чтение), `jobProgressStore` (чанки извлечения), `desktopPaths` (пути), существующие данные пользователей (`uploads/`, `extractions/`, `packages/`, `projects/`, `jobs/`) не ломаются и не переименовываются; `backend/` (Python/FastAPI) остаётся резервным (A9).
5. **Версионирование и миграции:** при импорте `package-meta.json` проверяется `format_version` (SemVer): отсутствие → трактуется как legacy M0.2 `compact`/`full`; более высокий `major` → честный отказ; более низкий `major` → цепочка чистых миграций в staging-каталоге.

---

## 13. Перспектива интеграции Android Book Builder и других станков

- **Android Book Builder** (передел 2) получает **только** `Production BookPackage` (**`.bpkg`**, вариант `production_full` или `production_lite`, **всегда с обязательным `source.pdf`**, в идеале `production_readiness: "production"`, допустим `"working"` с баннером ограничений). `.brn-workspace.zip` и legacy M0.2 `compact` без `source.pdf` не соответствуют производственному контракту.
- Минимальный контракт чтения для Android Builder: `package-meta.json` → `package-integrity.json` → `manifest.json` → **проверка наличия и SHA-256 `source.pdf`** → `passport/metadata.json` → `toc.json` → `content/book-source.json` → `assets/catalog.json` → `provenance/source-mapping.json` → `reports/readiness-report.json` (7 групп без единого %).
- Другие станки используют **ту же точку входа**:
  - **EPUB / Web Book Builder:** берёт `content/book-source.json` (или `book.md`), `toc.json`, `assets/`, `passport/`;
  - **Knowledge / AI Builder:** берёт `content/book-source.json`, `provenance/source-mapping.json`, `relations.json`, `reports/readiness-report.json` (чётко отделяя `CHECKED` от `UNCERTAIN`/`LOST`, чтобы ИИ не цитировал дефектный OCR как факт);
  - **Поиск и верификация:** `search.db` (FTS5) уже совместим с Python `sqlite3` и Android SQLite.

---

## 14. Пересмотренная поэтапная дорожная карта (строгие ворота согласования)

> **Правило переходов:** следующий этап **не начинается**, пока не выполнены критерии приёмки и не согласованы архитектурные решения предыдущего этапа.

### Этап 0 — Выравнивание базы и фиксация контрактов *(документация + точечный фикс)*
- **Цель:** убрать расхождения в `0.1.0-m1.5` и зафиксировать базовые контракты перед разработкой.
- **Ожидаемый результат:** синхронный `'und'` в `bookPackageMapper.ts`, актуальные пометки в исторических отчётах `m1.4`/`m2`, закреплённые в проекте решения владельца **A1–A9** из **Раздела 15.1**.
- **Зависимости:** отдельное разрешение владельца на старт Этапа 0 *(все базовые архитектурные решения A1–A9 уже утверждены)*.
- **Затрагиваемые модули:** `src/lib/extraction/bookPackageMapper.ts`, `docs/05_VERIFICATION/*` (`backend/` остаётся резервным, A9).
- **Архитектурные решения:** фиксация статусов (`RECOGNIZED`/`CHECKED`/`RECONSTRUCTED`/`UNCERTAIN`/`LOST` + отдельные `processing_state`, `auto_check`, `human_verification`), разделения `.bpkg` (`Production BookPackage`, всегда с `source.pdf`) vs `.brn-workspace.zip` (`BRN Workspace Archive`), политики доп. PDF (A7) и 7 групп метрик без единого % (A6).
- **Критерии приёмки:** `'und'` совпадает в preview и `.bpkg`; все 53 теста проходят; исторические отчёты помечены без искажения фактов; `backend/` и схемы M0.2 не изменены.
- **Риски:** нулевые.
- **Способы проверки:** `npm run lint`, `npm test`, проверка диффа документов.
- **Что не входит:** любые новые подсистемы, UI, правки схем M0.2, активация `backend/`.

### Этап 1 — Ядро `Book Source Model v1` + Журнал коррекций + Паспорт + 7 групп метрик
- **Цель:** создать единый логический источник истины, неразрушающий журнал правок и вычислимые метрики качества/готовности.
- **Ожидаемый результат:** изолированный модуль `src/lib/sourceModel/` с `source-model.json` (`base_snapshot` + `source_model_revision`), `corrections.jsonl`, `history.jsonl`, `passport/metadata.json` (включая `auxiliary_copies[].included_in_package`), 4-ступенчатым каркасом `node reconciliation`, многомерным `ReadinessReport` (**7 независимых групп без единого взвешенного %**, A6).
- **Зависимости:** завершённый и согласованный Этап 0.
- **Затрагиваемые модули:** новый `src/lib/sourceModel/*`, `src/types/sourceModel.ts`, `src/lib/runtime/desktopPaths.ts` (`sourceModelsDir`), маршруты API в `server.ts` (Node.js/TS, без активации `backend/`, A9).
- **Архитектурные решения:** неизменяемость `source.pdf` и `original.raw_text`; event-sourced свёртка `fold(base_snapshot, corrections.jsonl)`; `expected_raw_sha256` и 4-ступенчатый reconciliation.
- **Критерии приёмки:** пример `"частиц Измерение"` → `"частиц. Измерение"` проходит `CONFIRM`/`REJECT`/`EDIT`/`MARK_UNCERTAIN`/`MARK_LOST`; `original.raw_text` не меняется; `auto_check.status === "passed"` никогда не переводит узел в `CHECKED` без `human_verification` (A2); ошибки обработки/необработанные страницы/orphaned получают `processing_state` и **не** становятся `LOST` (A3); в `ReadinessReport` отсутствуют поля единого взвешенного процента общей готовности (A6); обрыв записи/хвоста `corrections.jsonl` корректно восстанавливается; `100%` извлечения при `0%` проверки человеком показывается честно.
- **Риски:** сдвиги порядковых ID (закрывается reconciliation-модулем и тестами); несогласованность ревизий при сбое (закрывается fault-injection тестом).
- **Способы проверки:** `node:test` (инварианты неизменности, replay, повреждённая строка JSONL, reconciliation `exact`/`moved`/`split-merge`/`orphaned`, 7 групп метрик), `npm run lint`, `npm run build`.
- **Что не входит:** изменения `schemas/bookpackage/*.schema.json`, UI-панели, OCR, выпуск ZIP.

### Этап 2 — `Markdown`-проекция + Панель проверки + Паспорт + Карточка метрик + Лимит библиотеки
- **Цель:** дать человеку полноценную рабочую среду проверки и выпустить первую текстовую проекцию книги (`book.md`) из `Book Source Model`.
- **Ожидаемый результат:** генератор `markdownExporter.ts`, панель очереди решений с переходом к оригиналу и доступной индикацией (цвет + значок + текст), редактор паспорта с предупреждением, карточка **7 групп метрик без единого взвешенного %** (A6), настраиваемое **мягкое предупреждение** при превышении **10** активных книг без жёсткой блокировки (A5).
- **Зависимости:** принятый Этап 1.
- **Затрагиваемые модули:** `src/lib/export/markdownExporter.ts`, `server.ts`, `DualReaderView.tsx`, `BookWorkspaceView.tsx`, `LibraryView.tsx`, `SettingsView.tsx`.
- **Архитектурные решения:** `book.md` строго строится из `effective_state` и маркируется `source_model_revision`; цвет не единственный индикатор статуса; добавление 11-й книги разрешено после мягкого предупреждения (A5).
- **Критерии приёмки:** сквозной цикл на 2 книгах (переключение, правка, перезапуск, возврат без потерь); правки отражаются в Markdown; при >10 активных книгах показывается мягкое предупреждение с кнопкой архивации, жёсткой блокировки нет (A5); карточка метрик отображает 7 независимых групп без одного итогового % (A6).
- **Риски:** устаревание `book.md` при новых правках (закрывается проверкой `source_model_revision`); перегруженность `DualReaderView` (закрывается отдельной вкладкой/панелью).
- **Способы проверки:** unit-тесты Markdown, API smoke (`Upload → Extract → SourceModel → Decision → Restart → Export MD`), отдельный ручной GUI-проход.
- **Что не входит:** выпуск `Production BookPackage`, удаление рабочей копии (`evict`), Multi-Source, OCR.

### Этап 3 — Раздельный выпуск `BRN Workspace Archive` (`.brn-workspace.zip`) и `Production BookPackage` (`.bpkg`)
- **Цель:** реализовать два разных контейнера с разными расширениями поверх совместимой спецификации M0.2 `extended` (A4): crash-safe сохранение/освобождение места и экспорт самостоятельной цифровой книги.
- **Ожидаемый результат:** `archiveService.ts` (машина состояний `ACTIVE → … → EVICT_COMMITTED`, `.brn-workspace.zip`, все исходные экземпляры + рабочие материалы, staging `.trash`/`.importing`), сборщик `Production BookPackage` (`.bpkg`, варианты `production_full` и `production_lite`, без `workspace/*`, с обязательным `source.pdf`, политикой доп. PDF по A7, `passport/`, `content/`, `provenance/`, `reports/` и уровнем `working`/`production`), импорт обоих видов пакетов, версионирование `package-meta.json`.
- **Зависимости:** принятый Этап 2 и подтверждённая политика лимитов `safeZip.ts`.
- **Затрагиваемые модули:** `src/lib/bpkg/safeZip.ts`, `bpkgBuilder.ts`, `bpkgReader.ts`, новый `src/lib/workspace/archiveService.ts`, `server.ts`, `AddBookModal.tsx`, `LibraryView.tsx`.
- **Архитектурные решения:** `Production BookPackage` (`.bpkg`) никогда не включает `workspace/*` и не удаляет локальный проект; `Workspace Archive` (`.brn-workspace.zip`) сохраняет все копии PDF и удаляет локальную копию только после повторного чтения архива с диска и подтверждения; оба контейнера сохраняют совместимость с M0.2 `extended` (A4).
- **Критерии приёмки:** сбой записи/хэша оставляет локальный проект целым; `Export & Evict` создаёт `.brn-workspace.zip` и очищает все локальные папки книги; `Import` `.brn-workspace.zip` в чистом профиле возвращает 100% рабочего состояния (включая все копии PDF); `.bpkg` (`production_full` и `production_lite`) содержат обязательный `source.pdf` (A1), соблюдают политику доп. PDF (A7), проходят строгую валидацию 6 схем M0.2 и не содержат `workspace/*`; сборка производственного пакета без `source.pdf` завершается отказом; legacy M0.2 `compact` маркируется `non_production_legacy_compact`; `.brn-workspace.zip` не выпускается как производственный `.bpkg`.
- **Риски:** лимит памяти in-memory ZIP для книг > 128 МБ (закрывается параметризацией лимитов на Этапе 3 и потоковым ZIP на Этапе 5); риск несовместимости M0.2 (закрывается тестами на `compact`/`full`).
- **Способы проверки:** round-trip с бинарным сравнением, fault-injection тесты сбоя на каждом шаге машины состояний, тесты обратной совместимости старых `compact`/`full`.
- **Что не входит:** Multi-Source, OCR, EPUB/Android Builder, активация `backend/`.

### Этап 4 — Менеджер нескольких экземпляров (`Work → Edition → SourceCopy`) и 3-уровневый Quality Report
- **Цель:** поддержка нескольких PDF одной книги с объективным сравнением качества и выбором основного источника без ложного слияния.
- **Ожидаемый результат:** сущности `Work`/`Edition`/`SourceCopy`, 3-уровневый `QualityReport` (книга / страница / объект), сравнение копий со сдвигом пагинации, выбор `primary_source_copy_id`, учёт всех использованных копий в `provenance/sources.json` (с физическим включением использованных в `production_full`, реестром+SHA-256 в `production_lite` и всеми копиями в `.brn-workspace.zip`, A7).
- **Зависимости:** принятый Этап 3 (чтобы все копии сразу попадали в проверенный `.brn-workspace.zip` и `provenance/`).
- **Затрагиваемые модули:** новый `src/lib/editions/*`, `textCoverageRouter.ts`, `libraryCatalog.ts`, `server.ts`, `AddBookModal.tsx`, `BookWorkspaceView.tsx`.
- **Архитектурные решения:** запрет автослияния разных PDF только по названию/автору; `book_<sha16>` остаётся неизменяемым `source_copy_id`.
- **Критерии приёмки:** два PDF одного названия с разными параметрами не объединяются без подтверждения; выбор `primary` фиксируется в `passport/` и `provenance/`; при выпуске `production_full` фактически использованные доп. PDF попадают в `provenance/sources/`, при `production_lite` — фиксируются через SHA-256 и метаданные в `provenance/sources.json`, в `.brn-workspace.zip` сохраняются все копии (A7).
- **Риски:** усложнение модели адресации проектов (закрывается обёрткой старых `book_<sha16>` в 1-копийное `Edition`).
- **Способы проверки:** unit- и API-тесты с несколькими PDF, включая проверку сдвига пагинации и архивацию обеих копий.
- **Что не входит:** автоматический составной источник (остаётся на Этап 6).

### Этап 5 — Потоковые файлы + сменный OCR-адаптер + глубокая реконструкция таблиц, формул и каталога ассетов
- **Цель:** довести BRN до уверенной работы с реальными сложными/сканированными книгами 200–500+ стр.
- **Ожидаемый результат:** потоковая загрузка и потоковый ZIP (`BRN-A14`), интерфейс **сменных OCR-адаптеров** с первоначальным базовым адаптером **`OCRmyPDF + Tesseract`** для Linux Mint 22.3 (A8) и сохранением обоих слоёв, единый `assets/catalog.json`, таблицы (cell confidence, правка, CSV/XLSX), формулы (кропы + редактируемый LaTeX + локальный рендер), улучшения FTS5 (`BRN-A15`).
- **Зависимости:** принятый Этап 3 (и желательно Этап 4).
- **Затрагиваемые модули:** `server.ts`, `safeZip.ts`, новый `src/lib/ocr/*` (интерфейс адаптера + `ocrmypdfTesseractAdapter`), `src/lib/assets/*`, `src/lib/export/tableExporter.ts`, `searchIndexBuilder.ts`, `DiagnosticsView.tsx`.
- **Архитектурные решения:** OCR остаётся опциональным и запускается только для `scanned_page` / `corrupted_text_layer`; архитектура **не привязана** жёстко к одному движку (предусмотрены сменные адаптеры для последующего сравнительного теста `Docling`, `Surya`, `Marker` и др. на едином наборе страниц, A8); распознанный OCR-слой всегда имеет статус `RECOGNIZED` или `UNCERTAIN` (никогда автоматически не `CHECKED`, A2); сбой OCR получает `processing_state: OCR_ERROR` (никогда не `LOST`, A3); `backend/` остаётся резервным, если для выбранного адаптера не доказана необходимость Python/FastAPI (A9).
- **Критерии приёмки:** успешный прогон через базовый адаптер `OCRmyPDF + Tesseract` на реальной сканированной книге и книге с таблицами/формулами; контракт адаптера позволяет подключить альтернативный движок без переписывания ядра; OCR никогда не ставит `CHECKED` автоматически, а сбой OCR не ставит `LOST`; экспорт таблицы в CSV/XLSX; правка LaTeX формулы отражается в `book.md` и `Production BookPackage` (`.bpkg`).
- **Риски:** зависимость от системных пакетов Linux (`tesseract`/`ocrmypdf`); потребление RAM и диска на крупных книгах.
- **Способы проверки:** интеграционные пробы на реальных сканах и толстых PDF (не только синтетическая фикстура 24 стр.) + замеры времени/RAM; заложен протокол для последующего сравнительного бенчмарка OCR-движков.
- **Что не входит:** Android Builder, EPUB/HTML генераторы, LLM-интерпретации.

### Этап 6 — Внешняя экосистема, составной источник, мультиязычность и AIA 0.2
- **Цель:** подтвердить универсальность `Production BookPackage` (`.bpkg`) для внешних станков.
- **Ожидаемый результат:** составной источник с provenance; параллельные языковые слои `languages/<lang>/`; спецификация и валидатор для Android Book Builder / EPUB / Web / Knowledge Builder; CLI (`brn-cli.mjs`) и MCP-сервер (AIA 0.2).
- **Зависимости:** стабильный контракт `Production BookPackage` (Этап 3) и реальные книги (Этап 5).
- **Что не входит:** реализация полноценного Android Book Builder внутри репозитория BRN (он — отдельный станок).

---

## 15. Статус требований и оставшихся открытых вопросов

### 15.1. Утверждённые решения владельца проекта (A1–A9, зафиксированы)

| № | Решение | Утверждённая формулировка | Статус |
| :-: | :--- | :--- | :---: |
| **A1** | **Обязательность оригинала в `Production BookPackage`** | Основной `source.pdf` **обязателен в каждом** `Production BookPackage` (включая `production_lite`). Облегчённая комплектация может сокращать только доп. отчёты, техническую историю и вспомогательные материалы. Существующий M0.2 `compact` без `source.pdf` **не считается** полноценным `Production BookPackage`. | **Утверждено владельцем** |
| **A2** | **Критерий статуса `CHECKED` и разделение проверок** | `CHECKED` (зелёный) означает **только** проверку человеком непосредственно по оригиналу. Автоматическая проверка никогда автоматически не ставит `CHECKED`. Поля `auto_check` и `human_verification` (с происхождением, датой и версией источника) хранятся раздельно. | **Утверждено владельцем** |
| **A3** | **Строгое значение `LOST`** | `LOST` устанавливается **только** при подтверждённом отсутствии/нечитаемости информации **в самом оригинале**. Ошибки extraction, OCR, перепривязки и необработанные страницы получают отдельные технические состояния (`processing_state`). | **Утверждено владельцем** |
| **A4** | **Форматы и расширения контейнеров** | Два разных назначения и расширения: **`.bpkg`** — `Production BookPackage`, **`.brn-workspace.zip`** — `BRN Workspace Archive`. Сохраняется совместимость с существующей спецификацией M0.2 `extended` там, где это технически возможно; конкурирующая схема без доказанной необходимости не создаётся. | **Утверждено владельцем** |
| **A5** | **Лимит активных книг** | Мягкое предупреждение при превышении **10** активных книг. Жёсткая блокировка не вводится. | **Утверждено владельцем** |
| **A6** | **Модель метрик** | Матрица из **7 независимых групп показателей** без единого взвешенного процента общей готовности. | **Утверждено владельцем** |
| **A7** | **Политика дополнительных PDF** | Основной `source.pdf` обязателен во всех `Production BookPackage`. В `production_full` дополнительные экземпляры, реально использованные при реконструкции, включаются вместе с реестром происхождения. В `production_lite` дополнительные PDF могут не включаться физически, но сведения о них, SHA-256 и происхождение сохраняются. `.brn-workspace.zip` сохраняет все исходные экземпляры и рабочие материалы. | **Утверждено владельцем** |
| **A8** | **OCR-архитектура и базовый вариант** | `OCRmyPDF + Tesseract` утверждён как первоначальный базовый вариант для Linux Mint 22.3. Архитектура обязана предусматривать **сменные OCR-адаптеры** и не запрещает последующее сравнительное тестирование `Docling`, `Surya`, `Marker` и других инструментов. | **Утверждено владельцем** |
| **A9** | **Роль `backend/` (Python/FastAPI)** | Каркас `backend/` остаётся **резервным** и не активируется в текущих этапах без конкретной архитектурной необходимости. Основной конвейер BRN остаётся на Node.js/TypeScript. | **Утверждено владельцем** |

### 15.2. Оставшиеся открытые вопросы (вне A1–A9)

Все 6 архитектурных вопросов предыдущей версии таблицы закрыты решениями **A4–A9**. На текущем рубеже остаются только технические/эксплуатационные вопросы, которые не блокируют утверждение концепции, но требуют проверки/подтверждения на соответствующих этапах:

| № | Вопрос | Когда решается | Текущий статус |
| :-: | :--- | :--- | :---: |
| **1** | **Физическая проверка `.deb` `0.1.0-m1.5` и живого GUI на Linux Mint 22.3** | Параллельно / до релизных заявлений | `NOT VERIFIED` |
| **2** | **Пороги `safeZip`/потокового ZIP и памяти `node:sqlite` на сканах 300–500 стр.** | Этап 3 (лимиты) и Этап 5 (потоковый ZIP) | Требует замеров на реальных книгах |
| **3** | **Детали сериализации сложных таблиц (merged cells / многостраничные) и формул (матрицы, интегралы)** | Этап 5 | Требует проработки и тестов |
| **4** | **Пороги перепривязки `node reconciliation` для случаев `1 → N` и `N → 1` после OCR** | Этап 1 (каркас) и Этап 5 (реальный OCR) | Требует калибровки на реальных книгах |
| **5** | **Отдельное разрешение владельца на старт Этапа 0** | Текущий шаг | **Ожидает разрешения владельца** |

---

## 16. Статус готовности и ожидание решения

- **Выполнено:** утверждённые решения владельца **A1–A9** полностью зафиксированы в **Разделе 15.1** и сквозным образом перенесены в разделы 0, 1, 3, 3.1, 4, 8.2, 9, 11, 12, 13 и 14 (включая согласование `production_full` / `production_lite`, `.bpkg` / `.brn-workspace.zip`, обязательного `source.pdf`, политики доп. PDF, 7 групп метрик без единого %, мягкого лимита 10 книг, сменных OCR-адаптеров с `OCRmyPDF + Tesseract` и резервного статуса `backend/`). Проверены ссылки и внутренняя нумерация.
- **Не выполнялось:** правки исходного кода, схем M0.2, тестов, миграций, создание новых модулей и старт Этапа 0.
- **Следующий шаг:** ожидается отдельное разрешение владельца проекта на старт **Этапа 0**.
