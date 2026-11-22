/** Note conversion of the demo-vault build (scripts/demo-vault/convert.ts), on synthetic notes. */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { classify } from "../../../src/kinds/registry";
import { convertNote, outputPath, placeSections, type ConvertEnv } from "../../../scripts/demo-vault/convert";
import { demoSettings, defaultTemplates, yamlPort } from "../../../scripts/demo-vault/vault";
import { demoSet, type OldNote } from "../../../scripts/demo-vault/legacy";
import { splitSections } from "../../../scripts/demo-vault/markdown";
import { ImageIndex } from "../../../scripts/demo-vault/images";
import { Counter } from "../../../scripts/demo-vault/report";

const VOCAB_FOLDER = "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)";

const VERB: OldNote = {
	path: `${VOCAB_FOLDER}/たべる.md`,
	title: "たべる",
	fm: {
		Created: "2025-01-02",
		tags: ["linker-include", "ankikaado", "kinko/demo", "nihongo/vocab/verb"],
		NihongoDictionary: "たべる",
		NihongoRomaji: "taberu",
		NihongoTe: "たべて",
		NihongoVerbType: "Ichidan",
		TranslationEnglish: "to eat",
		TranslationNative: "essen",
		aliases: ["たべて"],
		description: "essen",
	},
	body: [
		"",
		"> [!vocab]",
		"> ```dataviewjs",
		'> await dv.view("dv_vocabMain")',
		"> ```",
		"",
		"`BUTTON[vocabMain]`",
		"",
		"## Related Words",
		"",
		"## Example Sentences",
		"`BUTTON[addSentence]`",
		"🇯🇵: [[たべる]]",
		"",
		"## Notes",
		"See [[Missing]].",
		"",
		"## Flashcards",
		"> [!flashcard]-",
		"> For more information on how to create a manual [[Spaced Repetition#Flashcards]]]",
		"",
		"たべる:=:essen",
		"",
	].join("\n"),
};

function env(notes: OldNote[] = [VERB]): ConvertEnv {
	return { settings: demoSettings(), templates: defaultTemplates(), yaml: yamlPort, counts: new Counter(), demo: demoSet(notes), images: new ImageIndex([]) };
}

function frontmatter(text: string): Record<string, unknown> {
	return YAML.parse(text.split("---\n")[1] ?? "") as Record<string, unknown>;
}

describe("convertNote", () => {
	it("renders a vocab note through the vocab template with the user's sections and card line", () => {
		const out = convertNote(VERB, env());
		expect(out.path).toBe(VERB.path);
		expect(frontmatter(out.text)).toEqual({
			tags: ["manabi/vocab/verb", "linker-include", "ankikaado", "fukushuu/vocab/verb"],
			aliases: ["たべて"],
			created: "2025-01-02",
			reading: "たべる",
			romaji: "taberu",
			meaning_en: "to eat",
			meaning_native: "essen",
			verb_class: "ichidan",
			forms_te: "たべて",
			description: "essen",
		});
		const body = out.text.split("---\n").slice(2).join("---\n");
		expect(body).toBe(
			[
				"",
				"```manabi-vocab",
				"```",
				"",
				"```manabi-forms",
				"```",
				"",
				"## Example sentences",
				"",
				"🇯🇵: [[たべる]]",
				"",
				"## Notes",
				"",
				"> [!tip]- Your notes",
				"> Add mnemonics, usage notes and links to related words here.",
				"",
				"See Missing.",
				"",
				"## Flashcard",
				"たべる:=:essen",
				"",
			].join("\n"),
		);
	});

	it("produces a note Manabi classifies as its kind", () => {
		const settings = demoSettings();
		const out = convertNote(VERB, env());
		const tags = frontmatter(out.text)["tags"] as string[];
		expect(classify({ path: out.path, tags }, settings)).toBe("vocab");
	});

	it("keeps a note of no Manabi kind as it is, minus the demo tag and dropped properties", () => {
		const doc: OldNote = { path: "Support/Doc.md", title: "Doc", fm: { tags: ["kinko/demo", "own/doc"], obsidianUIMode: "source" }, body: "Text `BUTTON[x]`\n" };
		expect(convertNote(doc, env([doc])).text).toBe("---\ntags:\n  - own/doc\n---\n\nText\n");
	});
});

describe("convertNote review tags", () => {
	const CHAPTER_VERB: OldNote = { ...VERB, fm: { ...VERB.fm, tags: [...(VERB.fm["tags"] as string[]), "gakushuu/chapter/sample/scsa1c01"] } };

	function tagsOf(note: OldNote, e: ConvertEnv): string[] {
		return frontmatter(convertNote(note, e).text)["tags"] as string[];
	}

	it("RV-4.1 a vocab note carries its kind review tag and one per chapter tag, none for the book tag", () => {
		const tags = tagsOf(CHAPTER_VERB, env([CHAPTER_VERB]));
		expect(tags).toEqual(["manabi/vocab/verb", "linker-include", "ankikaado", "manabi/book/scsa1", "manabi/chapter/scsa1c01", "fukushuu/vocab/verb", "fukushuu/chapter/scsa1c01"]);
	});

	it("RV-4.1 writes no review tags while reviews or the kind are off", () => {
		const off = env([CHAPTER_VERB]);
		off.settings.reviews.enabled = false;
		expect(tagsOf(CHAPTER_VERB, off).filter((t) => t.startsWith("fukushuu"))).toEqual([]);
		const vocabOff = env([CHAPTER_VERB]);
		vocabOff.settings.reviews.kinds.vocab = false;
		expect(tagsOf(CHAPTER_VERB, vocabOff).filter((t) => t.startsWith("fukushuu"))).toEqual([]);
	});

	it("RV-4.1 counts the review-tagged notes per kind", () => {
		const e = env([CHAPTER_VERB]);
		convertNote(CHAPTER_VERB, e);
		expect(e.counts.lines()).toContain("review-tagged: vocab 1");
		const off = env([CHAPTER_VERB]);
		off.settings.reviews.enabled = false;
		convertNote(CHAPTER_VERB, off);
		expect(off.counts.get("review-tagged")).toBe(0);
	});

	it("RV-4.1 uses Manabi's review tag setting as the root", () => {
		const own = env([CHAPTER_VERB]);
		own.settings.reviews.tag = "drill/jp";
		expect(tagsOf(CHAPTER_VERB, own).filter((t) => t.startsWith("drill/"))).toEqual(["drill/jp/vocab/verb", "drill/jp/chapter/scsa1c01"]);
	});
});

describe("placeSections", () => {
	const frame = splitSections("lead\n\n## Usage\n\n## Notes\n\n> [!tip] t\n");
	const plan = { slots: { "": "", usage: "usage" }, unmapped: { anchor: "notes", where: "before" as const }, dropEmpty: ["empty"] };

	it("appends mapped content to the frame section, inserts the others before the anchor and drops the old template's empty sections", () => {
		const old = splitSections("intro\n## Usage\nuse it\n## Rules\nr1\n## Empty\n\n## Part 2\n");
		const counts = new Counter();
		const placed = placeSections(frame, old, plan, counts);
		expect(placed.map((s) => [s.heading, s.lines])).toEqual([
			[null, ["lead", "", "intro"]],
			["## Usage", ["", "use it"]],
			["## Rules", ["", "r1"]],
			["## Part 2", []],
			["## Notes", ["", "> [!tip] t", ""]],
		]);
		expect(counts.get("empty-section")).toBe(1);
	});

	it("rejects a plan whose slot is not in the template", () => {
		const old = splitSections("## Usage\nx\n");
		expect(() => placeSections(frame, old, { ...plan, slots: { usage: "missing" } }, new Counter())).toThrow(/missing/);
	});
});

describe("outputPath", () => {
	it("moves collections from the old collections folder to Manabi's", () => {
		const settings = demoSettings();
		const path = "日本語の柱 - にほんごのはしら (Pillars of Japanese)/コレクション - (Collections)/Colours.md";
		expect(outputPath(path, "collection", settings)).toBe(`${settings.folders.collections}/Colours.md`);
		expect(outputPath("Support/Doc.md", "plain", settings)).toBe("Support/Doc.md");
	});

	it("rejects a note outside its kind's old folder", () => {
		expect(() => outputPath("Elsewhere/x.md", "vocab", demoSettings())).toThrow(/Elsewhere/);
	});
});
