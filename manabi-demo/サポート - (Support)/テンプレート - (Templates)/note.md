<!-- manabi:help
Manabi template: note. This help is removed from created notes.

Placeholders:
  {{title}}: Title of the note (the file name) (example: 食べる)
  {{created}}: Creation date (example: 2026-11-11)
  {{description}}: Short description (example: to eat)

Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.
In properties, quote a placeholder: title: "{{title}}".

Added automatically: tags, aliases, created, description
-->
---
tags: []
aliases: []
created: "{{created}}"
---
{{#if description}}> [!abstract] {{description}}

{{/if}}## Notes
