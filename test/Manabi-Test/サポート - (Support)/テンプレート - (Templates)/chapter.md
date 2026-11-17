<!-- manabi:help
Manabi template: chapter. This help is removed from created notes.

Placeholders:
  {{title}}: Title of the note (the file name) (example: 食べる)
  {{created}}: Creation date (example: 2026-11-11)
  {{description}}: Short description (example: to eat)
  {{book_code}}: Book code (example: GenSV1)
  {{book}}: Link to the book (example: [[Genki 1]])
  {{chapter_no}}: Chapter number (example: 1)
  {{chapter_code}}: Chapter code (example: GenSV1C01)

Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.
In properties, quote a placeholder: title: "{{title}}".

Added automatically: tags, aliases, created, book, book_code, chapter_no, chapter_code, banner*, description
-->
---
tags: []
aliases: []
created: "{{created}}"
---
{{#if book}}> [!info] Chapter of {{book}}
> {{description}}

{{/if}}```manabi-actions
```

## Notes of this chapter

```manabi-chapter-notes
```

## Own material
