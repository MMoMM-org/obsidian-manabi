/** Spaced Repetition card separators and tag (SDD ADR-13, PRD AC-9.2). */

import { describe, expect, it } from "vitest";
import { createPluginShim, type PluginShim } from "../../src/adapters/PluginShim";
import { cardFormat, readSrSettings, withCardTag } from "../../src/adapters/SrSettings";
import { defaultData, type Settings } from "../../src/core/settings";
import { makeApp, type FakeSpacedRepetitionOptions } from "../helpers/makeApp";

const MANABI_FORMAT = { separators: { oneWay: ":::", bothWays: ":=:" }, tag: "ankikaado", source: "manabi" };

function shimWith(sr?: FakeSpacedRepetitionOptions): PluginShim {
	return createPluginShim(makeApp(sr ? { plugins: { spacedRepetition: sr } } : {}) as never);
}

function settings(flashcards: Partial<Settings["flashcards"]> = {}): Settings {
	const base = defaultData().settings;
	return { ...base, flashcards: { ...base.flashcards, ...flashcards } };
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
