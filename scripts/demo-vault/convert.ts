/**
 * One old note → one Manabi note (scripts/README.md, "build-demo-vault").
 * The frontmatter and the frame come from Manabi's own pipeline, as
 * NoteCreator renders a note from a form: the kind's system keys, the context
 * keys and the bundled template. The user's cleaned sections are then placed
 * into the template's sections. Dev-only.
 */

import { DEFAULT_SEPARATORS, hasCardLine } from "../../src/core/flashcard";
import { PROP } from "../../src/core/schema";
import { DEFAULT_FOLDERS, type FolderRole, type Settings } from "../../src/core/settings";
import { renderTemplate, type SystemKey } from "../../src/core/template/engine";
import { nk } from "../../src/core/text";
import type { TemplateId, Value } from "../../src/core/types";
import type { Yaml } from "../../src/core/yaml";
import { registry } from "../../src/kinds/registry";
import { cardLine, contextSystemKeys, definedValues, kindSystemKeys } from "../../src/kinds/systemKeys";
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
	grammar: "grammar",
	collection: "collections",
	note: "notes",
	book: "books",
	chapter: "books",
};

/** Old properties a plain note loses (as for Manabi notes). */
const PLAIN_DROPPED = /^(?:VaultVersion|EnglishEnabled|RomajiEnabled|NativeLanguage|NativePreferred|obsidianUIMode|banner.*)$/;

export function convertNote(note: OldNote, env: ConvertEnv): ConvertedNote {
	const kind = targetKind(note);
	const path = outputPath(note.path, kind, env.settings);
	if (kind === "plain") return { path, text: plainNote(note, env) };
	const mapped = mapNote(note, kind, env.demo, env.counts);
	const manabiKind = kindOf(mapped, env.settings);
	if (manabiKind.filename(mapped.values) !== note.title) throw new Error(`${note.path}: Manabi would name it “${manabiKind.filename(mapped.values)}”`);
	const { cards, body } = kind === "vocab" ? takeCardLines(note.body) : { cards: [], body: note.body };
	const rendered = render(mapped, manabiKind, cards, env);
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
	return {
		props: note.fm,
		resolves: (target) => demo.names.has(nk(target.split("/").pop() ?? "")),
		mapTag: (tag) => bodyTag(tag, demo),
		image: (target, style) => images.resolve(target, note.path, style),
		counts,
	};
}

/** NoteCreator's render step: placeholders, the kind's keys, the context keys; plus the old aliases and tags. */
function render(mapped: MappedNote, kind: NoteKind, cards: readonly string[], env: ConvertEnv): string {
	const { settings, counts } = env;
	const { values, context, created } = mapped;
	const computed = kind.computed?.(values, context) ?? {};
	const card = cards.length > 0 ? cards.join("\n") : cardLine(kind, values, settings, DEFAULT_SEPARATORS);
	counts.add(cards.length > 0 ? "card-line-kept" : "card-line-generated", cards.length > 0 ? cards.length : card === "" ? 0 : 1);
	const placeholders: Record<string, Value> = { ...definedValues(values), ...computed, [CREATED_PLACEHOLDER]: created, [CARD_LINE_PLACEHOLDER]: card };
	const cardTag = cards.length > 0 ? [settings.flashcards.tag] : [];
	const systemKeys: SystemKey[] = [
		...kindSystemKeys(kind, placeholders, settings.tagRoot),
		...contextSystemKeys(kind, { computed, context, settings, created, autoKeys: AUTO_KEYS[kind.id] }),
		{ key: PROP.tags, value: [...mapped.tags, ...cardTag] },
		...(mapped.aliases.length > 0 ? [{ key: PROP.aliases, value: mapped.aliases }] : []),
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
	const fm: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(note.fm)) {
		if (PLAIN_DROPPED.test(key)) env.counts.add("property-dropped", 1, key);
		else fm[key] = value;
	}
	const tags = tagsOf(note.fm).filter((t) => t !== DEMO_TAG);
	if (tags.length > 0) fm["tags"] = tags;
	else delete fm["tags"];
	const body = trimLines(cleanBody(note.body, cleanContext(note, env)).split("\n")).join("\n");
	const head = Object.keys(fm).length > 0 ? `---\n${env.yaml.stringify(fm)}---\n\n` : "";
	return `${head}${body}\n`;
}
