# Reader personas — Manabi

Project override for `/doc-product review` (replaces the skill's default personas). The default personas expect
`docs/installation.md` and `docs/migration.md`; Manabi keeps installation in the README and migration in
`docs/migrating-an-existing-vault.md`, so the pages below point at the real files.

Each question is self-contained: every persona × question runs as its own stateless reader.

```yaml
personas:
  - id: first-time-installer
    required: true
    description: |
      Has never used this software. Wants to install it and verify it
      works. Knows their operating system but is not the project's developer.
    questions:
      - id: install
        required: true
        text: "How do I install this, step by step?"
        pages: [README.md, docs/getting-started.md]
      - id: verify-install
        required: true
        text: "After installing, how do I verify it is running correctly?"
        pages: [README.md, docs/getting-started.md]

  - id: first-note
    required: true
    description: |
      Has the software installed and set up. Is learning a language and
      wants to record a first word without reading every page.
    questions:
      - id: create-first-note
        required: true
        text: "How do I create my first note for a new word, and what does the note contain afterwards?"
        pages: [docs/getting-started.md, docs/note-kinds.md]
      - id: organise-by-textbook
        required: false
        text: "I study with a textbook. How do I keep the words of one textbook chapter together?"
        pages: [docs/getting-started.md, docs/note-kinds.md]

  - id: config-explorer
    required: true
    description: |
      Has the software installed and is configuring it for their use case.
      Wants to understand a setting before changing it.
    questions:
      - id: setting-purpose
        required: true
        text: "Pick the most prominent configuration option in the document. What does it do, and what is its default?"
        pages: [docs/configuration.md]
      - id: setting-impact
        required: false
        text: "Pick the most prominent configuration option in the document. If you leave it at its default value, what happens?"
        pages: [docs/configuration.md]

  - id: reviewer
    required: false
    description: |
      Uses a separate spaced-repetition tool and wants the notes from this
      software to show up there as flashcards and for review.
    questions:
      - id: flashcards-in-review
        required: false
        text: "What do I have to set up so that my notes appear as flashcards and in note review, and where do I check which tags are used?"
        pages: [docs/flashcards-and-review.md, docs/configuration.md]

  - id: troubleshooter
    required: true
    description: |
      Hit an error. Has the software installed and roughly configured.
      Wants to recover without contacting the author.
    questions:
      - id: common-error
        required: true
        text: "Pick the first error message or failure scenario described in the document. What does it mean and how do I fix it?"
        pages: [docs/troubleshooting.md]
      - id: note-not-recognised
        required: true
        text: "A note I wrote by hand does not show up in the software's views. Why, and how do I fix it?"
        pages: [docs/troubleshooting.md, docs/note-kinds.md]

  - id: migrator
    required: false
    description: |
      Coming from a similar tool. Wants to find equivalents.
    questions:
      - id: migration-path
        required: false
        text: "If the document references migrating from another tool, summarise how the migration works. If no migration is described, answer 'no migration documented'."
        pages: [README.md, docs/migrating-an-existing-vault.md]
```
