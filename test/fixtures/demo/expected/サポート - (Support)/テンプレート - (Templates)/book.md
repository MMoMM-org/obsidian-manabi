<!-- manabi:help
Manabi template: book. This help is removed from created notes.

Placeholders:
  {{title}}: Title of the note (the file name) (example: 食べる)
  {{created}}: Creation date (example: 2026-11-11)
  {{description}}: Short description (example: to eat)
  {{book_name}}: Name of the book (example: Genki 1)
  {{book_type}}: Book type: study, work or utility (example: study)
  {{book_family}}: Book family (example: Genki)
  {{book_level}}: Book level (example: Vol 1)
  {{book_code}}: Book code (example: GenSV1)
  {{next_chapter}}: Number of the next chapter (example: 1)

Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.
In properties, quote a placeholder: title: "{{title}}".

Added automatically: tags, aliases, created, book_name, book_type, book_family, book_level, book_code, next_chapter, description
-->
---
tags: []
created: "{{created}}"
---
{{#if description}}> [!abstract] {{description}}

{{/if}}```manabi-actions
```

## Learning material

> [!info]- Links
> Add links to the website, workbook or audio of this book.

## Chapters

```manabi-chapters
```

## Collections

```manabi-collection
```
