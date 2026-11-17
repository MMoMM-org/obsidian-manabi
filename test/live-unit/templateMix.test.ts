/**
 * The template status mix of the settings:templates screenshot (plan T7.3,
 * mockup settings "templates"): which template gets which status, and the
 * check that the settings page really shows it.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TemplateId } from "../../src/core/types";
import { ROW_NAMES, TEMPLATE_MIX, templateMixMismatches, templateSetup, type TemplateRowShown } from "../live/templateMix";

const shownAsPlanned = (): TemplateRowShown[] =>
	[
		["Vocab", "default"],
		["Kanji", "update"],
		["Grammar", "modified"],
		["Collection", "default"],
		["Note", "default"],
		["Book", "default"],
		["Chapter", "missing"],
		["Exercise", "default"],
		["Home", "default"],
	].map(([name, status]) => ({ name: name ?? "", status: status ?? "", button: status === "missing" ? "Restore" : "Open" }));

describe("TEMPLATE_MIX", () => {
	it("is the mockup's mix: Vocab and Book default, Kanji an update, Grammar modified, Chapter missing", () => {
		expect(TEMPLATE_MIX).toEqual({ vocab: "default", kanji: "update", grammar: "modified", book: "default", chapter: "missing" });
	});
});

describe("ROW_NAMES", () => {
	it("are the labels the settings rows really show", () => {
		const source = readFileSync(new URL("../../src/ui/settings/definitions/templates.ts", import.meta.url), "utf8");
		for (const [id, name] of Object.entries(ROW_NAMES)) expect(source).toContain(`${id}: ${JSON.stringify(name)},`);
	});
});

describe("templateSetup", () => {
	it("writes the bundled default unless the mix says otherwise", () => {
		const ids: TemplateId[] = ["vocab", "kanji", "grammar", "chapter", "home"];
		expect(ids.map((id) => templateSetup(id))).toEqual(["bundled", "older", "edited", "absent", "bundled"]);
	});
});

describe("templateMixMismatches", () => {
	it("is empty when every row shows its planned status and button", () => {
		expect(templateMixMismatches(shownAsPlanned())).toEqual([]);
	});

	it("names a row with another status (the screenshot vault without templates showed all missing)", () => {
		const shown = shownAsPlanned().map((r) => (r.name === "Vocab" ? { ...r, status: "missing", button: "Restore" } : r));
		expect(templateMixMismatches(shown)).toEqual(["Vocab: missing / Restore, want default / Open"]);
	});

	it("names rows still loading or not shown at all", () => {
		const shown = shownAsPlanned().filter((r) => r.name !== "Chapter").map((r) => (r.name === "Kanji" ? { ...r, status: "" } : r));
		expect(templateMixMismatches(shown)).toEqual(["Kanji:  / Open, want update / Open", "Chapter: not shown"]);
	});
});
