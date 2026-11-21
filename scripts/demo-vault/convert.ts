/**
 * One old note → one Manabi note (scripts/README.md, "build-demo-vault").
 * The frontmatter and the frame come from Manabi's own pipeline, as
 * NoteCreator renders a note from a form: the kind's system keys, the context
 * keys and the bundled template. The user's cleaned sections are then placed
 * into the template's sections. The one-off migration of the author's vault
 * (manabi-privat) calls `convertNote` with `ConvertOptions`; the defaults are
 * the demo build's behaviour. Dev-only.
 */

import type { PluginShim } from "../../src/adapters/PluginShim";
import { reviewRoot } from "../../src/adapters/SrSettings";
import { DEFAULT_SEPARATORS, hasCardLine } from "../../src/core/flashcard";
import { PROP } from "../../src/core/schema";
import { DEFAULT_FOLDERS, type FolderRole, type Settings } from "../../src/core/settings";
import { renderTemplate, type SystemKey } from "../../src/core/template/engine";
import { nk } from "../../src/core/text";
import type { TemplateId, Value } from "../../src/core/types";
import type { Yaml } from "../../src/core/yaml";
import { registry } from "../../src/kinds/registry";
import { cardLine, contextSystemKeys, definedValues, kindSystemKeys, reviewSystemKeys } from "../../src/kinds/systemKeys";
import { bannerCopy } from "../../src/kinds/context";
import type { NoteKind } from "../../src/kinds/types";
import { AUTO_KEYS, CARD_LINE_PLACEHOLDER, CREATED_PLACEHOLDER, PROPERTY_RULES, placeholdersFor } from "../../src/services/TemplateCatalogue";
import { cleanBody } from "./cleanup";
import type { ImageIndex } from "./images";
import { DEMO_TAG, bodyTag, mapNote, tagsOf, targetKind, type DemoSet, type MappedNote, type OldNote, type TargetKind } from "./legacy";
import { fenceMask, headingKey, joinSections, splitSections, trimEnd, trimLines, type Section } from "./markdown";
import type { Counter } from "./report";

export interface ConvertEnv {
	settings: Settings;
	/** Default template text per id (help header + bundled body). */
	templates: Readonly<Record<TemplateId, string>>;
	yaml: Yaml;
	counts: Counter;
	demo: DemoSet;
	/** The source vault's images; the ones the notes embed are copied. */
	images: ImageIndex;
	/** Unset options keep the demo behaviour. */
	options?: Partial<ConvertOptions>;
}

/** What a migration keeps that the demo build removes; all off for the demo. */
export interface ConvertOptions {
	/** Links and embeds of PDFs and other non-image attachments stay (demo: removed). */
	keepFileLinks: boolean;
	/** Note links whose target is not a note of the set stay links, embeds stay (demo: text / removed). */
	keepUnresolvedLinks: boolean;
	/** `banner*` properties stay in the frontmatter, after Manabi's keys (demo: dropped). */
	keepBannerProps: boolean;
}

export const DEMO_OPTIONS: Readonly<ConvertOptions> = { keepFileLinks: false, keepUnresolvedLinks: false, keepBannerProps: false };

function optionsOf(env: ConvertEnv): ConvertOptions {
	return { ...DEMO_OPTIONS, ...env.options };
}

export interface ConvertedNote {
	path: string;
	text: string;
}

/**
 * Old heading key → template heading key ("" is the text before the first
 * heading); other sections go next to `anchor`. Empty sections of the old
 * template (`dropEmpty`) go; other empty sections keep their heading.
 */
export interface SlotPlan {
	slots: Readonly<Record<string, string>>;
	unmapped: { anchor: string; where: "before" | "after" };
	dropEmpty?: readonly string[];
}

/** Where the old templates' sections go in Manabi's templates. */
const PLANS: Readonly<Record<Exclude<TargetKind, "plain">, SlotPlan>> = {
	vocab: {
		slots: { "": "", "example sentences": "example sentences", notes: "notes", flashcards: "flashcard" },
		unmapped: { anchor: "example sentences", where: "before" },
		dropEmpty: ["related words", "expressions, set phrases, and others", "related forms"],
	},
	kanji: { slots: { "": "", notes: "notes" }, unmapped: { anchor: "notes", where: "before" } },
	grammar: {
		slots: { "": "", "general usage": "usage", "use cases and examples": "examples", references: "notes" },
		unmapped: { anchor: "notes", where: "before" },
	},
	note: { slots: { "": "" }, unmapped: { anchor: "notes", where: "before" } },
	collection: {
		slots: { "": "", "other information about this collection": "notes" },
		unmapped: { anchor: "notes in this collection", where: "before" },
	},
	book: {
		slots: { "": "", "learning material": "learning material", "get working": "", chapters: "chapters", collections: "collections", notes: "collections" },
		unmapped: { anchor: "learning material", where: "before" },
	},
	chapter: {
		slots: { "": "", "chapter information": "", "notes which reference this chapter": "notes of this chapter", "own material": "own material" },
		unmapped: { anchor: "own material", where: "after" },
	},
};

/** The old folder of each role in the source vault; only collections differ from Manabi's defaults. */
const SOURCE_FOLDERS: Readonly<Record<FolderRole, string>> = {
	...DEFAULT_FOLDERS,
	collections: "日本語の柱 - にほんごのはしら (Pillars of Japanese)/コレクション - (Collections)",
};

const ROLE: Readonly<Record<Exclude<TargetKind, "plain">, FolderRole>> = {
	vocab: "vocab",
	kanji: "kanji",
	grammar: "grammar",
	collection: "collections",
	note: "notes",
	book: "books",
	chapter: "books",
};

/** The build has no plugins: the review root is always Manabi's own review tag (spec 002 RV-4.1). */
export const NO_PLUGINS: PluginShim = { isEnabled: () => false, getPlugin: () => null, canOpenPluginSettings: () => false, openPluginSettings: () => false };

/** Old properties a plain note loses (as for Manabi notes); banners only without `keepBannerProps`. */
const PLAIN_DROPPED = /^(?:VaultVersion|EnglishEnabled|RomajiEnabled|NativeLanguage|NativePreferred|obsidianUIMode)$/;
const BANNER = /^banner/;

/**
 * `mapped` replaces `mapNote` for a note the caller maps itself (the old kanji
 * notes, which `targetKind` never detects); its kind decides the template.
 */
export function convertNote(note: OldNote, env: ConvertEnv, mapped?: MappedNote): ConvertedNote {
	const kind = mapped?.kind ?? targetKind(note);
	const path = outputPath(note.path, kind, env.settings);
	if (kind === "plain") return { path, text: plainNote(note, env) };
	const options = optionsOf(env);
	const values = mapped ?? mapNote(note, kind, env.demo, env.counts, { keepBannerProps: options.keepBannerProps });
	const manabiKind = kindOf(values, env.settings);
	if (manabiKind.filename(values.values) !== note.title) throw new Error(`${note.path}: Manabi would name it “${manabiKind.filename(values.values)}”`);
	const { cards, body } = kind === "vocab" ? takeCardLines(note.body) : { cards: [], body: note.body };
	const banners = options.keepBannerProps ? bannerCopy(note.fm, ["banner"]) : {};
	env.counts.add("banner-kept", Object.keys(banners).length);
	const rendered = render(values, manabiKind, cards, banners, env);
	const [fmText, frameText] = splitRendered(rendered);
	const old = splitSections(cleanBody(body, cleanContext(note, env)));
	return { path, text: `${fmText}\n${joinSections(placeSections(splitSections(frameText), old, PLANS[kind], env.counts))}` };
}

/** Manabi's folder for the kind plus the path below the kind's old folder; plain notes keep their path. */
export function outputPath(path: string, kind: TargetKind, settings: Settings): string {
	if (kind === "plain") return path;
	const role = ROLE[kind];
	const source = `${SOURCE_FOLDERS[role]}/`;
	if (!path.startsWith(source)) throw new Error(`${path}: a ${kind} note outside ${SOURCE_FOLDERS[role]}`);
	return `${settings.folders[role]}/${path.slice(source.length)}`;
}

function kindOf(mapped: MappedNote, settings: Settings): NoteKind {
	const kind = registry.get(mapped.kind, settings);
	if (kind === null) throw new Error(`No Manabi kind ${mapped.kind}`);
	return kind;
}

function cleanContext(note: OldNote, env: ConvertEnv): Parameters<typeof cleanBody>[1] {
	const { demo, counts, images } = env;
	const { keepFileLinks, keepUnresolvedLinks } = optionsOf(env);
	return {
		props: note.fm,
		resolves: (target) => demo.names.has(nk(target.split("/").pop() ?? "")),
		mapTag: (tag) => bodyTag(tag, demo),
		image: (target, style) => images.resolve(target, note.path, style),
		counts,
		keepFileLinks,
		keepUnresolvedLinks,
	};
}

/** NoteCreator's render step: placeholders, the kind's keys, the context keys, the review tags; plus the old aliases, tags and kept banners. */
function render(mapped: MappedNote, kind: NoteKind, cards: readonly string[], banners: Readonly<Record<string, Value>>, env: ConvertEnv): string {
	const { settings, counts } = env;
	const { values, context, created } = mapped;
	const computed = kind.computed?.(values, context) ?? {};
	const card = cards.length > 0 ? cards.join("\n") : cardLine(kind, values, settings, DEFAULT_SEPARATORS);
	counts.add(cards.length > 0 ? "card-line-kept" : "card-line-generated", cards.length > 0 ? cards.length : card === "" ? 0 : 1);
	const placeholders: Record<string, Value> = { ...definedValues(values), ...computed, [CREATED_PLACEHOLDER]: created, [CARD_LINE_PLACEHOLDER]: card };
	const cardTag = cards.length > 0 ? [settings.flashcards.tag] : [];
	const tagKeys: SystemKey[] = [
		...kindSystemKeys(kind, placeholders, settings.tagRoot),
		...contextSystemKeys(kind, { computed, context, settings, created, autoKeys: AUTO_KEYS[kind.id] }),
		{ key: PROP.tags, value: [...mapped.tags, ...cardTag] },
	];
	const reviewKeys = reviewSystemKeys(kind, tagKeys, settings, reviewRoot(settings, NO_PLUGINS).tag);
	if (reviewKeys.length > 0) counts.add("review-tagged", 1, kind.id);
	const systemKeys: SystemKey[] = [
		...tagKeys,
		...reviewKeys,
		...(mapped.aliases.length > 0 ? [{ key: PROP.aliases, value: mapped.aliases }] : []),
		...Object.entries(banners).map(([key, value]) => ({ key, value })),
	];
	const template = env.templates[kind.id];
	return renderTemplate({ template, values: placeholders, placeholders: placeholdersFor(kind.id), systemKeys, rules: PROPERTY_RULES, yaml: env.yaml }).text;
}

/** `---\n…---\n` and the body after it. */
function splitRendered(text: string): [string, string] {
	const close = text.indexOf("\n---\n");
	if (!text.startsWith("---\n") || close === -1) throw new Error("Rendered note has no frontmatter");
	return [text.slice(0, close + 5), text.slice(close + 5)];
}

/** Removes the card lines (text, then a card separator) outside fences and tables; they become the note's card. */
function takeCardLines(body: string): { cards: string[]; body: string } {
	const lines = body.split("\n");
	const mask = fenceMask(lines);
	const separators = [DEFAULT_SEPARATORS.bothWays, DEFAULT_SEPARATORS.oneWay];
	const isCard = (line: string, i: number): boolean => !mask[i] && !line.trimStart().startsWith("|") && hasCardLine(line, separators);
	return {
		cards: lines.filter(isCard).map((l) => l.trimEnd()),
		body: lines.filter((l, i) => !isCard(l, i)).join("\n"),
	};
}

/** The old sections placed into the template's: mapped ones appended to their slot, the others next to the anchor. */
export function placeSections(frame: readonly Section[], old: readonly Section[], plan: SlotPlan, counts: Counter): Section[] {
	const out = frame.map((s) => ({ heading: s.heading, lines: [...s.lines] }));
	const extra: Section[] = [];
	for (const section of old) {
		const content = trimLines(section.lines);
		const key = headingKey(section.heading);
		const slot = plan.slots[key];
		if (content.length === 0 && (slot !== undefined || plan.dropEmpty?.includes(key) === true)) {
			if (slot === undefined) counts.add("empty-section", 1, key);
			continue;
		}
		if (slot === undefined) extra.push({ heading: section.heading, lines: content.length === 0 ? [] : ["", ...content] });
		else appendTo(slotSection(out, slot), content);
	}
	const anchor = out.indexOf(slotSection(out, plan.unmapped.anchor));
	out.splice(plan.unmapped.where === "before" ? anchor : anchor + 1, 0, ...extra);
	return out;
}

function slotSection(sections: readonly Section[], key: string): Section {
	const found = sections.find((s) => headingKey(s.heading) === key);
	if (found === undefined) throw new Error(`The template has no section “${key}”`);
	return found;
}

function appendTo(section: Section, content: readonly string[]): void {
	const kept = trimEnd(section.lines);
	const gap = kept.length > 0 || section.heading !== null ? [""] : [];
	section.lines = [...kept, ...gap, ...content];
}

/** A note of no Manabi kind: its frontmatter without the demo tag and the dropped properties, its body cleaned. */
function plainNote(note: OldNote, env: ConvertEnv): string {
	const { keepBannerProps } = optionsOf(env);
	const fm: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(note.fm)) {
		const banner = BANNER.test(key);
		if (PLAIN_DROPPED.test(key) || (banner && !keepBannerProps)) env.counts.add("property-dropped", 1, key);
		else {
			if (banner) env.counts.add("banner-kept");
			fm[key] = value;
		}
	}
	const tags = tagsOf(note.fm).filter((t) => t !== DEMO_TAG);
	if (tags.length > 0) fm["tags"] = tags;
	else delete fm["tags"];
	const body = trimLines(cleanBody(note.body, cleanContext(note, env)).split("\n")).join("\n");
	const head = Object.keys(fm).length > 0 ? `---\n${env.yaml.stringify(fm)}---\n\n` : "";
	return `${head}${body}\n`;
}
