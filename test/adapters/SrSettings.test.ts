/** Spaced Repetition card separators and tag (SDD ADR-13, PRD AC-9.2). */

import { describe, expect, it } from "vitest";
import { createPluginShim, type PluginShim } from "../../src/adapters/PluginShim";
import { cardFormat, readSrSettings, reviewRoot, withCardTag } from "../../src/adapters/SrSettings";
import { defaultData, type Settings } from "../../src/core/settings";
import { makeApp, type FakeSpacedRepetitionOptions } from "../helpers/makeApp";

const MANABI_FORMAT = { separators: { oneWay: ":::", bothWays: ":=:" }, tag: "ankikaado", source: "manabi" };

function shimWith(sr?: FakeSpacedRepetitionOptions): PluginShim {
	return createPluginShim(makeApp(sr ? { plugins: { spacedRepetition: sr } } : {}) as never);
}

function settings(flashcards: Partial<Settings["flashcards"]> = {}, reviews: Partial<Settings["reviews"]> = {}): Settings {
	const base = defaultData().settings;
	return { ...base, flashcards: { ...base.flashcards, ...flashcards }, reviews: { ...base.reviews, ...reviews } };
}

const CUSTOM_SR = { singleLineCardSeparator: ";;", singleLineReversedCardSeparator: ";=;", flashcardTags: ["#karte"] };

describe("cardFormat", () => {
	it("follows Spaced Repetition by default", () => {
		expect(defaultData().settings.flashcards.followSr).toBe(true);
	});

	it("AC-9.2 uses Spaced Repetition's separators and tag, without the #", () => {
		expect(cardFormat(settings(), shimWith(CUSTOM_SR))).toEqual({
			separators: { oneWay: ";;", bothWays: ";=;" },
			tag: "karte",
			source: "sr",
		});
	});

	it("AC-9.2 falls back to ::: / :=: / ankikaado without Spaced Repetition", () => {
		expect(cardFormat(settings(), shimWith())).toEqual(MANABI_FORMAT);
	});

	it("AC-9.2 falls back when Spaced Repetition is disabled", () => {
		expect(cardFormat(settings(), shimWith({ ...CUSTOM_SR, enabled: false }))).toEqual(MANABI_FORMAT);
	});

	it("uses Manabi's own tag setting as the tag fallback", () => {
		expect(cardFormat(settings({ tag: "cards" }), shimWith()).tag).toBe("cards");
	});

	it("always uses Manabi's format when followSr is off", () => {
		expect(cardFormat(settings({ followSr: false }), shimWith(CUSTOM_SR))).toEqual(MANABI_FORMAT);
	});

	it("keeps a nested tag path", () => {
		expect(cardFormat(settings(), shimWith({ flashcardTags: ["#flashcards/jp", "#other"] })).tag).toBe("flashcards/jp");
	});

	it("falls back field by field", () => {
		const format = cardFormat(settings(), shimWith({ ...CUSTOM_SR, singleLineCardSeparator: "", flashcardTags: [] }));

		expect(format).toEqual({ separators: { oneWay: ":::", bothWays: ";=;" }, tag: "ankikaado", source: "sr" });
	});

	it("falls back to both defaults when the separators are identical", () => {
		const format = cardFormat(settings(), shimWith({ singleLineCardSeparator: "::", singleLineReversedCardSeparator: "::" }));

		expect(format.separators).toEqual({ oneWay: ":::", bothWays: ":=:" });
	});
});

describe("readSrSettings", () => {
	it("is null without Spaced Repetition", () => {
		expect(readSrSettings(shimWith())).toBeNull();
	});

	it("reads the separators and the first tag", () => {
		expect(readSrSettings(shimWith(CUSTOM_SR))).toEqual({ oneWay: ";;", bothWays: ";=;", tag: "karte" });
	});

	it.each([
		["a non-string separator", { singleLineCardSeparator: 3 }, "oneWay"],
		["an empty separator", { singleLineReversedCardSeparator: "" }, "bothWays"],
		["a multi-line separator", { singleLineCardSeparator: ":\n:" }, "oneWay"],
		["a tag list that is not an array", { flashcardTags: "#karte" }, "tag"],
		["an empty tag list", { flashcardTags: [] }, "tag"],
		["a non-string first tag", { flashcardTags: [7] }, "tag"],
		["a bare # tag", { flashcardTags: ["#"] }, "tag"],
		["a blank tag", { flashcardTags: ["  "] }, "tag"],
	])("drops %s", (_name, override, field) => {
		const read = readSrSettings(shimWith({ ...CUSTOM_SR, ...override }));

		expect(read).not.toBeNull();
		expect(read).not.toHaveProperty(field);
	});

	it("reads the first review tag without the #", () => {
		expect(readSrSettings(shimWith({ tagsToReview: ["#lernen", "#other"] }))?.reviewTag).toBe("lernen");
	});

	it.each([
		["an empty review tag list", { tagsToReview: [] }],
		["an empty first review tag", { tagsToReview: ["", "#other"] }],
		["a bare # review tag", { tagsToReview: ["#"] }],
		["a review tag list that is not an array", { tagsToReview: "#review" }],
	])("drops %s", (_name, override) => {
		const read = readSrSettings(shimWith({ ...CUSTOM_SR, ...override }));

		expect(read).not.toBeNull();
		expect(read).not.toHaveProperty("reviewTag");
	});

	it.each([
		["no data", { data: undefined }],
		["no settings", { data: {} }],
		["settings that are not an object", { data: { settings: "x" } }],
	])("reads nothing from a plugin with %s", (_name, shape) => {
		const app = makeApp({ plugins: { spacedRepetition: true } });
		const plugin = app.plugins.plugins["obsidian-spaced-repetition"];
		if (!plugin) throw new Error("fake SR missing");
		Object.assign(plugin, shape);

		expect(readSrSettings(createPluginShim(app as never))).toEqual({});
		expect(cardFormat(settings(), createPluginShim(app as never))).toEqual({ ...MANABI_FORMAT, source: "sr" });
	});
});

describe("withCardTag", () => {
	it("returns settings whose flashcard tag is the format's, leaving the input unchanged", () => {
		const base = settings();
		const format = cardFormat(base, shimWith(CUSTOM_SR));
		const out = withCardTag(base, format);
		expect(out.flashcards).toEqual({ ...base.flashcards, tag: "karte" });
		expect(base.flashcards.tag).toBe("ankikaado");
	});
});

describe("reviewRoot", () => {
	const MANABI_ROOT = { tag: "fukushuu", source: "manabi" };

	it("RV-2.2 uses Spaced Repetition's first review tag while it is followed", () => {
		expect(reviewRoot(settings(), shimWith({ tagsToReview: ["#lernen/jp"] }))).toEqual({ tag: "lernen/jp", source: "sr" });
	});

	it("RV-2.3 uses Manabi's review tag when Spaced Repetition is not followed", () => {
		expect(reviewRoot(settings({ followSr: false }, { tag: "wiederholen" }), shimWith({ tagsToReview: ["#lernen"] }))).toEqual({
			tag: "wiederholen",
			source: "manabi",
		});
	});

	it("RV-1.5 uses Manabi's review tag without Spaced Repetition", () => {
		expect(reviewRoot(settings(), shimWith())).toEqual(MANABI_ROOT);
	});

	it("RV-1.5 uses Manabi's review tag when Spaced Repetition is disabled", () => {
		expect(reviewRoot(settings(), shimWith({ tagsToReview: ["#lernen"], enabled: false }))).toEqual(MANABI_ROOT);
	});

	it("RV-2.3 uses Manabi's review tag when Spaced Repetition has no review tag", () => {
		expect(reviewRoot(settings(), shimWith({ tagsToReview: [""] }))).toEqual(MANABI_ROOT);
	});

	it.each([["#manabi"], ["#Manabi/review"]])("ADR-4 falls back with sr-collides when the SR review tag is %s", (tag) => {
		expect(reviewRoot(settings(), shimWith({ tagsToReview: [tag] }))).toEqual({ ...MANABI_ROOT, reason: "sr-collides" });
	});

	it.each([["#fuku shuu"], ["#study//review"]])("falls back without a reason for an invalid SR review tag %s", (tag) => {
		expect(reviewRoot(settings(), shimWith({ tagsToReview: [tag] }))).toEqual(MANABI_ROOT);
	});

	it.each([[""], ["manabi"], ["fuku shuu"]])("RV-1.4 falls back to the default review tag when Manabi's stored tag is %s", (tag) => {
		expect(reviewRoot(settings({ followSr: false }, { tag }), shimWith())).toEqual(MANABI_ROOT);
	});

	it("RV-1.4 falls back to the default review tag when SR collides and Manabi's stored tag is invalid", () => {
		expect(reviewRoot(settings({}, { tag: "manabi/x" }), shimWith({ tagsToReview: ["#manabi"] }))).toEqual({
			...MANABI_ROOT,
			reason: "sr-collides",
		});
	});

	const NO_ROOT = { tag: null, source: "manabi", reason: "no-root" };

	it("RV-1.4 has no review root when the default review tag is the tag root", () => {
		const base = settings({ followSr: false });
		expect(reviewRoot({ ...base, tagRoot: "fukushuu" }, shimWith())).toEqual(NO_ROOT);
	});

	it("RV-1.4 keeps a valid stored review tag when the default review tag is the tag root", () => {
		const base = settings({ followSr: false }, { tag: "wiederholen" });
		expect(reviewRoot({ ...base, tagRoot: "fukushuu" }, shimWith())).toEqual({ tag: "wiederholen", source: "manabi" });
	});

	it("RV-1.4 has no review root, not sr-collides, when SR collides and no Manabi review tag is valid", () => {
		expect(reviewRoot({ ...settings(), tagRoot: "fukushuu" }, shimWith({ tagsToReview: ["#fukushuu/sr"] }))).toEqual(NO_ROOT);
	});
});
