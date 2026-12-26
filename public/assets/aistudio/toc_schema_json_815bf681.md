{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://book-to-app.local/schemas/1.0.0/toc.schema.json",
  "title": "BookPackage Table of Contents",
  "description": "Иерархическое дерево оглавления. Не дублирует якоря из nodes.json.",
  "type": "array",
  "items": { "$ref": "#/$defs/tocItem" },
  "$defs": {
    "tocItem": {
      "type": "object",
      "additionalProperties": false,
      "required": ["node_id", "title", "children"],
      "properties": {
        "node_id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9._:-]{1,128}$",
          "description": "Ссылка на объект в nodes.json."
        },
        "title": {
          "type": "string",
          "minLength": 1
        },
        "printed_page_label": {
          "type": "string",
          "minLength": 1
        },
        "children": {
          "type": "array",
          "items": { "$ref": "#/$defs/tocItem" }
        }
      }
    }
  }
}