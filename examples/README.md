# Examples (Зарезервировано для этапа M0.3)

Каталог для эталонного тестового пакета `BookPackage (.bpkg)`, собираемого на небольшой цифровой PDF-книге (15–30 страниц) после закрытия замечаний M0.2.1.

## Целевой сценарий M0.3
- Минимум 2 главы в `toc.json`
- Узлы `chapter`, `figure`, `table`, `term` с четырьмя типами якорей (`page_anchor`, `region_anchor`, `text_anchor`, `semantic_anchor`)
- Направленные связи в `relations.json`
- `package-integrity.json` без самохэширования
- Проверка автономным скриптом без Gemini, Factory UI и Android SDK
