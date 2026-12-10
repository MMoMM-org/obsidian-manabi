/**
 * Fixture vault content of the live end-to-end tests (plan T7.3): the
 * plugin's `data.json`, notes in Manabi's schema and the linker sample note.
 * Made-up study content only, never notes from the private vault. Names
 * with voiced kana are written NFC here; tests that need the decomposed
 * (NFD) on-disk spelling call `nfd()` at run time (never commit NFD names).
 */

import { stringify } from "yaml";
import { chapterCode } from "../../src/core/codes";
import { DEFAULT_TAG_ROOT, LINKER_INCLUDE_TAG, chapterTag, bookTag, kindTag, vocabTag } from "../../src/core/schema";
import type { LinkKind } from "../../src/core/linker/trie";
import { defaultData, type FolderRole, type ManabiData, type Settings } from "../../src/core/settings";
import type { VocabType } from "../../src/core/types";

/** Where Obsidian keeps the plugin's data in the vault. */
export const DATA_JSON = ".obsidian/plugins/manabi/data.json";

/** Short ASCII folder names, so test paths stay readable. */
export const LIVE_FOLDERS: Readonly<Record<FolderRole, string>> = Object.freeze({
	vocab: "Vocab",
	kanji: "Kanji",
	grammar: "Grammar",
	collections: "Collections",
	notes: "Notes",
	books: "Books",
	exercises: "Exercises",
	templates: "Templates",
	home: "",
});

type SettingsPatch = { [K in keyof Settings]?: Settings[K] extends unknown[] ? Settings[K] : Settings[K] extends object ? Partial<Settings[K]> : Settings[K] };

export interface DataOptions {
	initState?: ManabiData["initState"];
	/** Default: {@link LIVE_FOLDERS}; `"default"` keeps the Japanese default names. */
	folders?: Partial<Record<FolderRole, string>> | "default";
	settings?: SettingsPatch;
	lastVocabType?: VocabType;
}

/** A complete `data.json` (migrate() reads it back unchanged); set up (`done`) by default, so no first-run dialog. */
export function manabiData(options: DataOptions = {}): ManabiData {
	const data = defaultData();
	data.initState = options.initState ?? "done";
	if (options.folders !== "default") data.settings.folders = { ...data.settings.folders, ...LIVE_FOLDERS, ...options.folders };
	const settings = data.settings as unknown as Record<string, unknown>;
	for (const [key, value] of Object.entries(options.settings ?? {})) {
		const current = settings[key];
		settings[key] = isPlainObject(current) && isPlainObject(value) ? { ...current, ...value } : value;
	}
	if (options.lastVocabType !== undefined) data.ui.lastVocabType = options.lastVocabType;
	return data;
}

/** The `data.json` fixture entry. */
export function dataFile(options: DataOptions = {}): Record<string, string> {
	return { [DATA_JSON]: JSON.stringify(manabiData(options), null, "\t") };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A note with YAML frontmatter (omitted when `props` is empty). */
/** A note as Manabi writes one: frontmatter, one blank line, the body (the template engine's layout). */
export function note(props: Record<string, unknown>, body: string): string {
	return Object.keys(props).length === 0 ? body : `---\n${stringify(props)}---\n\n${body}`;
}

export interface VocabFixture {
	title: string;
	type?: VocabType;
	reading?: string;
	meaning?: string;
	props?: Record<string, unknown>;
	body?: string;
	folder?: string;
}

/** A vocab note as the vocab template writes it (tags, reading, meaning, the card and forms views). */
export function vocabNote(v: VocabFixture): [string, string] {
	const props: Record<string, unknown> = {
		tags: [vocabTag(DEFAULT_TAG_ROOT, v.type ?? "noun"), LINKER_INCLUDE_TAG],
		aliases: v.reading !== undefined && v.reading !== v.title ? [v.reading] : [],
		...(v.reading === undefined ? {} : { reading: v.reading }),
		...(v.meaning === undefined ? {} : { meaning_en: v.meaning, description: v.meaning }),
		...v.props,
	};
	const body = v.body ?? "```manabi-vocab\n```\n\n```manabi-forms\n```\n\n## Example sentences\n\n## Notes\n";
	return [`${v.folder ?? LIVE_FOLDERS.vocab}/${v.title}.md`, note(props, body)];
}

export function kanjiNote(kanji: string, props: Record<string, unknown> = {}): [string, string] {
	return [`${LIVE_FOLDERS.kanji}/${kanji}.md`, note({ tags: [kindTag(DEFAULT_TAG_ROOT, "kanji"), LINKER_INCLUDE_TAG], ...props }, `# ${kanji}\n`)];
}

export function grammarNote(title: string, props: Record<string, unknown> = {}): [string, string] {
	return [`${LIVE_FOLDERS.grammar}/${title}.md`, note({ tags: [kindTag(DEFAULT_TAG_ROOT, "grammar"), LINKER_INCLUDE_TAG], ...props }, `# ${title}\n`)];
}

/** A book note in the book template's shape: actions, chapters and collections views. */
export function bookNote(name: string, code: string): [string, string] {
	const props = { tags: [kindTag(DEFAULT_TAG_ROOT, "book"), bookTag(DEFAULT_TAG_ROOT, code)], book_code: code, book_name: name, book_type: "study", next_chapter: 2 };
	return [`${LIVE_FOLDERS.books}/${name}/${name}.md`, note(props, "```manabi-actions\n```\n\n## Chapters\n\n```manabi-chapters\n```\n\n## Collections\n\n```manabi-collection\n```\n")];
}

/** A chapter note in the chapter template's shape: actions and the chapter's notes view. */
export function chapterNote(book: string, bookCode: string, no: number): [string, string] {
	const code = chapterCode(bookCode, no);
	const props = {
		tags: [kindTag(DEFAULT_TAG_ROOT, "chapter"), bookTag(DEFAULT_TAG_ROOT, bookCode), chapterTag(DEFAULT_TAG_ROOT, code)],
		aliases: [],
		book_code: bookCode,
		chapter_code: code,
		chapter_no: no,
		book: `[[${book}]]`,
	};
	return [`${LIVE_FOLDERS.books}/${book}/Chapter ${no}.md`, note(props, "```manabi-actions\n```\n\n## Notes of this chapter\n\n```manabi-chapter-notes\n```\n\n## Own material\n")];
}

/** The tags a note needs to belong to a chapter (as forms started from the chapter write them). */
export function chapterTags(bookCode: string, no: number): string[] {
	return [bookTag(DEFAULT_TAG_ROOT, bookCode), chapterTag(DEFAULT_TAG_ROOT, chapterCode(bookCode, no))];
}

/**
 * One line per syntax construct the linker must skip (ADR-4, AC-10.3), each
 * with an ASCII marker so the test finds the line in the editor DOM, plus
 * two plain lines that must be linked. The linked word is {@link SAMPLE_WORD};
 * the frontmatter property `topic` holds it too (never linked).
 */
export const SAMPLE_WORD = "学生";

export const LINKER_LINES = {
	plain: `PLAIN ${SAMPLE_WORD}です。`,
	inlineCode: `INLINECODE \`${SAMPLE_WORD}\``,
	wikilink: `WIKILINK [[${SAMPLE_WORD}]]`,
	mdlink: `MDLINK [${SAMPLE_WORD}](${LIVE_FOLDERS.vocab}/${encodeURI(SAMPLE_WORD)}.md)`,
	math: `MATH $${SAMPLE_WORD}$`,
	comment: `COMMENT %%${SAMPLE_WORD}%%`,
	tag: `TAG #${SAMPLE_WORD}`,
	embed: `EMBED ![[${SAMPLE_WORD}]]`,
	html: `HTML <b>${SAMPLE_WORD}</b>`,
	cursor: `CURSOR ${SAMPLE_WORD}を見る。`,
	fence: `FENCE ${SAMPLE_WORD}`,
} as const;

export type LinkerLine = keyof typeof LINKER_LINES;

/** Lines that must show an automatic link (with the cursor elsewhere). */
export const LINKED_LINES: readonly LinkerLine[] = ["plain", "cursor"];
/** Lines that must never show one (AC-10.3); `html` is only reported (text between inline tags is plain text to the parser). */
export const UNLINKED_LINES: readonly LinkerLine[] = ["inlineCode", "wikilink", "mdlink", "math", "comment", "tag", "embed", "fence"];

/**
 * The linker sample: frontmatter with the word in a property, then every
 * line of {@link LINKER_LINES}; the fenced line sits in a code block. Also
 * the note the dev syntax-node dump runs on (frontmatter, code, links, math,
 * comments, tags, embeds).
 */
export function linkerSampleNote(): string {
	const L = LINKER_LINES;
	return [
		"---",
		`topic: ${SAMPLE_WORD}`,
		"tags:",
		"  - study",
		"---",
		"# Linker sample",
		"",
		L.plain,
		"",
		L.inlineCode,
		"",
		"```",
		L.fence,
		"```",
		"",
		L.wikilink,
		"",
		L.mdlink,
		"",
		L.math,
		"",
		"$$",
		`MATHBLOCK ${SAMPLE_WORD}`,
		"$$",
		"",
		L.comment,
		"",
		L.tag,
		"",
		L.embed,
		"",
		L.html,
		"",
		L.cursor,
		"",
	].join("\n");
}

// ── Shared term (spec 005, #46) ───────────────────────────────────────

/**
 * Lines of the diary note that uses the shared word (the mockup's
 * `linker:ambiguous` text): `shared` holds さん after a name, `single` the
 * kanji 山 (one target), `none` no linked word at all.
 */
export const SHARED_TERM_LINES = {
	none: "今日は晴れでした。",
	shared: "田中さんは先生です。",
	single: "山に登りました。",
} as const;

/** A kind order that differs from the default (vocab, grammar, kanji) among alias owners: kanji before grammar. */
export const REORDERED_KINDS: readonly LinkKind[] = ["kanji", "grammar", "vocab"];

export interface SharedTermFixture {
	/** The notes, keyed by vault path. */
	files: Record<string, string>;
	/** The diary note using the word; its lines are {@link SharedTermFixture.diaryLines}. */
	diary: string;
	diaryLines: string[];
	/** Owns さん as its title; its own example sentence uses the word too. */
	vocab: string;
	/** 山, owns さん as an alias (its on'yomi). */
	kanji: string;
	/** 〜さん, owns さん as an alias; null without it. */
	grammar: string | null;
	/** The word's targets in the diary, ranked with the default kind order. */
	ranked: string[];
	/** The same with {@link REORDERED_KINDS}. */
	reordered: string[];
	/** The word's targets in the vocab note itself: every owner but that note. */
	ownNote: string[];
}

/**
 * The word さん owned by several notes (spec 005 mockup): the vocab note
 * さん (title), the kanji 山 (alias) and, unless `grammar` is false, the
 * grammar note 〜さん (alias). The expected rankings are written out here
 * and checked against the plugin's trie in test/live-unit/fixtures.test.ts.
 */
export function sharedTermFixture(options: { grammar?: boolean } = {}): SharedTermFixture {
	const L = SHARED_TERM_LINES;
	const vocab = vocabNote({
		title: "さん",
		reading: "さん",
		meaning: "Mr./Ms. (polite suffix after a name)",
		body: `\`\`\`manabi-vocab\n\`\`\`\n\n## Example sentences\n\n${L.shared}\n\n## Notes\n`,
	});
	const kanji = kanjiNote("山", { aliases: ["やま", "さん"] });
	const grammar = options.grammar === false ? null : grammarNote("〜さん", { aliases: ["さん"] });
	const diaryLines = ["# Diary 2026-12-03", "", L.none, "", L.shared, "", L.single, ""];
	const diary = `${LIVE_FOLDERS.notes}/Diary 2026-12-03.md`;
	const [v, k, g] = [vocab[0], kanji[0], grammar?.[0] ?? null];
	return {
		files: Object.fromEntries([vocab, kanji, ...(grammar === null ? [] : [grammar]), [diary, diaryLines.join("\n")]]),
		diary,
		diaryLines,
		vocab: v,
		kanji: k,
		grammar: g,
		ranked: g === null ? [v, k] : [v, g, k],
		reordered: g === null ? [v, k] : [v, k, g],
		ownNote: g === null ? [k] : [g, k],
	};
}

/** How many filler paragraphs stand before and after the shared word in {@link longSharedTermNote}. */
const LONG_NOTE_FILLER = 40;

export interface LongSharedTermNote {
	path: string;
	text: string;
	lines: string[];
	/** The line holding {@link SHARED_TERM_LINES.shared}, about in the middle. */
	sharedLine: number;
}

/**
 * A diary note long enough to scroll in any window (strip placement in a
 * scrolled note): filler paragraphs without a linked word around the
 * shared word's line. Add its file next to {@link sharedTermFixture}'s.
 */
export function longSharedTermNote(): LongSharedTermNote {
	const filler = Array.from({ length: LONG_NOTE_FILLER }, () => [SHARED_TERM_LINES.none, ""]).flat();
	const lines = ["# Long diary 2026-12-03", "", ...filler, SHARED_TERM_LINES.shared, "", ...filler];
	return { path: `${LIVE_FOLDERS.notes}/Long diary 2026-12-03.md`, text: lines.join("\n"), lines, sharedLine: lines.indexOf(SHARED_TERM_LINES.shared) };
}

export interface WrappingTermFixture {
	/** The notes, keyed by vault path; add them next to {@link sharedTermFixture}'s. */
	files: Record<string, string>;
	/** The word, owned as an alias by every note in {@link WrappingTermFixture.ranked}. */
	term: string;
	/** The note using the word once; no other linked word. */
	diary: string;
	/** The grammar note whose title is too long for one strip line. */
	longTitle: string;
	/** The word's targets in the diary, ranked with the default kind order. */
	ranked: string[];
}

/**
 * A second shared word, ねこ, whose strip does not fit on one line: the
 * vocab and kanji notes 猫 and a grammar note with a very long title own it
 * as an alias. Separate from さん, so the counts and rankings of
 * {@link sharedTermFixture} stay as they are.
 */
export function wrappingTermFixture(): WrappingTermFixture {
	const term = "ねこ";
	const vocab = vocabNote({ title: "猫", reading: term, meaning: "cat" });
	const kanji = kanjiNote("猫", { aliases: [term] });
	const longTitle = "〜ねこ (a deliberately long grammar title that never fits on one line of the target strip)";
	const grammar = grammarNote(longTitle, { aliases: [term] });
	const diary = `${LIVE_FOLDERS.notes}/Wrap diary 2026-12-03.md`;
	return {
		files: Object.fromEntries([vocab, kanji, grammar, [diary, `# Wrap diary 2026-12-03\n\nうちの${term}は白いです。\n`]]),
		term,
		diary,
		longTitle: grammar[0],
		ranked: [vocab[0], grammar[0], kanji[0]],
	};
}

/** The decomposed (NFD) spelling macOS used to write to disk; generated at run time. */
export function nfd(text: string): string {
	return text.normalize("NFD");
}
