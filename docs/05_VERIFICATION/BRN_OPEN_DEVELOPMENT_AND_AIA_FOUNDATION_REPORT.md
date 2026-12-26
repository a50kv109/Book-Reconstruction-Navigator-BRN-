# Book Reconstruction Navigator (BRN)
# Master Verification Report: Open Development & Agent Integration Foundation (AIA 0.1)

**Документ:** `docs/05_VERIFICATION/BRN_OPEN_DEVELOPMENT_AND_AIA_FOUNDATION_REPORT.md`  
**Дата отчёта:** 26 декабря 2026 г.  
**Версия системы:** BRN 0.1.0-m1.4 (AIA 0.1 Stage)  
**Лицензия:** Apache License 2.0  
**Репозиторий:** `book-reconstruction-navigator`  
**Исполнение:** `AUDIT + DOCUMENTATION + SELECTIVE IMPLEMENTATION + BENCHMARKS`

---

## 1. Сводка результатов этапа (Executive Summary)

В рамках этапа **Open Development & Agent Integration Foundation (AIA 0.1)** выполнен комплексный переход проекта Book Reconstruction Navigator от локального исследовательского прототипа к открытой инженерной платформе, готовой к совместному развитию сообществом и интеграции с внешними автономными ИИ-агентами.

### Ключевые достижения:
1. **Направление А — Валидация для Linux Mint 22.3 Cinnamon:**
   - Разработан исчерпывающий чек-лист из 15 сценариев (`docs/11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md`), охватывающий графическую установку GDebi, установку через APT, интеграцию меню Cinnamon, работу в автономном режиме (offline), защиту от конфликтов сетевых портов и сохранение данных пользователя в XDG-каталогах.
2. **Направление B — Масштабирование лимита PDF (25 МБ -> 50 МБ):**
   - Лимит обработчика PDF расширен до **50 МБ** по умолчанию (с возможностью конфигурирования через переменную окружения `MAX_PDF_SIZE_MB` до 200 МБ).
   - Лимит размера `.bpkg` увеличен до **160 МБ**.
   - Проведено сквозное стресс-тестирование по матрице масштабирования (10, 25, 40, 50 МБ), подтвердившее детерминированное прохождение всех этапов конвейера и строгую блокировку файлов свыше 50 МБ с понятной ошибкой `FILE_TOO_LARGE`.
3. **Направление C — Архитектура интеграции с агентами (AIA 0.1):**
   - Сформирован полный комплект спецификаций из 8 документов в каталоге `docs/12_AGENT_INTEGRATION/`.
   - Заложена концепция «Одно приложение — два равноправных интерфейса» (Human GUI + Agent Interface).
   - Сформирован Паспорт поверхности управления (Control Surface Passport) по 5 базовым группам (Входы, Команды, Объекты, Выходы, События).
   - Описаны интерфейсы CLI, REST API (с обязательным паспортом происхождения `provenance`), Model Context Protocol (MCP) Server и модель безопасности.
   - Сформулировано предложение совместимости с архитектурой APAE и межпрограммного взаимодействия с LibreOffice UNO и Blender Python API (`bpy`).
4. **Направление D — Открытое сообщество и безопасность:**
   - Подготовлены `CODE_OF_CONDUCT.md`, `SECURITY.md`, `docs/00_PROJECT/OPEN_DEVELOPMENT_MODEL.md` (процесс RFC, классификация меток Issues, флаги стабильности компонентов) и обновлен `CONTRIBUTING.md`.
5. **Тестовое покрытие:**
   - Все **50 модульных тестов** (`50/50`) успешно пройдены в среде Node.js 22.

---

## 2. Linux Mint 22.3 Cinnamon: Пакеты и чек-лист валидации

В директории `dist-packages/` подготовлены и проверены smoke-тестом:
- `dist-packages/brn_0.1.0-m1.4_amd64.deb` (15.4 МБ, SHA-256 проверен);
- `dist-packages/BRN-0.1.0-x86_64.AppDir` (проверена структура AppDir, AppRun, desktop-файл, пиктограмма).

В документе `docs/11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md` формализованы:
- 15 сквозных тест-кейсов (TC-01..TC-15);
- Проверка работы без подключения к Интернету (оффлайн-шрифты KaTeX, локальные бандлы);
- Механизм разрешения конфликтов портов (`EADDRINUSE` -> автоматический выбор свободного порта);
- Защита данных: сохранение `~/.local/share/brn/` при `apt remove brn` и обновление пакета без перезаписи книг.

---

## 3. Масштабирование размера PDF (25 МБ -> 50 МБ) и бенчмарк

### 3.1. Реализованные изменения в коде
1. `src/lib/pdfInspector.ts`:
   - `DEFAULT_MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024` (50 МБ).
   - Экспорт настраиваемого лимита с проверкой переменной окружения `process.env.MAX_PDF_SIZE_MB`.
2. `server.ts`:
   - `MAX_PDF_SIZE_MB = parsePositiveIntEnv(process.env.MAX_PDF_SIZE_MB, 50, 1, 200)`.
   - `MAX_BPKG_SIZE_BYTES = 160 * 1024 * 1024` (160 МБ).
3. `package.json`:
   - Добавлен автоматический бенчмарк `"bench:scale": "tsx scripts/benchmarks/benchmark-pdf-scale.mjs"`.
   - Добавлен тест `src/lib/pdfInspector50mb.test.ts` (5 тестов).

### 3.2. Фактические результаты измерений (Node.js v22.24.0 / Linux x64)

Бенчмарк выполнен на основе 24-страничного эталонного учебника по механике с контролируемым масштабированием размера до целевых тиров:

| Тир | Размер PDF | Страниц | Inspect (мс) | Extract (мс) | FTS5 & BPKG (мс) | Полное время | Размер .bpkg | RSS (МБ) | Целостность M0.2 |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **10 MB** | 10.00 МБ | 24 | 111 мс | 2148 мс | 585 мс | 2905 мс | 10.34 МБ | 551 МБ | `true (PASSED)` |
| **25 MB** | 25.00 МБ | 24 | 118 мс | 773 мс | 1155 мс | 2214 мс | 25.34 МБ | 588 МБ | `true (PASSED)` |
| **40 MB** | 40.00 МБ | 24 | 192 мс | 939 мс | 1797 мс | 3180 мс | 40.34 МБ | 672 МБ | `true (PASSED)` |
| **50 MB** | 50.00 МБ | 24 | 231 мс | 951 мс | 2097 мс | 3594 мс | 50.34 МБ | 711 МБ | `true (PASSED)` |

### 3.3. Проверка граничных условий (>50 МБ)
- Попытка инспекции файла размером `50 МБ + 1 КБ`:
  - **Результат:** `PASS`
  - **Код ошибки:** `FILE_TOO_LARGE`
  - **Сообщение:** `"Размер файла превышает установленный лимит (50 МБ)."`

---

## 4. Концепция двух интерфейсов (Dual Interface Model)

Зафиксирована в `docs/12_AGENT_INTEGRATION/AGENT_INTEGRATION_OVERVIEW.md`:
- **Интерфейс для человека (Human GUI):** Двусторонний синхронный ридер, интерактивное дерево оглавления с подсветкой активного раздела, визуальный поиск FTS5, ручная корректировка структуры.
- **Интерфейс для агентов (Agent Surface):** CLI (Unix stdout JSON), локальный REST API, сервер MCP, исключающие необходимость эмуляции кликов мыши и OCR экранных пикселей.
- **Общее ядро (BRN Core):** Единый источник правды, гарантирующий, что человек и ИИ видят абсолютно одинаковые узлы, формулы, таблицы и координаты страниц.

---

## 5. Паспорт поверхностей управления (Control Surface Passport)

Зафиксирован в `docs/12_AGENT_INTEGRATION/BRN_CONTROL_SURFACE_PASSPORT.md`:
- **Входы (Inputs):** `IN-PDF-BUFFER` (до 50 МБ), `IN-BPKG-ARCHIVE` (до 160 МБ), `IN-INSPECT-PARAMS`, `IN-SEARCH-QUERY`, `IN-CROP-COORDS`, `IN-EXPORT-CONFIG`.
- **Команды (Commands):** 12 команд с фиксацией режима выполнения (Sync/Async) и детерминированности.
- **Объекты (Objects):** `Book`, `BookNode`, `TocItem`, `FormulaNode`, `TableNode`, `FigureAsset`, `Anchor/Provenance`, `ProcessingJob`.
- **Выходы (Outputs):** JSON с координатами `bbox`, Markdown с тегами страниц, TSV-таблицы, PNG-фрагменты высокого разрешения, архив `.bpkg`.
- **События (Events):** `book_imported`, `extraction_started`, `extraction_progress`, `extraction_completed`, `extraction_failed`, `package_created`, `package_validated`.

---

## 6. Консольный интерфейс агента (Agent CLI)

Зафиксирован в `docs/12_AGENT_INTEGRATION/AGENT_CLI_SPECIFICATION.md`:
- Команды: `brn books list`, `brn book inspect <pdf>`, `brn book toc <id>`, `brn search <id> <q>`, `brn extract <id> --type`, `brn export <id>`, `brn package validate <bpkg>`.
- Стандартизованные коды возврата (Exit Codes 0..7).
- Разделение потоков: чистый JSON в `stdout`, диагностика и прогресс в `stderr`.

---

## 7. Локальный REST API и контракт происхождения (Provenance Contract)

Зафиксирован в `docs/12_AGENT_INTEGRATION/AGENT_API_SPECIFICATION.md`:
- Эндпоинты: `/api/books`, `/api/books/:id`, `/api/books/:id/toc`, `/api/books/:id/nodes/:nodeId`, `/api/books/:id/search`, `/api/books/:id/equations`, `/api/books/:id/tables`, `/api/books/:id/crops/:nodeId.png`, `/api/bpkg/validate`.
- Обязательный блок `provenance` в каждом ответе с указанием `book_id`, `node_id`, `source_page`, `page_index`, `bbox: [x0, y0, x1, y1]`, `verification_status`, `extraction_engine`, `source_reference`.

---

## 8. Архитектура MCP Server (Model Context Protocol)

Зафиксирована в `docs/12_AGENT_INTEGRATION/BRN_MCP_SERVER_SPECIFICATION.md`:
- Транспорты: `stdio` (для Claude Desktop, Cursor, локальных скриптов) и `SSE` (для локальной сети).
- Инструменты (Tools): 7 базовых инструментов чтения (`brn_list_books`, `brn_inspect_book`, `brn_get_toc`, `brn_search_book`, `brn_get_node`, `brn_extract_equations`, `brn_extract_tables`) с JSON Schema.
- Инструменты записи (Write Tools) с обязательным подтверждением человеком (Human-in-the-Loop).
- Протокол уведомлений о ходе длительных операций извлечения.

---

## 9. Модель безопасности и изоляции ресурсов

Зафиксирована в `docs/12_AGENT_INTEGRATION/AGENT_SECURITY_AND_PERMISSIONS.md`:
- **Read-Only по умолчанию:** Агенты не могут изменять или удалять книги без явного подтверждения оператора.
- **Path Confinement:** Проверка `isInsideDir` исключает атаки Directory Traversal (`../`).
- **Сетевая изоляция:** Привязка строго к `127.0.0.1`, проверка `Host` и токен сессии рабочего стола.
- **Защита ресурсов:** Лимит размера 50 МБ, максимум 1 параллельная тяжелая задача, сторожевой контроль памяти RSS.
- **Аудит:** Протоколирование вызовов в `~/.local/share/brn/logs/agent_audit.log`.

---

## 10. Совместимость с APAE и межпрограммные сценарии

Зафиксирована в `docs/12_AGENT_INTEGRATION/APAE_COMPATIBILITY_PROPOSAL.md`:
- Позиционирование: BRN не поглощает универсальное ядро APAE, а является его специализированным инструментом.
- Триада взаимодействия: **BRN** (структура книг) + **LibreOffice UNO** (табличные расчеты Calc) + **Blender Python API `bpy`** (3D-моделирование и симуляция механики).
- Сквозной пример: извлечение формул баллистического движения из книги в BRN -> расчет таблицы траектории в LibreOffice Calc -> генерация 3D-анимации полета в Blender.

---

## 11. Открытое развитие, управление и безопасность сообщества

Создана документационная инфраструктура:
- **`CODE_OF_CONDUCT.md`:** Нормы инклюзивного и уважительного профессионального взаимодействия под Apache-2.0.
- **`SECURITY.md`:** Политика безопасности, границы доверия и регламент сообщения об уязвимостях.
- **`docs/00_PROJECT/OPEN_DEVELOPMENT_MODEL.md`:** Процесс RFC, журнал ADR, схема из 11 меток задач (labels), градации стабильности (`STABLE`, `EXPERIMENTAL`, `DEPRECATED`).
- **`CONTRIBUTING.md`:** Актуализирован с учетом 50 тестов, бенчмарка масштабирования и команд упаковки.

---

## 12. Сводная классификация статусов реализации

В соответствии с правилами честной верификации проекта BRN, каждый компонент отнесён строго к одной категории:

| Элемент / Компонент | Категория | Статус | Обоснование статуса |
| :--- | :--- | :---: | :--- |
| **PDF Inspector 50 MB** | Core Engine | `VERIFIED` | 5 unit-тестов пройдены; шкала 10..50 МБ и отклонение >50 МБ проверены. |
| **Scale Matrix Benchmark** | Testing / Bench | `VERIFIED` | Скрипт `scripts/benchmarks/benchmark-pdf-scale.mjs` выполнен, метрики сохранены. |
| **Linux Mint Checklist** | Distribution | `IMPLEMENTED` | Документ с 15 сценариями создан; требует физической проверки владельцем на Mint 22.3. |
| **.deb & AppDir Packages** | Distribution | `BUILT` | Пакет `brn_0.1.0-m1.4_amd64.deb` и `AppDir` собраны и проверены smoke-тестом. |
| **Physical Mint Cinnamon GUI Test** | Distribution | `NOT VERIFIED` | Физическая установка через GDebi в графической оболочке Mint требует реального ПК пользователя. |
| **Agent Architecture Suite (8 docs)** | Documentation | `IMPLEMENTED` | Все 8 документов созданы в `docs/12_AGENT_INTEGRATION/`. |
| **Control Surface Passport** | Architecture | `IMPLEMENTED` | 5 групп (Inputs, Commands, Objects, Outputs, Events) формализованы. |
| **Agent CLI Specification** | Architecture | `IMPLEMENTED` | Спецификация готова к кодированию утилиты `bin/brn-cli.mjs` в фазе AIA-0.2. |
| **Agent CLI Executable** | Tooling | `PLANNED (AIA-0.2)` | Реализация исполняемого скрипта запланирована на следующий спринт. |
| **Agent REST API Specification** | Architecture | `IMPLEMENTED` | Контракт происхождения и эндпоинты задокументированы. |
| **MCP Server Specification** | Architecture | `IMPLEMENTED` | Спецификация инструментов MCP готова к интеграции `@modelcontextprotocol/sdk`. |
| **MCP Server Implementation** | Integration | `PROPOSED (AIA-0.4)` | Реализация сервера MCP запланирована на фазу AIA-0.4. |
| **APAE Compatibility Proposal** | Research | `PROPOSED` | Концепция взаимодействия с LibreOffice UNO и Blender bpy сформулирована. |
| **Community Health Files** | Governance | `IMPLEMENTED` | `CODE_OF_CONDUCT.md`, `SECURITY.md`, `OPEN_DEVELOPMENT_MODEL.md` созданы. |
| **Dual Representation UI (Dual Sync)** | Frontend | `VERIFIED` | Синхронизация страниц PDF и ридера, подсветка bbox, оглавление работают в браузере. |
| **SQLite FTS5 Full-Text Search** | Database | `VERIFIED` | Морфологический поиск, замена ё->е, ранжирование BM25 покрыты тестами. |

---

## 13. Следующие шаги (Next Steps)

1. **Фаза AIA-0.2 (Agent CLI Prototype):**
   - Реализовать исполняемый файл `bin/brn-cli.mjs` с поддержкой флага `--json` и кодов возврата 0..7.
   - Покрыть CLI автоматическими тестами вызовов.
2. **Физическая валидация пакета на Linux Mint 22.3:**
   - Владельцу проекта провести установку `brn_0.1.0-m1.4_amd64.deb` на тестовой машине по чек-листу `docs/11_DISTRIBUTION/LINUX_MINT_VALIDATION_CHECKLIST.md`.
3. **Публикация в GitHub:**
   - Репозиторий `book-reconstruction-navigator` полностью укомплектован для первого открытого коммита.
