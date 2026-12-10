---
tags:
  - documentation
description: A short tour of the demo vault and Manabi's features.
---

This vault is a working example of [Manabi](https://github.com/MMoMM-org/obsidian-manabi): vocabulary, grammar, collections and two textbooks, all written by Manabi's forms. Open [[Manabi]], the home note, to start.

## Create notes with the forms

Every note kind has one form. Run **New note…** from the command palette (or click the Manabi ribbon icon, or right-click a folder) and pick a kind, or run a kind's command directly, such as **New vocab**.

- The form checks titles and aliases for duplicates, fills in romaji and, with the Translate plugin, suggests meanings.
- Created inside a book or chapter (for example from [[MSA1C01 - Hiragana]]), a note gets that book and chapter as its context.
- **Edit vocab** opens all properties and forms of a word, such as [[いただく]], in one form.
- **Add example sentence** writes a sentence with its translations and romaji.

## Views

Manabi notes show live views instead of scripts: the vocab card and word forms in a vocab note, the chapters of a book in [[Marugoto Rikai A1]], the notes of a chapter or a collection such as [[Countries]], and an actions block in books and chapters. They update as the vault changes.

## Side panel

Run **Open side panel** to see the actions, the context (book, chapter, collection) and the neighbouring notes of the active note. The home note lists the counts per kind, the notes changed last and the chapter you worked on last.

## Automatic links

While you read, words, forms and readings that have a note are linked to it, without changing the note text. They are off by default while the Virtual Linker plugin is enabled.

A word with a double underline belongs to several notes, for example a vocab and a kanji note. Click it to open the first one; hover over it for a strip with all of them and their previews, or right-click it for a menu. The order of the notes and the numbered targets are on the **Linking** page of Manabi's settings.

## Flashcards with Spaced Repetition

Each vocab note has a flashcard line under **Flashcard** (`word:=:meaning`) and the `ankikaado` tag. The Spaced Repetition plugin in this vault reviews them: run **Spaced Repetition: Review flashcards in all notes** or click its ribbon icon. Manabi follows Spaced Repetition's tag and separators.

## More

- [[How-To AI Prompt]]: prompts for an AI assistant whose answers fit the vocab form.
- [[Romaji input table]]: what to type for each kana with Manabi's romaji-to-kana typing help.
- Settings → Manabi: folders, languages (this vault uses German as the native language), romaji, flashcards and the Linking page.
