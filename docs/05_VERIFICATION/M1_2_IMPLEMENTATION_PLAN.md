# План реализации M1.2 — Dual Representation Architecture & Linux Desktop Foundation

**Статус:** В работе (после аудита фактического кода M1.1)  
**Базовый эталон (fixture, не изменять):** `examples/fixtures/intro_mechanics_test_book.pdf`  
**SHA-256 эталона:** `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`  
**Режим работы:** Детерминированный локальный конвейер (`FACTORY_EXTERNAL_AI_ENABLED=false`).

---

## 1. Итоги аудита фактического состояния (Шаг A)

| Компонент | Фактический статус до M1.2 |
| --- | --- |
| `schemas/bookpackage/*.schema.json` | 6 файлов M0.2 (Draft 2020-12), не тронуты |
| `src/lib/pdfInspector.ts` + `src/lib/testBookGenerator.ts` | Работают, 12/12 тестов |
| `src/lib/extraction/*` (M1.1) | `pdfjs-dist 6.5.438` + Ghostscript `9.55.0`; 349 блоков, 7 PNG-изображений, 24 PNG-превью, 1061/1061 якорей passed |
| `node:sqlite` (Node.js v22.24.0) | **Подтверждено:** `DatabaseSync` с FTS5 и токенизатором `unicode61` доступен нативно, совместим с Python `sqlite3` 3.40.1 |
| `node:zlib` (ZIP) | Доступен нативно; позволяет реализовать безопасный сборщик/парсер ZIP с контролем ZIP Slip, дубликатов, симлинков и ZIP-бомб без сторонних пакетов |
| PDF Outline эталона | **Обнаружено:** в эталонном PDF есть 12 встроенных закладок (`doc.getOutline()`), причём ссылки `dest` содержат аномалию (повторяющийся объект 150) — хороший реальный кейс для многоисточниковой проверки оглавления |
| Печатное оглавление эталона | **Обнаружено:** на странице 2 (`page_index: 1`) находятся 22 строки печатного оглавления (`p1_b3`..`p1_b24`) с реальными печатными номерами страниц |
| Известные особенности M1.1 | `p3_b16` (формула размерности) помечена `heading`; `p8_b8` (проза с `θ = 45°`) помечена `formula` (`ambiguous`); `p5_b7` содержит `\u0000` вместо отсутствующего глифа подстрочного индекса |
| `backend/app/main.py`, `backend/app/pdf_intake.py` | Минимальный каркас FastAPI; PyMuPDF в текущем контейнере не установлен |
| Сборка `.bpkg`, `search.db`, Reader UI, Book Project | **Не реализовано** до M1.2 |

---

## 2. Малые проверяемые задачи M1.2

### Разделение: контракт vs реализация
- **Архитектурный контракт (Документация):** `docs/08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md` (предложения расширений M0.2, Windows/Android совместимость, будущий слой AAM).
- **Реализуемый код M1.2:** перечисленные ниже задачи M1.2-1 … M1.2-7.

| ID | Задача | Артефакты | Критерий приёмки |
| --- | --- | --- | --- |
| **M1.2-1** | Типы двойного представления, пакета `.bpkg`, поиска и Book Project | `src/types/dualRepresentation.ts` | Строгие TypeScript-интерфейсы без `any` |
| **M1.2-2** | Построитель **Reader Representation** + многоисточниковый парсер TOC + извлечение PDF Bookmarks | `src/lib/reader/readerBuilder.ts`, `src/lib/reader/pdfOutlineExtractor.ts` | Корректно отделяет `printed_page_label` от `pdf_page_index`, выявляет `ambiguous`, группирует таблицы, сохраняет формулы и флаги кодировки `\u0000` |
| **M1.2-3** | Локальный индекс **SQLite FTS5 (`search.db`)** | `src/lib/bpkg/searchIndexBuilder.ts` | Поиск по кириллице, латинице, смешанному тексту и матсимволам; возвращает snippet, раздел, страницу PDF, `node_id`, `bbox` |
| **M1.2-4** | Безопасный ZIP-модуль (`node:zlib`) + **BookPackage Builder (`.bpkg`)** + **Reader/Verifier** | `src/lib/bpkg/safeZip.ts`, `src/lib/bpkg/bpkgBuilder.ts`, `src/lib/bpkg/bpkgReader.ts` | Профиль `full` с неизменяемым `source.pdf`, валидация 6 схем M0.2, `package-integrity.json` без самохэширования, защита от ZIP Slip, симлинков, дубликатов, ZIP-бомб |
| **M1.2-5** | Хранилище **Book Project & User Data** (отдельно от `.bpkg` и `source.pdf`) | `src/lib/project/bookProjectStore.ts` | Сохраняет настройки чтения, правки TOC, закладки, заметки и позицию; выдерживает повторное извлечение PDF без потери данных |
| **M1.2-6** | REST API маршруты в `server.ts` | `/api/reader/*`, `/api/bpkg/*`, `/api/projects/*` | Все пути изолированы (`isInsideDir`), строгие regex ID, `X-Content-Type-Options: nosniff`, загрузка/скачивание/проверка/повторное открытие `.bpkg` |
| **M1.2-7** | **Dual-Pane Linux-First Reader UI** | `src/components/DualReaderView.tsx`, интеграция в `src/App.tsx` и `OverviewView.tsx` | Изменяемая разделительная панель (LEFT Original PNG + SVG bbox, RIGHT Reader + TOC + FTS5 + типографика), двусторонний клик-синк, сборка/проверка/скачивание/импорт `.bpkg`, сохранение Book Project |
| **M1.2-8** | Автотесты, API E2E, браузерная проверка и отчёт | `src/lib/bpkg/m1_2.test.ts`, `docs/06_VERIFICATION/M1_2_VERIFICATION_REPORT.md` | 18 старых + новые тесты M1.2 зелёные, `vite build`, `tsc --noEmit`, `playwright-cli` без ошибок консоли |

---

## 3. Вне рамок M1.2 (Non-Goals)

Не реализуются в данном этапе:
- Android Runtime (Kotlin/Compose) и APK Builder;
- Windows Installer / Electron / Tauri оболочка;
- агентные системы, внешние AI-вызовы и машинный перевод;
- исполняемые языковые ядра AAM;
- сложная плагинная система и автоматическое «исправление» всех OCR-ошибок.
