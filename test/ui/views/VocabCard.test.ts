/**
 * `manabi-vocab` (T5.4; mockups/index.html: Vocab note; PRD AC-7.7, AC-11.1).
 */

import { afterEach, describe, expect, it } from "vitest";
import { MarkdownRenderer } from "../../__mocks__/obsidian";
import { R, button, note, settle, textOf, viewEnv } from "./harness";

const PATH = "Vocab/食べる.md";
const PROPS = { reading: "たべる", romaji: "taberu", meaning_en: "to eat", meaning_native: "essen", verb_class: "ichidan" };
const VERB = note([`${R}/vocab/verb`, `${R}/chapter/gensv1c01`], PROPS);
const GERMAN = { languages: { english: true, native: "de", preferNativeDescription: false }, icons: { enabled: true, ja: "🇯🇵", romaji: "🎌", english: "🇬🇧", native: "🌐" } };

/** "label value" per card row. */
function rows(el: HTMLElement): string[] {
	return [...el.querySelectorAll(".mnb-view-row")].map((r) => textOf(r as HTMLElement));
}

afterEach(() => {
	document.body.empty();
	MarkdownRenderer._calls.length = 0;
});

describe("manabi-vocab", () => {
	it("shows reading, romaji, meanings with icons and the class", async () => {
		const env = await viewEnv({ files: { [PATH]: VERB }, settings: GERMAN });
		const block = await env.render("manabi-vocab", PATH);
		expect(block.el.querySelector(".mnb-vocab-card")).not.toBeNull();
		expect(rows(block.el)).toEqual(["Reading たべる", "Romaji taberu", "English 🇬🇧 to eat", "German 🌐 essen", "Class Verb · Ichidan (ru-verb)"]);
	});

	it("shows only rows with values and Native when no native language is set", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/noun`], { reading: "ねこ", meaning_native: "Katze" }) } });
		const block = await env.render("manabi-vocab", PATH);
		expect(rows(block.el)).toEqual(["Reading ねこ", "Native Katze", "Class Noun"]);
	});

	it("labels adjective classes", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/adjective`], { adjective_class: "na" }) } });
		const block = await env.render("manabi-vocab", PATH);
		expect(rows(block.el)).toEqual(["Class Adjective · na-adjective"]);
	});

	it("AC-7.7 shows existing romaji while romaji is disabled, with the kept-value hint", async () => {
		const env = await viewEnv({ files: { [PATH]: VERB }, settings: { romaji: { enabled: false, style: "doubled", kanaAssist: false } } });
		const block = await env.render("manabi-vocab", PATH);
		expect(rows(block.el)).toContain("Romaji taberu (romaji is off; existing value kept)");
	});

	it("AC-7.7 shows no romaji row when the note has none", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/noun`], { reading: "ねこ" }) }, settings: { romaji: { enabled: false, style: "doubled", kanaAssist: false } } });
		const block = await env.render("manabi-vocab", PATH);
		expect(rows(block.el).some((r) => r.startsWith("Romaji"))).toBe(false);
	});

	it("renders an image-embed icon through MarkdownRenderer", async () => {
		const icons = { enabled: true, ja: "🇯🇵", romaji: "🎌", english: "![[gb.svg|16]]", native: "" };
		const env = await viewEnv({ files: { [PATH]: VERB }, settings: { icons } });
		await env.render("manabi-vocab", PATH);
		expect(MarkdownRenderer._calls).toEqual([{ markdown: "![[gb.svg|16]]", sourcePath: PATH }]);
	});

	it("shows no icons when icons are off", async () => {
		const env = await viewEnv({ files: { [PATH]: VERB }, settings: { ...GERMAN, icons: { ...GERMAN.icons, enabled: false } } });
		const block = await env.render("manabi-vocab", PATH);
		expect(rows(block.el)).toContain("English to eat");
	});

	it("AC-11.1 Edit opens the vocab form in edit mode with the note's current values", async () => {
		const env = await viewEnv({ files: { [PATH]: VERB } });
		const block = await env.render("manabi-vocab", PATH);
		button(block.el, "Edit").click();
		await settle();
		const [form] = env.forms();
		expect(form?.target()).toEqual({ mode: "edit", path: PATH });
		expect(form?.getDisplayText()).toBe("Edit vocab");
		const reading = form?.containerEl.querySelectorAll("input");
		expect([...(reading ?? [])].map((i) => i.value)).toEqual(expect.arrayContaining(["食べる", "たべる", "taberu", "to eat"]));
	});

	it("Add example sentence passes the note path to the injected action", async () => {
		const env = await viewEnv({ files: { [PATH]: VERB } });
		const block = await env.render("manabi-vocab", PATH);
		button(block.el, "Add example sentence").click();
		expect(env.sentences).toEqual([PATH]);
	});

	it("re-renders after the note's meaning changes", async () => {
		const env = await viewEnv({ files: { [PATH]: VERB } });
		const block = await env.render("manabi-vocab", PATH);
		await env.write(PATH, note([`${R}/vocab/verb`], { ...PROPS, meaning_en: "to consume" }));
		expect(rows(block.el)).toContain("English 🇬🇧 to consume");
	});

	it("states that the view needs a vocab note when the host is not one", async () => {
		const env = await viewEnv({ files: { "Notes/x.md": note([`${R}/grammar`]) } });
		const block = await env.render("manabi-vocab", "Notes/x.md");
		expect(textOf(block.el)).toBe("This view works in vocab notes.");
	});

	it("shows class values that are not in the list as written", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/verb`], { verb_class: "special" }) } });
		const block = await env.render("manabi-vocab", PATH);
		expect(rows(block.el)).toEqual(["Class Verb · special"]);
	});
});
