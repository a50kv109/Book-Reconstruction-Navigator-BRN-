# Контракт данных BookPackage (M0.2)

**Версия схемы:** `1.0.0` (Draft 2020-12)  
**Исходные файлы:** `schemas/bookpackage/*.schema.json`.

## 1. Идентификация

- `source_pdf_sha256`: 64-символьная hex-строка (SHA-256 неизменённого оригинального PDF). Обязательна во всех профилях.
- `book_id`: стабильный идентификатор формата `book_<16..64 hex>` на основе `source_pdf_sha256`.
- `node_id`: уникальный идентификатор узла внутри одной книги (`^[A-Za-z0-9._:-]{1,128}$`). Идентичность объекта задаётся только через `node_id`.

## 2. Многоязычность

- `language` (обязателен): основной язык книги по BCP-47.
- `languages` (обязателен): непустой массив уникальных кодов языков BCP-47.

## 3. Четыре типа якорей (`nodes.json → anchors[]`)

| Тип | Назначение | Обязательные поля в M0.2 |
|---|---|---|
| `page_anchor` | Физическая страница PDF (0-based) | `anchor_type`, `page_index` |
| `region_anchor` | Прямоугольная область на странице (`0.0..1.0`) | `anchor_type`, `page_index`, `bbox` |
| `text_anchor` | Позиция в извлечённом тексте / цитате | `anchor_type` (*требуется усиление в M0.2.1*) |
| `semantic_anchor` | Логическая локализация объекта (не заменяет `relations.json`) | `anchor_type`, `target_node_id` |

## 4. Статусы достоверности

В M0.2 разделены три независимых измерения:
- `verification_status`: `verified` | `unverified` | `ambiguous`.
- `anchor_check` (опц.): `passed` | `failed` | `not_checked` — техническая проверка координат/страницы.
- `semantic_review` (опц.): `human_confirmed` | `llm_proposed` | `heuristic` | `not_reviewed` — уровень подтверждения смысла.

## 5. Направленные отношения (`relations.json`)

Типы связей MVP: `references`, `defines`, `illustrates`, `contains`. Каждая связь содержит `relation_id`, `source_node_id`, `target_node_id`, `type`, `verification_status` и опциональный `label`.
