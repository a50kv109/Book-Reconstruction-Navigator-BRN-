# Отчёт о проверке этапа M1.1 — PDF Structural Extraction

**Дата:** 26.12.2026  
**Регрессионный эталон:** `examples/fixtures/intro_mechanics_test_book.pdf`  
**SHA-256 эталона:** `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`  
**book_id:** `book_15d6c47d88431813`

## 1. Фактическая среда выполнения и статус PyMuPDF

| Компонент | Состояние в контейнере Google AI Studio |
|---|---|
| `Python 3.11.2` | Установлен (без `pip`) |
| `PyMuPDF (fitz)` | **Недоступен** (нет `pip` и пакета в системе; имитация не создавалась) |
| `pdfjs-dist 6.5.438` | Установлен и используется как основной рабочий движок извлечения |
| `Ghostscript 9.55.0` | Установлен; используется для безопасного рендеринга PNG-предпросмотров страниц (`-dSAFER -r100`) |
| `backend/app/pdf_extraction/` | Реальная реализация на PyMuPDF с той же 7-компонентной архитектурой (готова для локального запуска) |

## 2. Итоги извлечения эталонной книги (все 24 страницы)

Проверено через `POST /api/extraction/analyze-fixture` и модульный тест `src/lib/extraction/pdfExtractionEngine.test.ts`:

| Метрика | Фактический результат |
|---|---:|
| Обработано страниц | `24` / `24` |
| Страниц с текстовым слоем | `24` (`empty_pages: 0`) |
| Отрендерено PNG-предпросмотров | `24` |
| Текстовых блоков | `349` |
| Изображений XObject найдено / сохранено PNG | `7` / `7` |
| Якорей проверено / пройдено / ошибок | `1 061` / `1 061` / `0` |
| Координат вне границ страницы | `0` |
| Размер `extraction-result.json` | `1 322 683` байт |
| Обнаруженные языковые подсказки | `ru`, `en` (исходный текст не изменён) |
| Совпадение SHA-256 оригинала | Да (`15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`) |

### Распределение по типам и статусам

- **Типы объектов (`kind_counts`):** `paragraph: 113`, `table_row: 111`, `header_footer: 40`, `heading: 39`, `numbered_item: 32`, `caption: 10`, `image: 7`, `formula: 4`, `list_item: 0`.
- **Статусы проверки (`status_counts`):** `verified: 151`, `ambiguous: 154`, `unverified: 51`.
- **Внутренние подписи к рисункам:** все 6 внутренних растровых иллюстраций (`p6_img0`, `p8_img0`, `p10_img0`, `p12_img0`, `p17_img0`, `p20_img0`) автоматически сопоставлены с ближайшей подписью (`Рис. 3` … `Рис. 10`).

### Совместимость с BookPackage M0.2

Схемы в `schemas/bookpackage/` **не изменялись**. Предварительный маппинг проверен валидатором `validateBookPackagePayload`:

- `manifest_valid: true`
- `toc_valid: true` (`39` кандидатов в оглавление с `semantic_review: "heuristic"`)
- `nodes_valid: true`
- `relations_valid: true` (`relations: []` — фиктивные семантические связи не создавались)
- `error_count: 0`, `warning_count: 0`

## 3. Проверка безопасности API

- `GET /api/extraction/results/..%2Fetc` → `400`
- `GET /api/extraction/results/book_15d6c47d88431813/assets/..%2Fsecret.png` → `400`
- `GET /api/extraction/results/book_15d6c47d88431813/pages/abc/preview` → `400`
- `GET /api/extraction/results/book_15d6c47d88431813/pages/6/preview` → `200 image/png` (`398 497` Б, сигнатура `PNG`)
- `GET /api/extraction/results/book_15d6c47d88431813/assets/page_007_img_0.png` → `200 image/png` (`802 416` Б, точное совпадение SHA-256)

## 4. Автоматические тесты, сборка и линтинг

- `npx --yes tsx --test src/lib/pdfInspector.test.ts src/lib/bookPackageValidator.test.ts src/lib/testBookGenerator.test.ts src/lib/extraction/pdfExtractionEngine.test.ts` → **18 / 18 пройдено** (включая все 12 предыдущих регрессионных тестов).
- Покрыты: метаданные, 24 стр., кириллица и спецсимволы, порядок чтения, нормализация `bbox`, изображения PNG, пустая страница, PDF без текстового слоя, повреждённый PDF, `page_anchor`, `region_anchor`, `text_anchor`, отсутствие авто-`semantic_anchor`, сохранение SHA-256, `ocr_fallback` заглушка.
- `npm run build`: успешно.
- `npm run lint` (`tsc --noEmit`): успешно, 0 ошибок.

## 5. Известные ограничения M1.1 и следующие шаги

- **PyMuPDF** не установлен в текущем контейнере; локальные команды запуска приведены в `docs/03_FACTORY/PDF_EXTRACTION_ENGINE.md`.
- **OCR (`ocr_fallback`)** не реализован — оставлен интерфейс `PageTextProvider`.
- **Классификация таблиц и формул** эвристическая: строки оглавления и выровненные колонки попадают в `table_row` со статусом `ambiguous` (`111` блоков); один текстовый абзац с выражением `θ = 45°` отмечен как кандидат `formula` (`ambiguous`). Полноценная реконструкция таблиц и формул запланирована на M1.2 / M2.
- **Сборка `search.db` (SQLite FTS5)** и **упаковка `.bpkg`** запланированы на следующие этапы (M0.3 / M1.2).
