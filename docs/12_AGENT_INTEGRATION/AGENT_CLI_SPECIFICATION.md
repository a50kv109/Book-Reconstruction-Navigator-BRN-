# Book Reconstruction Navigator (BRN)
# Agent CLI Specification (AIA 0.1 / AIA 0.2)

**Документ:** `docs/12_AGENT_INTEGRATION/AGENT_CLI_SPECIFICATION.md`  
**Версия спецификации:** AIA 0.1  
**Лицензия:** Apache License 2.0  
**Статус:** `SPECIFICATION & IMPLEMENTATION TARGET`

---

## 1. Назначение и философия дизайна CLI

Консольный интерфейс `brn` предназначен для непосредственного вызова из Bash-скриптов, контейнеров Docker, пайплайнов CI/CD и автономных ИИ-агентов, работающих в среде Linux/macOS.

Ключевые принципы CLI:
1. **Строгое разделение потоков (POSIX Clean Streams):**
   - В поток **`stdout`** направляются только запрошенные структурированные данные (при флаге `--json` — строго валидный JSON без лишних префиксов, заголовков или баннеров).
   - В поток **`stderr`** направляются все информационные сообщения, прогресс-бары, предупреждения и диагностика.
2. **Детерминированные коды возврата (Exit Codes):**
   - Любая ошибка имеет предсказуемый числовой код для автоматического ветвления в логике агента.
3. **Безопасность путей:** Защита от выхода за пределы каталогов (`path traversal`).
4. **Возможность работы без X11/Wayland:** CLI функционирует автономно в headless-режиме, не требуя графического сервера.

---

## 2. Сводная таблица кодов возврата (Exit Codes)

| Код | Символическое имя | Описание ситуации |
| :---: | :--- | :--- |
| **0** | `SUCCESS` | Команда выполнена успешно, результат передан в `stdout`. |
| **1** | `GENERAL_ERROR` | Непредвиденная внутренняя ошибка выполнения. |
| **2** | `INVALID_ARGUMENTS` | Ошибка в параметрах командной строки, неизвестный флаг. |
| **3** | `FILE_NOT_FOUND` | Указанный файл или книга с заданным ID не найдены. |
| **4** | `FILE_TOO_LARGE` | Размер PDF превышает установленный лимит (50 МБ по умолчанию). |
| **5** | `CORRUPTED_FILE` | Файл PDF или архив `.bpkg` поврежден, нарушена структура. |
| **6** | `SCHEMA_VIOLATION` | Документ или пакет не прошел валидацию JSON Schema M0.2. |
| **7** | `PERMISSION_DENIED` | Ошибка прав доступа к локальной файловой системе или XDG-каталогу. |

---

## 3. Команды интерфейса

### 3.1. `brn books list`
Выводит список доступных книг в рабочей библиотеке.

**Синтаксис:**
```bash
brn books list [--json]
```

**Пример вывода `--json` (stdout):**
```json
[
  {
    "book_id": "book_15d6c47d88431813",
    "title": "Введение в основы механики",
    "pages": 24,
    "size_bytes": 4645281,
    "has_bpkg": true,
    "status": "ready"
  }
]
```

---

### 3.2. `brn book inspect`
Выполняет быструю инспекцию входного PDF-файла без полного рендеринга.

**Синтаксис:**
```bash
brn book inspect <path-to-pdf> [--json]
```

**Пример вывода `--json` (stdout):**
```json
{
  "valid": true,
  "pages": 24,
  "size_bytes": 4645281,
  "encrypted": false,
  "sha256": "3cb49a4253380b2a7591e1d03c6218d810629b31d0411a78aa13b7aaee486d34",
  "title": "Введение в основы механики: учебное пособие",
  "author": "Кафедра теоретической физики",
  "producer": "pdfjs-synthetic-test-generator",
  "scale_tier": "standard_50mb"
}
```

---

### 3.3. `brn book toc`
Экспортирует структурированное дерево оглавления книги.

**Синтаксис:**
```bash
brn book toc <book_id> [--depth <N>] [--json]
```

**Пример вывода `--json` (stdout):**
```json
[
  {
    "toc_id": "toc_1",
    "title": "1. Введение",
    "level": 1,
    "target_page": 3,
    "target_node_id": "b_p3_1",
    "bbox": [54, 730, 540, 750],
    "children": []
  },
  {
    "toc_id": "toc_2",
    "title": "2. Кинематика точки",
    "level": 1,
    "target_page": 4,
    "target_node_id": "b_p4_1",
    "bbox": [54, 730, 540, 750],
    "children": [
      {
        "toc_id": "toc_3",
        "title": "2.1. Равномерное движение",
        "level": 2,
        "target_page": 5,
        "target_node_id": "b_p5_1",
        "bbox": [54, 690, 540, 710]
      }
    ]
  }
]
```

---

### 3.4. `brn search`
Выполняет поиск по книге через SQLite FTS5 с получением точных координат вхождений.

**Синтаксис:**
```bash
brn search <book_id> "<query>" [--limit <N>] [--json]
```

**Пример вывода `--json` (stdout):**
```json
{
  "query": "равноускоренное движение",
  "total_hits": 4,
  "hits": [
    {
      "node_id": "b_p12_1",
      "source_page": 12,
      "snippet": "6.1. <b>Равноускоренное</b> и криволинейное <b>движение</b>",
      "bbox": [54.0, 715.0, 538.0, 728.0],
      "score": -4.82,
      "kind": "heading"
    }
  ]
}
```

---

### 3.5. `brn extract`
Извлекает специализированные сущности: математические формулы, таблицы или иллюстрации.

**Синтаксис:**
```bash
brn extract <book_id> --type formulas|tables|figures|nodes [--page <N>] [--json]
```

**Пример вывода для `--type formulas --json`:**
```json
[
  {
    "node_id": "eq_p12_1",
    "source_page": 12,
    "bbox": [54.0, 640.0, 538.0, 670.0],
    "latex": "v(t) = v_0 + a t",
    "confidence": 0.95,
    "extraction_engine": "pdf_text_parser"
  },
  {
    "node_id": "eq_p12_2",
    "source_page": 12,
    "bbox": [54.0, 600.0, 538.0, 630.0],
    "latex": "x(t) = x_0 + v_0 t + \\frac{a t^2}{2}",
    "confidence": 0.95,
    "extraction_engine": "pdf_text_parser"
  }
]
```

---

### 3.6. `brn export`
Экспортирует книгу в Markdown или TSV с координатной разметкой.

**Синтаксис:**
```bash
brn export <book_id> --format markdown|tsv|json [--out <dir>]
```

---

### 3.7. `brn package validate`
Проверяет целостность и соответствие схеме M0.2 для любого файла `.bpkg`.

**Синтаксис:**
```bash
brn package validate <path-to-bpkg> [--json]
```

---

## 4. Примеры использования в агентных сценариях (Bash)

### Пример: Автоматический поиск формул и передача в агентный пайплайн
```bash
#!/usr/bin/env bash
set -euo pipefail

BOOK_ID="book_15d6c47d88431813"

# 1. Извлекаем все формулы книги в формате JSON
FORMULAS_JSON=$(brn extract "${BOOK_ID}" --type formulas --json)

# 2. Фильтруем формулы, относящиеся к странице 12, с помощью jq
PAGE_12_FORMULAS=$(echo "${FORMULAS_JSON}" | jq '[.[] | select(.source_page == 12)]')

echo "Найдено формул на стр. 12: $(echo "${PAGE_12_FORMULAS}" | jq 'length')"
echo "${PAGE_12_FORMULAS}" | jq -r '.[] | "Узел: \(.node_id) | LaTeX: \(.latex) | Bbox: \(.bbox)"'
```
