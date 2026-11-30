/**
 * `manabi-forms` (T5.4; mockups/index.html: Vocab note, states Normal and No forms).
 */

import { afterEach, describe, expect, it } from "vitest";
import { R, button, note, settle, textOf, viewEnv } from "./harness";

const PATH = "Vocab/食べる.md";

function rows(el: HTMLElement): string[] {
	return [...el.querySelectorAll(".mnb-view-row")].map((r) => textOf(r as HTMLElement));
}

afterEach(() => {
	document.body.empty();
});

describe("manabi-forms", () => {
	it("lists the 6 verb forms with English and Japanese labels, — for empty ones", async () => {
		const files = { [PATH]: note([`${R}/vocab/verb`], { forms_masu: "食べます", forms_te: ["食べて", "食べてる"] }) };
		const env = await viewEnv({ files });
		const block = await env.render("manabi-forms", PATH);
		expect(rows(block.el)).toEqual([
			"Polite present ます形 · masu-form 食べます",
			"Te-form (connecting, requests) て形 · te-form 食べて, 食べてる",
			"Plain past た形 · ta-form —",
			"Plain negative ない形 · nai-form —",
			"Conditional (if) ば形 · ba-form —",
			"Volitional (let's) 意向形 · ikou-kei —",
		]);
	});

	it("lists the 9 adjective forms", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/adjective`], { forms_adj_adverb: "高く" }) } });
		const block = await env.render("manabi-forms", PATH);
		expect(rows(block.el)).toHaveLength(9);
		expect(rows(block.el)[8]).toBe("Adverb 〜く 高く");
	});

	it("#29 labels a na-adjective's forms with na endings", async () => {
		const props = { adjective_class: "na", forms_adj_pres_aff_plain: "静かだ", forms_adj_adverb: "静かに" };
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/adjective`], props) } });
		const block = await env.render("manabi-forms", PATH);
		expect(rows(block.el)[0]).toBe("Present affirmative, plain 〜だ 静かだ");
		expect(rows(block.el)[3]).toBe("Present negative, polite 〜じゃないです / 〜ではありません —");
		expect(rows(block.el)[8]).toBe("Adverb 〜に 静かに");
	});

	it("AC-13.2 without form values shows No forms yet with Add forms opening the edit form", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/verb`], { reading: "たべる" }) } });
		const block = await env.render("manabi-forms", PATH);
		expect(textOf(block.el)).toBe("No forms yet. Add forms");
		button(block.el, "Add forms").click();
		await settle();
		expect(env.forms()[0]?.target()).toEqual({ mode: "edit", path: PATH });
	});

	it("renders nothing for types without forms", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/noun`], { reading: "ねこ" }) } });
		const block = await env.render("manabi-forms", PATH);
		expect(textOf(block.el)).toBe("");
	});

	it("shows forms added later", async () => {
		const env = await viewEnv({ files: { [PATH]: note([`${R}/vocab/verb`]) } });
		const block = await env.render("manabi-forms", PATH);
		await env.write(PATH, note([`${R}/vocab/verb`], { forms_ta: "食べた" }));
		expect(rows(block.el)).toContain("Plain past た形 · ta-form 食べた");
	});
});
