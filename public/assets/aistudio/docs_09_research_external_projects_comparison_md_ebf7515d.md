# M1.3 — Сравнительный анализ внешних проектов (`EXTERNAL_PROJECTS_COMPARISON.md`)

**Статус документа:** Исследование и технический аудит (код `BOOK-TO-APP` не изменялся)  
**Уровень доказательности:**
- **`Verso`** — `SOURCE TREE REVIEW` (изучена фактическая структура загруженного архива `Verso-main.zip`, 202 записи).
- **`Docling`, `Marker`, `KOReader`, `OCRmyPDF`, `Surya OCR`, `BigOcrPDF`, `PDF2Text`** — `DOCUMENTATION REVIEW` (архивы не загружены в текущую сессию; детали, не подтверждённые кодом, помечены `UNKNOWN / NOT VERIFIED`).
- **Экспериментальный запуск движков:** `NOT TESTED` (в текущем окружении не устанавливались сторонние Python/OCR-зависимости).

---

## 1. Сводная сравнительная таблица (18 критериев)

| № | Критерий | Verso | Docling | Marker | KOReader | OCRmyPDF | Surya OCR | BigOcrPDF | PDF2Text |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **Назначение** | Двуязычный AI-ридер PDF (оригинал + перевод/текст) | Структурный парсер документов | Конвертер PDF в MD/JSON/HTML | Кроссплатформенная читалка (Linux/Android) | Добавление OCR-слоя в PDF | OCR + layout + формулы/таблицы | Linux GUI для пакетного OCR | Восстановление порядка чтения текста |
| 2 | **Основные технологии** | Next.js, TypeScript, Electron, PDF.js | Python, PyTorch/ONNX, layout-модели | Python, PyTorch, Surya | Lua, C/C++, MuPDF, K2pdfopt | Python, Tesseract, Ghostscript | Python, PyTorch | Python, GTK/Linux, Tesseract | `UNKNOWN / NOT VERIFIED` |
| 3 | **Язык** | TypeScript / JS / Swift (macOS helper) | Python | Python | Lua / C / C++ | Python | Python | Python | `UNKNOWN / NOT VERIFIED` |
| 4 | **Лицензия** | **`LEGAL REVIEW REQUIRED`** (в `Verso-main.zip` отсутствует файл `LICENSE`!) | MIT | Код: Apache-2.0; веса: отдельные ограничения | AGPL-3.0 | MPL-2.0 | Код: Apache-2.0; веса: отдельные ограничения | `UNKNOWN / NOT VERIFIED` | `UNKNOWN / NOT VERIFIED` |
| 5 | **Локальный запуск** | Да (браузер/Electron), но перевод требует AI provider | Да | Да | Да | Да | Да | Да | Да (предположительно) |
| 6 | **CPU / RAM** | Средние (Node/Electron + PDF.js) | CPU возможен, RAM выше среднего | CPU медленнее, лучше GPU/MPS | Очень низкие | Низкие–средние (CPU) | Высокие (без GPU медленно) | Низкие–средние | Низкие |
| 7 | **Русский язык** | Зависит от AI-провайдера (`lib/ui-locale.ts`) | Поддерживается (зависит от OCR-движка) | Поддерживается | Да | Да (пакет `rus` Tesseract) | Заявлена многоязычность | Зависит от Tesseract | `UNKNOWN / NOT VERIFIED` |
| 8 | **Украинский язык** | Зависит от AI-провайдера | Поддерживается (зависит от OCR-движка) | Поддерживается | Да | Да (пакет `ukr` Tesseract) | `UNKNOWN / NOT VERIFIED` | Зависит от Tesseract | `UNKNOWN / NOT VERIFIED` |
| 9 | **Старые сканы** | Частично (через vision/AI и `server-page-renderer.ts`) | Да (с OCR) | Да (через Surya) | Да (просмотр + K2pdfopt reflow) | **Да (сильная сторона)** | **Да (сильная сторона)** | Да | Нет (нужен текст-слой) |
| 10 | **Извлечение текста** | `lib/server-source-layout.ts`, `server-source-analysis.ts` | Да | Да | Нет (чтение) | Да (добавляет text layer) | Да | Да | Да |
| 11 | **Определение структуры** | Да (заголовки, абзацы, код, таблицы, формулы) | **Да (сильная сторона)** | **Да (сильная сторона)** | Ограничено | Нет | Да (layout) | Ограничено | Частично (колонки, абзацы) |
| 12 | **Восстановление оглавления** | Да (`lib/document-navigation.ts`, `app/api/navigation/route.ts`) | Частично | Частично | Чтение встроенного TOC | Нет | Нет | Нет | Нет |
| 13 | **Порядок чтения** | Да (`lib/translation-layout.ts`, `translation-source-plan.ts`) | **Да** | **Да** | Reflow (K2pdfopt) | Нет (поверх PDF) | **Да** | Ограничено | **Да (фокус проекта)** |
| 14 | **Формулы** | `app/math-content.tsx`, `lib/math-content.ts` | Да | **Да** | Нет | Нет | Да | Нет | Нет |
| 15 | **Таблицы** | `lib/source-table.ts`, `app/translation-table.tsx` | **Да** | **Да** | Нет | Нет | Да | Нет | Нет |
| 16 | **Координаты объектов** | Да (`lib/source-alignment.ts`, `lib/image-crop.ts`) | **Да (bbox в JSON)** | Да (в JSON) | Внутри MuPDF | Да (text layer в PDF) | Да (bbox) | Нет (экспорт MD/ODT) | `UNKNOWN / NOT VERIFIED` |
| 17 | **Связь с оригиналом** | **Да (сильная сторона: `source-alignment.ts`)** | Да (provenance bbox) | Да (JSON) | Нет dual-view | Да (внутри PDF) | Да (координаты) | Нет | Нет |
| 18 | **Интеграция в BOOK-TO-APP** | Как **архитектурный образец** (код не копировать до проверки лицензии) | **Высокая** (через `Structure Adapter`) | Средняя (проверить лицензию весов) | Как **UX-образец** (AGPL-3.0) | **Высокая** (через `OCR Adapter`) | Эксперимент (тяжёлый на CPU) | UX-образец пакетного OCR | Идеи эвристик |

---

## 2. Ключевые находки по `Verso-main.zip` (`SOURCE TREE REVIEW`)

Из фактического состава архива `Verso-main.zip` (202 записи) видно, что проект отлично спроектирован именно вокруг задачи **Dual Representation**:
- **Синхронизация и якоря:** `lib/source-alignment.ts` (13.4 КБ), `lib/image-crop.ts` (9.2 КБ), `app/source-image-crop.tsx`.
- **Структурные элементы:** `lib/source-table.ts` (7.1 КБ), `lib/source-code.ts` (4.5 КБ), `lib/math-content.ts` (3.3 КБ).
- **Навигация и чтение:** `lib/document-navigation.ts` (7.4 КБ), `lib/reader-typography.ts`, `lib/reading-progress.ts`, `app/reader-viewport.tsx` (16 КБ), `app/reader-font-controls.tsx`.
- **Локальная доставка PDF:** `lib/local-pdf-range-transport.ts` (5.8 КБ) — чтение локальных PDF по HTTP Range-запросам без загрузки всего файла в память.
- **Поиск и БД:** `lib/translation-search.ts`, `db/books.ts`.
- **Настольная оболочка:** `desktop/main.mjs`, `desktop/backend.mjs`, `desktop/protocol.mjs`.
- **Важный юридический факт:** В корне `Verso-main.zip` **отсутствует файл `LICENSE`**. Копировать исходный код нельзя до подтверждения лицензии.