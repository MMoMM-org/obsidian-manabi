# scripts/

Dev-only scripts, run with vite-node or node. None of them is part of the plugin bundle.

| Script | npm | Purpose |
| --- | --- | --- |
| `build-demo-vault.ts` | `npm run demo:build` | Builds the committed demo vault `manabi-demo/` (below) |
| `vendor-plugins.ts` | `npm run vendor` | Downloads the pinned plugin releases the demo vault ships into `vendor/` (below) |
| `check-demo-links.ts` | `npm run demo:check-links` | Reports dead and redirected web links in `manabi-demo/` (below) |
| `seed-test-vault.ts` | `npm run vault:seed` | Sample notes into the dev vault `test/Manabi-Test` |
| `live-open.ts` | `npm run live:open`, `npm run demo:open` | Opens a live-test Obsidian session, with `demo:open` on a copy of the demo vault (`docs/live-testing.md`) |
| `fetch-obsidian-asar.mjs` | | Downloads an Obsidian app asar for live tests |

## build-demo-vault

```bash
npm run vendor                                       # once: pinned plugin releases into vendor/ (gitignored)
npm run demo:build                                   # ../manabi-privat/vault → manabi-demo/
npm run demo:build -- --vault <vault> --out <dir>    # other paths
npm run build && npm run demo:open                   # inspect it in a throw-away Obsidian (macOS host)
```

`demo:open` opens a copy of `manabi-demo/` with the built plugin in its own Obsidian instance, like the live tests
(temp profile; `docs/live-testing.md`, "Inspect by hand").

The default source is `manabi-privat/vault` next to the main checkout, also when the script runs in a git
worktree (found with `git rev-parse --git-common-dir`). Notes from the private vault reach `manabi-demo/` only
through this script.

#### Refreshing the demo

1. Tag the notes the demo should show with `manabi/demo` in the study vault (a property tag; an inline
   `#manabi/demo` does not select). Untag the ones it should drop.
2. `npm run vendor` once (or after a pin changes), then `npm run demo:build`.
3. On a refusal, fix the notes in the study vault (below) and run it again; nothing was written.
4. Review the diff of `manabi-demo/` and the printed report, then commit.

#### What the build does

The source vault is already in Manabi's format, so the build copies notes; it does not convert them
(`demo-vault/copy.ts`). It reads every `.md` file of the source vault outside dot folders and lists its image
files (it never reads PDFs or other files). A note is selected when its `tags` property holds `manabi/demo`
and it is not below `サポート - (Support)/`, except in its documentation folder `ドキュメント - (Documentation)/`
(the rest, templates and configuration, is counted as `support-note-excluded`). A documentation note named like
a repo-authored one (`How to use Manabi`, `How-To AI Prompt`, `Romaji input table`) gives way to the repo's
(counted as `repo-note-kept`). A note whose
frontmatter is missing or does not parse is skipped without a message, so a demo note with broken YAML simply
drops out of the demo: check the kind counts after a run.

Per selected note, in this order:

1. Removals: the `banner*` properties (cover scans) and Spaced Repetition's `sr-*` review data; from `tags`,
   `manabi/demo` and every book, chapter or collection tag (and review chapter tag `fukushuu/chapter/<code>`)
   whose note is not in the demo.
2. The kind, from Manabi's own `classify`. A note of no kind is copied as a plain note (counted as `plain`)
   when it has no property but `tags` and no tag besides `manabi/demo`, in the properties or the text (e.g.
   `受信箱 - じゅしんばこ (Inbox)/About the Inbox`); its copy has `tags: []`.
3. Body clean-up (`demo-vault/cleanup.ts`; fenced code is never touched, links inside inline code are left
   alone, tags and Spaced Repetition comments are processed everywhere outside fenced code): links to notes
   outside the demo become their visible text, embeds of them are removed; links between demo notes stay; PDF
   and attachment links and embeds go, as do images the vault cannot copy (a line left with only a label goes
   too); inline `#manabi/demo` and stale tags go; Spaced Repetition comments (`<!--SR:…-->`) go; callouts these
   removals emptied go (a callout that had only a title keeps it). Web links stay. A `file:` link stays in the
   note, where the note scan refuses the build.
4. The strict check, from the plugin's definitions and the demo settings (`demoSettings()` in
   `demo-vault/vault.ts`, no second list): allowed properties are the kind's `AUTO_KEYS`, its template
   placeholders and, for kinds that copy them, `copyBookProperties`; allowed tags (property and kept inline
   tags) are those under the tag root `manabi/`, under the review root `fukushuu/`, the flashcard tag
   `ankikaado` and `linker-include`. A note of no kind is refused.
5. The properties are written back through Manabi's YAML port (`yamlPort`), keys in source order; YAML
   formatting (quotes, folding) is normalised, values and the body text are kept, also the blank lines after
   the frontmatter.

Every finding of every note is collected first; the build then adds the guard problems and throws once.
Nothing is written when there is any finding: the previous `manabi-demo/` stays as it was.

The build adds the repo's own notes (home note, templates, support notes, README, notices) and writes the
vault, with the images the notes embed or link and the allowlisted theme, snippets and plugins (below). The
target is emptied first; only `.obsidian/plugins/manabi/{main.js,manifest.json,styles.css}` (copied in by hand)
are kept. Before that, `writeVault` refuses the filesystem root, the home folder, the repository root, the source
vault, a folder inside it or one of its ancestors, and any non-empty directory that is not a demo vault built
by this script (it needs `.obsidian/plugins/manabi/data.json` and a `README.md` starting with
`# Manabi demo vault`). An empty or missing directory is fine; there is no force flag. The output is
deterministic (sorted paths, no timestamps besides the notes' own `created`), so a rebuild without source
changes gives a clean diff.

#### Guards (`demo-vault/guards.ts`, `demo-vault/scan.ts`)

The guards run on the built vault before it is written (and in the tests on the committed `manabi-demo/`).
They refuse: a file that is not a note, a settings file, an image a note embeds or links, or an allowlisted
theme, snippet or plugin file; a PDF; an image from a banner or cover folder; the text `banner:`,
`manabi/demo`, `kinko/`, `nihongo/`, `gakushuu/` or `goishuu/` in a note or settings file, outside web
addresses (a source URL may end in `-gakushuu/`); an `.md` that is
neither a selected note nor one the repo provides; unparsable frontmatter; or a link to a note or image that is
not in the vault. The content scan (`textFindings`, the same rules as the settings scan) refuses an e-mail
address, an absolute or `file://` path or a token shape in any note outside code blocks and inline code. A
32+ character run counts only with letters and digits, outside web links, and not when it is link text
repeating its link's path (`owner/repo`). A long hex string counts everywhere but in a web link's path (page
addresses carry hex ids); in its query or fragment it counts, as do the other token shapes anywhere. Third-party code (`main.js`, `theme.css`, …) is checked by path only.

#### When the build refuses

A refused build exits with code 1 and prints one block, every problem on its own line, prefixed with the
vault path:

```text
The demo vault has problems:
<vocab folder>/ねこ.md: property mood is not part of Manabi's vocab notes
<vocab folder>/ねこ.md: tag private/todo is not one Manabi writes
<folder>/Scratch.md: Manabi does not recognise the note as any kind
```

Fix each line in the study vault, never in `manabi-demo/`:

| Line ends with | Fix |
| --- | --- |
| `property X is not part of Manabi's <kind> notes` | Remove the property, or untag the note. A `banner*` or `sr-*` property never shows up: those are removed. |
| `tag X is not one Manabi writes` | Remove or rename the tag (property or inline) to one under `manabi/` or `fukushuu/`, `ankikaado` or `linker-include`. |
| `Manabi does not recognise the note as any kind` | Give the note its kind tag (e.g. `manabi/vocab/noun`); or, for a plain note, remove every property and tag besides `manabi/demo`; or untag it. |
| `absolute path "…"`, `email address`, `looks like …` | Remove the text, or put it in a code block or inline code if it is an example. A `file:` link is a local path: replace it with a vault link. |
| `contains “…”` | An old tag or `banner:` left in the text; remove it. |
| `neither a selected note nor one the repo provides` | A note the build did not select reached the output; report it as a bug. |
| `link to missing note “…”`, `an image no note embeds or links`, `frontmatter does not parse` | Usually a repo-authored note or a build bug; fix the note in `demo-vault/notes/` or report it. |
| `a PDF`, `an image from a banner or cover folder`, `denied: …`, `not an allowlisted …` | A file the build must not copy; report it as a bug. |
| `$.<json path>: secret-like key with a value` and the other settings findings | A plugin setting of the source vault; clear it there or adapt it in `config.ts`. |

Other stops print one message: `Refusing …` (an unsafe target or a symbolic link in the source vault's
`.obsidian/`), `… is missing: run npm run vendor` or `SHA-256 does not match` (the pinned releases),
`… has no licence entry` (a component without a notice), `… still holds values the demo must not ship` (an
adapted settings file). A successful run prints the file counts, the notes per Manabi kind, the change counts
(`property-removed: banner`, `stale-tag-removed: …`, `link-to-text`, …), the shipped components, those not
shipped with the reason, and every adapted setting.

#### Images

An image (`jpg`, `jpeg`, `png`, `gif`, `webp`, `svg`) is copied only when a demo note embeds it (`![[x.png]]`,
`![](path/x.png)`) or links it (`[[x.png]]`, `[x](path/x.png)`). It is found as Obsidian finds it: by file
name anywhere in the vault (the note's folder first), by vault path when a path is given, or for Markdown
links relative to the note; a target that leaves the vault (`../`, also percent-encoded, or `/../`) finds
nothing. Nothing below a banner or cover folder (`バナー`, `Banner`, `Cover`, `表紙`, compared in NFC) is ever
copied. The exclusion goes by folder name only: a cover image kept in an ordinary folder would ship if a demo
note embedded or linked it, so keep covers in a banner or cover folder. The image keeps its source path, so
wiki links stay as written; Markdown destinations become the vault path (`![x](<path>)`), since the note may
move. A link to a missing image is removed. Copied `icons8-*` images add an Icons8 credit to the vault README.

Some files are denied by file name, in any folder (`DENIED_FILES` in `images.ts`): they are never copied, a link
to them is treated as missing, and the guards report them with the reason if they ever appear in the vault.
Today: `RomajiEquivalents.jpg`, a screenshot of Apple's Japanese Input Method guide (copyrighted), replaced by
the generated note `Romaji input table`.

#### Theme, snippets and plugins (`demo-vault/config.ts`, `demo-vault/notices.ts`)

Shipped plugins (besides Manabi): Spaced Repetition (`obsidian-spaced-repetition`), Style Settings (`obsidian-style-settings`), Minimal Theme Settings (`obsidian-minimal-settings`), Homepage (`homepage`), Another Quick Switcher (`obsidian-another-quick-switcher`), Notebook Navigator (`notebook-navigator`).

Themes: Catppuccin (active) and Minimal; snippets: `Vault_Japanese_Icon`, `Quick_Switcher_Prefixes`.

Below the source vault's `.obsidian/` the build opens exactly these paths and nothing else (the folder holds
a plugin API key; the plugins folder is never listed). Every path segment is checked with `lstat` and the real
path must equal the vault's real path plus the relative path (`demo-vault/safefs.ts`): a symbolic link
anywhere on the way (for example `plugins/homepage -> translate`) stops the build. The same check runs on every
file `writeVault` copies, before the target is emptied. The ids are checked when the module loads (one plain
segment, not one of `NEVER_SHIP`).

- `appearance.json`, `hotkeys.json`, `themes/{Catppuccin,Minimal}/{theme.css,manifest.json}`;
- `community-plugins.json`, read to tell plugin hotkeys from core ones and never shipped;
- `snippets/{Vault_Japanese_Icon,Quick_Switcher_Prefixes}.css`;
- `plugins/<id>/{main.js,manifest.json,styles.css,data.json}` for `obsidian-spaced-repetition`,
  `obsidian-style-settings`, `obsidian-minimal-settings`, `homepage`, `obsidian-another-quick-switcher`;
- `plugins/notebook-navigator/data.json`, read for the banner only and never shipped (below).

`NEVER_SHIP` (`config.ts`) lists the plugin ids an allowlist may never name: `translate` (it holds the API key)
and the plugins the demo dropped with the author's vault (2026-11-27): `iconic`,
`supercharged-links-obsidian`, `folder-notes`, `custom-sort`, `virtual-linker`. Re-adding one needs a deliberate
edit of that list.

Code, themes and snippets are copied as they are; a plugin without `main.js` or `manifest.json` is not
shipped (the build prints why). `community-plugins.json` is `manabi` plus the shipped plugins;
`appearance.json` keeps the shipped theme and enables only the shipped snippets. Each `data.json` is adapted
and then scanned (`settingsFindings`), and the guards scan every `.obsidian/**/*.json` of the built vault
again. A finding stops the build: a value under a key whose camelCase, snake or kebab words include `key`,
`token`, `secret`, `password`, `auth`, `private`, `access`, `pat`, `credential` or `cookie` (so `apiKey`,
`private_key`, `accessToken`, but not `hotkey`); an absolute or `file:` path; an email address; or a value
shaped like a token (`sk-…`, `ghp_…`, `github_pat_…`, `xoxb-`/`xoxp-`, a JWT, 32+ hex characters, or a 32+
character run with letters and digits). Hex digests under a `…Hash` key (Manabi's template hashes) pass, and so
does the `key` of an Obsidian hotkey (`modifiers` from Mod, Ctrl, Meta, Shift, Alt, a key name of up to 16
characters, other fields only booleans). The adaptations:

- Spaced Repetition: Manabi's flashcard tag (`#ankikaado`) and separators (`:::`, `:=:`); `tagsToReview` is
  Manabi's review tag `#fukushuu` (`DemoFacts.reviewTag`), which the vocab, grammar and own notes carry; no
  bury state.
- Homepage: every homepage opens `Manabi.md`.
- Style Settings: only the sections of the shipped themes (`catppuccin-…`, `minimal-…`).
- Minimal Theme Settings: unchanged.
- Another Quick Switcher: unchanged, the author's search commands (the Kanji and Romaji searches filter the
  vault's own folders, which the demo keeps).
- `hotkeys.json`: the hotkeys of core commands and of shipped plugins; a hotkey of a source-vault plugin the
  demo does not ship (Various Complements) is removed. Every entry must be a list of hotkeys, else the build stops.

Notebook Navigator (user decision, 2026-11-19) is not in the source vault: it ships from its GitHub release
3.5.1 (`main.js`, `manifest.json`, `styles.css`, `languages.json`), pinned by SHA-256 in `demo-vault/vendor.ts`.
`npm run vendor` downloads it into `vendor/` (gitignored; a file with another hash is not saved); the build reads
it from there, checks every hash again and stops when a file is missing or differs. Its files are checked by
hash, so the guards do not scan them for secrets (its UI strings name "keys"); its `data.json` is scanned like
every other. The banner comes from the source vault's own Notebook Navigator settings: the first
`vaultProfiles[].navigationBanner` they name (today the vault logo,
`学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/画像 - がぞう (Images)/Vault Logo.jpg`) becomes the
demo's navigation banner, and that image is copied from the source vault (`demo-vault/navigator.ts`). Without
those settings, without a banner in them or when the image is missing, the demo ships no banner and the build
prints why (`not shipped: banner: …`). A banner that is no plain vault-relative path (`..`, absolute) or no
image file (jpg, jpeg, png, gif, webp, svg) stops the build, and the guards refuse one from a banner or cover
folder like any other image. The guards count the banner as a used image and report a banner the vault lacks.
The old logo snippet `Vault_Japanese_Logo.css` is no longer read. Notebook Navigator's `data.json` holds only
the banner and the author's choices (start view navigation, tooltips and indent guides on, root folder, tags and properties hidden, dates
`D MMM YYYY` / `hh:mm`, no release notes, rainbow folder text colours); the plugin fills in its defaults for everything else.

Obsidian's own settings are written by the build, not read from the source vault (`scaffoldFiles` in
`demo-vault/vault.ts`): `app.json` (properties hidden in notes, new notes in the inbox folder),
`core-plugins.json`, `page-preview.json` and `workspace.json`, the start layout (`demo-vault/workspace.json`:
Notebook Navigator in the left sidebar, the right sidebar collapsed; Obsidian rewrites it when the vault is
opened, the mobile layout stays ignored). To change them, try the change in `npm run demo:open -- --keep`,
then carry the values into `vault.ts` (or, for Notebook Navigator, `USER_SETTINGS` in `demo-vault/navigator.ts`)
and rebuild; an edit in `manabi-demo/` is gone with the next build.
`--vendor <dir>` reads the releases from another folder without checking the pins (only for the golden
fixture's synthetic plugin, `test/fixtures/demo/vendor`).

`THIRD-PARTY-NOTICES.md` lists name, version, repository (at the version's tag),
licence and copyright of each shipped theme and plugin, followed by its upstream LICENSE text, kept in
`demo-vault/licenses/`. The repositories come from `obsidianmd/obsidian-releases`
(`community-plugins.json`, `community-css-themes.json`); a component without a licence entry is never
shipped. Licences (checked 2026-11-17, Notebook Navigator 2026-11-20, Another Quick Switcher 2026-11-28): MIT, except Style Settings and Notebook
Navigator (GPL-3.0; the notices point to their source at the shipped tag; shipping Style Settings was approved
by the user on 2026-11-17, Notebook Navigator came with the decision of 2026-11-19). The notices also credit the
vault icon embedded in `Vault_Japanese_Icon.css` and the logo image as the author's own work ("© the author,
included with permission"). The root `.gitignore` re-includes the plugins' `main.js` and `data.json`;
`manabi-demo/.gitignore` keeps ignoring Manabi's own hand-copied files.

#### Support notes

Of the source's notes below `サポート - (Support)/` only the selected ones in its documentation folder are copied
(e.g. `Design Decisions`, `Folder Structure`, `Naming Conventions`, `Manabi vs Gakushuu`; plain notes). The repo-authored notes in
`demo-vault/notes/` (`How-To AI Prompt`, written for Manabi's property names, and `How to use Manabi`) go to
`サポート - (Support)/ドキュメント - (Documentation)/`; links in them to notes the source does not provide
become text. Edit them there, not in `manabi-demo/`. Demo notes may link these notes.

`Romaji input table` is generated (`demo-vault/romaji-table.ts`): the kana layout (rows あ…ん; base, voiced,
semi-voiced, yōon, small and extended kana) is fixed, and the inputs per kana come from running Manabi's
`kanaAssist` (`src/core/romaji.ts`) over generated candidates, so the table always matches Manabi. Tests
check that every listed input turns into its kana. `romajiGaps()` compares Manabi with the macOS romaji
input table as commonly documented and must stay empty (a test checks it). Kana assist added the
macOS inputs `wyi` (ゐ), `wye` (ゑ), `hwa`/`hwi`/`hwe`/`hwo` (ふぁ…ふぉ) and `dzu` (づ) on 2026-11-17.

#### Modules and tests

Modules (`demo-vault/`): `build.ts` (read, select, build, write), `copy.ts` (removals, strict check, YAML
port), `cleanup.ts` (body clean-up), `scan.ts` (string rules of the note and settings scans), `guards.ts`,
`images.ts` (embedded and linked images), `config.ts` (theme, snippets, plugins, settings), `notices.ts`
(licences), `vault.ts` (Manabi's data.json, templates, home note, README, support notes), `markdown.ts`,
`report.ts` (change counts), `links.ts` (the link check), `navigator.ts` (Notebook Navigator
settings and banner), `vendor.ts` (pinned releases), `safefs.ts`, `cli.ts`, `romaji-table.ts`. Tests:
`test/scripts/demo-vault/`; refusals (foreign property or tag, secret text, unselected note) are unit tests,
the golden fixture (synthetic Manabi-format notes with removal decoys) is `test/fixtures/demo/vault` →
`test/fixtures/demo/expected`. After changing the build, rebuild the expected vault with
`npm run demo:build -- --vault test/fixtures/demo/vault --out test/fixtures/demo/expected --vendor test/fixtures/demo/vendor`
and review its diff.

## check-demo-links

```bash
npm run demo:check-links                     # manabi-demo/
npm run demo:check-links -- --vault <dir>
```

Lists every external http(s) link in the vault's notes (outside code), checks each once with HEAD, falling
back to GET when HEAD is refused or fails, with a 10 s timeout and four requests at a time, and prints the
dead and redirected links per note and a summary. Requests carry the User-Agent `manabi-demo-link-check/1.0`;
response bodies are cancelled unread. It only reports and exits 0. It is not part of
`demo:build`, which stays deterministic and offline. A 429 means the site rate-limited the check, not
necessarily a dead link.
