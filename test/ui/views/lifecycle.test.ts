/**
 * Code-block lifecycle (T5.4; PRD Feature 13; SDD Implementation Gotchas):
 * every `manabi-*` block renders from the index, re-renders only after an
 * affected change, unsubscribes on unload and section re-render, waits for
 * the index, follows a rename and contains its own errors.
 */

import { afterEach, describe, expect, it } from "vitest";
import { augmentEl } from "../../__mocks__/obsidian/dom";
import { BOOK, book } from "./fixtures";
import { R, button, note, settle, textOf, viewEnv } from "./harness";
import { MarkdownRenderChild, MarkdownRenderer, type MarkdownPostProcessorContext } from "../../__mocks__/obsidian";

const VOCAB = "Vocab/食べる.md";
const vocab = (meaning = "to eat", extra: Record<string, unknown> = {}) =>
	note([`${R}/vocab/verb`], { reading: "たべる", romaji: "taberu", meaning_en: meaning, verb_class: "ichidan", ...extra });

afterEach(() => {
	document.body.empty();
	MarkdownRenderer._calls.length = 0;
	MarkdownRenderer._components.length = 0;
});

describe("AC-13.1 code blocks render from the index", () => {
	it("registers every manabi block", async () => {
		const env = await viewEnv();
		const languages = [...env.app.codeBlockProcessors.keys()];
		expect(languages).toEqual(
			expect.arrayContaining(["manabi-vocab", "manabi-forms", "manabi-chapters", "manabi-chapter-notes", "manabi-collection", "manabi-verbs", "manabi-actions"]),
		);
	});

	it("reads the note from the index, not from the stale ctx.frontmatter", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const block = await env.render("manabi-vocab", VOCAB, "", { reading: "stale", meaning_en: "stale" });
		expect(textOf(block.el)).toContain("たべる");
		expect(textOf(block.el)).not.toContain("stale");
	});

	it("AC-13.1 re-renders after an affected change without reopening the note", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const block = await env.render("manabi-vocab", VOCAB);
		await env.write(VOCAB, vocab("to dine"));
		expect(textOf(block.el)).toContain("to dine");
	});

	it("does not re-render on an unrelated index change", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const block = await env.render("manabi-vocab", VOCAB);
		const before = block.el.firstElementChild;
		await env.write("Kanji/食.md", note([`${R}/kanji`]));
		expect(block.el.firstElementChild).toBe(before);
		await env.write(VOCAB, vocab("to dine"));
		expect(block.el.firstElementChild).not.toBe(before);
	});

	it("stops updating after unload", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const block = await env.render("manabi-vocab", VOCAB);
		block.unload();
		await env.write(VOCAB, vocab("to dine"));
		expect(textOf(block.el)).toContain("to eat");
	});

	it("a section re-render leaves only the new block subscribed", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const block = await env.render("manabi-vocab", VOCAB);
		const old = block.el;
		await block.rerender();
		await settle();
		await env.write(VOCAB, vocab("to dine"));
		expect(textOf(old)).toContain("to eat");
		expect(textOf(block.el)).toContain("to dine");
	});

	it("shows Loading index… until the index is ready, then renders", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() }, indexReady: false });
		const block = await env.render("manabi-vocab", VOCAB);
		expect(textOf(block.el)).toBe("Loading index…");
		await env.startIndex();
		await settle();
		expect(textOf(block.el)).toContain("たべる");
	});

	it("does not render when the index becomes ready after unload", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() }, indexReady: false });
		const block = await env.render("manabi-vocab", VOCAB);
		block.unload();
		await env.startIndex();
		await settle();
		expect(textOf(block.el)).toBe("Loading index…");
	});

	it("follows a rename of the host note", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const block = await env.render("manabi-vocab", VOCAB);
		const file = env.app.vault.getFileByPath(VOCAB);
		if (!file) throw new Error("missing note");
		await env.app.vault.rename(file, "Vocab/食べる (verb).md");
		await settle();
		await env.write("Vocab/食べる (verb).md", vocab("to dine"));
		expect(textOf(block.el)).toContain("to dine");
	});

	it("AC-13.4 a failing block shows the error inside that block only", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab("to eat", { romaji: ["a", "b"], forms_masu: "食べます" }) } });
		const card = await env.render("manabi-vocab", VOCAB);
		const forms = await env.render("manabi-forms", VOCAB);
		expect(card.el.querySelector(".mnb-view-error")?.textContent).toBe(
			"This view could not be shown: the property “romaji” has an invalid value (a list). Edit the note to fix it.",
		);
		expect(forms.el.querySelector(".mnb-view-error")).toBeNull();
		expect(textOf(forms.el)).toContain("食べます");
	});

	it("renders into the document of a popout window", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() } });
		const popout = document.implementation.createHTMLDocument("popout");
		const el = augmentEl(popout.createElement("div"));
		popout.body.appendChild(el);
		const children: MarkdownRenderChild[] = [];
		const ctx = { docId: "p", sourcePath: VOCAB, frontmatter: undefined, addChild: (c: MarkdownRenderChild) => children.push(c), getSectionInfo: () => null } as MarkdownPostProcessorContext;
		const handler = env.app.codeBlockProcessors.get("manabi-vocab");
		await handler?.("", el, ctx);
		for (const c of children) c.load();
		await settle();
		expect(textOf(el)).toContain("たべる");
		for (const node of el.querySelectorAll("*")) expect(node.ownerDocument).toBe(popout);
		for (const c of children) c.unload();
	});

	it("a re-render drops the previous render's button listeners", async () => {
		const env = await viewEnv({ files: { [BOOK]: book() } });
		const block = await env.render("manabi-actions", BOOK);
		const old = button(block.el, "Add chapter");
		await env.write(BOOK, note([`${R}/book`, `${R}/book/gensv1`, "extra"], { book_code: "GenSV1" }));
		expect(button(block.el, "Add chapter")).not.toBe(old);
		old.click();
		await settle();
		expect(env.forms()).toHaveLength(0);
	});

	it("a re-render unloads the component that owns a rendered icon embed", async () => {
		const icons = { enabled: true, ja: "🇯🇵", romaji: "🎌", english: "![[gb.svg|16]]", native: "" };
		const env = await viewEnv({ files: { [VOCAB]: vocab() }, settings: { icons } });
		await env.render("manabi-vocab", VOCAB);
		const [owner] = MarkdownRenderer._components;
		let unloaded = false;
		owner?.register(() => (unloaded = true));
		await env.write(VOCAB, vocab("to dine"));
		expect(MarkdownRenderer._components).toHaveLength(2);
		expect(unloaded).toBe(true);
	});

	it("follows a rename of the host while the index is still loading", async () => {
		const env = await viewEnv({ files: { [VOCAB]: vocab() }, indexReady: false });
		const block = await env.render("manabi-vocab", VOCAB);
		const file = env.app.vault.getFileByPath(VOCAB);
		if (!file) throw new Error("missing note");
		await env.app.vault.rename(file, "Vocab/食べる (verb).md");
		await env.startIndex();
		await settle();
		expect(textOf(block.el)).toContain("たべる");
	});
});
