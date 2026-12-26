# Технологический стек — Book Reconstruction Navigator (BRN)

**Дата актуализации:** 2026-12-26  
**Статус документа:** `VERIFIED` (синхронизирован с `package.json`, runtime контейнера и зарезервированными контурами)

## 1. Рабочий стек текущей кодовой базы (`VERIFIED`)

| Слой / назначение | Технология и версия | Статус | Где используется |
| --- | --- | --- | --- |
| Runtime и язык | Node.js `v22.24.0`, TypeScript `~5.8.2` | `VERIFIED` | `server.ts`, `src/`, модульные тесты |
| HTTP API и dev-сервер | Express `^4.21.2`, `tsx ^4.21.0`, `multer ^2.1.1` | `VERIFIED` | `server.ts` (порт `3000`) |
| Frontend UI | React `^19.0.0`, Vite `^6.2.0`, Tailwind CSS `^4.1.14`, `lucide-react ^0.546.0` | `VERIFIED` | `src/App.tsx`, `src/components/` |
| Локальная типографика | `@fontsource/literata ^5.2.7` (оффлайн шрифты WOFF2) | `VERIFIED` | `src/main.tsx`, `ReaderStylePanel.tsx` |
| PDF-инспекция и извлечение | `pdfjs-dist ^5.5.207`, Ghostscript CLI `9.55.0` | `VERIFIED` | `src/lib/extraction/`, `src/lib/pdfInspector.ts` |
| Генерация тестового PDF | `pdfkit ^0.18.0` | `VERIFIED` | `src/lib/testBookGenerator.ts` |
| Поиск и упаковка `.bpkg` | Встроенный `node:sqlite` (SQLite FTS5), `node:zlib` (ZIP + PNG-кропы) | `VERIFIED` | `src/lib/bpkg/`, `src/lib/reader/cropService.ts` |
| Тесты и проверки | `tsx --test` (`node:test` + `node:assert`), `tsc --noEmit`, `playwright-cli` | `VERIFIED` | `npm test`, `npm run lint`, `npm run build` |

## 2. Подготовленные, внешние и зарезервированные контуры

| Компонент | Целевая технология | Статус | Примечание |
| --- | --- | --- | --- |
| Python / FastAPI каркас | Python `3.11+`, FastAPI, `PyMuPDF` (`AGPL-3.0`) | `IMPLEMENTED` (каркас) | `backend/`, `docker/`; в контейнере AI Studio не запускается |
| Внешний OCR-адаптер | `OCRmyPDF + Tesseract` (`rus`/`ukr`/`eng`), опц. `Docling` | `NOT IMPLEMENTED` / `NOT VERIFIED` | Проектируется только как сменный локальный CLI-адаптер |
| AI-классификация (M2) | `@google/genai ^1.29.0` (Gemini API) | `NOT IMPLEMENTED` (`PLANNED`) | Выключено (`FACTORY_EXTERNAL_AI_ENABLED=false`) |
| Android Runtime (M3) | Kotlin + Jetpack Compose + Material 3 + Room + SQLite FTS5 | `NOT IMPLEMENTED` (`PLANNED`) | Зарезервирован каталог `android-runtime/` |
| APK Builder (M4) | Gradle + Android SDK | `NOT IMPLEMENTED` (`PLANNED`) | Зарезервирован каталог `apk-builder/` |
| Контракты данных | JSON Schema Draft 2020-12 | `IMPLEMENTED` / M0.2.1 `PLANNED` | 6 эталонных схем в `schemas/bookpackage/` |

## 3. Межъязыковая согласованность

Модели Python (Pydantic), TypeScript и будущего Kotlin-клиента не должны расходиться вручную. После закрытия этапа `M0.2.1` (`docs/02_BOOKPACKAGE/SCHEMA_ISSUES.md`) планируется генерация типов из `schemas/bookpackage/*.schema.json`.
