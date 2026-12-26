{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://book-to-app.local/schemas/1.0.0/manifest.schema.json",
  "title": "BookPackage Manifest",
  "description": "Паспорт пакета книги .bpkg, версии, языки и профиль упаковки.",
  "type": "object",
  "additionalProperties": true,
  "required": [
    "book_id",
    "title",
    "language",
    "languages",
    "schema_version",
    "min_runtime_version",
    "package_profile",
    "source_pdf_sha256",
    "created_at"
  ],
  "properties": {
    "book_id": {
      "type": "string",
      "pattern": "^book_[a-f0-9]{16,64}$",
      "description": "Стабильный идентификатор книги на основе SHA-256 исходного PDF."
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    },
    "language": {
      "type": "string",
      "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$",
      "description": "Основной язык книги (BCP-47)."
    },
    "languages": {
      "type": "array",
      "minItems": 1,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$"
      },
      "description": "Полный список языков, присутствующих в содержимом книги."
    },
    "schema_version": {
      "type": "string",
      "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?$",
      "description": "Версия формата BookPackage (SemVer)."
    },
    "min_runtime_version": {
      "type": "string",
      "pattern": "^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?$",
      "description": "Минимальная версия Universal Android Runtime (SemVer)."
    },
    "package_profile": {
      "type": "string",
      "enum": ["compact", "full", "extended"]
    },
    "source_pdf_sha256": {
      "type": "string",
      "pattern": "^[a-f0-9]{64}$",
      "description": "SHA-256 исходного PDF. Идентифицирует оригинал даже в профиле compact."
    },
    "created_at": {
      "type": "string",
      "format": "date-time"
    },
    "authors": {
      "type": "array",
      "items": { "type": "string", "minLength": 1 }
    },
    "publisher": { "type": "string" },
    "isbn": { "type": "string" },
    "edition": { "type": "string" },
    "page_count": { "type": "integer", "minimum": 1 },
    "cover_path": {
      "type": "string",
      "pattern": "^(?!/)(?!.*\\.\\.)[A-Za-z0-9._/-]+$"
    }
  }
}