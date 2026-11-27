/**
 * What the one-off migration of the author's vault (manabi-privat
 * `scripts/migrate/upstream.ts`) needs from the demo-vault build: the
 * conversion options, pre-mapped kanji notes, the adaptation context and the
 * romaji input table. The demo defaults stay as they are (golden test in
 * build.test.ts).
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { DEMO_OPTIONS, convertNote, type ConvertEnv, type ConvertOptions } from "../../../scripts/demo-vault/convert";
import { adaptPluginData, type AdaptContext, type DemoFacts } from "../../../scripts/demo-vault/config";
import { demoSet, mapNote, type MappedNote, type OldNote } from "../../../scripts/demo-vault/legacy";
import { ImageIndex } from "../../../scripts/demo-vault/images";
import { Counter } from "../../../scripts/demo-vault/report";
import { DOCUMENTATION_FOLDER, demoSettings, defaultTemplates, documentationNotes, romajiTableFile, yamlPort } from "../../../scripts/demo-vault/vault";
import { ROMAJI_TABLE_TITLE, romajiTableNote } from "../../../scripts/demo-vault/romaji-table";

const PILLARS = "日本語の柱 - にほんごのはしら (Pillars of Japanese)";
const BOOKS = "学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)";

const GRAMMAR: OldNote = {
	path: `${PILLARS}/文法 - ぶんぽう (Grammar)/て-form.md`,
	title: "て-form",
	fm: { Created: "2025-01-03", tags: ["nihongo/grammar"], description: "Joins verbs" },
	body: ["## General Usage", "See [[Missing note]] and ![[Other note#Part]].", "Handout: [[handout.pdf]], audio ![[lesson.mp3]]."].join("\n"),
};

const BOOK: OldNote = {
	path: `${BOOKS}/Sample/A1/Sample Course A1.md`,
	title: "Sample Course A1",
	fm: {
		banner: "[[Sample cover.jpg]]",
		"banner-display": "cover",
		"banner-y": 0.4,
		Created: "2025-01-06",
		tags: ["gakushuu/book/sample/scsa1"],
		BookType: "Study",
		BookLevel: "A1",
		BookFamily: "Sample",
		BookCode: "ScSA1",
		description: "Sample Course Textbook",
	},
	body: "## Learning Material\n\nGrammar: [[Sample_Grammar_A1.pdf]]\n",
};

const PLAIN: OldNote = {
	path: "ようこそ (Welcome).md",
	title: "ようこそ (Welcome)",
	fm: { banner: "[[welcome.jpg]]", VaultVersion: 0.1, tags: ["start"] },
	body: "Hello [[Missing note]].\n",
};

const KANJI: OldNote = {
	path: `${PILLARS}/漢字 - かんじ (Kanji)/文.md`,
	title: "文",
	fm: { Created: "2025-02-01", onReading: "ブン", tags: ["nihongo/kanji"] },
	body: "## Notes\n\nUsed in 文学.\n",
};

const KANJI_MAPPED: MappedNote = {
	kind: "kanji",
	values: { title: "文", meaning_en: "sentence", meaning_native: "Satz", on_reading_rows: "ブン | 文学 | literature", description: "sentence, writing" },
	context: null,
	created: "2025-02-01",
	aliases: [],
	tags: [],
};

function env(options?: Partial<ConvertOptions>, notes: OldNote[] = [GRAMMAR, BOOK, PLAIN]): ConvertEnv {
	return { settings: demoSettings(), templates: defaultTemplates(), yaml: yamlPort, counts: new Counter(), demo: demoSet(notes), images: new ImageIndex([]), options };
}

function frontmatter(text: string): Record<string, unknown> {
	return YAML.parse(text.split("---\n")[1] ?? "") as Record<string, unknown>;
}

describe("ConvertOptions", () => {
	it("defaults to the demo behaviour: everything off", () => {
		expect(DEMO_OPTIONS).toEqual({ keepFileLinks: false, keepUnresolvedLinks: false, keepBannerProps: false });
		expect(convertNote(GRAMMAR, env()).text).toBe(convertNote(GRAMMAR, env(DEMO_OPTIONS)).text);
	});

	it("keepFileLinks off removes PDF and attachment links; on keeps them", () => {
		const off = env();
		expect(convertNote(GRAMMAR, off).text).not.toContain("handout.pdf");
		expect(off.counts.get("pdf-link")).toBe(1);
		expect(off.counts.get("attachment")).toBe(1);
		const on = env({ keepFileLinks: true });
		const text = convertNote(GRAMMAR, on).text;
		expect(text).toContain("Handout: [[handout.pdf]], audio ![[lesson.mp3]].");
		expect(on.counts.get("file-link-kept")).toBe(2);
		expect(on.counts.get("pdf-link")).toBe(0);
	});

	it("keepFileLinks still removes images the vault cannot copy", () => {
		const note: OldNote = { ...GRAMMAR, body: "## General Usage\nPicture ![[gone.png]] here." };
		expect(convertNote(note, env({ keepFileLinks: true })).text).toContain("Picture here.");
	});

	it("keepUnresolvedLinks off turns unknown note links into text and drops embeds; on keeps both", () => {
		const off = convertNote(GRAMMAR, env()).text;
		expect(off).toContain("See Missing note");
		expect(off).not.toContain("![[Other note#Part]]");
		const on = env({ keepUnresolvedLinks: true });
		expect(convertNote(GRAMMAR, on).text).toContain("See [[Missing note]] and ![[Other note#Part]].");
		expect(on.counts.get("link-kept")).toBe(2);
		expect(on.counts.get("link-to-text")).toBe(0);
	});

	it("keepUnresolvedLinks keeps Markdown links to unknown notes", () => {
		const note: OldNote = { ...GRAMMAR, body: "## General Usage\nSee [the other](Other%20note.md)." };
		expect(convertNote(note, env({ keepUnresolvedLinks: true })).text).toContain("See [the other](Other%20note.md).");
		expect(convertNote(note, env()).text).toContain("See the other.");
	});

	it("keepBannerProps off drops banner properties; on keeps them unchanged after Manabi's keys", () => {
		const off = env();
		expect(Object.keys(frontmatter(convertNote(BOOK, off).text)).filter((k) => k.startsWith("banner"))).toEqual([]);
		expect(off.counts.get("property-dropped")).toBeGreaterThan(0);
		const on = env({ keepBannerProps: true });
		const fm = frontmatter(convertNote(BOOK, on).text);
		expect(fm).toMatchObject({ banner: "[[Sample cover.jpg]]", "banner-display": "cover", "banner-y": 0.4, book_code: "ScSA1" });
		const keys = Object.keys(fm);
		expect(keys.indexOf("banner")).toBeGreaterThan(keys.indexOf("book_code"));
		expect(on.counts.get("banner-kept")).toBe(3);
	});

	it("keepBannerProps keeps banners of plain notes; other dropped properties still go", () => {
		const fm = frontmatter(convertNote(PLAIN, env({ keepBannerProps: true })).text);
		expect(fm).toEqual({ banner: "[[welcome.jpg]]", tags: ["start"] });
		expect(frontmatter(convertNote(PLAIN, env()).text)).toEqual({ tags: ["start"] });
	});

	it("keepBannerProps does not count banners as dropped in mapNote", () => {
		const counts = new Counter();
		mapNote(BOOK, "book", demoSet([BOOK]), counts, { keepBannerProps: true });
		expect(counts.lines().filter((l) => l.includes("banner"))).toEqual([]);
	});
});

describe("convertNote with a pre-mapped note", () => {
	it("renders a kanji note from the caller's MappedNote into the kanji folder and template", () => {
		const e = env({}, [KANJI]);
		const out = convertNote(KANJI, e, KANJI_MAPPED);
		expect(out.path).toBe(`${PILLARS}/漢字 - かんじ (Kanji)/文.md`);
		const fm = frontmatter(out.text);
		expect(fm).toMatchObject({ meaning_en: "sentence", meaning_native: "Satz", on_readings: ["ブン"], description: "sentence, writing" });
		expect(fm["onReading"]).toBeUndefined();
		expect(out.text).toContain("| ブン | 文学 | literature |");
		expect(out.text).toMatch(/## Notes\n\nUsed in 文学\./);
	});

	it("refuses a pre-mapped note whose title does not match the file name", () => {
		expect(() => convertNote(KANJI, env({}, [KANJI]), { ...KANJI_MAPPED, values: { ...KANJI_MAPPED.values, title: "字" } })).toThrow(/would name it/);
	});

	it("mapNote has no mapping for old kanji notes", () => {
		expect(() => mapNote(KANJI, "kanji", demoSet([KANJI]), new Counter())).toThrow(/pass its MappedNote/);
	});
});

describe("AdaptContext", () => {
	const FACTS: DemoFacts = { notes: ["Manabi.md"], tags: new Set(["manabi/vocab/noun"]), flashcardTag: "flashcards", home: "Manabi" };
	const SR = { buryDate: "2026-11-17", buryList: ["abc"], settings: { flashcardTags: ["#ankikaado"] } };

	function adapt(ctx: Partial<AdaptContext>): Record<string, unknown> {
		return adaptPluginData("obsidian-spaced-repetition", SR, { facts: FACTS, themes: [], note: () => undefined, ...ctx });
	}

	it("resets the bury state by default (demo)", () => {
		expect(adapt({})).toMatchObject({ buryDate: "", buryList: [] });
	});

	it("keepReviewState keeps the bury state and still adapts the flashcard tag", () => {
		const out = adapt({ keepReviewState: true });
		expect(out).toMatchObject({ buryDate: "2026-11-17", buryList: ["abc"] });
		expect(out["settings"]).toMatchObject({ flashcardTags: ["#flashcards"] });
	});
});

describe("romajiTableFile", () => {
	it("is the documentation note the demo vault ships", () => {
		const file = romajiTableFile();
		expect(file.path).toBe(`${DOCUMENTATION_FOLDER}/${ROMAJI_TABLE_TITLE}.md`);
		expect(file.text).toBe(romajiTableNote());
		expect(documentationNotes().get(file.path)).toBe(file.text);
	});
});

describe("exports the migration imports", () => {
	it("keeps every name of the handoff exported", async () => {
		const modules = {
			build: await import("../../../scripts/demo-vault/build"),
			convert: await import("../../../scripts/demo-vault/convert"),
			images: await import("../../../scripts/demo-vault/images"),
			legacy: await import("../../../scripts/demo-vault/legacy"),
			report: await import("../../../scripts/demo-vault/report"),
			vault: await import("../../../scripts/demo-vault/vault"),
			guards: await import("../../../scripts/demo-vault/guards"),
			config: await import("../../../scripts/demo-vault/config"),
			srSettings: await import("../../../src/adapters/SrSettings"),
		};
		const expected: Record<keyof typeof modules, string[]> = {
			build: ["readSourceVault", "parseNote"],
			convert: ["convertNote", "DEMO_OPTIONS", "NO_PLUGINS"],
			images: ["ImageIndex", "isImageFile"],
			legacy: ["demoSet", "targetKind", "tagsOf", "mapNote"],
			report: ["Counter"],
			vault: ["demoSettings", "defaultTemplates", "demoData", "yamlPort", "documentationNotes", "romajiTableFile", "DOCUMENTATION_FOLDER", "SUPPORT_FOLDER"],
			guards: ["vaultProblems"],
			config: ["settingsFindings", "adaptAppearance", "adaptPluginData"],
			srSettings: ["reviewRoot"],
		};
		for (const [name, keys] of Object.entries(expected)) {
			const exported = Object.keys(modules[name as keyof typeof modules]);
			expect(exported, name).toEqual(expect.arrayContaining(keys));
		}
	});
});
