{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://book-to-app.local/schemas/1.0.0/package-integrity.schema.json",
  "title": "BookPackage Integrity Manifest",
  "description": "Контрольные суммы SHA-256 и размеры всех файлов пакета .bpkg, кроме самого package-integrity.json.",
  "type": "object",
  "additionalProperties": false,
  "required": ["algorithm", "files"],
  "properties": {
    "algorithm": {
      "const": "sha256"
    },
    "files": {
      "type": "object",
      "minProperties": 1,
      "propertyNames": {
        "allOf": [
          { "pattern": "^(?!/)(?!.*\\.\\.)(?!.*\\\\)[A-Za-z0-9._/-]+$" },
          { "not": { "const": "package-integrity.json" } }
        ]
      },
      "additionalProperties": {
        "type": "object",
        "additionalProperties": false,
        "required": ["sha256", "size_bytes"],
        "properties": {
          "sha256": {
            "type": "string",
            "pattern": "^[a-f0-9]{64}$"
          },
          "size_bytes": {
            "type": "integer",
            "minimum": 0
          }
        }
      }
    }
  }
}