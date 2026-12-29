# Журнал изменений — BRN Stage 3

## Добавлено
- **`src/lib/bpkg/schemaAjvValidator.ts`** — независимый валидатор 6 замороженных схем M0.2 (`schemas/bookpackage/*.schema.json`, JSON Schema Draft 2020-12) на базе `Ajv2020` (`ajv`) + `ajv-formats`. Совместим с Node.js 22 strip-only ESM, `tsx` и `esbuild` bundle (`dist-server/server.mjs`). Работает **дополнительно**, не заменяя `src/lib/bookPackageValidator.ts`.
- **`src/lib/bpkg/stage3.test.ts`** — тесты Этапа 3:
  - валидация реального `.bpkg` (`intro_mechanics_test_book.pdf`) всеми 6 схемами через `Ajv2020`;
  - проверка `source.pdf` (`STORE`, `method=0`, побайтовое совпадение);
  - проверка PNG-магии для всех ссылок `assets/*.png` и `caption_node_id`;
  - проверка `null`/`[]` (`media_box: null`, `publication_types: []`, `relations: []`);
  - проверка `search.db` (`PRAGMA quick_check`, `metadata`, кириллический FTS5-запрос `"сила"*`);
  - негативные тесты `Ajv2020` (неверный `date-time`, неверный SHA-256, лишнее свойство в `package-integrity.json`, не-массив `relations.json`, невалидный `toc.json`);
  - проверка новых ошибок `PROD_DANGLING_CAPTION_NODE_ID` и `PROD_NODE_ASSET_MISSING`;
  - проверка честного `OcrFallbackProvider.isAvailable() === false`.
- **`docs/13_STAGE3/`** — комплект фактической документации Этапа 3 (`README.md`, `ARCHITECTURE_AND_USAGE.md`, `BPKG_V1_CONTRACT.md`, `VERIFICATION_OCR_AND_LIMITATIONS.md`, `STAGE3_CHANGELOG.md`).

## Изменено
- **`package.json`** — установлены `ajv` и `ajv-formats`; в скрипт `"test"` добавлен `src/lib/bpkg/stage3.test.ts`.
- **`src/types/dualRepresentation.ts`** — в `BpkgVerifyResult` добавлено опциональное поле `ajv_schemas_valid?: boolean`.
- **`src/lib/bpkg/bpkgReader.ts`** — подключён аддитивный вызов `validateM02BundleWithAjv2020(bundle)`, ошибки добавляются с кодом `AJV_SCHEMA_INVALID`, результат выставляется в `verification.ajv_schemas_valid`.
- **`src/lib/bpkg/productionValidator.ts`** — добавлены проверки кросс-ссылок `PROD_DANGLING_CAPTION_NODE_ID` (для `figure_summary.caption_node_id`) и `PROD_NODE_ASSET_MISSING` (для `nodes.json[].asset_path`).
- **`README.md`** — актуализирован бейдж тестов (`53/53` → `66/66`), добавлено упоминание `Ajv2020` и ссылка на `docs/13_STAGE3/README.md`.

## Не изменялось (осознанные ограничения)
- `schemas/bookpackage/*.schema.json` (замороженные схемы M0.2).
- `src/lib/bookPackageValidator.ts` (оставлен как основной существующий валидатор).
- `src/lib/extraction/pageTextProvider.ts` (заглушка `OcrFallbackProvider` сохранена без установки тяжёлых OCR-бинарников).
- Сторонний репозиторий ABB (изменения предложены документально, не вносились).
