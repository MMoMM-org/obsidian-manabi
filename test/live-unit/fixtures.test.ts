/**
 * Live fixture builders (plan T7.3): the data.json the plugin reads back
 * unchanged, notes that classify as their kind, and the linker sample.
 */

import { describe, expect, it } from "vitest";
import { CHAPTER_CODE_PATTERN } from "../../src/core/codes";
import { linkMatches } from "../../src/core/linker/exclude";
import { buildTrie, type LinkKind } from "../../src/core/linker/trie";
import { agreedWordType, strictVocabType, typedTargets } from "../../src/core/linker/wordType";
import { DEFAULT_TAG_ROOT } from "../../src/core/schema";
import { DEFAULT_FOLDERS, migrate } from "../../src/core/settings";
import { classify } from "../../src/kinds/registry";
import { parseNote, tagsOf } from "../live/disk";
import {
	DATA_JSON,
	LINKED_LINES,
	LINKER_LINES,
	LIVE_FOLDERS,
	REORDERED_KINDS,
	SAMPLE_WORD,
	PLAIN_CSS_CLASS,
	SHARED_TERM_LINES,
	WORD_TYPE_CALLOUT_LINES,
	WORD_TYPE_LINES,
	WORD_TYPE_LINKS,
	UNLINKED_LINES,
	bookNote,
	chapterNote,
	chapterTags,
	dataFile,
	grammarNote,
	kanjiNote,
	linkerSampleNote,
	longSharedTermNote,
	manabiData,
	nfd,
	note,
	sharedTermFixture,
	vocabNote,
	wordTypeFixture,
	wrappingTermFixture,
} from "../live/fixtures";

const settings = manabiData().settings;

describe("manabiData / dataFile", () => {
	it("is read back unchanged by migrate(), set up and with the short live folders", () => {
		const data = manabiData();
		expect(migrate(JSON.parse(JSON.stringify(data)))).toEqual({ newerVersion: false, data });
		expect(data.initState).toBe("done");
		expect(data.settings.folders).toEqual(LIVE_FOLDERS);
	});

	it("merges setting sections and keeps the Japanese default folders on request", () => {
		const data = manabiData({ initState: "never", folders: "default", settings: { romaji: { enabled: false } }, lastVocabType: "verb" });
		expect(data.initState).toBe("never");
		expect(data.settings.folders).toEqual(DEFAULT_FOLDERS);
		expect(data.settings.romaji).toEqual({ enabled: false, style: "doubled", kanaAssist: false });
		expect(data.ui.lastVocabType).toBe("verb");
		expect(migrate(JSON.parse(JSON.stringify(data))).data).toEqual(data);
	});

	it("overrides single folders", () => {
		expect(manabiData({ folders: { vocab: "Words" } }).settings.folders).toMatchObject({ vocab: "Words", kanji: "Kanji" });
	});

	it("is written to the plugin's data.json in the vault", () => {
		const files = dataFile({ initState: "dismissed" });
		expect(Object.keys(files)).toEqual([DATA_JSON]);
		expect(DATA_JSON).toBe(".obsidian/plugins/manabi/data.json");
		expect((JSON.parse(files[DATA_JSON] ?? "{}") as { initState: string }).initState).toBe("dismissed");
	});
});

describe("note builders", () => {
	it("writes YAML frontmatter, or none without properties", () => {
		expect(parseNote(note({ a: 1, list: ["x"] }, "body\n"))).toEqual({ frontmatter: { a: 1, list: ["x"] }, body: "\nbody\n" });
		expect(note({}, "only body")).toBe("only body");
	});

	it.each([
		["vocab", vocabNote({ title: "食べる", type: "verb", reading: "たべる", meaning: "to eat" })],
		["kanji", kanjiNote("食")],
		["grammar", grammarNote("〜ている")],
		["book", bookNote("Genki", "GK1")],
		["chapter", chapterNote("Genki", "GK1", 1)],
	])("a %s fixture classifies as its kind", (kind, [path, text]) => {
		expect(classify({ path, tags: tagsOf(parseNote(text)) }, settings)).toBe(kind);
	});

	it("puts vocab into the vocab folder with its reading as alias and the linker-include tag", () => {
		const [path, text] = vocabNote({ title: "食べる", type: "verb", reading: "たべる" });
		const parsed = parseNote(text);
		expect(path).toBe("Vocab/食べる.md");
		expect(parsed.frontmatter).toMatchObject({ tags: ["manabi/vocab/verb", "linker-include"], aliases: ["たべる"], reading: "たべる" });
		expect(parsed.body).toContain("```manabi-vocab");
	});

	it("gives chapters the tags of their book and code, as chapterTags lists them", () => {
		const [path, text] = chapterNote("Genki", "GK1", 3);
		expect(path).toBe("Books/Genki/Chapter 3.md");
		expect(tagsOf(parseNote(text))).toEqual(expect.arrayContaining(chapterTags("GK1", 3)));
		expect(chapterTags("GK1", 3)).toEqual(["manabi/book/gk1", "manabi/chapter/gk1c03"]);
	});

	it("writes the chapter code in the shape Manabi produces and its rules accept (GK1C03), so exercises can be created from it", () => {
		const props = parseNote(chapterNote("Genki", "GK1", 3)[1]).frontmatter;
		expect(props["chapter_code"]).toBe("GK1C03");
		expect(CHAPTER_CODE_PATTERN.test(String(props["chapter_code"]))).toBe(true);
	});
});

describe("linkerSampleNote", () => {
	const text = linkerSampleNote();

	it("holds every marked line once, the word in a property and the fenced line inside a code block", () => {
		for (const line of Object.values(LINKER_LINES)) expect(text.split("\n").filter((l) => l === line)).toHaveLength(1);
		expect(parseNote(text).frontmatter["topic"]).toBe(SAMPLE_WORD);
		expect(text).toContain(`\`\`\`\n${LINKER_LINES.fence}\n\`\`\``);
	});

	it("names every line either linked, unlinked or html (reported only)", () => {
		const named = new Set([...LINKED_LINES, ...UNLINKED_LINES, "html"]);
		expect([...named].sort()).toEqual(Object.keys(LINKER_LINES).sort());
		for (const line of Object.values(LINKER_LINES)) expect(line).toContain(SAMPLE_WORD);
	});

	it("starts each line with a distinct ASCII marker", () => {
		const markers = Object.values(LINKER_LINES).map((l) => l.split(" ")[0] ?? "");
		expect(new Set(markers).size).toBe(markers.length);
		for (const m of markers) expect(m).toMatch(/^[A-Z]+$/);
	});
});

describe("nfd", () => {
	it("decomposes voiced kana and leaves plain text alone", () => {
		expect(nfd("ご")).not.toBe("ご");
		expect(nfd("ご").normalize("NFC")).toBe("ご");
		expect(nfd("Vocab")).toBe("Vocab");
	});
});

describe("sharedTermFixture (spec 005, #46)", () => {
	/** The trie the plugin builds from these notes: title and frontmatter aliases of each vocab, grammar and kanji note. */
	function linkTargets(files: Record<string, string>, text: string, ownPath: string | null, kindOrder?: readonly LinkKind[]): string[][] {
		const notes = Object.entries(files)
			.filter(([p]) => p.endsWith(".md"))
			.flatMap(([path, body]) => {
				const parsed = parseNote(body);
				const kind = classify({ path, tags: tagsOf(parsed) }, settings);
				if (kind !== "vocab" && kind !== "grammar" && kind !== "kanji") return [];
				const title = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
				const aliases = Array.isArray(parsed.frontmatter["aliases"]) ? (parsed.frontmatter["aliases"] as string[]) : [];
				return [{ path, kind, terms: [{ key: title, source: "title" as const }, ...aliases.map((key) => ({ key, source: "alias" as const }))] }];
			});
		const trie = buildTrie(notes, kindOrder === undefined ? undefined : { kindOrder });
		return linkMatches(text, trie, { excluded: [], ownPath }).map((m) => m.targets.map((t) => t.path));
	}

	it.each([
		["with the grammar note", sharedTermFixture()],
		["without it (the mockup's two targets)", sharedTermFixture({ grammar: false })],
	])("ranks the shared word's targets as the plugin does, %s", (_, fixture) => {
		const text = fixture.files[fixture.diary] ?? "";
		expect(text).toContain(SHARED_TERM_LINES.shared);
		expect(linkTargets(fixture.files, SHARED_TERM_LINES.shared, fixture.diary)).toEqual([fixture.ranked]);
		expect(linkTargets(fixture.files, SHARED_TERM_LINES.shared, fixture.diary, REORDERED_KINDS)).toEqual([fixture.reordered]);
	});

	it("puts the vocab title first, then the aliases by kind order: grammar before kanji by default, kanji first after the reorder", () => {
		const f = sharedTermFixture();
		expect(f.ranked).toEqual([f.vocab, f.grammar, f.kanji]);
		expect(f.reordered).toEqual([f.vocab, f.kanji, f.grammar]);
		expect(new Set(REORDERED_KINDS)).toEqual(new Set(["vocab", "grammar", "kanji"]));
	});

	it("links the word in the vocab note itself to the other owners only (own-note fallback)", () => {
		for (const fixture of [sharedTermFixture(), sharedTermFixture({ grammar: false })]) {
			const own = fixture.files[fixture.vocab] ?? "";
			expect(own).toContain(SHARED_TERM_LINES.shared);
			expect(linkTargets(fixture.files, SHARED_TERM_LINES.shared, fixture.vocab)).toEqual([fixture.ownNote]);
			expect(fixture.ownNote).not.toContain(fixture.vocab);
		}
		expect(sharedTermFixture({ grammar: false }).ownNote).toHaveLength(1);
	});

	it("has one line without any linked word (the command's notice) and one word with a single target", () => {
		const f = sharedTermFixture();
		expect(linkTargets(f.files, SHARED_TERM_LINES.none, f.diary)).toEqual([]);
		expect(linkTargets(f.files, SHARED_TERM_LINES.single, f.diary)).toEqual([[f.kanji]]);
		expect(f.diaryLines.indexOf(SHARED_TERM_LINES.none)).toBeGreaterThan(0);
		expect(f.diaryLines).toEqual((f.files[f.diary] ?? "").split("\n"));
	});

	it("has a long diary that scrolls, with the shared word once in its middle and no other linked word", () => {
		const f = sharedTermFixture();
		const long = longSharedTermNote();
		expect(long.path).not.toBe(f.diary);
		expect(long.lines.length).toBeGreaterThanOrEqual(150);
		expect(long.lines.filter((l) => l === SHARED_TERM_LINES.shared)).toHaveLength(1);
		expect(long.lines[long.sharedLine]).toBe(SHARED_TERM_LINES.shared);
		expect(Math.abs(long.sharedLine - long.lines.length / 2)).toBeLessThan(5);
		expect(long.text.split("\n")).toEqual(long.lines);
		expect(linkTargets(f.files, long.text, long.path)).toEqual([f.ranked]);
	});

	it("has a second shared word with a long-titled owner that links nowhere in the さん notes and vice versa", () => {
		const shared = sharedTermFixture();
		const wrap = wrappingTermFixture();
		const long = longSharedTermNote();
		const all = { ...shared.files, [long.path]: long.text, ...wrap.files };
		expect(linkTargets(all, wrap.files[wrap.diary] ?? "", wrap.diary)).toEqual([wrap.ranked]);
		expect(wrap.ranked).toContain(wrap.longTitle);
		expect(wrap.longTitle.length).toBeGreaterThan(60);
		for (const path of [shared.diary, shared.vocab]) {
			expect(linkTargets(all, shared.files[path] ?? "", path)).toEqual(linkTargets(shared.files, shared.files[path] ?? "", path));
		}
		expect(linkTargets(all, long.text, long.path)).toEqual([shared.ranked]);
	});

	it("classifies every note as its kind and leaves the grammar note out on request", () => {
		const f = sharedTermFixture();
		const kindOf = (p: string) => classify({ path: p, tags: tagsOf(parseNote(f.files[p] ?? "")) }, settings);
		expect([kindOf(f.vocab), kindOf(f.kanji), kindOf(f.grammar ?? "")]).toEqual(["vocab", "kanji", "grammar"]);
		expect(f.files[f.diary]?.startsWith("# ")).toBe(true);
		const two = sharedTermFixture({ grammar: false });
		expect(two.grammar).toBeNull();
		expect(Object.keys(two.files).some((p) => p.startsWith(`${LIVE_FOLDERS.grammar}/`))).toBe(false);
	});
});

describe("wordTypeFixture (spec 006)", () => {
	const f = wordTypeFixture();

	/** Each automatic link of `text` as the plugin builds it: text, agreed word type and target count (strict word type per vocab note). */
	function linksOf(text: string, ownPath: string): Array<{ text: string; wordType: string | null; targets: number }> {
		const tagsByPath = new Map<string, string[]>();
		const notes = Object.entries(f.files).flatMap(([path, body]) => {
			const parsed = parseNote(body);
			const tags = tagsOf(parsed);
			tagsByPath.set(path, tags);
			const kind = classify({ path, tags }, settings);
			if (kind !== "vocab" && kind !== "grammar" && kind !== "kanji") return [];
			const title = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
			const aliases = Array.isArray(parsed.frontmatter["aliases"]) ? (parsed.frontmatter["aliases"] as string[]) : [];
			return [{ path, kind, terms: [{ key: title, source: "title" as const }, ...aliases.map((key) => ({ key, source: "alias" as const }))] }];
		});
		const trie = buildTrie(notes);
		return linkMatches(text, trie, { excluded: [], ownPath }).map((m) => ({
			text: text.slice(m.from, m.to),
			wordType: agreedWordType(typedTargets(m.targets, (path) => strictVocabType(tagsByPath.get(path) ?? [], DEFAULT_TAG_ROOT))),
			targets: m.targets.length,
		}));
	}

	it("links one word per line with the expected word type, and nothing in the German and romaji line", () => {
		for (const [line, want] of Object.entries(WORD_TYPE_LINKS)) {
			const text = WORD_TYPE_LINES[line as keyof typeof WORD_TYPE_LINKS];
			expect(linksOf(text, f.sample), line).toEqual([{ text: want.text, wordType: want.wordType, targets: want.ambiguous ? 2 : 1 }]);
		}
		expect(linksOf(WORD_TYPE_LINES.german, f.sample)).toEqual([]);
	});

	it("names each link as the plugin does: the word type when one is agreed, the target count when there are several", () => {
		for (const want of Object.values(WORD_TYPE_LINKS)) {
			const parts = [want.text, ...(want.wordType === null ? [] : [want.wordType]), ...(want.ambiguous ? ["2 targets"] : [])];
			expect(want.label, want.text).toBe(parts.length === 1 ? null : parts.join(", "));
		}
	});

	it("has a sample note and a manabi-plain twin with the same body and distinct ASCII markers", () => {
		const sample = parseNote(f.files[f.sample] ?? "");
		const plain = parseNote(f.files[f.plain] ?? "");
		expect(sample.frontmatter["cssclasses"]).toBeUndefined();
		expect(plain.frontmatter["cssclasses"]).toEqual([PLAIN_CSS_CLASS]);
		expect(plain.body).toBe(sample.body);
		expect(f.files[f.sample]).toBe(f.sampleText);
		expect(sample.body.trim()).toBe(f.lines.join("\n").trim());
		const markers = Object.values(WORD_TYPE_LINES).map((l) => l.split(" ")[0] ?? "");
		expect(new Set(markers).size).toBe(markers.length);
		for (const m of markers) expect(m).toMatch(/^[A-Z]+$/);
	});

	it("puts every line of the callout note inside one [!note] callout, each linked as in the sample note", () => {
		const body = parseNote(f.files[f.callout] ?? "").body.trim().split("\n");
		const start = body.indexOf("> [!note] Word types");
		expect(start).toBeGreaterThan(0);
		const inCallout = body.slice(start);
		expect(inCallout.every((l) => l.startsWith(">")), inCallout.join("\n")).toBe(true);
		const lines = inCallout.slice(1).map((l) => l.replace(/^> ?/, "")).filter((l) => l !== "");
		expect(lines).toEqual(WORD_TYPE_CALLOUT_LINES.map((line) => WORD_TYPE_LINES[line]));
		for (const line of WORD_TYPE_CALLOUT_LINES) {
			const want = WORD_TYPE_LINKS[line];
			expect(want.wordType, line).not.toBeNull();
			expect(linksOf(WORD_TYPE_LINES[line], f.callout), line).toEqual([{ text: want.text, wordType: want.wordType, targets: want.ambiguous ? 2 : 1 }]);
		}
	});

	it("keeps one vocab note per colourable type and the two disagreeing owners of かえる", () => {
		const typeOf = (p: string) => strictVocabType(tagsOf(parseNote(f.files[p] ?? "")), DEFAULT_TAG_ROOT);
		for (const [type, path] of Object.entries(f.vocab)) expect(typeOf(path), path).toBe(type);
		expect(f.disagreeing.map(typeOf)).toEqual(["verb", "noun"]);
	});
});
