<!-- manabi:help
Manabi template: grammar. This help is removed from created notes.

Placeholders:
  {{title}}: Title of the note (the file name) (example: 食べる)
  {{created}}: Creation date (example: 2026-11-11)
  {{description}}: Short description (example: to eat)
  {{jlpt}}: JLPT level, N5 to N1 (example: N5)
  {{pattern}}: Grammar pattern (example: 〜ている)

Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.
In properties, quote a placeholder: title: "{{title}}".

Added automatically: tags, aliases, created, linker-include tag, pattern, jlpt, description
-->
---
tags: []
aliases: []
created: "{{created}}"
---
{{#if pattern}}> [!grammar] {{pattern}}
> {{description}}

{{/if}}## Usage

## Examples

## Notes

> [!bookref]- References
> Add links to textbook chapters or other sources.
