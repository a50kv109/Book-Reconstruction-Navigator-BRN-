# Системная архитектура

**Происхождение:** принято ранее (задание и M0.1/M0.2), уточнено для среды Google AI Studio.

Система состоит из четырёх независимых контуров, связанных переносимым контрактом `BookPackage (.bpkg)`.

## 1. Четыре основные части

1. **BOOK-TO-APP Factory (Мастерская)** — принимает оригинальный PDF, выполняет проверку безопасности, извлекает структуру и текст, классифицирует книгу, строит навигационную модель, позволяет человеку исправить ошибки и собирает `BookPackage`.
2. **BookPackage (`.bpkg`)** — платформонезависимый неизменяемый ZIP-контейнер с JSON-описанием книги, индексом `search.db`, ресурсами `assets/` и (в `full`/`extended`) исходным `source.pdf`.
3. **Universal Android Runtime** — единая Android-основа (Kotlin, Jetpack Compose, Material 3, Room), открывающая любой `.bpkg` и адаптирующая интерфейс под `ui_profile`.
4. **APK Builder** — сборочный контур (Gradle + Android SDK), упаковывающий Runtime и конкретный `.bpkg` в самостоятельный APK.

## 2. Независимость версий

| Контур | Версия | Правило совместимости |
|---|---|---|
| Формат `.bpkg` | `manifest.json → schema_version` (SemVer) | `1.x` допускает только обратно совместимые расширения; ломающие изменения — `2.0.0` |
| Universal Android Runtime | `runtime_version`; порог в `min_runtime_version` | Runtime `1.x` открывает пакеты `1.0.x` и игнорирует неизвестные поля |
| Пользовательская БД | `user_db_version` в `Room` | Независимые миграции; привязка по `(book_id, node_id)` переживает обновление Runtime |

## 3. Разделение контуров в текущем окружении

- В среде Google AI Studio на порту 3000 работает веб-каркас **Express + React/TypeScript/Vite** для интерактивного контроля проекта, приёма PDF и структурного извлечения M1.1 (**`pdfjs-dist` + `Ghostscript`**).
- В контейнере отсутствуют `pip` и пакет `PyMuPDF` (`fitz`). Реальная реализация на **Python + PyMuPDF** (та же семикомпонентная архитектура) подготовлена в `backend/app/pdf_extraction/` и готова к локальному запуску.
- Контракт **AAM Language Kernels** зарезервирован на уровне неинвазивной языковой метки (`languageDetector.ts`) без изменения исходного текста.


---

## Обновление M1.2 — Dual Representation Architecture

- Добавлена архитектура двойного представления книги (`Original Representation` + `Reader Representation`) с двусторонней синхронизацией по якорям (`docs/08_ARCHITECTURE/DUAL_REPRESENTATION_ARCHITECTURE.md`).
- Реализовано строгое разделение трёх слоёв: неизменяемый `BookPackage (.bpkg)`, рабочий `Book Project` (`storage/projects/<book_id>/project.json`) и `User Data` (закладки, заметки, прогресс чтения).
- Локальный полнотекстовый поиск реализован через портативный SQLite FTS5 (`search.db`, `node:sqlite`, совместим с Python `sqlite3` и будущим Android SQLite).
- Приоритет разработки: **Linux Desktop First** на текущем стеке React + TypeScript + Vite + Express (без преждевременного переписывания на Electron/Tauri).
