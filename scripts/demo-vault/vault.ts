/**
 * The demo vault's own files (scripts/README.md, "build-demo-vault"): Obsidian
 * config, Manabi's data.json, the templates and the home note exactly as
 * "Initialize vault" writes them, the vault README and .gitignore. Dev-only.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { HOME_NOTE_NAME } from "../../src/core/init";
import { joinPath } from "../../src/core/plan";
import { defaultData, type ManabiData, type Settings } from "../../src/core/settings";
import { renderTemplate } from "../../src/core/template/engine";
import { syncHash } from "../../src/core/template/hash";
import type { TemplateId } from "../../src/core/types";
import { guardedYaml, type Yaml } from "../../src/core/yaml";
import { PROPERTY_RULES, TEMPLATE_IDS, defaultTemplateText, placeholdersFor } from "../../src/services/TemplateCatalogue";
import type { Component } from "./config";
import { NAVIGATOR_ID } from "./navigator";
import { NOTICES_FILE } from "./notices";
import { ROMAJI_TABLE_TITLE, romajiTableNote } from "./romaji-table";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.resolve(HERE, "../../src/assets/templates");
const NOTES_DIR = path.join(HERE, "notes");
/** Source notes below it are not copied; the repo-authored notes go to its documentation folder. */
export const SUPPORT_FOLDER = "サポート - (Support)";
export const DOCUMENTATION_FOLDER = `${SUPPORT_FOLDER}/ドキュメント - (Documentation)`;
export const PLUGIN_DIR = ".obsidian/plugins/manabi";
/** Files the user copies in from `npm run build`; the build never writes or removes them. */
export const PLUGIN_FILES = ["main.js", "manifest.json", "styles.css"].map((f) => `${PLUGIN_DIR}/${f}`);

/** Obsidian's parseYaml / stringifyYaml stand-in, with Manabi's scalar quoting guard. */
export const yamlPort: Yaml = guardedYaml({ parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) });

/** Manabi's defaults with German as the native language: the demo notes' meanings and descriptions are German. */
export function demoSettings(): Settings {
	const settings = defaultData().settings;
	settings.languages = { english: true, native: "de", preferNativeDescription: true };
	settings.icons = { ...settings.icons, native: "🇩🇪" };
	return settings;
}

/** The default text of every template: generated help header plus the bundled body. */
export function defaultTemplates(): Record<TemplateId, string> {
	const out = {} as Record<TemplateId, string>;
	for (const id of TEMPLATE_IDS) out[id] = defaultTemplateText(id, readFileSync(path.join(TEMPLATE_DIR, `${id}.md`), "utf8"));
	return out;
}

function json(value: unknown): string {
	return `${JSON.stringify(value, null, 2)}\n`;
}

/** data.json after "Initialize vault": the templates' written hashes recorded, `initState` done. */
export function demoData(settings: Settings, templates: Readonly<Record<TemplateId, string>>): ManabiData {
	const data = defaultData();
	data.settings = settings;
	data.initState = "done";
	for (const id of TEMPLATE_IDS) data.templates.entries[id] = { writtenHash: syncHash(templates[id]), skippedHashes: [] };
	return data;
}

/** The home note as Initialize renders it from the home template. */
function homeNote(templates: Readonly<Record<TemplateId, string>>, yaml: Yaml): string {
	return renderTemplate({ template: templates.home, values: {}, placeholders: placeholdersFor("home"), systemKeys: [], rules: PROPERTY_RULES, yaml }).text;
}

const GITIGNORE = `# Plugin files copied in from \`npm run build\` (see README.md)
.obsidian/plugins/manabi/main.js
.obsidian/plugins/manabi/manifest.json
.obsidian/plugins/manabi/styles.css

# Obsidian's mobile workspace state and trash (the desktop layout ships)
.obsidian/workspace-mobile.json
.trash/
`;

/** First line of the vault README; with data.json it marks a directory as a demo vault this build may replace. */
export const README_TITLE = "# Manabi demo vault";

/** Third-party plugins and theme as the README lists them. */
export interface ReadmeFacts {
	/** Shipped components (from config.ts). */
	components: readonly Component[];
	/** Copied images (vault paths). */
	images: readonly string[];
	/** Shipped CSS snippets (names). */
	snippets: readonly string[];
	/** The logo image Notebook Navigator shows as its banner, when shipped. */
	logo?: string | null;
}

const ICONS8 = /(?:^|\/)icons8-[^/]+$/;

/** The vault README: what the vault is, the shipped plugins and theme, where Manabi's own files come from. */
export function readmeText({ components, images, snippets, logo = null }: ReadmeFacts): string {
	const plugins = components.filter((c) => c.kind === "plugin");
	const themes = components.filter((c) => c.kind === "theme");
	const list = (cs: readonly Component[]): string => cs.map((c) => `- ${c.name || c.id} ${c.version}`).join("\n");
	const thirdParty =
		components.length === 0
			? ""
			: `
## Installed plugins and theme

The vault comes with these community plugins and themes, unchanged ${origin(plugins)}, with settings
adapted to the demo. Their licences are in \`${NOTICES_FILE}\`.

Plugins (enabled):

${list(plugins)}

Themes (${themes[0]?.name ?? "none"} is active):

${list(themes)}
${navigatorText(plugins, logo)}${snippetText(snippets)}`;
	const attribution = images.some((p) => ICONS8.test(p))
		? `
## Image credits

Flag icons by [Icons8](https://icons8.com).
`
		: "";
	return `${README_TITLE}

A sample vault for the [Manabi](https://github.com/MMoMM-org/obsidian-manabi) Obsidian plugin: vocabulary,
grammar, collections, two textbooks (Genki, Marugoto) with chapters and a few personal notes, all in
Manabi's note format. The vault is already initialised (folders, templates, home note \`Manabi.md\`).
Start with \`How to use Manabi\` in \`${DOCUMENTATION_FOLDER}\`.

The notes are generated by \`npm run demo:build\` (\`scripts/build-demo-vault.ts\`) from the author's
study vault. Do not edit them here: a rebuild replaces every file except Manabi's plugin files below.
${thirdParty}
## Manabi in this vault

The \`manabi-demo.zip\` of each release
(https://github.com/MMoMM-org/obsidian-manabi/releases/latest) contains this vault with Manabi of that
release installed: unzip it, open the \`Manabi demo\` folder as a vault in Obsidian and trust its plugins.

In the repository, Manabi's own files are not included. To add them by hand:

1. In the plugin repository, run \`npm install\` and \`npm run build\`.
2. Copy \`main.js\`, \`manifest.json\` and \`styles.css\` from the repository root into
   \`manabi-demo/.obsidian/plugins/manabi/\` (next to \`data.json\`).
3. Open \`manabi-demo\` as a vault in Obsidian, trust the vault's plugins and enable Manabi
   under Settings → Community plugins if it is not enabled yet.

The copied files are ignored by git (\`.gitignore\`); the other plugins' files are committed.
${attribution}`;
}

const SNIPPET_PURPOSE: Readonly<Record<string, string>> = {
	Vault_Japanese_Icon: "the vault icon next to the vault name",
	Quick_Switcher_Prefixes: "Another Quick Switcher's search prefixes and hotkeys below its hotkey guide",
};

function origin(plugins: readonly Component[]): string {
	return plugins.some((c) => c.id === NAVIGATOR_ID) ? "from the author's vault (Notebook Navigator from its release)" : "from the author's vault";
}

function navigatorText(plugins: readonly Component[], logo: string | null): string {
	if (!plugins.some((c) => c.id === NAVIGATOR_ID)) return "";
	const banner = logo === null ? "" : ` and shows the vault logo (\`${logo}\`) as its banner`;
	return `\nNotebook Navigator replaces the file explorer${banner}.\n`;
}

function snippetText(snippets: readonly string[]): string {
	if (snippets.length === 0) return "";
	const lines = snippets.map((s) => `- \`${s}\`: ${SNIPPET_PURPOSE[s] ?? "a CSS snippet"}`);
	return `\nCSS snippets (enabled):\n\n${lines.join("\n")}\n`;
}

/** Repo-authored support notes (`notes/`) and the generated romaji input table, placed into the documentation folder; sorted by name. */
export function documentationNotes(): Map<string, string> {
	const authored = readdirSync(NOTES_DIR)
		.filter((f) => f.endsWith(".md"))
		.map((f): [string, string] => [f, readFileSync(path.join(NOTES_DIR, f), "utf8")]);
	const notes: Array<[string, string]> = authored.map(([f, text]) => [`${DOCUMENTATION_FOLDER}/${f}`, text]);
	const table = romajiTableFile();
	notes.push([table.path, table.text]);
	notes.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	return new Map(notes);
}

/** The generated romaji input table: vault path and text. */
export function romajiTableFile(): { path: string; text: string } {
	return { path: `${DOCUMENTATION_FOLDER}/${ROMAJI_TABLE_TITLE}.md`, text: romajiTableNote() };
}

/** The inbox folder of the author's vault; its note `About the Inbox` comes into the demo with the selected notes. */
const INBOX_FOLDER = "受信箱 - じゅしんばこ (Inbox)";

/** The demo's Obsidian settings (set by the author in the demo, 2026-11-27): properties hidden in notes, new notes in the inbox. */
const APP_SETTINGS = { propertiesInDocument: "hidden", newFileLocation: "folder", newFileFolderPath: INBOX_FOLDER } as const;

/** The demo's core plugins, as Obsidian writes them (set by the author in the demo, 2026-11-27). */
const CORE_PLUGINS = {
	"file-explorer": true,
	"global-search": true,
	switcher: true,
	graph: true,
	backlink: true,
	canvas: true,
	"outgoing-link": true,
	"tag-pane": true,
	footnotes: false,
	properties: true,
	"page-preview": true,
	"daily-notes": true,
	templates: true,
	"note-composer": true,
	"command-palette": true,
	"slash-command": false,
	"editor-status": true,
	bookmarks: true,
	"zk-prefixer": false,
	"random-note": false,
	outline: true,
	"word-count": true,
	slides: false,
	"audio-recorder": false,
	workspaces: false,
	"file-recovery": true,
	publish: false,
	sync: true,
	bases: true,
	webviewer: false,
} as const;

/** Page preview's settings (set by the author in the demo, 2026-11-27). */
const PAGE_PREVIEW = { editor: false } as const;

/** The start layout, Obsidian's `workspace.json` as the author arranged it in the demo (2026-11-28), without its recent files. */
const WORKSPACE = readFileSync(path.join(HERE, "workspace.json"), "utf8");

/** The vault's own files besides the notes, the README and the third-party config, by vault-relative path. */
export function scaffoldFiles(settings: Settings, templates: Readonly<Record<TemplateId, string>>, yaml: Yaml): Map<string, string> {
	const files = new Map<string, string>([
		[".gitignore", GITIGNORE],
		[".obsidian/app.json", json(APP_SETTINGS)],
		[".obsidian/core-plugins.json", json(CORE_PLUGINS)],
		[".obsidian/page-preview.json", json(PAGE_PREVIEW)],
		[".obsidian/workspace.json", WORKSPACE],
		[`${PLUGIN_DIR}/data.json`, json(demoData(settings, templates))],
		[joinPath(settings.folders.home, HOME_NOTE_NAME), homeNote(templates, yaml)],
	]);
	for (const id of TEMPLATE_IDS) files.set(joinPath(settings.folders.templates, `${id}.md`), templates[id]);
	return files;
}
