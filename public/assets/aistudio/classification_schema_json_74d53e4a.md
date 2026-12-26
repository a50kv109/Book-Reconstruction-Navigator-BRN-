{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://book-to-app.local/schemas/1.0.0/classification.schema.json",
  "title": "BookPackage Classification",
  "description": "Многометочная классификация книги и декларативный UI-профиль.",
  "type": "object",
  "additionalProperties": true,
  "required": ["book_id", "categories", "ui_profile"],
  "properties": {
    "book_id": {
      "type": "string",
      "pattern": "^book_[a-f0-9]{16,64}$"
    },
    "categories": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["tag", "confidence", "source"],
        "properties": {
          "tag": {
            "type": "string",
            "enum": [
              "fiction",
              "educational",
              "scientific",
              "technical",
              "reference",
              "historical",
              "publicistic",
              "encyclopedic",
              "custom"
            ]
          },
          "custom_tag": { "type": "string", "minLength": 1 },
          "confidence": { "type": "number", "minimum": 0.0, "maximum": 1.0 },
          "source": { "type": "string", "enum": ["rule_based", "llm", "human"] },
          "rationale": { "type": "string" }
        }
      }
    },
    "ui_profile": {
      "type": "array",
      "minItems": 1,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "enum": [
          "reader_reflow",
          "reader_pdf",
          "toc",
          "figures_registry",
          "tables_registry",
          "equations_registry",
          "definitions_cards",
          "timeline",
          "search",
          "bookmarks"
        ]
      }
    },
    "uncertainty_flags": {
      "type": "array",
      "uniqueItems": true,
      "items": { "type": "string", "minLength": 1 }
    }
  }
}