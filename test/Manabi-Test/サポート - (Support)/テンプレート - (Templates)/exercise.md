<!-- manabi:help
Manabi template: exercise. This help is removed from created notes.

Placeholders:
  {{title}}: Title of the note (the file name) (example: 食べる)
  {{created}}: Creation date (example: 2026-11-11)
  {{description}}: Short description (example: to eat)
  {{book_code}}: Book code (example: GenSV1)
  {{chapter_code}}: Chapter code (example: GenSV1C01)
  {{chapter}}: Link to the chapter (example: [[GenSV1C01 - Intro]])

Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.
In properties, quote a placeholder: title: "{{title}}".

Added automatically: tags, aliases, created, chapter, book_code, chapter_code, banner*, description
-->
---
tags: []
aliases: []
created: "{{created}}"
---
{{#if chapter}}> [!info] Exercise for {{chapter}}
> {{description}}

{{/if}}## Tasks

## Answers

## Notes
