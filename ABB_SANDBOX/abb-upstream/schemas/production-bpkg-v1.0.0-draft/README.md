# Draft JSON Schema Catalog — `Production BookPackage` v1.0.0

> **Статус:** `DRAFT / PROPOSED` (**НЕ УТВЕРЖДЕНО** владельцем проекта)  
> **Стандарт:** JSON Schema Draft 2020-12 (`https://json-schema.org/draft/2020-12/schema`)  
> **Нормативное описание:** [`docs/03_BOOKPACKAGE_CONTRACT/17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md`](../../docs/03_BOOKPACKAGE_CONTRACT/17_PRODUCTION_BOOKPACKAGE_SPECIFICATION_V1.md)

Эти схемы **не заменяют** замороженные схемы BRN M0.2 v1.0.0 (`manifest`, `classification`, `toc`, `nodes`, `relations`, `package-integrity`) и не копируют их. Они описывают *проектные* файлы производственного слоя `.bpkg` для рассмотрения владельцем и последующего согласования с BRN.

| Файл | Целевой файл в `.bpkg` | Уровень |
| :--- | :--- | :---: |
| `common.defs.schema.json` | Общие `$defs` (ID, SHA-256, `bbox`, якоря, `StatusEnvelope`) | Общий |
| `package-meta.schema.json` | `package-meta.json` | `MIN` |
| `book-source.schema.json` | `content/book-source.json` | `MIN` |
| `page-map.schema.json` | `navigation/page-map.json` | `MIN` |
| `passport-metadata.schema.json` | `passport/metadata.json` | `MIN` |
| `sources.schema.json` | `provenance/sources.json` | `MIN` |
| `readiness-report.schema.json` | `reports/readiness-report.json` | `MIN` |
| `tables.schema.json` | `structures/tables.json` | `FULL` |
| `formulas.schema.json` | `structures/formulas.json` | `FULL` |
| `assets-catalog.schema.json` | `assets/catalog.json` | `FULL` |
| `source-mapping.schema.json` | `provenance/source-mapping.json` | `FULL` |
| `id-aliases.schema.json` | `navigation/id-aliases.json` | `FULL (rev>1)` |
| `relations-ext.schema.json` | `relations.json` *(предлагаемое расширение M0.2+ с `evidence_anchor`)* | `MIN/EXT` |

**Политика расширений (`PROPOSED`, `SD-03`):** во всех новых схемах установлено `additionalProperties: false` и `patternProperties: { "^x_[a-z0-9_]+$": {} }` для безопасной эволюции без опечаток в стандартных ключах.
