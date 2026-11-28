# Privacy Policy — Manabi

_Last updated: 2026-11-07._

## TL;DR

Manabi works entirely inside your vault. It contacts no hosts, sends no
telemetry and stores nothing outside your vault. The only way text can leave
your device is through the optional Translate plugin, if you install it and
use it. Besides that, a network connection happens only when you choose it:
Obsidian loads a web image you use as a sentence icon, and a link opens in
your browser when you click it.

## What Manabi does with your data

- **Vault notes.** Manabi reads and writes Markdown notes in your vault
  (vocabulary, kanji, grammar and chapter notes, and their frontmatter). They
  stay where Obsidian stores your vault.
- **Settings.** Plugin settings are stored in
  `<vault>/<config folder>/plugins/manabi/data.json`. Manabi stores no
  credentials, tokens or API keys.
- **In-memory index.** The note index and linker data are built in memory
  from your vault and are not written anywhere else.

## Network hosts contacted

| Host | Purpose | Required |
|---|---|---|
| _(none)_ | Manabi makes no network requests. | — |

Manabi never calls a network API itself. This is enforced in the code: lint
rules and a repository test forbid `fetch`, `XMLHttpRequest`, `WebSocket`,
`EventSource`, `sendBeacon` and Obsidian's `requestUrl`/`request` in the
source, and the test suite builds and scans the production bundle for network
APIs, Node/Electron modules and unknown URLs (`test/guards.test.ts`). The
only URLs in the bundle are links that open in your browser when you click
them: the project's documentation (the guide link on the home note and the
Documentation link in the settings) and the community plugin pages of
Translate and Spaced Repetition (linked from the settings).

## Translate delegation (optional)

If the community plugin **Translate** is installed and enabled and
translation suggestions are switched on in Manabi's settings, Manabi hands the
word, reading or sentence you enter in a Manabi form to Translate to get
suggestions. Translate sends that text to the translation provider **you
configured in Translate**. Which provider receives the text, and under which
terms, is your choice and is governed by Translate and that provider, not by
Manabi. Without Translate, or with translation suggestions switched off, no
text leaves your device. Manabi never asks Translate to detect languages.

## Web images as sentence icons

A sentence icon (Settings → Display) can be text, an emoji or a one-line image
embed. If the embed links to an image on the web, Obsidian loads that image
every time a note with the sentence line is shown, like any web image in a
note. Manabi does not load it itself. Text, emoji and images from your vault
need no network.

## Links you click

The guide link on the home note and the **Documentation**, **Translate plugin ↗**
and **Spaced Repetition plugin ↗** links in the settings open web pages in your
browser only when you click them: this repository, or the plugin's page on
community.obsidian.md.

## What Manabi does NOT do

- **No telemetry.** No usage events, crash reports or analytics.
- **No third-party tracking.** No advertising IDs, cookies or fingerprinting.
- **No sharing.** The plugin does not initiate sharing flows.
- **No data outside the vault.** Only your notes and `data.json`.

## Permissions and scopes requested

| Scope | Why |
|---|---|
| _(none)_ | No third-party API access. |

## Disconnect and data retention

- Uninstalling the plugin removes its folder `<vault>/<config folder>/plugins/manabi/`,
  including `data.json`.
- Notes Manabi created are ordinary Markdown files and stay in your vault
  until you delete them.

## Future network features

Any feature that would contact a network host requires an Architecture
Decision Record in the specification (`docs/XDD/specs/`) first, and an update
of this file listing every host, its purpose and whether it is optional,
before it ships.

## Dependencies and supply chain

The full list of bundled dependencies is visible in `package-lock.json` in
this repository. The release workflow runs `npm audit` (high and critical
advisories in runtime dependencies) before every release; security issues in
dependencies are tracked as part of the release checklist (see `SECURITY.md`).

## Open source

- Source code: https://github.com/MMoMM-org/obsidian-manabi
- Issue tracker: https://github.com/MMoMM-org/obsidian-manabi/issues
- License: MIT

## Contact

Privacy-relevant bug reports: open an issue at the tracker above, or email
`marcus@mmomm.org`.

## Changes to this policy

Any changes to this policy will be announced in the release notes (generated
by semantic-release).
