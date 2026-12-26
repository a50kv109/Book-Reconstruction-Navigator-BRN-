# Book Reconstruction Navigator (BRN)
# Agent REST API Specification (AIA 0.1 / AIA 0.3)

**Документ:** `docs/12_AGENT_INTEGRATION/AGENT_API_SPECIFICATION.md`  
**Версия спецификации:** AIA 0.1  
**Лицензия:** Apache License 2.0  
**Статус:** `SPECIFICATION & SCHEMA CONTRACT`

---

## 1. Архитектура и сетевая модель

Локальный REST API BRN предназначен для взаимодействия с локальными фоновыми сервисами, агентными контейнерами и скриптами анализа данных.

**Сетевые ограничения:**
- По умолчанию сервер слушает адрес `127.0.0.1` (loopback).
- Запросы требуют передачи заголовка рабочего стола `X-BRN-Session-Token` (или сессионной cookie), если включен режим desktop security.
- Все текстовые ответы отдаются в кодировке `UTF-8` с заголовком `Content-Type: application/json`.

---

## 2. Модель абсолютного происхождения (Provenance Contract)

Каждый семантический объект (абзац, заголовок, формула, таблица), возвращаемый через API, обязан содержать блок метаданных происхождения (**`provenance`**):

```json
{
  "book_id": "book_15d6c47d88431813",
  "node_id": "b_p12_3",
  "source_page": 12,
  "page_index": 11,
  "bbox": [54.0, 600.0, 538.0, 630.0],
  "verification_status": "unverified",
  "extraction_engine": "pdfjs_text_layer",
  "source_reference": {
    "pdf_sha256": "3cb49a4253380b2a7591e1d03c6218d810629b31d0411a78aa13b7aaee486d34",
    "crop_url": "/api/books/book_15d6c47d88431813/crops/b_p12_3.png"
  }
}
```

---

## 3. Спецификация эндпоинтов

### 3.1. `GET /api/books`
Возвращает список всех книг в библиотеке.

* **Response `200 OK`:**
```json
{
  "books": [
    {
      "book_id": "book_15d6c47d88431813",
      "title": "Введение в основы механики: учебное пособие",
      "page_count": 24,
      "size_bytes": 4645281,
      "sha256": "3cb49a4253380b2a7591e1d03c6218d810629b31d0411a78aa13b7aaee486d34",
      "has_bpkg": true,
      "created_at": "2026-12-26T12:00:00.000Z"
    }
  ]
}
```

---

### 3.2. `GET /api/books/:id`
Возвращает детальную сводку книги, информацию о главах и доступных ресурсах.

* **Параметры пути:** `id` — строковый идентификатор книги.
* **Response `200 OK`:**
```json
{
  "book_id": "book_15d6c47d88431813",
  "title": "Введение в основы механики: учебное пособие",
  "author": "Кафедра теоретической физики",
  "page_count": 24,
  "size_bytes": 4645281,
  "sha256": "3cb49a4253380b2a7591e1d03c6218d810629b31d0411a78aa13b7aaee486d34",
  "summary": {
    "text_block_count": 64,
    "heading_count": 16,
    "formula_count": 8,
    "table_count": 2,
    "image_count": 3
  },
  "artifacts": {
    "reader_document": "/api/reader/document/book_15d6c47d88431813",
    "source_pdf": "/api/pdf/raw/book_15d6c47d88431813",
    "bpkg_package": "/api/bpkg/download/book_15d6c47d88431813"
  }
}
```

---

### 3.3. `GET /api/books/:id/toc`
Возвращает структурированное дерево оглавления книги с привязкой к узлам и страницам.

* **Response `200 OK`:**
```json
{
  "book_id": "book_15d6c47d88431813",
  "toc_count": 10,
  "toc": [
    {
      "toc_id": "toc_1",
      "title": "1. Введение",
      "level": 1,
      "target_page": 3,
      "target_node_id": "b_p3_1",
      "bbox": [54.0, 730.0, 540.0, 750.0],
      "is_ambiguous": false,
      "children": []
    }
  ]
}
```

---

### 3.4. `GET /api/books/:id/nodes/:nodeId`
Возвращает конкретный семантический узел по его идентификатору.

* **Response `200 OK`:**
```json
{
  "node_id": "b_p12_1",
  "kind": "heading",
  "text": "6.1. Равноускоренное и криволинейное движение",
  "raw_text": "6.1. Равноускорен- ное и криволинейное движение",
  "source_page": 12,
  "page_index": 11,
  "bbox": [54.0, 715.0, 538.0, 728.0],
  "confidence": 1.0,
  "dehyphenated_words": ["Равноускоренное"],
  "provenance": {
    "book_id": "book_15d6c47d88431813",
    "extraction_engine": "hybrid_cyrillic_v1",
    "verification_status": "verified"
  }
}
```

---

### 3.5. `GET /api/books/:id/search?q=...&limit=20`
Выполняет морфологический поиск по базе SQLite FTS5 книги.

* **Query-параметры:**
  - `q` (обязательный) — поисковая фраза.
  - `limit` (опциональный, по умолчанию 20) — максимум результатов.
* **Response `200 OK`:**
```json
{
  "query": "равноускоренное",
  "hits_count": 1,
  "hits": [
    {
      "node_id": "b_p12_1",
      "source_page": 12,
      "kind": "heading",
      "snippet": "6.1. <b>Равноускоренное</b> и криволинейное движение",
      "bbox": [54.0, 715.0, 538.0, 728.0],
      "score": -5.12
    }
  ]
}
```

---

### 3.6. `GET /api/books/:id/equations`
Специализированная выборка всех математических формул книги в представлении LaTeX.

* **Response `200 OK`:**
```json
{
  "book_id": "book_15d6c47d88431813",
  "count": 8,
  "equations": [
    {
      "node_id": "eq_p12_1",
      "source_page": 12,
      "bbox": [54.0, 640.0, 538.0, 670.0],
      "latex": "v(t) = v_0 + a t",
      "display_mode": "block",
      "verification_status": "unverified"
    }
  ]
}
```

---

### 3.7. `GET /api/books/:id/tables`
Специализированная выборка таблиц с матричной структурой строк и столбцов.

* **Response `200 OK`:**
```json
{
  "book_id": "book_15d6c47d88431813",
  "count": 2,
  "tables": [
    {
      "node_id": "tbl_p24_1",
      "source_page": 24,
      "bbox": [54.0, 300.0, 540.0, 650.0],
      "headers": ["Обозначение", "Физическая величина", "Единица СИ"],
      "rows": [
        ["m", "Масса", "кг"],
        ["v", "Скорость", "м/с"],
        ["a", "Ускорение", "м/с²"]
      ]
    }
  ]
}
```

---

### 3.8. `GET /api/books/:id/crops/:nodeId.png`
Возвращает графический PNG-фрагмент оригинальной страницы книги высокого разрешения, соответствующий координатам узла `nodeId`.

* **Response `200 OK`:**
  - `Content-Type: image/png`
  - Бинарное изображение с сохранением оригинальных пропорций.

---

### 3.9. `POST /api/bpkg/validate`
Принимает бинарный поток архива `.bpkg` (multipart/form-data или application/octet-stream) и выполняет полную валидацию схем и хешей.

* **Response `200 OK`:**
```json
{
  "valid": true,
  "integrity_passed": true,
  "schemas_valid": true,
  "strict_schemas_passed": true,
  "manifest": {
    "book_id": "book_15d6c47d88431813",
    "bpkg_version": "0.2.0"
  },
  "issues": []
}
```
