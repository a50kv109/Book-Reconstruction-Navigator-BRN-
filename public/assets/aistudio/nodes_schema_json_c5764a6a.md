{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://book-to-app.local/schemas/1.0.0/nodes.schema.json",
  "title": "BookPackage Nodes Registry",
  "description": "Реестр типизированных объектов книги, статусов проверки и четырёх типов якорей.",
  "type": "array",
  "items": { "$ref": "#/$defs/node" },
  "$defs": {
    "pageAnchor": {
      "type": "object",
      "additionalProperties": false,
      "required": ["anchor_type", "page_index"],
      "properties": {
        "anchor_type": { "const": "page_anchor" },
        "page_index": { "type": "integer", "minimum": 0 },
        "printed_label": { "type": "string", "minLength": 1 }
      }
    },
    "regionAnchor": {
      "type": "object",
      "additionalProperties": false,
      "required": ["anchor_type", "page_index", "bbox"],
      "properties": {
        "anchor_type": { "const": "region_anchor" },
        "page_index": { "type": "integer", "minimum": 0 },
        "bbox": {
          "type": "array",
          "minItems": 4,
          "maxItems": 4,
          "prefixItems": [
            { "type": "number", "minimum": 0.0, "maximum": 1.0 },
            { "type": "number", "minimum": 0.0, "maximum": 1.0 },
            { "type": "number", "minimum": 0.0, "maximum": 1.0 },
            { "type": "number", "minimum": 0.0, "maximum": 1.0 }
          ]
        }
      }
    },
    "textAnchor": {
      "type": "object",
      "additionalProperties": false,
      "required": ["anchor_type"],
      "properties": {
        "anchor_type": { "const": "text_anchor" },
        "page_index": { "type": "integer", "minimum": 0 },
        "block_id": { "type": "string", "minLength": 1 },
        "char_start": { "type": "integer", "minimum": 0 },
        "char_end": { "type": "integer", "minimum": 0 },
        "quote_hash": { "type": "string", "pattern": "^[a-f0-9]{16,64}$" }
      }
    },
    "semanticAnchor": {
      "type": "object",
      "additionalProperties": false,
      "required": ["anchor_type", "target_node_id"],
      "properties": {
        "anchor_type": { "const": "semantic_anchor" },
        "target_node_id": { "type": "string", "pattern": "^[A-Za-z0-9._:-]{1,128}$" },
        "locator_hint": { "type": "string", "minLength": 1 }
      },
      "description": "Логическая локализация объекта (не дублирует направленные отношения из relations.json)."
    },
    "node": {
      "type": "object",
      "additionalProperties": true,
      "required": ["node_id", "type", "verification_status"],
      "properties": {
        "node_id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9._:-]{1,128}$"
        },
        "type": {
          "type": "string",
          "enum": [
            "book",
            "part",
            "chapter",
            "section",
            "subsection",
            "text_block",
            "definition",
            "term",
            "figure",
            "table",
            "equation",
            "scheme",
            "appendix",
            "bibliography_entry",
            "event",
            "person",
            "custom"
          ]
        },
        "custom_type": { "type": "string", "minLength": 1 },
        "title": { "type": "string" },
        "caption": { "type": "string" },
        "verification_status": {
          "type": "string",
          "enum": ["verified", "unverified", "ambiguous"]
        },
        "anchor_check": {
          "type": "string",
          "enum": ["passed", "failed", "not_checked"],
          "description": "Техническая проверка существования страницы/координат."
        },
        "semantic_review": {
          "type": "string",
          "enum": ["human_confirmed", "llm_proposed", "heuristic", "not_reviewed"],
          "description": "Уровень подтверждения смыслового содержания объекта."
        },
        "asset_path": {
          "type": "string",
          "pattern": "^(?!/)(?!.*\\.\\.)[A-Za-z0-9._/-]+$"
        },
        "text_excerpt": { "type": "string" },
        "anchors": {
          "type": "array",
          "items": {
            "oneOf": [
              { "$ref": "#/$defs/pageAnchor" },
              { "$ref": "#/$defs/regionAnchor" },
              { "$ref": "#/$defs/textAnchor" },
              { "$ref": "#/$defs/semanticAnchor" }
            ]
          }
        },
        "metadata": { "type": "object" }
      }
    }
  }
}