/**
 * One demo note of the study vault → one note of the demo vault
 * (scripts/README.md, "build-demo-vault"; spec 003 ADR-1 to ADR-4). The source
 * is already in Manabi's format, so the note is copied: banner and Spaced
 * Repetition properties, the demo tag and stale book, chapter and collection
 * tags are removed; then the strict check refuses properties and tags Manabi
 * does not write and notes of no kind, taken from the plugin's own definitions
 * (a plain note, with no kind and nothing besides the demo tag, is copied);
 * the body is cleaned and the properties are written back with Manabi's YAML
 * port. Pure: no file access. Dev-only.
 */

import type { PluginShim } from "../../src/adapters/PluginShim";
import { reviewRoot } from "../../src/adapters/SrSettings";
import { LINKER_INCLUDE_TAG, PROP, bookTag, chapterTag, collectionTag, frontmatterList } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import { nk, tagKey } from "../../src/core/text";
import type { KindId } from "../../src/core/types";
import type { Yaml } from "../../src/core/yaml";
import { classify, registry } from "../../src/kinds/registry";
import { AUTO_KEYS, placeholdersFor } from "../../src/services/TemplateCatalogue";
import { cleanBody, type CleanContext } from "./cleanup";
import type { ImageIndex } from "./images";
import type { Counter } from "./report";

/** No other plugin is installed: the build reads only Manabi's own settings (e.g. for the review root). */
export const NO_PLUGINS: PluginShim = { isEnabled: () => false, getPlugin: () => null, canOpenPluginSettings: () => false, openPluginSettings: () => false };

/** The property tag that selects a note of the study vault for the demo; it never ships. */
export const DEMO_TAG = "manabi/demo";

export interface SourceNote {
	/** Vault-relative, NFC. */
	path: string;
	/** File name without `.md`, NFC. */
	title: string;
	fm: Readonly<Record<string, unknown>>;
	body: string;
}

/** What the demo vault holds: note names and the code tags whose note is in it. */
export interface DemoIndex {
	/** `nk` keys of the names of the selected and the repo-provided notes. */
	names: Set<string>;
	/** `tagKey`s of the book, chapter and collection tags (and review chapter tags) that have a note in the demo. */
	tags: Set<string>;
}

export interface CopyEnv {
	settings: Settings;
	demo: DemoIndex;
	/** The source vault's images; the ones the notes embed are copied. */
	images: ImageIndex;
	yaml: Yaml;
	counts: Counter;
}

/** A Manabi kind, or `plain`: a note of no kind with no property and no tag besides the demo tag (e.g. the inbox note). */
export type DemoKind = KindId | "plain";

export type CopiedNote = { path: string; text: string; kind: DemoKind } | { path: string; findings: string[] };

const BANNER = /^banner/;
const REVIEW_DATA = /^sr-/;
const LEADING_BLANKS = /^\n*/;

/** The selected notes' names (plus `extraNames`) and the code tags of their books, chapters and collections. */
export function demoIndex(notes: readonly SourceNote[], extraNames: Iterable<string>, settings: Settings): DemoIndex {
	const names = new Set([...notes.map((n) => n.title), ...extraNames].map(nk));
	const tags = new Set(notes.flatMap((n) => codeTagsOf(n, settings)).map(tagKey));
	return { names, tags };
}

/** The code tags a book, chapter or collection note stands for. */
function codeTagsOf(note: SourceNote, settings: Settings): string[] {
	const root = settings.tagRoot;
	const code = (key: string): string | null => {
		const v = note.fm[key];
		return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
	};
	const kind = classify({ path: note.path, tags: frontmatterList(note.fm[PROP.tags]) }, settings);
	const book = code(PROP.bookCode);
	const chapter = code(PROP.chapterCode);
	const coll = code(PROP.collectionCode);
	if (kind === "book" && book !== null) return [bookTag(root, book)];
	if (kind === "collection" && coll !== null) return [collectionTag(root, coll)];
	if (kind !== "chapter" || chapter === null) return [];
	const review = reviewRoot(settings, NO_PLUGINS).tag;
	return [chapterTag(root, chapter), ...(review === null ? [] : [`${review}/chapter/${chapter.toLowerCase()}`])];
}

/**
 * Whether a key is a property of the kind's notes: `AUTO_KEYS` (`x*` matches by
 * prefix, entries with a space describe tags and are skipped), the kind's
 * placeholders, and `copyBookProperties` for the kinds that copy them.
 */
export function allowedProperties(kind: KindId, settings: Settings): (key: string) => boolean {
	const entries = AUTO_KEYS[kind].filter((k) => !k.includes(" "));
	const exact = new Set([...entries.filter((k) => !k.endsWith("*")), ...placeholdersFor(kind).map((p) => p.name)]);
	if (registry.get(kind, settings)?.context.copyBookProperties === true) for (const k of settings.copyBookProperties) exact.add(k);
	const prefixes = entries.filter((k) => k.endsWith("*")).map((k) => k.slice(0, -1));
	return (key) => exact.has(key) || prefixes.some((p) => key.startsWith(p));
}

/** Under the tag root, under the review root, the flashcard tag or `linker-include`. */
export function isManabiTag(tag: string, settings: Settings): boolean {
	const key = tagKey(tag);
	const review = reviewRoot(settings, NO_PLUGINS).tag;
	const under = (root: string): boolean => key.startsWith(tagKey(`${root}/`)) && key.length > tagKey(root).length + 1;
	return under(settings.tagRoot) || (review !== null && under(review)) || key === tagKey(settings.flashcards.tag) || key === LINKER_INCLUDE_TAG;
}

/** A book, chapter, collection or review chapter tag whose note is not in the demo. */
function isStaleTag(tag: string, env: CopyEnv): boolean {
	const key = tagKey(tag);
	const root = env.settings.tagRoot;
	const review = reviewRoot(env.settings, NO_PLUGINS).tag;
	const prefixes = [`${root}/book/`, `${root}/chapter/`, `${root}/collection/`, ...(review === null ? [] : [`${review}/chapter/`])].map(tagKey);
	return prefixes.some((p) => key.startsWith(p) && key.length > p.length) && !env.demo.tags.has(key);
}

/** The demo note, or every finding of the strict check (each names the note). */
export function copyNote(note: SourceNote, env: CopyEnv): CopiedNote {
	const fm = stripProperties(note.fm, env);
	const tags = keptTags(frontmatterList(fm[PROP.tags]), env);
	if (PROP.tags in fm) fm[PROP.tags] = tags;
	const kind = classify({ path: note.path, tags }, env.settings);
	const inline: string[] = [];
	const body = keepLeadingBlanks(note.body, cleanBody(note.body, cleanContext(note, env, inline)));
	const plain = kind === null && isPlain(fm, [...tags, ...inline]);
	const findings = plain ? [] : [...new Set(checkNote(note.path, kind, fm, [...tags, ...inline], env.settings))];
	if (findings.length > 0 || (kind === null && !plain)) return { path: note.path, findings };
	return { path: note.path, text: `---\n${env.yaml.stringify(fm)}---\n${body}`, kind: kind ?? "plain" };
}

/** No property but `tags` and no tag left once the demo tag is removed (in the properties and the text). */
function isPlain(fm: Readonly<Record<string, unknown>>, tags: readonly string[]): boolean {
	return tags.length === 0 && Object.keys(fm).every((k) => k === PROP.tags);
}

/** The cleaned body with the source's blank lines after the frontmatter (the clean-up folds them away). */
function keepLeadingBlanks(source: string, cleaned: string): string {
	return (LEADING_BLANKS.exec(source)?.[0] ?? "") + cleaned.replace(LEADING_BLANKS, "");
}

/** The properties without `banner*` and `sr-*`, in source order; removals counted. */
function stripProperties(source: Readonly<Record<string, unknown>>, env: CopyEnv): Record<string, unknown> {
	const fm: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(source)) {
		if (BANNER.test(key)) env.counts.add("property-removed", 1, key);
		else if (REVIEW_DATA.test(key)) env.counts.add("review-data-removed", 1, key);
		else fm[key] = value;
	}
	return fm;
}

/** The tags without the demo tag and the stale tags; stale ones counted. */
function keptTags(tags: readonly string[], env: CopyEnv): string[] {
	return tags.filter((tag) => {
		if (tagKey(tag) === DEMO_TAG) return false;
		if (!isStaleTag(tag, env)) return true;
		env.counts.add("stale-tag-removed", 1, tag);
		return false;
	});
}

/**
 * Body clean-up: links resolve against the demo's names; inline tags as in the
 * properties (the clean-up counts the removals once), kept ones collected in `inline` for the check.
 */
function cleanContext(note: SourceNote, env: CopyEnv, inline: string[]): CleanContext {
	return {
		resolves: (target) => env.demo.names.has(nk(target.split("/").pop() ?? "")),
		mapTag: (tag) => {
			if (tagKey(tag) === DEMO_TAG) return null;
			if (isStaleTag(tag, env)) return { removed: "stale-tag-removed" };
			inline.push(tag);
			return "keep";
		},
		image: (target, style) => env.images.resolve(target, note.path, style),
		counts: env.counts,
	};
}

/** Rule 4: every finding of the note, properties first, then tags; an unknown kind replaces the property check. */
function checkNote(path: string, kind: KindId | null, fm: Readonly<Record<string, unknown>>, tags: readonly string[], settings: Settings): string[] {
	const tagFindings = tags.filter((t) => !isManabiTag(t, settings)).map((t) => `${path}: tag ${t} is not one Manabi writes`);
	if (kind === null) return [`${path}: Manabi does not recognise the note as any kind`, ...tagFindings];
	const allowed = allowedProperties(kind, settings);
	const propFindings = Object.keys(fm)
		.filter((k) => !allowed(k))
		.map((k) => `${path}: property ${k} is not part of Manabi's ${kind} notes`);
	return [...propFindings, ...tagFindings];
}
