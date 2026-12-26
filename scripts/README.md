# Scripts

Каталог для утилит проекта:
- генерация типов Python / TypeScript / Kotlin из `schemas/bookpackage/*.schema.json` (запланировано на M0.2.1+);
- автономный CLI-валидатор `.bpkg` (запланировано на M0.3);
- проверка межфайловой ссылочной целостности.

На текущем этапе базовая валидация M0.2 реализована в `src/lib/bookPackageValidator.ts` и доступна через `POST /api/validate-bookpackage`.
