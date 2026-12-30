# BRN — Предложение по интеграции классификации и паспорта книги в BPKG
## BPKG Classification Integration Proposal (Seamless Compatibility with BPKG v1.0.0 & Roadmap v1.1.0)

> **Статус документа:** Архитектурное предложение (PROPOSAL — без изменения замороженного контракта BPKG v1.0.0)  
> **Ключевой инвариант:** **Строгий запрет на нарушение контракта BPKG v1.0.0.** Все 7 схем BPKG v1.0.0, утверждённые в CORRECTION ROUND 1 со статусом `7/7 STRICT_PASS`, остаются нетронутыми.  
> **Механизм интеграции:** Использование двухконтурной модели расширения: этап 1 через валидируемые поля `x_*` (немедленно), этап 2 через плановое расширение BPKG MINOR v1.1.0.

---

## 1. Проблема интеграции и архитектурное ограничение

Контракт передачи данных между станками (BRN → BPKG → ABB) находится в статусе согласования v1.0.0. Все 7 JSON-схем Draft 2020-12 строго настроены:
- `additionalProperties: false`;
- строгие межполевые инварианты `allOf if/then`;
- рекурсивный запрет на подмену метрик (решение A6).

Если попытаться внедрить структуры Classification Resolver напрямую как обязательные поля в корневые схемы, это мгновенно разрушит статус `STRICT_PASS`, сломает существующие валидаторы ABB и заблокирует совместные испытания.

**Решение:** Применить проектную политику расширений (`BPKG_V1_0_0_COMPATIBILITY_POLICY.md` §3).

---

## 2. Двухэтапная стратегия интеграции

```
+---------------------------------------------------------------------------------------------------------+
|                                ДВУХЭТАПНАЯ СТРАТЕГИЯ ИНТЕГРАЦИИ В BPKG                                  |
+---------------------------------------------------------------------------------------------------------+
| ЭТАП 1: Немедленная передача через валидируемые x_* расширения (В рамках BPKG v1.0.0)                   |
|   Во всех схемах BPKG v1.0.0 уже заложен шаблон patternProperties: { "^x_[a-z0-9_]+$": {} }.            |
|   BRN помещает многомерный паспорт и расшифровки классификатора в:                                      |
|     - passport/metadata.json → x_multidimensional_passport                                              |
|     - passport/metadata.json → x_classification_resolver                                                |
|     - package-meta.json → capabilities[] → x_zoomable_drawings, x_complex_tables                        |
|   Результат: 100% валидность в BPKG v1.0.0 STRICT, ноль рисков поломки, данные передаются уже сегодня!  |
+---------------------------------------------------------------------------------------------------------+
                                                     │
                                                     ▼
+---------------------------------------------------------------------------------------------------------+
| ЭТАП 2: Каноническое включение в стандарт BPKG v1.1.0 (MINOR Update после совместных испытаний)         |
|   После успешного тестирования связки BRN + ABB на этапе Stage 1.2 поля узакониваются                   |
|   как опциональные свойства первого класса в passport-metadata.schema.json:                             |
|     - bibliographic_classification                                                                      |
|     - classification_resolver                                                                           |
|     - multidimensional_passport                                                                         |
|   Совместимость: v1.0.0 потребители безопасно игнорируют эти поля по правилу SemVer MINOR.              |
+---------------------------------------------------------------------------------------------------------+
```

---

## 3. Спецификация расширения `x_classification_resolver` для BPKG v1.0.0

В файле `passport/metadata.json` существующий блок `classification` дополняется объектом `x_classification_resolver`:

```json
{
  "schema_version": "1.0.0",
  "book_id": "book_5a1235f128f9df15",
  "bibliographic": {
    "title": "Машиностроительное черчение",
    "subtitle": "Справочник",
    "authors": ["Попова Г. Н.", "Алексеев С. Ю."],
    "publisher": "Машиностроение (Ленинградское отделение)",
    "publication_year": 1987,
    "edition": "2-е изд., перераб. и доп.",
    "original_language": "ru",
    "publication_types": ["handbook"],
    "subject_domains": [
      {
        "value": "mechanical_engineering",
        "custom_label": "Машиностроительное черчение",
        "source": "bibliographic_index",
        "confidence": 0.98,
        "verification_status": "confirmed"
      }
    ],
    "bibliographic_classifications": [
      {
        "scheme": "BBK",
        "raw_value": "30.11я2",
        "normalized_value": "30.11я2",
        "source": "source_pdf_page",
        "source_page_index": 1,
        "verification_status": "confirmed"
      },
      {
        "scheme": "UDK",
        "raw_value": "744.3 (035)",
        "normalized_value": "744.3(035)",
        "source": "source_pdf_page",
        "source_page_index": 1,
        "verification_status": "confirmed"
      }
    ]
  },
  "classification": {
    "target_audience": "specialists",
    "reading_level": "professional",
    "content_features": ["drawings", "tables", "standards"],
    "suggested_shelf": "Engineering Graphics"
  },
  "reconstruction_passport": {
    "disclaimer": "Цифровая реконструкция. При сомнениях авторитетным является исходный source.pdf.",
    "primary_source_rule": "original_pdf_is_authoritative",
    "produced_at": "2026-12-29T11:50:00Z",
    "producer": { "name": "Book Reconstruction Navigator", "version": "1.1.0-alpha" }
  },
  "x_classification_resolver": {
    "resolver_version": "1.0",
    "records": [
      {
        "scheme": "BBK",
        "raw_index": "30.11я2",
        "decoded_facets": [
          { "code": "30", "name": "Техника. Технические науки", "type": "main" },
          { "code": "30.11", "name": "Машиностроительное черчение", "type": "sub" },
          { "code": "я2", "name": "Справочные издания", "type": "form" }
        ],
        "authority_catalog": "Электронный эталон ББК (РГБ, 2021)",
        "inferred_genre": "handbook_reference",
        "inferred_domain": "mechanical_engineering",
        "confidence": 0.98
      },
      {
        "scheme": "UDK",
        "raw_index": "744.3 (035)",
        "decoded_facets": [
          { "code": "744.3", "name": "Техническое черчение. Чертежи деталей", "type": "main" },
          { "code": "(035)", "name": "Справочники и практические руководства", "type": "form" }
        ],
        "authority_catalog": "Таблицы УДК (ВИНИТИ РАН)",
        "inferred_genre": "handbook_reference",
        "inferred_domain": "mechanical_engineering",
        "confidence": 0.98
      }
    ],
    "synthesis": {
      "consensus_genre": "technical_handbook",
      "consensus_domain": "mechanical_engineering",
      "conflict_detected": false,
      "recommended_abb_ui_profile": "technical_handbook",
      "recommended_abb_capabilities": [
        "zoomable_drawings",
        "complex_tables_viewer",
        "alphabetical_subject_index"
      ]
    }
  }
}
```

---

## 4. Спецификация возможностей в `package-meta.json`

В манифесте пакета `package-meta.json` подключаемые возможности передаются через разрешённые паттерны:

```json
{
  "schema_version": "1.0.0",
  "package_id": "pkg_5a1235f128f9df15",
  "book_id": "book_5a1235f128f9df15",
  "package_variant": "production_full",
  "completeness_tier": "full",
  "capabilities": [
    "search_db",
    "dual_page_view",
    "x_zoomable_drawings",
    "x_complex_tables_viewer",
    "x_alphabetical_index"
  ],
  "x_ui_profile": "technical_handbook",
  "producer": {
    "name": "Book Reconstruction Navigator",
    "version": "1.1.0-alpha"
  }
}
```

---

## 5. Гарантии обратной совместимости с ABB (Станок №2)

1. **Импортёр ABB не падает:** Валидаторы BPKG v1.0.0 пропускают все поля с префиксом `x_*` благодаря правилу `patternProperties`.
2. **Обязанность ABB по сохранению данных (Round-trip preservation):**  
   В `BPKG_V1_0_0_COMPATIBILITY_POLICY.md` (§3.2) закреплено обязательное требование к ABB:  
   *«ABB обязан при повторной записи или экспорте пакета сохранять все неизвестные ему поля `x_*` без потерь и модификаций».*
3. **Плавная миграция на BPKG v1.1.0:**  
   Когда в ABB появится модуль чтения семантических классификаций, он сможет сразу использовать данные `x_classification_resolver`. После успешного полевого испытания имена полей станут каноническими без префикса `x_` в спецификации v1.1.0.
