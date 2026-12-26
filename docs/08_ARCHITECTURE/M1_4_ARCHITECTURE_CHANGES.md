# M1.4 Architecture Changes

Дата: 2026-12-26  
Этап: **M1.4 (Foundation Hardening & OCR Benchmark)**

## 1. Сохранение ядра архитектуры

Ядро **BOOK-TO-APP Factory** остаётся на **Node.js / TypeScript + Express**.  
Никакие внешние Python-фреймворки, PyTorch, ML-веса или сторонние движки (Docling, OCRmyPDF, Surya, Marker) не встраиваются в основной runtime и не попадают в `.bpkg`.  
Контракты **BookPackage M0.2** (`schemas/bookpackage/*.schema.json`) и разделение **BookPackage / Book Project / User Data** не изменялись.

## 2. Новые модули

| Модуль | Ответственность | Ключевые инварианты |
| --- | --- | --- |
| `src/lib/http/rangeStreaming.ts` | Потоковая отдача PDF с поддержкой HTTP Range (`200`/`206`/`416`/`HEAD`) | `fs.createReadStream`, без буферизации всего файла в RAM, `Accept-Ranges: bytes`, `X-Content-Type-Options: nosniff` |
| `src/lib/extraction/textCoverageRouter.ts` | Постраничная классификация качества текстового слоя и рекомендация маршрута OCR | Чистая детерминированная функция; классы `digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`, `unknown` |
| `src/lib/jobs/jobProgressStore.ts` | Чанковый checkpoint/resume обработки книг | `storage/jobs/<book_id>/progress.json`, атомарная запись (`tmp + rename`), чанки `10..25`, защита по `source_sha256` / `processor_version` / `page_count` |
| `src/lib/reader/textNormalizer.ts` | Консервативная дегифенация и `ё -> е` нормализация | Исходный `raw_text` не перезаписывается; аудит смещений `dehyphenation_edits[]`; сохранение лексических дефисов |
| `src/lib/reader/runningHeaderDetector.ts` | Неразрушающая разметка колонтитулов и номеров страниц | Тегирование `role_tag` без удаления блоков; защита заголовков глав |
| `src/lib/reader/cropService.ts` | Динамический кроп области оригинала по `bbox` | Чистый Node.js (`node:zlib` + `encodePixelsToPng`), без shell-вызовов и нативных зависимостей, учёт `rotation` (0/90/180/270), clamping, padding |

## 3. Изменения существующих модулей и API

- `src/types/dualRepresentation.ts`: добавлены опциональные поля для `role_tag`, `normalized_text`, `dehyphenation_edits`, `dehyphenation_count`, `rotation`, `coverage`, `running_header_count`, `page_number_count`, `dehyphenation_edit_count`, `coverage_counts`, `hideRunningHeaders`, `last_char_offset`.
- `src/lib/reader/readerBuilder.ts`: сохраняет блоки колонтитулов с `role_tag` вместо удаления, вычисляет `normalized_text` и аудит дегифенации, добавляет постраничную сводку `coverage_counts`; формат кэша поднят до `READER_CACHE_FORMAT = '1.4.0'`.
- `src/lib/bpkg/searchIndexBuilder.ts`:
  - `schema_version` индекса `search.db` поднят до `1.1.0`;
  - добавлен столбец `documents.search_body` (свёртка `ё -> е` + дегифенация, исходный текст сохранён в `documents.body`);
  - добавлен индекс `idx_documents_kind`;
  - блоки `running_header` и `page_number` исключаются из FTS5-индекса;
  - используется взвешенное ранжирование `bm25(search_fts, 0.0, 6.0, 2.0, 1.0)` и фильтр `node_type`;
  - токенизатор `unicode61` сохранён для совместимости с Node.js `node:sqlite` и Python `sqlite3` (с fallback по `pragma_table_info` для старых индексов).
- `src/lib/project/bookProjectStore.ts`: сохраняет `hideRunningHeaders` и `last_char_offset` в `storage/projects/<book_id>/project.json`.
- `server.ts`: добавлены маршруты:
  - `GET /api/reader/:bookId/source.pdf` (Range streaming)
  - `GET /api/reader/:bookId/coverage` (постраничная диагностика покрытия)
  - `GET /api/extraction/results/:bookId/pages/:pageIndex/crop` (динамический PNG-кроп)
  - `GET /api/jobs/:bookId/progress` и `POST /api/jobs/:bookId/run` (чанковый checkpoint/resume)
  - обновлён `GET /api/reader/:bookId/search` (параметр `node_type`, параметризованные SQL-запросы).
- `src/components/DualReaderView.tsx`: панель фильтров `node_type` во вкладке «Поиск FTS5», кнопка «Кроп оригинала» в блоках `formula` и `table` с fallback при ошибке, чекбокс «Скрывать колонтитулы и номера страниц» во вкладке «Вид», блок «Позиция чтения» (`page_number`, `node_id`, `char_offset`) во вкладке «Проект», восстановление прокрутки к активному блоку при смене темы/кегля/ширины.

## 4. Меры безопасности

- Строгая проверка `book_id` по регулярному выражению и `isInsideDir` (path confinement) на всех новых маршрутах — подтверждена `400` на запросе с path traversal.
- Параметризованные SQLite-запросы при поиске и фильтрации по `node_type`.
- Безопасный рендеринг подсветки совпадений `<mark>` через React-узлы (без `dangerouslySetInnerHTML`).
- Заголовок `X-Content-Type-Options: nosniff` на потоковой выдаче PDF и PNG-кропах.
- Полное отсутствие shell-интерполяции при генерации кропов (чистый Node.js PNG pipeline).

## 5. Вектор дальнейшего развития (после M1.4)

1. На Linux-хосте с установленным `python3.11-venv`, `tesseract-ocr` (`rus`/`ukr`/`eng`) и `ocrmypdf` довести сравнительный бенчмарк OCRmyPDF+Tesseract и Docling (CPU-only) для заполнения оставшихся `NOT TESTED` ячеек.
2. По результатам бенчмарка подключить опциональный локальный OCR-адаптер к маршрутам `run_ocr` и `redo_ocr`, уже вычисляемым `textCoverageRouter`.
3. Рассмотреть уточнение классификации комбинированных нижних колонтитулов (`Стр. X из Y` внутри общего текста) в `runningHeaderDetector.ts`.
