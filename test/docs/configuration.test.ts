/**
 * `docs/configuration.md` documents every setting (T7.6): each `key` a settings
 * definition binds a control to, and every leaf of the stored settings (folder
 * roles and lists have no control key), written in backticks.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaultData } from "../../src/core/settings";
import { markdownImages, missingNames, sectionOf } from "./helpers";

const ROOT = path.resolve(__dirname, "../..");
const DEFINITIONS = path.join(ROOT, "src/ui/settings/definitions");
const CONFIGURATION = path.join(ROOT, "docs/configuration.md");
/** Settings sections with nested keys (`icons`, `romaji`, …), from the stored defaults. */
const SECTIONS = Object.entries(defaultData().settings)
	.filter(([, value]) => value !== null && typeof value === "object" && !Array.isArray(value))
	.map(([key]) => key);
/**
 * `key: "tagRoot"`, plus dotted setting paths such as `"icons.ja"` passed to
 * helpers that build the control; only known sections count, so a literal like
 * `"jp.svg"` never demands a doc entry.
 */
const CONTROL_KEY = new RegExp(String.raw`\bkey:\s*"(\w+)"|"((?:${SECTIONS.join("|")})\.\w+)"`, "g");

function definitionKeys(): string[] {
	const keys = new Set<string>();
	for (const file of readdirSync(DEFINITIONS).filter((name) => name.endsWith(".ts"))) {
		const source = readFileSync(path.join(DEFINITIONS, file), "utf8");
		for (const match of source.matchAll(CONTROL_KEY)) {
			const key = match[1] ?? match[2];
			if (key) keys.add(key);
		}
	}
	return [...keys];
}

function settingLeaves(value: unknown, prefix = ""): string[] {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return [prefix];
	return Object.entries(value).flatMap(([key, child]) => settingLeaves(child, prefix ? `${prefix}.${key}` : key));
}

describe("docs/configuration.md", () => {
	const doc = readFileSync(CONFIGURATION, "utf8");

	it("finds the control keys of the settings definitions", () => {
		expect(definitionKeys()).toEqual(expect.arrayContaining(["tagRoot", "linker.enabled", "icons.ja"]));
		expect(SECTIONS).toEqual(expect.arrayContaining(["icons", "romaji", "linker", "flashcards", "translate", "languages"]));
	});

	it("names every key a settings definition binds a control to", () => {
		const missing = definitionKeys().filter((key) => !doc.includes(`\`${key}\``));

		expect(missing).toEqual([]);
	});

	it("names every stored setting, including folder roles and lists", () => {
		const missing = settingLeaves(defaultData().settings).filter((key) => !doc.includes(`\`${key}\``));

		expect(missing).toEqual([]);
	});

	// Spec 005 F4: the linking settings moved from the main page onto their own Linking page.
	describe("Linking", () => {
		const linking = sectionOf(doc, "Linking") ?? "";

		it("the screenshot's alt text and caption show the Linking page", () => {
			const shot = markdownImages(linking).find((image) => image.src === "images/settings-linking.png");
			const caption = /^\*(.+)\*$/m.exec(linking.slice(linking.indexOf("settings-linking.png")))?.[1] ?? "";

			expect(shot?.alt).toMatch(/Linking page/);
			expect(caption).toMatch(/Linking page/);
		});

		it("names every row of the Linking page and the entry's states on the main page", () => {
			const names = ["Automatic links", "Double linking", "Excluded folders", "Target order", "Numbered targets", '"On"', '"Off"', '"Off — Virtual Linker"'];

			expect(missingNames(names, linking)).toEqual([]);
		});

		// Spec 006 SDD "Cross-Component Boundaries": the CSS hooks and the opt-out class are public, for CSS snippets.
		it("names the word type colour CSS hooks and the per-note opt-out", () => {
			const names = ["`data-mnb-word-type`", "`--mnb-word-type-color`", "`manabi-plain`", "`cssclasses`"];

			expect(missingNames(names, linking)).toEqual([]);
		});
	});
});
