# M1.4 Test Report

Дата: 2026-12-26  
Этап: **M1.4 (Foundation Hardening & OCR Benchmark)**

## 1. Модульные и интеграционные тесты (`tsx --test`)

Команда:
`npx --yes tsx --test src/lib/pdfInspector.test.ts src/lib/bookPackageValidator.test.ts src/lib/testBookGenerator.test.ts src/lib/extraction/pdfExtractionEngine.test.ts src/lib/bpkg/m1_2.test.ts src/lib/m1_4_p0.test.ts src/lib/m1_4_p1.test.ts`

- Статус: **`TESTED` — 31/31 пройдено**, `0` ошибок, `0` пропусков (`6 599 ms`).
- Покрытие новых наборов:
  - `src/lib/m1_4_p0.test.ts` (3 теста): Range parsing / HTTP streaming (`200`/`206`/`416`), постраничная маршрутизация `textCoverageRouter`, чанковый checkpoint/resume и защита от устаревшего `progress.json`.
  - `src/lib/m1_4_p1.test.ts` (5 тестов): консервативная дегифенация и аудит смещений, неразрушающая разметка колонтитулов, FTS5 (`ё -> е`, `bm25()`, `node_type`), rotation-aware PNG crop по `bbox`, сохранение позиции чтения (`last_char_offset`) и `hideRunningHeaders`.
  - Все 23 базовых теста M1/M1.1/M1.2 продолжают проходить без регрессий.

## 2. Сборка и статическая проверка

- `compile_applet` (после правок M1.4): **успешно** (`Build succeeded - the applet is compiled`).
- `lint_applet`: выполняется финальным парным прогоном вместе с `compile_applet` перед завершением этапа.

## 3. Живые HTTP E2E-проверки (`http://localhost:3000`)

| Проверка | Запрос | Ожидание | Фактический результат | Статус |
| --- | --- | --- | --- | --- |
| Health | `GET /api/health` | `200` | `200` | `TESTED` |
| Range 206 | `GET /api/reader/book_15d6c47d88431813/source.pdf` (`Range: bytes=0-1023`) | `206`, `1024` байт, `%PDF-1.5` | `206 Partial Content`, `Content-Range: bytes 0-1023/4644777`, `1024` байт, `%PDF-1.5`, `Accept-Ranges: bytes`, `X-Content-Type-Options: nosniff` | `TESTED` |
| Range 416 | `GET /api/reader/book_15d6c47d88431813/source.pdf` (`Range: bytes=999999999-`) | `416` | `416` | `TESTED` |
| Path traversal | `GET /api/reader/..%2F..%2Fetc%2Fpasswd/source.pdf` | `400` | `400` | `TESTED` |
| Coverage API | `GET /api/reader/book_15d6c47d88431813/coverage` | Постраничная сводка | `digital_text: 16`, `mixed_page: 7`, `corrupted_text_layer: 1` (`page_index: 5`, 5 нулевых байтов `\u0000`), `scanned_page: 0`, `unknown: 0` | `TESTED` |
| Crop API | `GET /api/extraction/results/book_15d6c47d88431813/pages/2/crop?x0=0.05&y0=0.1&x1=0.9&y1=0.3&pad=6` | `200`, `image/png` | `200 OK`, `PNG 716x247, 8-bit/color RGB`, `23 799` байт, `X-Crop-Rect: 35,110,716,247`, `X-Content-Type-Options: nosniff` | `TESTED` |
| Invalid crop box | `...crop?x0=0.9&y0=0.5&x1=0.1&y1=0.2` | `400` | `400` | `TESTED` |
| Job checkpoint pause | `POST /api/jobs/book_15d6c47d88431813/run` (`chunkSize: 12, stopAfterChunks: 1, forceReset: true`) | `paused`, `12/24` | `status: "paused"`, `completed_count: 12`, `pending_count: 12`, записан `storage/jobs/book_15d6c47d88431813/progress.json` | `TESTED` |
| Job resume | `POST /api/jobs/book_15d6c47d88431813/run` (`chunkSize: 12`) | `completed`, `24/24` | `status: "completed"`, `completed_count: 24`, `failed_count: 0`, `pending_count: 0` | `TESTED` |
| `.bpkg` rebuild | `POST /api/bpkg/build/book_15d6c47d88431813` | `200`, `schema_valid: true` | `size_bytes: 9 511 257`, `entry_count: 15`, `nodes_count: 283`, `search_docs_indexed: 237`, `toc_count: 11`, `integrity_verified: true`, `schema_valid: true` | `TESTED` |
| `.bpkg` verify | `POST /api/bpkg/verify/book_15d6c47d88431813` | `valid: true` | `valid: true`, `zip_security_passed: true`, `integrity_passed: true`, `source_pdf_hash_matched: true`, `strict_schemas_passed: true`, `search_db_valid: true`, `issues: []` | `TESTED` |
| FTS5 `ё -> е` | `GET /api/reader/book_15d6c47d88431813/search?q=еще` | Совпадения | Найден `p17_b4` (`8.3. Силовые поля и линии взаимодействия`) | `TESTED` |
| FTS5 `node_type` | `GET /api/reader/book_15d6c47d88431813/search?q=F&node_type=formula` | Только формулы | Найдены `p16_b5` и `p3_b16` (оба `kind: "formula"`) | `TESTED` |
| Python `sqlite3` | Чтение `search.db` из `.bpkg` через stdlib `sqlite3` | Совместимость FTS5 | `237` строк, `documents.search_body` доступен, `bm25(search_fts, 0.0, 6.0, 2.0, 1.0)` работает на `еще` и `F AND kind='formula'` | `TESTED` |

## 4. Кэш читателя (`storage/reader-cache/book_15d6c47d88431813/reader-doc.json`)

- Всего блоков: `283` (`237` содержательных блоков + `46` неразрушающе помеченных `running_header`).
- Распределение типов блоков: `paragraph: 153`, `table: 38`, `heading: 37`, `numbered_item: 32`, `caption: 10`, `figure: 7`, `formula: 6`.
- `dehyphenation_edit_count`: `0` (на эталонном PDF нет разорванных переносов строк).
- `page_number_count`: `0` (нижний колонтитул объединён со строкой названия и помечен как `running_header`).

## 5. Браузерная проверка (`playwright-cli`, `1440×900`, headless Chromium)

- Открыт раздел «Чтение (2 панели)» — визуальная компоновка чистая, две панели выровнены корректно (`.playwright-cli/m14-reader-initial.png`).
- Вкладка «Поиск FTS5»: запрос `F` + фильтр `Формулы` вернул 2 результата (`p16_b5`, `p3_b16`) с безопасной подсветкой `<mark>` (`.playwright-cli/m14-fts5-formula.png`).
- Клик по результату `p16_b5` перевёл панель «Оригинал PDF» на страницу `17` с синей рамкой вокруг формулы `F₂₁ F₁₂ = −F₂₁`.
- Кнопка «Кроп оригинала» на блоке `стр. 17 · formula` успешно подгрузила динамический PNG-фрагмент прямо под текстом формулы без ошибок (`.playwright-cli/m14-crop-active.png`).
- Вкладка «Вид»: чекбокс «Скрывать колонтитулы и номера страниц» включён (`true`), переключение темы на «Сепия» применилось к правой панели.
- Вкладка «Проект»: отображена панель «Позиция чтения» (`page_number: 17 · node_id: p16_b5 · char_offset: 0`) и кнопка «Запомнить сейчас» (`.playwright-cli/m14-project-position.png`).
- Консоль браузера: **`Errors: 0, Warnings: 0`**.

## 6. Проверка контрольной суммы эталона

```
15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6  examples/fixtures/intro_mechanics_test_book.pdf
```

Контрольная сумма SHA-256 эталонного PDF полностью совпадает с исходным значением.
