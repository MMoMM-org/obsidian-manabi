<!-- manabi:help
Manabi template: kanji. This help is removed from created notes.

Placeholders:
  {{title}}: Title of the note (the file name) (example: 食べる)
  {{created}}: Creation date (example: 2026-11-11)
  {{description}}: Short description (example: to eat)
  {{meaning_en}}: English meaning (example: to eat)
  {{meaning_native}}: Meaning in your native language (example: essen)
  {{card_line}}: The flashcard line: front, separator, back (example: 食べる (separator) to eat)
  {{reading_rows}}: Table rows of the on'yomi and kun'yomi readings (example: | ショク | 食事 | meal |)
  {{strokes}}: Stroke count (example: 9)
  {{jlpt}}: JLPT level, N5 to N1 (example: N5)

Sections: {{#if name}} … {{/if}} keeps its content only when name has a value.
In properties, quote a placeholder: title: "{{title}}".

Added automatically: tags, aliases, created, linker-include tag, flashcard tag, on_readings, kun_readings, meaning_en, meaning_native, strokes, jlpt, description
-->
---
tags: []
aliases: []
created: "{{created}}"
---
{{#if description}}> [!kanji] {{title}}
> {{description}}

{{/if}}{{#if reading_rows}}| Reading | Example | Meaning |
| --- | --- | --- |
{{reading_rows}}

{{/if}}> [!info]- On'yomi and kun'yomi
> On'yomi (katakana) is mostly used in compound words, kun'yomi (hiragana) when the kanji stands alone or with okurigana.

## Notes
{{#if card_line}}
## Flashcard
{{card_line}}
{{/if}}
