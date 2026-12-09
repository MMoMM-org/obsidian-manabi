/**
 * Word type rules for link colours (spec 006, SDD Internal API Changes,
 * traced walkthrough; PRD AC-1.2, 1.3, 2.1–2.3).
 */

import { describe, expect, it, vi } from "vitest";
import type { LinkKind, LinkTarget } from "../../../src/core/linker/trie";
import {
	agreedWordType,
	colouredWordType,
	isColourable,
	sameWordTypeDisplay,
	strictVocabType,
	typedTargets,
	WORD_TYPES,
	type TypedTarget,
	type WordType,
	type WordTypeDisplay,
} from "../../../src/core/linker/wordType";
import type { VocabType } from "../../../src/core/types";

const ROOT = "manabi";

function t(kind: LinkKind, wordType: VocabType | null, path = `${kind}-${String(wordType)}.md`): TypedTarget {
	return { path, kind, wordType };
}

function display(enabled: boolean, off: readonly WordType[] = []): WordTypeDisplay {
	const entry = (type: WordType): { enabled: boolean; color: string | null } => ({ enabled: !off.includes(type), color: null });
	return { enabled, verb: entry("verb"), noun: entry("noun"), adjective: entry("adjective"), adverb: entry("adverb") };
}

describe("WORD_TYPES", () => {
	it("lists the four colourable types", () => {
		expect(WORD_TYPES).toEqual(["verb", "noun", "adjective", "adverb"]);
	});
});

describe("strictVocabType", () => {
	it("returns the type of exactly one type tag", () => {
		expect(strictVocabType(["manabi/vocab/verb", "manabi/book/x"], ROOT)).toBe("verb");
	});

	it("returns other for an other tag", () => {
		expect(strictVocabType(["manabi/vocab/other"], ROOT)).toBe("other");
	});

	it("returns null without a type tag", () => {
		expect(strictVocabType(["manabi/kanji", "other/vocab/verb"], ROOT)).toBeNull();
		expect(strictVocabType([], ROOT)).toBeNull();
	});

	it("returns null for two different type tags", () => {
		expect(strictVocabType(["manabi/vocab/verb", "manabi/vocab/noun"], ROOT)).toBeNull();
	});

	it("counts the same type written twice as one", () => {
		expect(strictVocabType(["manabi/vocab/noun", "#Manabi/Vocab/Noun"], ROOT)).toBe("noun");
	});

	it("matches keys like vocabTypeOf: leading #, case, NFC, whitespace", () => {
		expect(strictVocabType(["#Manabi/Vocab/Adverb"], ROOT)).toBe("adverb");
		expect(strictVocabType([" manabi/vocab/ADJECTIVE "], ROOT)).toBe("adjective");
		const decomposed = "mánabi";
		expect(strictVocabType([`${decomposed.normalize("NFD")}/vocab/verb`], "mánabi")).toBe("verb");
	});

	it("returns null for tags under another root", () => {
		expect(strictVocabType(["japan/vocab/verb"], ROOT)).toBeNull();
	});
});

describe("typedTargets", () => {
	it("asks the resolver for vocab targets only", () => {
		const targets: LinkTarget[] = [
			{ path: "見る.md", kind: "vocab" },
			{ path: "見.md", kind: "kanji" },
			{ path: "ても.md", kind: "grammar" },
			{ path: "ある.md", kind: "vocab" },
		];
		const resolver = vi.fn((path: string): VocabType | null => (path === "見る.md" ? "verb" : "other"));
		expect(typedTargets(targets, resolver)).toEqual([
			{ path: "見る.md", kind: "vocab", wordType: "verb" },
			{ path: "見.md", kind: "kanji", wordType: null },
			{ path: "ても.md", kind: "grammar", wordType: null },
			{ path: "ある.md", kind: "vocab", wordType: "other" },
		]);
		expect(resolver.mock.calls.map(([path]) => path)).toEqual(["見る.md", "ある.md"]);
	});

	it("keeps an untyped vocab target as null", () => {
		expect(typedTargets([{ path: "x.md", kind: "vocab" }], () => null)).toEqual([{ path: "x.md", kind: "vocab", wordType: null }]);
	});
});

describe("sameWordTypeDisplay", () => {
	it("holds for equal copies and fails on any switch or colour", () => {
		expect(sameWordTypeDisplay(display(true), display(true))).toBe(true);
		expect(sameWordTypeDisplay(display(true), display(false))).toBe(false);
		expect(sameWordTypeDisplay(display(true), display(true, ["adverb"]))).toBe(false);
		const coloured = display(true);
		expect(sameWordTypeDisplay(display(true), { ...coloured, noun: { enabled: true, color: "#00ff00" } })).toBe(false);
	});
});

describe("isColourable", () => {
	it.each(["verb", "noun", "adjective", "adverb"] as const)("%s is colourable", (type) => {
		expect(isColourable(type)).toBe(true);
	});

	it.each(["other", null] as const)("%s is not colourable", (type) => {
		expect(isColourable(type)).toBe(false);
	});
});

describe("agreedWordType (traced walkthrough)", () => {
	it.each<[string, TypedTarget[], WordType | null]>([
		["single verb", [t("vocab", "verb")], "verb"],
		["two nouns + kanji", [t("vocab", "noun", "a.md"), t("vocab", "noun", "b.md"), t("kanji", null)], "noun"],
		["noun + adverb", [t("vocab", "noun"), t("vocab", "adverb")], null],
		["kanji only", [t("kanji", null)], null],
		["other only", [t("vocab", "other")], null],
		["empty list", [], null],
		["untyped vocab + adjective", [t("vocab", null), t("vocab", "adjective")], "adjective"],
	])("%s", (_name, targets, expected) => {
		expect(agreedWordType(targets)).toBe(expected);
	});
});

describe("colouredWordType", () => {
	it("colours the agreed type when everything is on", () => {
		expect(colouredWordType([t("vocab", "verb")], display(true))).toBe("verb");
	});

	it("returns null when the main switch is off", () => {
		expect(colouredWordType([t("vocab", "verb")], display(false))).toBeNull();
	});

	it("returns null when the agreed type is disabled", () => {
		expect(colouredWordType([t("vocab", "verb")], display(true, ["verb"]))).toBeNull();
	});

	it("still counts a disabled type: verb off with verb + noun → null", () => {
		expect(colouredWordType([t("vocab", "verb"), t("vocab", "noun")], display(true, ["verb"]))).toBeNull();
	});

	it("returns null when no type agrees", () => {
		expect(colouredWordType([t("kanji", null)], display(true))).toBeNull();
	});
});
