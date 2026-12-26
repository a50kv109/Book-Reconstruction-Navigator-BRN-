# M1.4 Implementation Report — Foundation Hardening & OCR Benchmark

Дата: 2026-12-26  
Этап: **M1.4 (Foundation Hardening & OCR Benchmark)**  
Среда: Linux Desktop First (`Node.js v22.24.0`, `Python 3.11.2`, `Ghostscript 9.55.0`, 4 vCPU, 4096 МБ RAM)

## 1. Неизменяемость базовых инвариантов

| Инвариант | Статус | Подтверждение |
| --- | --- | --- |
| Схемы `schemas/bookpackage/*.schema.json` (M0.2) без правок | `TESTED` | Временные метки и содержимое всех 6 JSON Schema не изменялись (`Dec 26 08:19`) |
| Эталонный PDF `examples/fixtures/intro_mechanics_test_book.pdf` не тронут | `TESTED` | SHA-256 совпадает: `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6` (24 стр., 4 644 777 байт) |
| Разделение `.bpkg` / Book Project / User Data | `IMPLEMENTED` / `TESTED` | Проектные настройки, закладки и позиция чтения сохраняются в `storage/projects/<book_id>/project.json`, не в `.bpkg` |
| Отсутствие обязательного облачного AI и ML-весов в `.bpkg` | `IMPLEMENTED` / `TESTED` | Локальная работа без внешних AI-вызовов; Python/PyTorch не встроены в ядро и `.bpkg` |
| Неизменность `package.json` | `TESTED` | Новые npm-пакеты и Python-зависимости в ядро не добавлялись |
| Android Runtime / APK Builder | `NOT IMPLEMENTED` | В соответствии с рамками M1.4 не запускались |

## 2. Статус задач P0 (Foundation Hardening)

| Задача | Статус | Реализация и файлы | Примечания |
| --- | --- | --- | --- |
| **P0-A:** HTTP Range streaming для `source.pdf` | `IMPLEMENTED` / `TESTED` | `src/lib/http/rangeStreaming.ts`, `server.ts` (`GET /api/reader/:bookId/source.pdf`) | Потоковая отдача через `fs.createReadStream` (без полной загрузки файла в RAM), поддержка `200`, `206 Partial Content`, `416 Range Not Satisfiable`, `HEAD`, `Accept-Ranges: bytes`, `X-Content-Type-Options: nosniff`, строгая валидация `book_id` и path confinement |
| **P0-B:** Постраничная маршрутизация Text Coverage | `IMPLEMENTED` / `TESTED` | `src/lib/extraction/textCoverageRouter.ts`, `src/lib/reader/readerBuilder.ts`, `server.ts` (`GET /api/reader/:bookId/coverage`) | Классы: `digital_text`, `scanned_page`, `corrupted_text_layer`, `mixed_page`, `unknown`. Действия: `use_native`, `run_ocr`, `redo_ocr`, `review`, `skip`. На эталонной книге реально обнаружил 5 нулевых байтов `\u0000` на стр. 6 (`page_index: 5`) и пометил её как `corrupted_text_layer -> redo_ocr`; на растрированных PDF (`200/300 DPI`, перекос ~2°) классифицировал все страницы как `scanned_page -> run_ocr` |
| **P0-C:** Чанковый Checkpoint/Resume | `IMPLEMENTED` / `TESTED` | `src/lib/jobs/jobProgressStore.ts`, `server.ts` (`GET /api/jobs/:bookId/progress`, `POST /api/jobs/:bookId/run`) | Хранение в `storage/jobs/<book_id>/progress.json`, атомарная запись (`tmp + rename`), размер чанка ограничен `10..25` стр., защита от устаревшего чекпойнта по `source_sha256`, `processor_version`, `page_count`, повторная обработка только `pending`/`failed` страниц |

## 3. Статус задач P1 (Текст, Поиск, Кропы, Позиция)

| Задача | Статус | Реализация и файлы | Примечания |
| --- | --- | --- | --- |
| **P1-A:** Консервативная дегифенация (Dehyphenation) | `IMPLEMENTED` / `TESTED` | `src/lib/reader/textNormalizer.ts`, `src/lib/reader/readerBuilder.ts` | Сохраняет нетронутый `raw_text`, формирует раздельные `normalized_text` и `search_text`, записывает аудит смещений `dehyphenation_edits[]` (`raw_start`/`raw_end`), сохраняет лексические дефисы. На синтетическом эталоне `dehyphenation_edit_count = 0` (текст без переносов строк); алгоритм подтверждён модульными тестами на синтетических переносах |
| **P1-B:** Неразрушающая разметка колонтитулов и номеров страниц | `IMPLEMENTED` / `TESTED` | `src/lib/reader/runningHeaderDetector.ts`, `src/lib/reader/readerBuilder.ts`, `src/components/DualReaderView.tsx` | Помечает блоки `role_tag: 'running_header' \| 'page_number'` без удаления из `reader-doc.json` и `source.pdf`, защищает заголовки глав; в `search.db` такие блоки пропускаются; в UI вкладки «Вид» добавлен чекбокс «Скрывать колонтитулы и номера страниц» (`hideRunningHeaders`, по умолчанию `true`). На эталонной книге помечено `46` блоков `running_header` (`page_number_count = 0`, т.к. нижний колонтитул объединён с текстом: «BOOK-TO-APP Factory · ... Стр. 17 из 24») |
| **P1-C:** Улучшения SQLite FTS5 | `IMPLEMENTED` / `TESTED` | `src/lib/bpkg/searchIndexBuilder.ts`, `server.ts` (`GET /api/reader/:bookId/search`), `src/components/DualReaderView.tsx` | Свёртка `ё -> е` в отдельном столбце `search_body` с сохранением исходного текста, стандартный токенизатор `unicode61`, индекс `idx_documents_kind`, взвешенное ранжирование `bm25(search_fts, 0.0, 6.0, 2.0, 1.0)`, фильтр `node_type`, обратная совместимость по `pragma_table_info`. Проверено и из Node.js, и из Python `sqlite3`. Подсветка совпадений рендерится React-элементами `<mark>` без raw HTML |
| **P1-D:** Динамический кроп оригинала по `bbox` | `IMPLEMENTED` / `TESTED` | `src/lib/reader/cropService.ts`, `server.ts` (`GET /api/extraction/results/:bookId/pages/:pageIndex/crop`), `src/components/DualReaderView.tsx` | Чистый Node.js (`node:zlib` PNG-декодер фильтров 0–4 + существующий `encodePixelsToPng`) без вызова внешних подпроцессов и без нативных библиотек. Поддерживает `rotation` (0/90/180/270), clamping, padding (`pad`), отдаёт `image/png` с `X-Crop-Rect`, безопасный fallback при ошибке. Кнопка «Кроп оригинала» встроена в блоки `formula` и `table` |
| **P1-E:** Позиция чтения и ручные переопределения оглавления | `IMPLEMENTED` / `TESTED` | `src/types/dualRepresentation.ts`, `src/lib/project/bookProjectStore.ts`, `src/components/DualReaderView.tsx` | Сохраняет `{ last_page_index, last_node_id, last_char_offset }`, `hideRunningHeaders` и ручные правки оглавления в `project.json`. Позиция сохраняется при смене темы, кегля шрифта и ширины колонки; добавлен блок «Позиция чтения» во вкладке «Проект» |

## 4. Статус M1.4-B (OCR Benchmark)

| Компонент | Статус | Причина / итог |
| --- | --- | --- |
| Baseline M1.2 Extractor (на 24-стр. эталоне + 3 растрированных PDF) | `TESTED` | Выполнены реальные замеры времени, RSS, блоков, символов, `bbox`, артефактов и маршрутизации покрытия |
| Генерация тестовых сканов (200 DPI, 300 DPI, перекос ~2°) через Ghostscript | `TESTED` | Успешно созданы и проверены через `extractPdfStructure` + `textCoverageRouter` |
| OCRmyPDF + Tesseract (в отдельном Python venv) | `NOT TESTED` | В контейнере отсутствуют `tesseract`, `ocrmypdf`, `pip`, `ensurepip` (`python3-venv` не установлен); см. `M1_4_OCR_BENCHMARK_RESULTS.md` |
| Docling (CPU-only) | `NOT TESTED` | Невозможно создать venv с `pip` / установить `docling` в текущей среде |
| Surya / Marker | `NOT TESTED` | Не устанавливались (отсутствует `pip`/`venv`, ограничение ресурсов sandbox 4 ГБ RAM без GPU) |

## 5. Мелкие косметические расхождения (не блокирующие)

- `src/components/Layout` (нижний бейдж левой панели UI) всё ещё отображает текст `Этап M1.2 · без AI-вызовов` (`PARTIAL` — чисто текстовая метка, на функциональность M1.4 не влияет).
- В `runningHeaderDetector.ts` комбинированный нижний колонтитул с подстрокой `Стр. X из Y` отнесён к `running_header` (`46` шт.), а не раздельно к `page_number` (`0` шт.). В Reader он корректно скрывается переключателем `hideRunningHeaders` и исключается из индекса FTS5.
