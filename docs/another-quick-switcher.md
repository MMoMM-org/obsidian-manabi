# Another Quick Switcher

This guide is for Manabi users who open notes with the
[Another Quick Switcher](https://community.obsidian.md/plugins/obsidian-another-quick-switcher) plugin: at the end you
can find a note by its file name, its aliases, its romaji and its meaning, with a hotkey for each search.

The demo vault comes with this setup (Another Quick Switcher 14.9.0). Another Quick Switcher is not required; Manabi
works without it.

## What Manabi writes that you can search

- **File name and aliases.** A vocab note is named after the word, and Manabi writes its reading, kanji forms and verb
  or adjective forms as aliases. A plain file name search therefore finds 食べる by たべる or 食べた too.
- **Properties.** Romaji and meanings are properties, not aliases, so they need a search over properties. The ones
  worth searching are:

| Property | Notes that have it |
|----------|--------------------|
| `romaji` | Vocab |
| `meaning_en`, `meaning_native` | Vocab, kanji |
| `on_readings`, `kun_readings` | Kanji |
| `description` | All note types (the meaning, for a kanji) |
| `pattern` | Grammar |

Grammar notes have no `romaji`; their `description` and `pattern` make them findable by content. Use the property
names exactly as written here; see [Note kinds](note-kinds.md#properties-and-tags) for all properties.

## The searches of the demo vault

Another Quick Switcher calls each search a search command. The demo vault has these:

| Search command | Prefix | Hotkey (macOS) | Searches | Limited to |
|----------------|--------|----------------|----------|------------|
| File name fuzzy search | none | Cmd+O | File name and aliases, fuzzy | none |
| File name search | `:f ` | | File name and aliases | none |
| Recent search | `:e ` | | File name and tags | none |
| Landmark search | `:l ` | | File name, tags, headings and links | none |
| Kanji Search | `:k ` | Cmd+Shift+K | File name, aliases and `on_readings`, `kun_readings`, `meaning_en`, `meaning_native` | The kanji folder |
| Romaji Search | `:r ` | Cmd+Shift+R | File name, aliases and `romaji`, `meaning_en`, `meaning_native`, `description`, `pattern` | The folder that holds the vocab, kanji, grammar and collection folders |

On Windows and Linux, Cmd is Ctrl. In the demo vault, Cmd+O opens File name fuzzy search and Obsidian's own quick
switcher has no hotkey.

![Another Quick Switcher's Romaji Search: the query arigatou finds the vocab note ありがとう in the vocabulary folder, with its description below the title and a line listing the search prefixes at the bottom](images/quick-switcher-romaji.png)

*Romaji Search: typing arigatou finds ありがとう by its `romaji` property.*

## Searching by romaji and kanji

- **By word, reading or form:** press Cmd+O and type the word in Japanese, its reading or one of its forms.
- **By romaji or meaning:** press Cmd+Shift+R and type the romaji (`arigatou`) or a meaning (`thank`). This also
  finds grammar notes by their pattern and description.
- **A kanji by reading or meaning:** press Cmd+Shift+K and type an on or kun reading (`ガク`, `まなぶ`) or a meaning
  (`learn`).
- **With a prefix:** in any search, start the query with a prefix such as `:r ` (colon, letter, space) to switch to
  that search command.

Prefixes need half-width characters. With a Japanese input method on, `:k ` becomes `：ｋ　` and the search stays in
the current command. Another Quick Switcher also splits search terms only at half-width spaces. Switch the input
method to direct input for the prefix, or use the hotkeys, which avoid both.

## Set it up in your vault

1. Install and enable Another Quick Switcher from **Settings → Community plugins**.
2. In **Settings → Another Quick Switcher**, add a search command for each search you want, or copy the demo vault's
   commands (below). For a property search, select **Property** under **Search by** (`searchBy.property`) and enter
   the property names exactly as Manabi writes them in **Keys of the property to search** (`keysOfPropertyToSearch`;
   see [What Manabi writes that you can search](#what-manabi-writes-that-you-can-search)).
3. Limit the Kanji and Romaji searches to your folders with **Include path patterns**
   (`includePrefixPathPatterns`): the kanji folder, and the folder that holds your vocab, kanji, grammar and
   collection folders (the folder names are under [Settings → Folders](configuration.md#folders)).
4. Set the hotkeys in **Settings → Hotkeys**: search for the command's name, for example "Romaji Search".

To copy the demo vault's commands, take the `searchCommands` entries from the demo vault's
`.obsidian/plugins/obsidian-another-quick-switcher/data.json` into the same file in your vault and change the
include path patterns (`includePrefixPathPatterns`) to your folder names. The demo vault uses Manabi's default folder
names. Another Quick Switcher reads this file when it loads, so restart Obsidian afterwards.

Things to know about the hotkeys:

- **A hotkey follows the command's name.** Obsidian stores the hotkey under a command id made from the search
  command's name (Romaji Search becomes `obsidian-another-quick-switcher:search-command_romaji-search`). Rename the
  search command and its hotkey is lost; set it again.
- **Various Complements uses Cmd+Shift+R.** If you use the Various Complements plugin, it binds Cmd+Shift+R to
  "Reload custom dictionaries" by default. Remove that hotkey in **Settings → Hotkeys**, or choose another one for the
  Romaji Search.

## Show the prefixes in the switcher

Another Quick Switcher has no setting to list your prefixes. The demo vault adds a line below the switcher's hotkey
guide with a CSS snippet, `.obsidian/snippets/Quick_Switcher_Prefixes.css`:

```css
.another-quick-switcher__modal-prompt .prompt-instructions::after {
  content: ":e recent · :f file name · :l landmark · :k kanji (⇧⌘K) · :r romaji, meaning (⇧⌘R)";
  flex-basis: 100%;
  margin-top: 4px;
  text-align: center;
  color: var(--text-muted);
  font-size: var(--font-ui-smaller);
}
```

Copy it into your vault's `.obsidian/snippets/` folder and turn it on under **Settings → Appearance → CSS snippets**.
Change the text when your prefixes or hotkeys differ.

## Next

- [Note kinds](note-kinds.md): every property Manabi writes, per note type.
- [Settings](configuration.md): the folder names your searches are limited to.
