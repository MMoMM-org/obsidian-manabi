# Manual device checklist (T7.5)

Some acceptance criteria can only be checked by hand on a real device (SDD ADR-14):

- **AC-18.1:** IME composition never submits a form.
- **AC-18.3:** the mobile layout works with the on-screen keyboard.
- **AC-18.4:** every feature runs on mobile.

Record each run as one row in [`results.md`](results.md) with the device, the Obsidian version,
`pass` or `fail` plus a short note, and the date (`YYYY-MM-DD`). Keep earlier rows as history.

The devices for this release are a Mac with the Japanese IME and an iPhone or iPad. Android and
Windows are out for this release (decision 2026-11-12).

Time: about 60–75 minutes in total. Setup takes about 15 minutes, the Mac IME check about
10 minutes, and the iOS checks about 35–50 minutes.

## Setup (once)

1. **Use the repo's dev vault `test/Manabi-Test`**, never your study vault. On the Mac open
   `test/Manabi-Test` in Obsidian (Open folder as vault) and trust the author.
2. **Turn on Obsidian Sync** for that vault, as a new remote vault.
   1. Under Settings → Sync, turn on "Installed community plugins" and "Active community plugin
      list".
   2. Turn on "Main settings" and "Appearance" too, so the iPhone gets the same setup.
3. **Install the plugin build on the Mac:**
   1. In the repo, run `npm run build`. It deploys `main.js`, `manifest.json` and `styles.css`
      into `test/Manabi-Test/.obsidian/plugins/manabi/` (no copying by hand).
   2. In Obsidian, go to Settings → Community plugins, turn off restricted mode and turn on
      Manabi.
4. **Fill the vault:**
   1. In the repo, run `npm run vault:seed`: it writes sample vocab, kanji, grammar, book,
      chapter, collection and home notes into `test/Manabi-Test` and keeps every file that exists
      (`--dry-run` lists first). Then the views and the side panel have content to show.
   2. Run the command "Manabi: Initialize vault" and click Create, so the templates exist.
   3. Add one exercise and one example sentence of your own if they are missing.
5. **Get the vault onto the iPhone:**
   1. Install Obsidian from the App Store.
   2. Create a new vault, choose Sync, and connect it to the remote vault.
   3. Wait until the plugin and settings have synced.
   4. On the iPhone, under Settings → Community plugins, turn off restricted mode if asked and
      check that Manabi is on.
6. **Note the versions** for the results rows:
   - the Obsidian version (Settings → General);
   - iOS and the device model;
   - macOS.

After a new plugin build (`npm run build`), let Sync carry it over. On the iPhone, reload the
plugin: turn it off and on, or restart Obsidian.

## A. Mac: Japanese IME (AC-18.1), about 10 minutes

Use the macOS Japanese input source (Romaji input, Kana conversion). Use the keyboard only; a
mouse click submits as usual.

1. Open "Manabi: New vocab".
2. Click into the **Word** field.
3. Type `taberu`. You see an underlined composition (たべる). Press **Enter** to accept the
   candidate.
   - Pass: the composition becomes たべる or 食べる, and the form stays open.
4. Compose again (for example `gakusei` → 学生) and press **Cmd+Enter** **while the composition
   is still underlined**.
   - Pass: the composition is accepted or stays; the form does **not** submit.
5. Accept the composition with Enter, then press **Cmd+Enter** right away.
   - Pass: the form submits now. That is correct, because the composition is finished.
   - This is the real Cmd+Enter that CDP cannot send on macOS, so only you can check it.
6. Repeat steps 2–3 in every text field of these forms:
   - vocab: Word, Reading, Kanji form, English, Description;
   - kanji: Kanji, Meaning, the On'yomi and Kun'yomi rows;
   - grammar;
   - collection;
   - book, chapter and exercise;
   - "Add example sentence": Japanese, Reading, English.
   - Pass: no form submits on a candidate Enter.
7. Record **one row**: `AC-18.1 | … | macOS, Japanese IME`.

## B. iPhone or iPad: Japanese keyboards (AC-18.1), about 10 minutes

Add the keyboards under iOS Settings → General → Keyboard → Keyboards: **Japanese – Kana** and
**Japanese – Romaji**.

1. Open "New vocab". On the phone that is the ribbon or menu, "New Manabi note…", Vocab.
2. **Kana keyboard:**
   1. In Word, type たべる with flicks.
   2. Pick 食べる from the candidate bar, or press the confirm key (確定 / Return) on the
      keyboard.
   - Pass: the form stays open and the word is accepted.
3. **Romaji keyboard:**
   1. Type `gakusei`.
   2. Confirm the candidate 学生 with Return.
   - Pass: no submit.
4. Repeat steps 2–3 briefly in Reading, English and the example-sentence form's Japanese field.
5. Record **two rows**:
   - `AC-18.1 | … | iOS, Japanese Kana keyboard`
   - `AC-18.1 | … | iOS, Japanese Romaji keyboard`

## C. iPhone or iPad: mobile layout (AC-18.3), about 10 minutes

On a phone if you have one; an iPad also counts but shows less of the phone layout.

1. Open each form: vocab, kanji, grammar, collection, note, book, chapter, exercise, example
   sentence.
2. Tap into the first field so that the **on-screen keyboard** comes up.
   - **Create** (or Save or Insert) and **Cancel** stay visible above the keyboard.
   - The optional fields are collapsed under "More".
   - Every button, toggle and chip is easy to hit. The guide is a fingertip: about 44 px, roughly
     7 mm.
3. Scroll through a long form (vocab, verb type) with the keyboard up.
   - Nothing hides behind the keyboard, and you can reach the last field.
4. Record **one row**: `AC-18.3 | … | iOS, <device>`.

## D. iPhone or iPad: every feature (AC-18.4), about 15–25 minutes

Tick each item. Any red error notice, frozen screen or missing button is a `fail`; describe it
briefly in the Result cell.

- [ ] Create one note of each type: vocab (with kanji and the kanji note toggle), kanji, grammar,
      collection, note, book, chapter, exercise.
- [ ] Add example sentence, from the side panel or the command.
- [ ] Edit vocab: change the meaning and Save. Change the word: the note is renamed and the links
      follow.
- [ ] Views: open a vocab note (forms table), a chapter note (lists), a book note (chapters) and
      the home note (counts, "Continue with", "Recently changed").
- [ ] Side panel: it shows "This note" for vocab, chapter and other notes, and its buttons work.
- [ ] Automatic links: in a note with a vocab word, the word is linked in Live Preview and in
      Reading view. Tapping it opens the vocab note.
- [ ] Settings: open Manabi's settings and change one toggle and one text field; the change
      sticks after you leave and reopen. Settings search finds "Tag root".
- [ ] Templates page: the statuses are shown, and "Validate templates" works.
- [ ] No feature is missing compared with the Mac. The plugin must not use any desktop-only API.
- Record **one row**: `AC-18.4 | … | iOS, <device>`.

## E. Timing (KPI, optional, not counted for an AC)

These are indicators, not gates. Write them in the second table in `results.md`.

- **KPI:** create 10 vocab notes with kanji on the Mac, each including a quick review of the
  suggestions.
  - Target: ≤ 30 s per note.
  - Note the average and the slowest.
- **Phone speed:** on the iPhone, a rough feel only.
  - Does the index finish quickly after start (target < 5 s on a large vault)?
  - Does scrolling a long note with automatic links stay smooth?
  - The measured 5k-note numbers come from the desktop perf run (T7.4).
