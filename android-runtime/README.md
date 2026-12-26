# Universal Android Runtime (Зарезервировано для этапа M3)

Единая программная основа для всех генерируемых книжных приложений.

## Запланированный стек
- **Kotlin**
- **Jetpack Compose + Material 3**
- **Room** (локальные пользовательские данные: закладки, заметки, прогресс чтения — строго отдельно от `.bpkg`)
- **SQLite FTS5** (чтение предсобранного `search.db` внутри `.bpkg`)

## Статус
Не реализован на этапе Project Bootstrap. Подробные требования находятся в:
- `docs/04_ANDROID_RUNTIME/RUNTIME_ARCHITECTURE.md`
- `docs/04_ANDROID_RUNTIME/READING_MODES.md`
- `docs/04_ANDROID_RUNTIME/USER_DATA.md`
