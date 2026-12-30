# BRN — STAGE 4: Аудит сохранности данных (до / после)
## BRN Stage 4 Data Preservation Audit

> **Объект проверки:** Сохранность полей паспорта и экспортного пакета `production_lite + minimal` для `examples/fixtures/intro_mechanics_test_book.pdf` (`book_15d6c47d88431813`) и локального ZIP/JSON-слоя BRN.

---

## 1. Сравнение `passport/metadata.json` ДО и ПОСЛЕ (дефолтный экспорт без `passportOverrides`)

| Показатель | До Stage 4 (Baseline) | После Stage 4 | Изменение |
| :--- | :--- | :--- | :---: |
| `book_id` | `book_15d6c47d88431813` | `book_15d6c47d88431813` | Нет |
| `source_pdf_sha256` | `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6` | `15d6c47d88431813b568e2c05af3230c6e6a0b23ae2058041157082e514102b6` | Нет |
| Ключи `bibliography` | `["title","authors","publisher","year","edition","isbn","language","languages"]` | `["title","authors","publisher","year","edition","isbn","language","languages"]` | **Идентично** |
| Ключи `classification` | `["publication_types","subject_domains","topics","bibliographic_classifications"]` | `["publication_types","subject_domains","topics","bibliographic_classifications"]` | **Идентично** |
| `production_valid` / `errors` | `true` / `0` | `true` / `0` | Нет |

---

## 2. Проверка передачи данных по каждому из 3 дефектов Stage 4

### 2.1. `passport.classification.topics`
- **Было:** `productionExporter.ts` записывал `topics`, но `productionValidator.ts:465` не проверял ни наличие массива, ни тип его элементов. Повреждённый пакет с отсутствующим `topics` или нестроковым элементом проходил валидацию без ошибок.
- **Стало:** Валидатор отклоняет отсутствие/не-массив `topics` (`PROD_PASSPORT_CLASS_LEVEL`) и нестроковые элементы (`PROD_PASSPORT_CLASS_ITEM_INVALID`). Валидные `topics: ["Механика"]` и `["Кинематика", "Динамика"]` сохраняются полностью.

### 2.2. `passport.bibliography.subtitle`
- **Было:** Поле отсутствовало в типе `PassportMetadataDocument` и в `ProductionPassportOverrides` — при передаче подзаголовка в экспортёр он **терялся**.
- **Стало:**
  - `subtitle: undefined` → ключ не добавляется (100% обратная совместимость снимка).
  - `subtitle: "Учебное издание (тест)"` → сохраняется в `passport.bibliography.subtitle`.
  - `subtitle: null` → сохраняется явно (`"subtitle" in bibliography === true`, значение `null`).
  - `subtitle: 42` → отклоняется валидатором (`PROD_PASSPORT_SUBTITLE_INVALID`).

### 2.3. Путь `DualReaderView.tsx → POST /api/bpkg/build/:bookId → server.ts`
- **Факт (честная фиксация оставшегося разрыва!):**
  - Флаги сборки (`includeSearchDb`, `allowWorking`) теперь передаются явно как типизированный JSON и строго проверяются на сервере через `parseBpkgBuildRequestOptions`.
  - Попытка пробросить `passportOverrides`, `human_review`, `reviewer`, `confirmed`, `reviewed_at` из браузера **намеренно отклоняется с `400 UNTRUSTED_PASSPORT_OVERRIDE`**.
  - **Пользовательские правки метаданных паспорта (`subtitle`, `publisher`, `year`, `edition`, `isbn`, `classification.*`) пока НЕ проходят через живой HTTP API до `.bpkg`**, потому что в BRN ещё не утверждено и не создано серверное хранилище `research.json` (категория **D** — см. `BRN_STAGE4_REMAINING_BLOCKERS.md`).

---

## 3. Проверка неизвестных расширений `x_*` (BRN-локально)

- Контрольный объект `x_unknown_roundtrip: { int_val: 1, null_val: null, arr: [true, 'ё', 'ї'], nested: { k: 'v' } }` прошёл `passport-metadata.schema.json` (`strict: true`) и сохранился без искажений при сериализации и распаковке через `createSafeZipBuffer` / `readSafeZipBuffer`.
- **Оговорка:** Поведение **импортёра ABB** при чтении и повторном экспорте `x_*` остаётся **`UNVERIFIED`**.
