# Дорожная карта разработки (историческая сводка M0–M5)

> **Актуальная дорожная карта платформы BRN:** [`DEVELOPMENT_ROADMAP.md`](DEVELOPMENT_ROADMAP.md) (включает M1.3, M1.4-A `VERIFIED`, M1.4-B `PARTIAL / NOT VERIFIED`, UI/UX Redesign `PROPOSED` и M1.5). Данный файл сохранён для преемственности с ранней спецификацией.

Последовательность этапов сохранена в соответствии с проектным заданием.

## M0 — BookPackage Contract

- **M0.1** — первичная спецификация контракта (`BOOKPACKAGE_CONTRACT_SPEC_M0.md`). *Статус: выполнено.*
- **M0.2** — шесть JSON Schema Draft 2020-12 (`schemas/bookpackage/`). *Статус: передано, на аудите.*
- **M0.2.1** — закрытие выявленных замечаний (`docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`), утверждение `relations.schema.json` и строгих правил `text_anchor` / `custom_tag` / `custom_type` / путей. *Статус: запланировано.*
- **M0.3** — сборка первого эталонного `.bpkg` на реальной цифровой книге (15–30 страниц) и проверка автономным валидатором без Gemini, Factory UI и Android SDK. *Статус: запланировано.*

## M1 — PDF Intake & Extraction

- **PDF Intake** (Express + `pdfInspector`) и генератор тестовой эталонной книги (24 стр., 4.43 МБ). *Статус: выполнено и подтверждено.*
- **M1.1 — PDF Structural Extraction** (`src/lib/extraction/` на базе `pdfjs-dist` + Ghostscript в контейнере; `backend/app/pdf_extraction/` на базе PyMuPDF для локального запуска). *Статус: выполнено.*
- Подготовка контракта `ocr_fallback` (`PageTextProvider`) и языковой подсказки под будущий слой `AAM-Language-Kernels`. *Статус: контракт заложен.*
- Валидация якорей `page_anchor`, `region_anchor`, `text_anchor` и предпросмотр маппинга M0.2 (`relations = []`). *Статус: выполнено.*
- UI-раздел **«Структура PDF»** с рендером страниц и интерактивным слоем `bbox`. *Статус: выполнено.*
- **M1.2** — сборка `search.db` (SQLite FTS5), табличная эвристика, экспорт в `.bpkg` и защита ZIP от zip-bomb. *Статус: выполнено и проверено (см. раздел M1.2 ниже и отчёт M1.4).*

## M2 — Book Intelligence

- Многометочная классификация книги (`rule_based` + `llm` через Gemini при явном согласии пользователя + ручное подтверждение).
- Определение `ui_profile` и флагов неопределённости (`uncertainty_flags`).
- Построение `toc.json`, `nodes.json`, `relations.json` с обязательной проверкой якорей по физическому PDF.
- Запрет на генерацию AI-моделью неподтверждённых номеров страниц и координат.

## M3 — Universal Android Runtime

- Разработка приложения на Kotlin + Jetpack Compose + Material 3.
- Чтение `.bpkg`, проверка `package-integrity.json` с кэшированием результата.
- Два режима чтения: `Reflow` и `Original PDF`.
- Хранение закладок, заметок и прогресса в `Room` отдельно от пакета.

## M4 — APK Builder

- Подготовка шаблона Gradle/Android SDK.
- Упаковка конкретного `.bpkg`, метаданных, иконки и `applicationId` в самостоятельный APK.
- Воспроизводимая пересборка APK при обновлении Runtime без повторного анализа PDF.

## M5 — Factory UI

- Полноценный интерфейс мастерской поверх FastAPI: загрузка, запуск конвейера, ручная проверка и редактирование оглавления/классификации, предпросмотр якорей, запуск сборки APK.


---

## M1.2 — Реализовано и проверено
- Dual Representation (`Original` + `Reader`) с двусторонней синхронизацией по `bbox` и `node_id`.
- Многоисточниковое TOC (`pdf_bookmark`, `printed_toc`, `heading`) с раздельным хранением `printed_page_label` и `pdf_page_index`.
- SQLite FTS5 (`search.db`), реальный `.bpkg` Builder/Verifier/Importer (`full` профиль с неизменяемым `source.pdf`).
- Изолированное хранилище Book Project & User Data.
- Отчёт: `docs/06_VERIFICATION/M1_2_VERIFICATION_REPORT.md` (23/23 тестов, `vite build`, `tsc --noEmit`, API E2E, `playwright-cli`).
