# Реестр замечаний и проблем схем BookPackage M0.2

**Статус:** M0.2 **не закрыт окончательно** до утверждения решений M0.2.1.  
**Принцип:** исходные файлы в `schemas/bookpackage/` сохранены без несанкционированных правок. Ниже приведены только факты, подтверждённые непосредственной проверкой 6 переданных файлов.

## Статус `relations.schema.json`

- В предварительном аудите из текста задания указывалось, что `relations.schema.json` отсутствует.
- **Фактическое состояние:** файл **передан** (`relations_schema_json_d6867438.md`) и сохранён в `schemas/bookpackage/relations.schema.json`.
- **Новое расхождение:** в таблице спецификации M0.1 (`BOOKPACKAGE_CONTRACT_SPEC_M0.md`) указано необязательное поле `evidence_anchor`, но в `relations.schema.json` задано `additionalProperties: false` и поле отсутствует.

## Реестр открытых проблем M0.2

| ID | Схема | Критичность | Обнаруженная проблема | Предлагаемое исправление (M0.2.1) |
|---|---|---|---|---|
| ISS-01 | `nodes.schema.json` | Высокая | В `textAnchor` указан только `"required": ["anchor_type"]`. Допускается полностью пустой `text_anchor` без `page_index`, `block_id`, `char_start`/`char_end` и `quote_hash`; не проверяется парность и `char_end >= char_start` | Добавить `anyOf` (требуется `block_id`, `quote_hash` или пара `char_start` + `char_end` с `page_index`); проверку `char_end >= char_start` вынести в уровень 2 |
| ISS-02 | `nodes.schema.json` | Высокая | В `regionAnchor` геометрия `bbox` проверяет только диапазон `0.0..1.0`, но допускает вырожденный/инвертированный прямоугольник (`x1 <= x0` или `y1 <= y0`) | Зафиксировать обязательную проверку `x1 > x0` и `y1 > y0` в валидаторе уровня 2 (и в спецификации схемы) |
| ISS-03 | `manifest.schema.json` | Средняя | Нет проверки, что основной язык `language` обязательно присутствует внутри массива `languages` | Проверять `language ∈ languages` в валидаторе уровня 2 (в JSON Schema Draft 2020-12 это невыразимо без расширения) |
| ISS-04 | `classification.schema.json` | Средняя | Поле `custom_tag` не связано условным правилом с `tag === "custom"` (нет `if/then`); допускаются дубликаты одинаковых `tag` в `categories[]` | Добавить `allOf` + `if/then` (`tag: "custom"` → required `custom_tag`, иначе запретить `custom_tag`); уникальность `tag` проверять на уровне 2 |
| ISS-05 | `nodes.schema.json` | Средняя | Поле `custom_type` не связано условным правилом с `type === "custom"` | Добавить `if/then`: при `type === "custom"` поле `custom_type` обязательно, для остальных типов — запрещено |
| ISS-06 | `manifest`, `classification`, `nodes` | Средняя | На корневых объектах задано `"additionalProperties": true` (в отличие от строгих `relations.schema.json` и `toc.schema.json`) | Зафиксировать политику: либо оставить `true` ради обратной совместимости Runtime `1.x` (игнорирование неизвестных полей), либо выделить строгий режим валидации при сборке (`strict: true`) |
| ISS-07 | `manifest`, `nodes`, `package-integrity` | Средняя | Регулярное выражение путей `^(?!/)(?!.*\.\.)[A-Za-z0-9._/-]+$` допускает двойные `//`, префикс `./`, завершающий `/`, а также ложно блокирует имена с двумя точками подряд (`ch01..v2.webp`) | Заменить на строгий паттерн сегментов `^(?!package-integrity\.json$)(?!\.{1,2}(?:/|$))[A-Za-z0-9._-]+(?:/(?!\.{1,2}(?:/|$))[A-Za-z0-9._-]+)*$` (с исключением `package-integrity.json` только в `package-integrity.schema.json`) |
| ISS-08 | `manifest.schema.json` | Средняя | `created_at` использует `"format": "date-time"`, который в Draft 2020-12 по умолчанию является аннотацией и не отклоняет невалидные строки без `FormatChecker` | Включить `FormatChecker` в Python/TS/Kotlin валидаторах и добавить RFC 3339 `pattern` как страховку (или явно задокументировать Format-Assertion vocabulary) |
| ISS-09 | `relations.schema.json` | Низкая | Нет опционального `evidence_anchor` из таблицы M0.1; нет проверки отсутствия самосвязей (`source_node_id === target_node_id`) | Владельцу решить судьбу `evidence_anchor`; самосвязи и дубликаты `relation_id` проверять на уровне 2 |
| ISS-10 | `package-integrity.schema.json` | Низкая | Схема не требует обязательного присутствия ключевых файлов (`manifest.json` и др.) | Проверять полноту списка файлов относительно реального содержимого ZIP на уровне 2 |
| ISS-11 | `toc.schema.json` | Низкая | `title` допускает строку из одних пробелов (`"   "`); нет проверки уникальности `node_id` по дереву | Добавить `pattern: ".*\\S.*"` для `title` и проверку уникальности на уровне 2 |
| ISS-12 | `nodes.schema.json` | Низкая | `metadata` задан как произвольный `object` без ограничений | Зафиксировать соглашение по именованию расширенных метаданных (например, `source`, `page_hint`) в M0.2.1 или M1 |
