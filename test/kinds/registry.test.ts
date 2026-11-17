/** Kind registry and classification (SDD Data Storage Changes "Classification", ADR-1). */

import { describe, expect, it } from "vitest";
import { KIND_IDS, bookTag, chapterTag, collectionTag, kindTag, noteTag, vocabTag } from "../../src/core/schema";
import { defaultData } from "../../src/core/settings";
import type { KindId } from "../../src/core/types";
import { KIND_FACTORIES, classifier, classify, createRegistry, isIndexExcluded, registry } from "../../src/kinds/registry";
import type { NoteKind } from "../../src/kinds/types";
import { settingsWith } from "./fixtures";

const settings = settingsWith();
const R = settings.tagRoot;
const note = (tags: string[], path = "Notes/x.md") => ({ path, tags });

describe("classify", () => {
	it.each<[string, KindId]>([
		[vocabTag(R, "verb"), "vocab"],
		[vocabTag(R, "noun"), "vocab"],
		[vocabTag(R, "adjective"), "vocab"],
		[vocabTag(R, "adverb"), "vocab"],
		[vocabTag(R, "other"), "vocab"],
		[kindTag(R, "kanji"), "kanji"],
		[kindTag(R, "grammar"), "grammar"],
		[kindTag(R, "collection"), "collection"],
		[kindTag(R, "book"), "book"],
		[kindTag(R, "chapter"), "chapter"],
		[kindTag(R, "exercise"), "exercise"],
		[noteTag(R), "note"],
		[noteTag(R, "Counting rules"), "note"],
		[`${noteTag(R)}/a/b`, "note"],
	])("classifies %s as %s", (tag, kind) => {
		expect(classify(note([tag]), settings)).toBe(kind);
	});

	it.each([
		["a bare vocab tag", `${R}/vocab`],
		["an unknown vocab type", `${R}/vocab/particle`],
		["a nested vocab tag", `${R}/vocab/verb/x`],
		["a book context tag", bookTag(R, "GenSV1")],
		["a chapter context tag", chapterTag(R, "GenSV1C01")],
		["a collection membership tag", collectionTag(R, "greetings")],
		["the bare root", R],
		["an empty note sub-tag", `${noteTag(R)}/`],
		["a tag under another root", "other/kanji"],
		["a root prefix", `${R}x/kanji`],
		["a kind tag without root", "kanji"],
	])("returns null for %s", (_label, tag) => {
		expect(classify(note([tag]), settings)).toBeNull();
	});

	it("returns null for a note without tags", () => {
		expect(classify(note([]), settings)).toBeNull();
	});

	it("uses only the configured root", () => {
		const custom = settingsWith({ tagRoot: "jp" });
		expect(classify(note(["jp/kanji"]), custom)).toBe("kanji");
		expect(classify(note([kindTag("manabi", "kanji")]), custom)).toBeNull();
	});

	it("matches tags with a leading # and in any letter case", () => {
		expect(classify(note([`#${kindTag(R, "kanji")}`]), settings)).toBe("kanji");
		expect(classify(note(["Manabi/Vocab/Verb"]), settings)).toBe("vocab");
		expect(classify(note(["kanji"]), settingsWith({ tagRoot: "Manabi" }))).toBeNull();
		expect(classify(note(["manabi/kanji"]), settingsWith({ tagRoot: "Manabi" }))).toBe("kanji");
	});

	it("ignores context and other tags next to the kind tag", () => {
		const tags = [bookTag(R, "GenSV1"), "linker-include", chapterTag(R, "GenSV1C01"), vocabTag(R, "noun")];
		expect(classify(note(tags), settings)).toBe("vocab");
	});

	it("resolves several kind tags by the rule order of the SDD, not the tag order", () => {
		expect(classify(note([kindTag(R, "chapter"), kindTag(R, "book")]), settings)).toBe("book");
		expect(classify(note([noteTag(R), vocabTag(R, "noun")]), settings)).toBe("vocab");
	});

	it.each([
		["a note in the template folder", `${settings.folders.templates}/vocab.md`],
		["a note in a template sub-folder", `${settings.folders.templates}/old/vocab.md`],
		["a saved new template version", "Notes/vocab.new.md"],
		["a saved new template version in any case", "Notes/vocab.NEW.MD"],
	])("returns null for %s", (_label, path) => {
		expect(classify(note([kindTag(R, "kanji")], path), settings)).toBeNull();
	});

	it("compares the template folder in NFC", () => {
		const nfd = settings.folders.templates.normalize("NFD");
		expect(nfd).not.toBe(settings.folders.templates);
		expect(classify(note([kindTag(R, "kanji")], `${nfd}/vocab.md`), settings)).toBeNull();
	});

	it("classifies notes next to the template folder", () => {
		const sibling = `${settings.folders.templates} old/vocab.md`;
		expect(classify(note([kindTag(R, "kanji")], sibling), settings)).toBe("kanji");
		expect(classify(note([kindTag(R, "kanji")], "Notes/new.md"), settings)).toBe("kanji");
		expect(classify(note([kindTag(R, "kanji")], "Notes/a.new.md notes.md"), settings)).toBe("kanji");
	});

	it.each(["Templates/", "Templates//"])("ignores trailing slashes in the template folder %j", (templates) => {
		const s = settingsWith({ folders: { templates } });
		expect(classify(note([kindTag(R, "kanji")], "Templates/vocab.md"), s)).toBeNull();
		expect(classify(note([kindTag(R, "kanji")], "Templates/old/vocab.md"), s)).toBeNull();
		expect(classify(note([kindTag(R, "kanji")], "Templates old/x.md"), s)).toBe("kanji");
	});

	it("excludes no folder when the template folder is only a slash", () => {
		expect(classify(note([kindTag(R, "kanji")], "x.md"), settingsWith({ folders: { templates: "/" } }))).toBe("kanji");
	});

	it("excludes no folder when the template folder is empty", () => {
		expect(classify(note([kindTag(R, "kanji")], "x.md"), settingsWith({ folders: { templates: "" } }))).toBe("kanji");
	});

	it("classifier binds the settings for the index store", () => {
		const classifyNote = classifier(settingsWith({ tagRoot: "jp" }));
		expect(classifyNote(note(["jp/grammar"]))).toBe("grammar");
		expect(classifyNote(note([kindTag("manabi", "grammar")]))).toBeNull();
	});
});

function fakeKind(id: KindId, label: string = id): NoteKind {
	return {
		id,
		label,
		icon: "file",
		fields: [],
		kindTags: () => [],
		folder: { role: "notes" },
		filename: () => "x",
		context: { inherit: true },
		duplicate: () => [],
	};
}

describe("createRegistry", () => {
	it("builds a registered kind from the current settings", () => {
		const registry = createRegistry({ kanji: (s) => fakeKind("kanji", `Kanji ${s.tagRoot}`) });
		expect(registry.get("kanji", settingsWith({ tagRoot: "jp" }))?.label).toBe("Kanji jp");
	});

	it("returns null for a kind that is not registered", () => {
		expect(createRegistry({}).get("vocab", settings)).toBeNull();
	});

	it("lists registered kinds in schema order", () => {
		const registry = createRegistry({ note: () => fakeKind("note"), vocab: () => fakeKind("vocab"), book: () => fakeKind("book") });
		expect(registry.ids()).toEqual(["vocab", "note", "book"]);
		expect(registry.all(settings).map((k) => k.id)).toEqual(["vocab", "note", "book"]);
	});

	it("rejects a factory that builds a kind under another id", () => {
		const registry = createRegistry({ grammar: () => fakeKind("kanji") });
		expect(() => registry.get("grammar", settings)).toThrow("Kind factory for grammar built kind kanji");
	});
});

describe("isIndexExcluded", () => {
	it.each([
		[`${settings.folders.templates}/vocab.md`, true],
		[`${settings.folders.templates.normalize("NFD")}/old/vocab.md`, true],
		["Notes/vocab.new.md", true],
		[`${settings.folders.templates} old/vocab.md`, false],
		["Notes/new.md", false],
	])("returns %j -> %s", (path, excluded) => {
		expect(isIndexExcluded(path, settings)).toBe(excluded);
	});
});

describe("KIND_FACTORIES", () => {
	const defaults = defaultData().settings;

	it("registers only known kind ids, each building its own kind", () => {
		for (const [id, factory] of Object.entries(KIND_FACTORIES)) {
			expect(KIND_IDS).toContain(id);
			expect(factory?.(settings).id).toBe(id);
		}
	});

	it.each(KIND_IDS)("registers %s and builds it for the default settings", (id) => {
		expect(KIND_FACTORIES[id]?.(defaults).id).toBe(id);
	});

	it("exposes every schema kind through the plugin registry in schema order", () => {
		expect(registry.ids()).toEqual([...KIND_IDS]);
		expect(registry.all(defaults).map((k) => k.id)).toEqual([...KIND_IDS]);
	});
});
