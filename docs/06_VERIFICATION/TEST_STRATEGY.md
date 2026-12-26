# Стратегия тестирования

## Текущий этап (Project Bootstrap)

1. **Модульные тесты Node.js (`node:test` через `npx --yes tsx --test`):**
   - `src/lib/pdfInspector.test.ts` — проверка сигнатуры `%PDF-`, отклонение пустых/не-PDF/слишком больших файлов, стабильность SHA-256 и `book_id`, версия PDF, оценочный подсчёт страниц, флаг шифрования, очистка имени файла.
   - `src/lib/bookPackageValidator.test.ts` — проверка валидных/невалидных payload для всех 6 схем M0.2, правила `language ∈ languages`, пустого `text_anchor`, геометрии `bbox`, `custom_tag`/`custom_type`, безопасных путей и исключения самохэширования `package-integrity.json`, межфайловых ссылок `toc → nodes` и `relations → nodes`.
2. **Тесты каркаса FastAPI (`pytest` в `backend/tests/`):** проверка `/api/health`, отклонение не-PDF и приём минимального PDF. (Выполняются локально или в Docker при наличии Python.)
3. **Проверка сборки и типов:** `npm run lint` (`tsc --noEmit`) и `npm run build` (`vite build`).
4. **Проверка запущенного веб-интерфейса:** открытие в headless Chromium, проверка загрузки, приёма/отклонения/удаления PDF, валидатора схем, чтения документации и фильтрации бэклога.

## Целевые тесты этапов M1–M4

- Автономная валидация эталонного `.bpkg` на M0.3.
- Тесты защиты ZIP от path traversal и zip-bomb.
- Проверка `anchor_check` на реальных PDF со сжатыми объектными потоками и сканах.
- Инструментальные тесты `Universal Android Runtime` и проверка установки APK на устройстве/эмуляторе.
