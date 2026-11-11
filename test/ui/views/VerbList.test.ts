/**
 * `manabi-verbs` (T5.4; SDD code blocks table: source `godan` / `ichidan` / `irregular`).
 */

import { afterEach, describe, expect, it } from "vitest";
import { R, button, links, note, settle, textOf, viewEnv } from "./harness";

const HOST = "Notes/Verbs.md";
const verb = (cls: string, props: Record<string, unknown> = {}) => note([`${R}/vocab/verb`], { verb_class: cls, ...props });

function rows(el: HTMLElement): string[] {
	return [...el.querySelectorAll("li")].map((r) => textOf(r));
}

afterEach(() => {
	document.body.empty();
});

describe("manabi-verbs", () => {
	it("lists the verbs of the class named in the block source", async () => {
		const files = {
			[HOST]: "Verbs\n",
			"Vocab/食べる.md": verb("ichidan", { reading: "たべる", meaning_en: "to eat" }),
			"Vocab/見る.md": verb("ichidan", { reading: "みる", meaning_en: "to see", meaning_native: "sehen" }),
			"Vocab/飲む.md": verb("godan", { reading: "のむ" }),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-verbs", HOST, " Ichidan \n");
		expect(rows(block.el)).toEqual(["見る みる · sehen", "食べる たべる · to eat"]);
	});

	it("AC-13.5 matches verb_class exactly and only verbs", async () => {
		const files = {
			[HOST]: "x\n",
			"Vocab/a.md": verb("godan"),
			"Vocab/b.md": verb("godan-ish"),
			"Vocab/c.md": note([`${R}/vocab/noun`], { verb_class: "godan" }),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-verbs", HOST, "godan");
		expect(links(block.el)).toEqual(["a"]);
	});

	it("AC-13.4 an unknown class in the source shows the error in the block", async () => {
		const env = await viewEnv({ files: { [HOST]: "x\n" } });
		const block = await env.render("manabi-verbs", HOST, "strong");
		expect(textOf(block.el)).toBe("This view could not be shown: unknown verb class “strong”. Use godan, ichidan or irregular. Edit the note to fix it.");
	});

	it("AC-13.2 no verbs shows the empty state; Add vocab pre-fills a verb of that class", async () => {
		const env = await viewEnv({ files: { [HOST]: "x\n" } });
		const block = await env.render("manabi-verbs", HOST, "godan");
		expect(textOf(block.el)).toBe("No godan verbs yet. Add vocab");
		button(block.el, "Add vocab").click();
		await settle();
		expect(env.forms()[0]?.target()).toEqual({ mode: "create", kind: "vocab", context: null, prefill: { type: "verb", verb_class: "godan" } });
	});

	it("re-renders when a verb's class changes", async () => {
		const env = await viewEnv({ files: { [HOST]: "x\n", "Vocab/a.md": verb("godan") } });
		const block = await env.render("manabi-verbs", HOST, "ichidan");
		expect(links(block.el)).toEqual([]);
		await env.write("Vocab/a.md", verb("ichidan"));
		expect(links(block.el)).toEqual(["a"]);
	});
});
