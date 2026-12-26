# Book Reconstruction Navigator (BRN)

**Open-source platform for local-first book reconstruction, structured reading, FTS5 search, and AI-agent interoperability.**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Status: Public Preview / Early Development](https://img.shields.io/badge/Status-Public%20Preview%20%2F%20Early%20Development-orange.svg)]()
[![Tests: 50/50 Passing](https://img.shields.io/badge/Tests-50%2F50%20Passing-success.svg)]()

> **🚀 Download BRN:** Зайдите в раздел [GitHub Releases](../../releases), чтобы скачать готовые пакеты приложения (версия **0.1.0-m1.4**).  
> *⚠️ Внимание: физическая установка `.deb` на Linux Mint 22.3 Cinnamon пока ожидает проверки владельцем (статус: `NOT VERIFIED`). Вы можете скачать исходный код и запустить проект локально через `npm run dev`.*

---

## 📚 Что такое BRN?

**Book Reconstruction Navigator (BRN)** — это настольная система нового поколения для чтения, восстановления структуры и навигации по научным, техническим и учебным книгам в формате PDF.

BRN не заменяет исходный документ безликим текстом и не уничтожает вёрстку. Платформа построена на концепции **Dual Representation + BookPackage**:

```text
Original Representation (source.pdf, SHA-256, Read-Only)
        ▲
        │  Двусторонняя синхронизация по page_index + normalized_bbox + PNG-кропы
        ▼
Reader Representation (адаптивный текст, оглавление, FTS5-поиск, темы/шрифты)
        │
        ├──▶ BookPackage (.bpkg): переносимый неизменяемый архив (M0.2 + search.db)
        └──▶ Book Project / User Data: изолированное состояние пользователя (Read-Write)
```

1. **Original Representation:** Точный оригинальный PDF (потоковая отдача с поддержкой HTTP Range `206`), динамические предпросмотры и высококачественные PNG-кропы формул и таблиц.
2. **Reader Representation:** Чистое адаптивное представление (заголовки, абзацы, списки, формулы LaTeX, таблицы), очищенное от шума колонтитулов, с оффлайн-типографикой (**Literata / Georgia / Arial**) и светлой/тёмной/сепиевой темами.
3. **Двусторонний переход:** Клик по пункту оглавления или результату поиска мгновенно открывает точную страницу оригинала с подсветкой `bbox`; клик по странице PDF позиционирует читательскую колонку к нужному фрагменту.
4. **BookPackage (`.bpkg`):** Переносимый автономный архив (M0.2), объединяющий структурированный текст, базу SQLite FTS5 и исходный PDF с защитой SHA-256.

---

## 🛠️ Категории статусов текущей версии

В соответствии со стандартами честной инженерии BRN, состояние компонентов разделено строго:

| Компонент / Модуль | Статус | Подтверждение / Описание |
| :--- | :---: | :--- |
| **PDF Intake & 50 MB Scale** | `VERIFIED` | Приём файлов до 50 МБ (настраивается до 200 МБ), дедупликация SHA-256, шкала 10..50 МБ проверена тестами. |
| **Dual Representation & FTS5** | `VERIFIED` | Синхронизированный ридер, многоисточниковое TOC, SQLite FTS5 с морфологией (`ё→е`, `bm25`). |
| **BookPackage Schema M0.2** | `IMPLEMENTED` | Замороженные JSON Schema, сборка и проверка `.bpkg` архивов (12 открытых замечаний в `SCHEMA_ISSUES.md`). |
| **BRN UI Phase 1 & 2** | `VERIFIED` | Библиотека (`Library`), рабочая область (`Book Workspace`), боковое TOC, темы, сохранение позиции. |
| **Linux Desktop Packaging** | `BUILT` / `TESTED` | Собраны `.deb` (15.4 МБ) и `AppDir`, лаунчер с loopback-токеном и XDG-изоляцией проверен smoke-тестом. |
| **Linux Mint Physical Install** | `NOT VERIFIED` | Физическая установка пакета на реальной Mint 22.3 ожидает проверки владельцем. |
| **Agent Integration (AIA 0.1)** | `IMPLEMENTED` (Specs) | Комплект из 8 документов агентной архитектуры (CLI, REST API, MCP Server, паспорт поверхностей, APAE). |
| **OCR Benchmark (M1.4-B)** | `PARTIAL` | Замерен baseline; внешние OCR-адаптеры (`OCRmyPDF`, `Docling`) в контейнере не тестировались (`NOT TESTED`). |

---

## 🚀 Быстрый старт для разработчиков

### Системные требования:
- **Node.js** `v22.14.0+` (со встроенным `node:sqlite`).
- **Ghostscript** (`gs`) в системном `PATH`.

### Установка и запуск:
```bash
# 1. Клонирование репозитория
git clone https://github.com/book-reconstruction-navigator/book-reconstruction-navigator.git
cd book-reconstruction-navigator

# 2. Установка зависимостей (используется bun.lock / npm)
npm install

# 3. Запуск сервера разработки (Express + Vite на http://localhost:3000)
npm run dev
```

### Команды проверки:
```bash
npm test             # Запуск всех 50 модульных тестов (tsx --test)
npm run bench:scale  # Бенчмарк масштабирования PDF до 50 МБ
npm run lint         # Проверка типов TypeScript (tsc --noEmit)
npm run pack:linux   # Сборка дистрибутивных пакетов (.deb и AppDir)
npm run build        # Production-сборка Vite
```

---

## 📦 Установка готового приложения (Linux Releases)

1. Перейдите на страницу [GitHub Releases](../../releases).
2. Скачайте свежий пакет `brn_0.1.0-m1.4_amd64.deb`.
3. Установите через терминал или GDebi:
   ```bash
   sudo apt install ./brn_0.1.0-m1.4_amd64.deb
   ```
4. Запустите приложение из главного меню Cinnamon (**Офис → Book Reconstruction Navigator**).  
   *Все пользовательские книги и настройки изолированы в `~/.local/share/brn/` и `~/.config/brn/`.*

---

## 🗺️ Дорожная карта (Roadmap)

- [x] **Bootstrap + M0.2:** Контракт BookPackage и замороженные схемы.
- [x] **M1.1–M1.2:** Извлечение структуры, Dual Representation и FTS5.
- [x] **M1.4-A:** Укрепление ядра, HTTP Range, Coverage Router, checkpoint/resume.
- [x] **BRN UI Phase 1 & 2:** Настольная оболочка и навигация по оглавлению.
- [x] **Linux Desktop Packaging & AIA 0.1:** Сборка `.deb` и спецификации архитектуры агентов.
- [ ] **Physical Owner Validation:** Проверка установки на реальном Linux Mint 22.3.
- [ ] **AIA 0.2:** Реализация консольного интерфейса `brn-cli.mjs` для агентов и скриптов.
- [ ] **M1.5 + UI Phase 3:** Внешний OCR и углубленная очередь заданий `Processing`.
- [ ] **M2 – M4:** AI-классификация, Universal Android Runtime и APK Builder.

---

## 🤝 Как принять участие?

Мы приветствуем вклад разработчиков, исследователей и читателей! Перед началом работы ознакомьтесь с:
- [CONTRIBUTING.md](CONTRIBUTING.md) — правила внесения изменений и инварианты кодовой базы.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — кодекс поведения сообщества.
- [SECURITY.md](SECURITY.md) — политика безопасности и отчёт об уязвимостях.
- [docs/README.md](docs/README.md) — полный каталог проектной документации.

---

## 📄 Лицензия

Код проекта распространяется под **Apache License 2.0** — см. файл [LICENSE](LICENSE).  
Сводка лицензий сторонних библиотек, шрифтов и утилит приведена в [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
