# Поток данных (Data Flow) — BRN

**Дата актуализации:** 2026-12-26  
**Статус документа:** `VERIFIED` (для реализованного конвейера M1.1–M1.4 и UI Phase 1–2; будущие этапы отмечены явно)

```text
Исходный PDF (Read-Only, не изменяется)
   │
   ▼  [VERIFIED — M0/M1]
[1. PDF Intake]
   ├── проверка расширения, размера, заголовка %PDF-, xref / %%EOF
   ├── расчёт SHA-256 (source_pdf_sha256)
   └── формирование детерминированного book_id = book_<sha256[0..16]>
   │
   ▼  [VERIFIED — M1.1 / M1.4-A: pdfjs-dist + Ghostscript + textCoverageRouter + chunked jobs]
[2. Постраничная диагностика, чанки и структурное извлечение]
   ├── textCoverageRouter: digital_text / scanned_page / corrupted_text_layer (\u0000) / mixed_page
   ├── checkpoint/resume в storage/jobs/<book_id>/progress.json
   ├── извлечение метаданных, размеров/поворота страниц, outline, блоков, шрифтов и bbox / normalized_bbox
   ├── извлечение встроенных изображений и рендер страниц (pages/*.png, assets/*.png + SHA-256)
   └── сохранение extraction.json (storage/extractions/<book_id>/)
   │
   ▼  [VERIFIED — M1.2 / M1.4-A | Внешний OCR / AI M2 — NOT VERIFIED / NOT IMPLEMENTED]
[3. Reader Representation, TOC и индекс FTS5]
   ├── консервативная дегифенация (textNormalizer) и разметка колонтитулов (runningHeaderDetector)
   ├── многоисточниковое TOC (pdf_bookmark + printed_toc + heading) с честным статусом ambiguous
   ├── построение search.db (SQLite FTS5, unicode61, нормализация ё → е, веса bm25)
   └── [PLANNED M2] AI-уточнение классификации и relations (при FACTORY_EXTERNAL_AI_ENABLED=true + anchor_check)
   │
   ▼  [VERIFIED — M1.2 / M1.4-A]
[4. Упаковка и валидация BookPackage (.bpkg)]
   ├── сборка ZIP-контейнера (манифесты M0.2, search.db, assets/, source.pdf для профиля full)
   ├── расчёт package-integrity.json (SHA-256 без самохэширования)
   └── проверка: ZIP-bomb/ZIP-slip (safeZip), JSON Schema M0.2, межфайловые ссылки и search.db
   │
   ▼  [VERIFIED — UI Phase 1–2]
[5. Настольная среда чтения и редактирования (Book Workspace + User Data)]
   ├── потоковая выдача source.pdf с HTTP Range (206 Partial Content)
   ├── двусторонняя синхронизация Original PDF ↔ Reader + живые PNG-кропы формул/таблиц
   ├── боковое дерево TOC с переключением/сдвигом и отслеживанием видимого раздела
   └── изолированное сохранение позиции, стиля, закладок, заметок и правок TOC в storage/projects/<book_id>/project.json
   │
   ▼  [NOT IMPLEMENTED — PLANNED M3–M4]
[6. APK Builder + Universal Android Runtime]
   └── сборка автономного Android-приложения поверх Read-Only .bpkg и Read-Write Room DB
```

## Инварианты потока

1. **Неизменяемость первоисточника:** исходный PDF (`source.pdf`) никогда не перезаписывается.
2. **Контролируемый доступ к AI:** внешние AI-сервисы не получают PDF без явного согласия пользователя (`FACTORY_EXTERNAL_AI_ENABLED=false` по умолчанию).
3. **Привязка к физическому PDF:** любые будущие автоматические или AI-узлы не имеют права выдумывать `page_index` и `bbox` — каждый якорь проверяется детерминированно.
4. **Изоляция данных пользователя:** настройки вида, позиция чтения, закладки, заметки и ручные правки TOC хранятся отдельно от `.bpkg` в `storage/projects/<book_id>/project.json`.
