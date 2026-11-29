# Installation

This page is for anyone who wants to try or use Manabi: at the end you have Manabi installed and turned on, either in
your own vault or in the demo vault.

Manabi requires Obsidian 1.15.0 or later (desktop or mobile).

## Where to try Manabi first

Manabi creates folders, templates and a home note in the vault you use it in. It never overwrites existing files, but
you may prefer to see it first without touching your notes. You have three options:

- **Try it in a new, empty vault.** Create a vault just for testing, install Manabi there, and follow
  [Getting started](getting-started.md).
- **Use a vault just for your Japanese study.** Manabi's folders and notes then do not mix with your other notes.
- **Open the demo vault first.** It shows Manabi with notes and a set of plugins that work well with it. See
  [The demo vault](#the-demo-vault) below.

## Community plugins

1. Open Obsidian Settings → Community plugins
2. Search for "Manabi"
3. Install and enable

## Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the
   [latest release](https://github.com/MMoMM-org/obsidian-manabi/releases/latest)
2. Create folder `<vault>/.obsidian/plugins/manabi/`
3. Copy the downloaded files into that folder
4. Restart Obsidian and enable Manabi under Settings → Community plugins

## BRAT (beta)

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat)
2. Add beta plugin: `MMoMM-org/obsidian-manabi`
3. Enable Manabi under Settings → Community plugins

Community plugins can only be installed and enabled while Obsidian's **Restricted mode** is off (Settings → Community
plugins).

## Check that it works

Manabi works when, right after you enable it, it offers to set up the vault, and **New vocab** in the command palette
opens the vocab form. If the setup offer does not appear, run **Initialize vault** from the command palette. For
other problems, see [Troubleshooting](troubleshooting.md).

## The demo vault

The demo vault is a sample vault with vocabulary, grammar, collections, two textbooks (Genki, Marugoto) with chapters
and a few personal notes, all in Manabi's note format. It is already set up for Manabi (folders, templates and the home
note `Manabi.md`).

It comes with the Catppuccin theme and these community plugins, already turned on: Spaced Repetition, Style Settings,
Minimal Theme Settings, Homepage, Another Quick Switcher and Notebook Navigator. Manabi of the same release is already
installed in it. The demo vault is a separate vault, so your notes stay untouched.

To open the demo vault:

1. Download `manabi-demo.zip` from the
   [latest release](https://github.com/MMoMM-org/obsidian-manabi/releases/latest/download/manabi-demo.zip) and unzip it.
2. In Obsidian, open the `Manabi demo` folder as a vault (**Open folder as vault**).
3. When Obsidian asks whether you trust the author of this vault, choose **Trust author and enable plugins**, so
   that its community plugins and Manabi are turned on.

Start with the note `How to use Manabi` in the folder `サポート - (Support)/ドキュメント - (Documentation)`.

## Next

- [Getting started](getting-started.md): set up your vault and create your first notes.
