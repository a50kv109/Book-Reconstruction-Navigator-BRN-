# Book Reconstruction Navigator (BRN)
# MCP Server Specification (AIA 0.1 / AIA 0.4)

**Документ:** `docs/12_AGENT_INTEGRATION/BRN_MCP_SERVER_SPECIFICATION.md`  
**Версия спецификации:** AIA 0.1  
**Протокол:** Model Context Protocol (MCP) 2024-11-05  
**Лицензия:** Apache License 2.0  
**Статус:** `SPECIFICATION & PROTOCOL BLUEPRINT`

---

## 1. Назначение и контекст MCP в BRN

Model Context Protocol (MCP) — открытый стандарт межпрограммного взаимодействия, позволяющий LLM-агентам безопасно исследовать локальные хранилища, базы данных и программные поверхности инструментов.

Реализация **BRN MCP Server** превращает библиотеку реконструированных книг в прямого консультанта для агента: агент может читать оглавление, искать параграфы, запрашивать точные формулы в LaTeX и получать фрагменты страниц без галлюцинаций.

---

## 2. Поддерживаемые транспорты (Transports)

1. **`stdio` Transport (Рекомендуемый для локальных агентов):**
   - Запуск через команду: `node bin/brn-mcp-server.mjs`.
   - Взаимодействие через стандартные потоки ввода/вывода (stdin / stdout).
   - Идеально для Claude Desktop, Cursor, local Python/Node agent harnesses.
2. **`SSE` Transport (Server-Sent Events over HTTP):**
   - Слушает `http://127.0.0.1:<port>/mcp/sse`.
   - Подходит для сетевых локальных сервисов и агентов в Docker-контейнерах.

---

## 3. Объявление инструментов (Tools Declaration & JSON Schemas)

В фазе AIA-0.4 сервер MCP функционирует в режиме **Read-Only First**. Все инструменты строго валидируют входные параметры через JSON Schema.

### 3.1. `brn_list_books`
Возвращает список всех книг, доступных в библиотеке пользователя.

```json
{
  "name": "brn_list_books",
  "description": "Получить список всех книг в библиотеке BRN с метаданными, количеством страниц и наличием BookPackage.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "limit": {
        "type": "integer",
        "description": "Максимальное количество возвращаемых книг",
        "default": 50
      }
    }
  }
}
```

---

### 3.2. `brn_inspect_book`
Получает подробные метаданные и статистику структуры конкретной книги.

```json
{
  "name": "brn_inspect_book",
  "description": "Получить метаданные книги по ее ID: автор, название, хеш sha256, количество формул, таблиц и глав.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": {
        "type": "string",
        "description": "Уникальный идентификатор книги (например, book_15d6c47d88431813)"
      }
    },
    "required": ["book_id"]
  }
}
```

---

### 3.3. `brn_get_toc`
Возвращает иерархическое оглавление книги с номерами страниц и идентификаторами узлов.

```json
{
  "name": "brn_get_toc",
  "description": "Получить иерархическое дерево оглавления книги (TOC) для навигации по главам и разделам.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": {
        "type": "string",
        "description": "Идентификатор книги"
      },
      "max_depth": {
        "type": "integer",
        "description": "Максимальный уровень вложенности (по умолчанию 3)",
        "default": 3
      }
    },
    "required": ["book_id"]
  }
}
```

---

### 3.4. `brn_search_book`
Полнотекстовый поиск по книге через SQLite FTS5 с морфологической нормализацией русского языка.

```json
{
  "name": "brn_search_book",
  "description": "Выполнить полнотекстовый поиск по содержимому книги через SQLite FTS5. Возвращает сниппеты, номера страниц и координаты bbox.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": {
        "type": "string",
        "description": "Идентификатор книги"
      },
      "query": {
        "type": "string",
        "description": "Поисковая фраза или ключевые слова"
      },
      "limit": {
        "type": "integer",
        "description": "Максимум результатов (по умолчанию 10)",
        "default": 10
      }
    },
    "required": ["book_id", "query"]
  }
}
```

---

### 3.5. `brn_get_node`
Получить точный текст и координаты конкретного семантического узла.

```json
{
  "name": "brn_get_node",
  "description": "Получить полный текст и паспорт координат конкретного узла книги по его nodeId.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": {
        "type": "string",
        "description": "Идентификатор книги"
      },
      "node_id": {
        "type": "string",
        "description": "Идентификатор семантического блока (например, b_p12_1)"
      }
    },
    "required": ["book_id", "node_id"]
  }
}
```

---

### 3.6. `brn_extract_equations`
Выгрузить все формулы из главы или диапазона страниц в формате LaTeX.

```json
{
  "name": "brn_extract_equations",
  "description": "Извлечь математические формулы книги в формате LaTeX с привязкой к номерам страниц и bbox.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": {
        "type": "string",
        "description": "Идентификатор книги"
      },
      "page_start": {
        "type": "integer",
        "description": "Начальная страница (опционально)"
      },
      "page_end": {
        "type": "integer",
        "description": "Конечная страница (опционально)"
      }
    },
    "required": ["book_id"]
  }
}
```

---

### 3.7. `brn_extract_tables`
Извлечь структурированные таблицы со строками и заголовками.

```json
{
  "name": "brn_extract_tables",
  "description": "Извлечь структурированные таблицы из книги в формате JSON/TSV.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": {
        "type": "string",
        "description": "Идентификатор книги"
      },
      "page": {
        "type": "integer",
        "description": "Физическая страница книги (опционально)"
      }
    },
    "required": ["book_id"]
  }
}
```

---

## 4. Инструменты модификации (AIA-0.5 Planned: Human-in-the-Loop Gates)

Операции изменения данных объявляются со специальным флагом подтверждения:

```json
{
  "name": "brn_propose_toc_correction",
  "description": "[WRITE OPERATION] Предложить исправление названия или уровня заголовка в оглавлении книги. Требует подтверждения человеком в UI.",
  "inputSchema": {
    "type": "object",
    "properties": {
      "book_id": { "type": "string" },
      "toc_id": { "type": "string" },
      "proposed_title": { "type": "string" },
      "rationale": { "type": "string", "description": "Обоснование изменения для пользователя" }
    },
    "required": ["book_id", "toc_id", "proposed_title"]
  }
}
```

---

## 5. Обработка длительных задач (Long-Running Job Protocol)

Для тяжелых операций (например, распознавание 50 МБ сканированной книги):
1. Вызов инструмента `brn_start_extraction` возвращает немедленный дескриптор `{ "job_id": "job_98fa2", "status": "running" }`.
2. Сервер отправляет уведомления прогресса через стандартные механизмы MCP:
   - `notifications/progress` с полями `progress`, `total`, `message`.
3. Агент опрашивает статус через `brn_get_job_status` до перехода в состояние `completed`.
