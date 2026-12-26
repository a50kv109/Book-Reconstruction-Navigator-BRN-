{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://book-to-app.local/schemas/1.0.0/relations.schema.json",
  "title": "BookPackage Relations",
  "description": "Направленные отношения между двумя узлами из nodes.json.",
  "type": "array",
  "items": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "relation_id",
      "source_node_id",
      "target_node_id",
      "type",
      "verification_status"
    ],
    "properties": {
      "relation_id": {
        "type": "string",
        "pattern": "^[A-Za-z0-9._:-]{1,128}$"
      },
      "source_node_id": {
        "type": "string",
        "pattern": "^[A-Za-z0-9._:-]{1,128}$"
      },
      "target_node_id": {
        "type": "string",
        "pattern": "^[A-Za-z0-9._:-]{1,128}$"
      },
      "type": {
        "type": "string",
        "enum": ["references", "defines", "illustrates", "contains"]
      },
      "verification_status": {
        "type": "string",
        "enum": ["verified", "unverified", "ambiguous"]
      },
      "label": { "type": "string" }
    }
  }
}