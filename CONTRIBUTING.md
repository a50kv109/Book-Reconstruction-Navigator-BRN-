# Contributing to Book Reconstruction Navigator (BRN)

Спасибо за интерес к развитию **Book Reconstruction Navigator (`book-reconstruction-navigator`)**.

## 1. Архитектурные границы и инварианты

Перед открытием Pull Request убедитесь, что изменения сохраняют базовые инварианты проекта:

1. **Неизменяемость оригинала (`source.pdf`):** никогда не модифицируйте и не перезаписывайте принятый PDF-файл. Каждая книга идентифицируется по `SHA-256` (`book_<16 hex>`).
2. **Связь Dual Representation с оригиналом:** восстановленные заголовки, абзацы, списки, таблицы, формулы и иллюстрации должны сохранять проверяемые якоря (`page_anchor`, `region_anchor`, `text_anchor`) на физическую страницу PDF. Запрещено выдумывать приближённые `bbox` при отсутствии координат.
3. **Стабильность контракта BookPackage M0.2:** файлы `schemas/bookpackage/*.schema.json` заморожены. Любые изменения схем допустимы только в рамках отдельной согласованной вехи (`M0.2.1` / `M2`) с обновлением валидатора, документации и миграционного описания.
4. **Трёхслойное разделение хранения:** неизменяемые пакеты `BookPackage (.bpkg)` не должны содержать пользовательских данных; закладки, заметки, позиция чтения, `toc_overrides` и настройки оформления хранятся отдельно в `Book Project` (`storage/projects/<book_id>/project.json`).
5. **Оффлайн-детерминированность ядра:** базовая обработка и чтение должны работать локально на CPU без обязательных облачных LLM-вызовов и без встраивания ML-весов внутрь `.bpkg`.
6. **Неприкосновенность тестового эталона:** `examples/fixtures/intro_mechanics_test_book.pdf` должен сохранять неизменный `SHA-256: 15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6`.

## 2. Среда разработки и проверка изменений

Реальные команды из `package.json`:

```bash
npm install          # Установка зависимостей (в репозитории используется bun.lock)
npm run dev          # Запуск Express + Vite сервера на http://localhost:3000
npm run lint         # Проверка типов TypeScript (tsc --noEmit)
npm test             # Запуск всех модульных тестов (50/50 тестов, node:test)
npm run bench:scale  # Бенчмарк масштабирования PDF до 50 МБ (10, 25, 40, 50 МБ)
npm run pack:linux   # Сборка пакетов дистрибуции для Linux (.deb и AppDir)
npm run desktop:smoke# Smoke-тест настольного пакета и лаунчера
npm run build        # Production-сборка Vite
```

Минимальные системные зависимости на Linux:
- **Node.js 22.14+** (со встроенным `node:sqlite`).
- **Ghostscript (`gs`)** в `PATH` для рендеринга страниц PDF.
- **DPKG / fakeroot** для сборки `.deb` пакетов под Debian/Ubuntu/Mint.

## 3. Правила изменения BookPackage Schema и фиксации ADR

- **Изменение `schemas/bookpackage/*.schema.json`:**
  1. Заведите предложение с указанием номера замечания из `docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md` (`ISS-01`..`ISS-12`) или нового RFC.
  2. Обновите `src/lib/bookPackageValidator.ts`, тесты `src/lib/bookPackageValidator.test.ts` и `src/lib/bpkg/m1_2.test.ts`.
  3. Проверьте обратную совместимость чтения ранее собранных `.bpkg` и зафиксируйте обновление версии схемы (`SemVer`).
- **Документирование архитектурных решений:**
  - Значимые решения фиксируются новой записью в [`docs/00_PROJECT/DECISIONS_LOG.md`](docs/00_PROJECT/DECISIONS_LOG.md).
  - Отчёты о проверках размещаются в `docs/05_VERIFICATION/` или `docs/06_VERIFICATION/`, архитектурные изменения — в `docs/01_ARCHITECTURE/` или `docs/08_ARCHITECTURE/`, UI-реализации — в `docs/08_UI_UX/`.

## 4. Дисциплина статусов и честность верификации

- В документации и PR строго разделяйте статусы `VERIFIED`, `IMPLEMENTED`, `PARTIAL`, `PROPOSED`, `PLANNED`, `NOT IMPLEMENTED` и `NOT VERIFIED`.
- Запрещено помечать как пройденные тесты, OCR-бенчмарки или сборки, которые не запускались в текущей среде.

## 5. Безопасность и гигиена репозитория

- Никогда не коммитьте `.env`, API-ключи, токены, пользовательские PDF, локальные БД `search.db`, `.bpkg` или содержимое `storage/` / `data/`.
- Все файловые операции с путями пользователя обязаны проходить проверку принадлежности целевой директории (`isInsideDir`).
- Все запросы к SQLite должны быть параметризованными; в UI запрещена сырая HTML-инъекция (`dangerouslySetInnerHTML`).

## 6. Управление, безопасность и этика участия

- Правила поведения и нормы сообщества описаны в [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
- Политика безопасности и порядок сообщения об уязвимостях зафиксированы в [`SECURITY.md`](SECURITY.md).
- Модель открытого развития, схема меток (labels) и процесс RFC изложены в [`docs/00_PROJECT/OPEN_DEVELOPMENT_MODEL.md`](docs/00_PROJECT/OPEN_DEVELOPMENT_MODEL.md).
