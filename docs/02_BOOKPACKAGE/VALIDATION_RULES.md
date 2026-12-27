# Правила валидации (три уровня)

## Уровень 1 — Структурная проверка (JSON Schema Draft 2020-12)

Проверяется детерминированно без доступа к PDF и ZIP:
- синтаксис JSON и обязательные поля;
- типы данных, диапазоны (`page_index >= 0`, `confidence ∈ [0, 1]`, `bbox` из 4 чисел `[0, 1]`);
- перечисления (`enum`) и шаблоны (`book_id`, `sha256`, BCP-47, SemVer);
- `format: "date-time"` — **требует явного включения `FormatChecker`** в валидаторе (в Draft 2020-12 по умолчанию это аннотация).

## Уровень 2 — Ссылочная проверка и целостность (детерминированный валидатор)

1. Каждый `node_id` в `toc.json` существует в `nodes.json`; дубликаты `node_id` в `nodes.json` запрещены.
2. Каждый `source_node_id` и `target_node_id` в `relations.json` (а также `target_node_id` в `semantic_anchor`) существует в `nodes.json`.
3. `book_id` в `classification.json` совпадает с `manifest.json → book_id`.
4. `language` входит в массив `languages`.
5. Для `region_anchor`: `x1 > x0` и `y1 > y0`.
6. Для `text_anchor`: указан хотя бы один способ локализации (`block_id`, `quote_hash` или пара `char_start` + `char_end` при `char_end >= char_start`).
7. Для всех `page_index`: `0 <= page_index < total_pages_in_source_pdf` (при наличии `source.pdf`).
8. Все `asset_path` и `cover_path` существуют внутри ZIP.
9. Для `full`/`extended`: присутствует `source.pdf`, его SHA-256 совпадает с `source_pdf_sha256`, а `package-integrity.json` покрывает все файлы архива (кроме самого себя).
10. **Безопасность ZIP:** запрещены пути с `..`, начальным `/`, обратным слэшем `\`, двойными `//`, `./`, завершающим `/`, дублирующиеся записи, симлинки и завышенный коэффициент распаковки (zip-bomb).

## Уровень 3 — Семантическая проверка (гибридная)

Проверка смыслового соответствия заголовков содержимому страниц, качества вырезки таблиц/рисунков, семантической связанности (`continuity_break`) и адекватности выбранного `ui_profile` выполняется эвристиками, опциональной LLM (строго через изолированный слой предложений `AI Quarantine`) и человеком в мастерской. Автоматические проверки и LLM **никогда** не перезаписывают исходный `raw_text` и не устанавливают подтверждённый человеком статус `CHECKED` (`A2`, см. [`../01_ARCHITECTURE/PRODUCTION_QUALITY_ASSESSMENT.md`](../01_ARCHITECTURE/PRODUCTION_QUALITY_ASSESSMENT.md)).
