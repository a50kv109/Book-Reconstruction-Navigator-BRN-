# Верификация BPKG, оценка OCR и известные ограничения (Stage 3)

## 1. Руководство по верификации `.bpkg`

BRN выполняет многоуровневую проверку пакетов **без записи небезопасных путей на диск**:

1. **ZIP-безопасность (`safeZip.ts`):** блокировка ZIP Slip (`..`/абсолютные пути), symlink, дубликатов записей, zip-bomb, проверка CRC-32.
2. **Целостность (`package-integrity.json`):** алгоритм `sha256`, запрет самохэширования, проверка точного совпадения `sha256` и `size_bytes`, запрет незарегистрированных файлов в архиве.
3. **Встроенный валидатор M0.2 (`bookPackageValidator.ts`):** структура и межфайловые ссылки M0.2.
4. **Независимая валидация `Ajv2020` (`schemaAjvValidator.ts`, добавлено на Этапе 3):** проверяет все 6 замороженных JSON Schema **Draft 2020-12** (`schemas/bookpackage/*.schema.json`) с `ajv-formats` (включая `format: "date-time"` в `manifest.schema.json`). Результат доступен в `verifyResult.ajv_schemas_valid`, а ошибки имеют код `AJV_SCHEMA_INVALID`. Существующий `bookPackageValidator.ts` **не заменялся**.
5. **Производственный контракт (`productionValidator.ts`):**
   - `source.pdf`: обязателен, хранение строго **`STORE` (`method === 0`)**, совпадение SHA-256 с манифестом и `provenance/sources.json`.
   - `relations.json`: строго массив M0.2 (`D-06`).
   - `content/book-source.json`: `never_truncate`, 64-hex `raw_text_hash` и `quote_hash` (`D-04`), строгий `StatusEnvelope` (`D-05`/`A2`/`A3`), монотонность `reading_order`, отсутствие висячих `parent_node_id`, **`caption_node_id`** (добавлено на Этапе 3), существование всех PNG из `figure_summary.asset_path` и **`nodes.json[].asset_path`** (добавлено на Этапе 3).
   - `navigation/page-map.json`: непрерывные индексы `0..page_count-1`, отсутствие висячих и нераспределённых `node_id`.
   - `passport/metadata.json`: проверка существования `cover.asset_path` для `ORIGINAL_COVER`, непустой `reconstruction_disclaimer`.
   - `reports/readiness-report.json`: 7 независимых групп метрик, запрет единого `%` готовности (`A6`).
6. **`search.db` (`searchIndexBuilder.ts`):** `PRAGMA quick_check`, равенство `COUNT(*) documents == COUNT(*) search_fts`, совпадение `metadata.book_id` и `metadata.source_sha256`.

### Как проверить пакет через API
```bash
# Сборка и проверка через локальный API (поднятый BRN на :3000)
curl -X POST http://localhost:3000/api/bpkg/verify/<bookId>
```

### Независимая проверка архива через Python (без кода BRN)
Стандартная библиотека Python (`zipfile`, `hashlib`, `sqlite3`, `json`):
- открыть `.bpkg`, убедиться что `ZipInfo.compress_type == 0` (`ZIP_STORED`) для `source.pdf`, `search.db` и `assets/*.png`;
- пересчитать SHA-256 всех записей и сверить с `package-integrity.json` и исходным PDF;
- проверить `PRAGMA quick_check`, наличие `metadata` и запрос `SELECT COUNT(*) FROM search_fts WHERE search_fts MATCH '"сила"*';`.

## 2. Оценка `PageTextProvider` / `OcrFallbackProvider` (M3.4)

### Фактическое состояние
- Контракт: `src/lib/extraction/pageTextProvider.ts` — интерфейс `PageTextProvider`, рабочая реализация `NativePdfTextProvider` (`native_pdf_text`) и честная заглушка `OcrFallbackProvider` (`ocr_fallback`, `isAvailable() === false`).
- Маршрутизация: `src/lib/extraction/textCoverageRouter.ts` уже разделяет страницы на `digital_text` (`use_native`), `scanned_page` (`run_ocr`), `corrupted_text_layer` (`redo_ocr`), `mixed_page` (`review`) и `unknown`.
- Среда выполнения: в текущем контейнере бинарники **`tesseract`**, **`ocrmypdf`**, **`pdftoppm`** **отсутствуют**. Установлен **`Ghostscript 9.55.0`** (рендерит превью страниц). `PyMuPDF (fitz)` отсутствует.

### Решение на Этапе 3
Массовый рефакторинг и установка тяжёлых OCR-пакетов **не выполнялись**. Текущая заглушка `OcrFallbackProvider` честно сообщает о недоступности и не искажает происхождение данных.

### Минимальное предложение по будущему подключению OCR
1. **Не трогать цифровые страницы:** перед вызовом OCR использовать `classifyPageTextCoverage(page)` из `textCoverageRouter.ts` — пропускать страницы с `classification === 'digital_text'`.
2. **Обрабатывать только проблемные страницы:** рендерить в PNG (например, через уже имеющийся `Ghostscript` на 200–300 DPI) **только** страницы `scanned_page` и `corrupted_text_layer` и прогонять через внешний CLI `tesseract` / `ocrmypdf` (с проверкой наличия бинарника в `PATH` внутри `isAvailable()`).
3. **Неизменяемость `source.pdf`:** исходный PDF не перезаписывается никогда; результат OCR записывается как отдельный производный слой.
4. **Честное происхождение:** блокам OCR присваивать `extraction_method: 'ocr_fallback'`, `classification_source: 'ocr'`, `processing_state: 'processed'` (или `'partial'` при ошибке/низкой уверенности), **`human_verification.status: 'not_reviewed'`**, и сохранять `confidence` распознавания.
5. **Деградация без потери ссылки:** при отсутствии бинарника или сбое OCR страница остаётся `ocr_required`, а прямой `page_index` + ссылка на страницу оригинального `source.pdf` сохраняются.

## 3. Известные ограничения и неподдерживаемые сценарии

- **OCR отсутствует (`ABSENT`):** сканированные PDF и страницы с битым текстовым слоем (например, `page_index: 5` в тестовой фикстуре) помечаются `ocr_required`, текст не распознаётся.
- **Сложные таблицы (`PARTIAL`):** эвристическое выделение строк/заголовков; на тестовой книге `1/38` `header_detected: true`, `37/38` сохраняются честно как `unparsed_lines`.
- **Формулы (`PARTIAL`):** формируется черновой `latex_hint` (`5/6` на тестовой книге), математическая корректность не подтверждается (`is_verified: false`).
- **Детекция пропущенных страниц (`ABSENT`):** `missing_page_detection_supported: false`; если в самом исходном PDF отсутствуют физические страницы, BRN этого не определяет.
- **Зашифрованные / повреждённые PDF:** корректно детектируются и отклоняются на этапе Intake без обхода защиты.
- **Профиль `production_full + full` (Этап 2):** пока не реализован; поддерживается только `production_lite + minimal`.
- **Проверка физического `.deb` на Linux Mint 22.3 Cinnamon:** не выполнялась.
- **Сквозной импорт `.bpkg` в Android-приложение ABB:** пока невозможен, так как в репозитории ABB (`ab1ecfb`) ещё нет кода `.bpkg`-импортёра и Android-сборки.
- **Git-история в рабочем контейнере:** каталог `.git` в `/app/applet` отсутствует, поэтому `git diff`, коммиты и `git push` из этой среды невозможны.
