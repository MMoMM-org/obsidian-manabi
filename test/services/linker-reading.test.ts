/**
 * Reading-view linker (T6.3, SDD ADR-4): the markdown post-processor that
 * splits rendered text nodes into automatic `a.internal-link` anchors, and the
 * re-render of open Reading views on every linker change.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { MarkdownView, Plugin, type App, type MarkdownPostProcessorContext } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import { READING_RERENDER_DELAY_MS, linkReadingSection, registerReadingLinker } from "../../src/services/linker-reading";
import { FeedLinker } from "./linker-cm6.harness";

const NOTES = {
	"Vocab/食べ物.md": ["食べ物"],
	"Vocab/食べる.md": ["食べる", "食べ"],
	"Vocab/友達.md": ["友達"],
};

const SOURCE = "Diary/Today.md";

interface Mounted {
	app: App;
	plugin: Plugin;
	linker: FeedLinker;
	/** Renders `build` into a section and runs every registered post-processor on it. */
	render(build: (section: HTMLElement) => void, sourcePath?: string): Promise<HTMLElement>;
}

const mounted: Plugin[] = [];

function mount(notes: Record<string, string[]> = NOTES, files: Record<string, string> = { [SOURCE]: "diary" }): Mounted {
	const app = makeApp({ files });
	const plugin = new Plugin(app, { id: "manabi", name: "Manabi" });
	plugin.load();
	mounted.push(plugin);
	const linker = new FeedLinker(notes);
	registerReadingLinker(plugin as never, linker);
	return {
		app,
		plugin,
		linker,
		async render(build, sourcePath = SOURCE) {
			const section = document.body.createDiv();
			build(section);
			const ctx: MarkdownPostProcessorContext = {
				docId: "doc",
				sourcePath,
				frontmatter: undefined,
				addChild: () => {},
				getSectionInfo: () => null,
			};
			for (const processor of app.postProcessors) await processor(section, ctx);
			return section;
		},
	};
}

afterEach(() => {
	vi.useRealTimers();
	for (const plugin of mounted.splice(0)) plugin._runCleanup();
	document.body.replaceChildren();
});

function links(el: HTMLElement): HTMLAnchorElement[] {
	return [...el.querySelectorAll<HTMLAnchorElement>("a.mnb-auto-link")];
}

describe("linkReadingSection", () => {
	it("AC-10.1: splits a text node into text, a longest-match internal link and text", async () => {
		const { render } = mount();
		const section = await render((el) => el.createEl("p", { text: "今日は食べ物を食べた" }));
		const p = section.querySelector("p")!;
		expect(p.textContent).toBe("今日は食べ物を食べた");
		expect([...p.childNodes].map((n) => n.nodeName)).toEqual(["#text", "A", "#text", "A", "#text"]);
		const [food, eat] = links(section);
		expect(food).toMatchObject({ textContent: "食べ物" });
		expect(food!.classList.contains("internal-link")).toBe(true);
		expect(food!.getAttribute("data-href")).toBe("Vocab/食べ物");
		expect(food!.getAttribute("href")).toBe("Vocab/食べ物");
		expect(eat!.textContent).toBe("食べ");
		expect(eat!.getAttribute("data-href")).toBe("Vocab/食べる");
	});

	it("AC-10.1: links text inside inline formatting and across several text nodes", async () => {
		const { render } = mount();
		const section = await render((el) => {
			const p = el.createEl("p");
			p.append("友達と");
			p.createEl("strong", { text: "食べ物" });
		});
		expect(links(section).map((a) => a.getAttribute("data-href"))).toEqual(["Vocab/友達", "Vocab/食べ物"]);
		expect(section.querySelector("strong > a.internal-link")).not.toBeNull();
	});

	it.each([
		["a", (el: HTMLElement) => el.createEl("a", { text: "食べ物", href: "https://example.com" })],
		["code", (el: HTMLElement) => el.createEl("code", { text: "食べ物" })],
		["pre", (el: HTMLElement) => el.createEl("pre").createSpan({ text: "食べ物" })],
		[".internal-link", (el: HTMLElement) => el.createSpan({ cls: "internal-link" }).createSpan({ text: "食べ物" })],
		[".external-link", (el: HTMLElement) => el.createSpan({ cls: "external-link", text: "食べ物" })],
		[".math", (el: HTMLElement) => el.createSpan({ cls: "math" }).createSpan({ text: "食べ物" })],
		[".tag", (el: HTMLElement) => el.createSpan({ cls: "tag", text: "#食べ物" })],
		[".frontmatter", (el: HTMLElement) => el.createDiv({ cls: "frontmatter" }).createSpan({ text: "食べ物" })],
		[".metadata-container", (el: HTMLElement) => el.createDiv({ cls: "metadata-container" }).createSpan({ text: "食べ物" })],
		["mjx-container", (el: HTMLElement) => el.appendChild(el.ownerDocument.createElement("mjx-container")).append("食べ物")],
		["manabi-* class", (el: HTMLElement) => el.createDiv({ cls: "manabi-vocab" }).createSpan({ text: "食べ物" })],
		["block-language-manabi-*", (el: HTMLElement) => el.createDiv({ cls: "block-language-manabi-forms" }).createDiv({ text: "食べ物" })],
	])("AC-10.3: keeps text inside %s unlinked", async (_name, build) => {
		const { render } = mount();
		const section = await render((el) => {
			build(el);
			el.createEl("p", { text: "友達" });
		});
		expect(links(section).map((a) => a.textContent)).toEqual(["友達"]);
		expect(section.textContent).toContain("食べ物");
	});

	it("AC-10.3: skips an excluded section element itself", async () => {
		const { render } = mount();
		const section = await render((el) => {
			el.addClass("frontmatter");
			el.createSpan({ text: "食べ物" });
		});
		expect(links(section)).toEqual([]);
	});

	it("AC-10.3: never links the note to itself", async () => {
		const { render } = mount(NOTES, { "Vocab/食べ物.md": "food" });
		const section = await render((el) => el.createEl("p", { text: "食べ物と友達" }), "Vocab/食べ物.md");
		expect(links(section).map((a) => a.textContent)).toEqual(["友達"]);
	});

	it.each(["disabled", "excluded", "too-large"] as const)(
		"AC-10.3, AC-10.5: leaves the section untouched when the linker says %s",
		async (reason) => {
			const { render, linker } = mount();
			linker.decision = { link: false, reason };
			const section = await render((el) => el.createEl("p", { text: "食べ物" }));
			expect(links(section)).toEqual([]);
			expect(section.querySelector("p")!.childNodes).toHaveLength(1);
		},
	);

	it("AC-10.5: asks the linker with the source note's path and byte size", async () => {
		const { render, linker } = mount(NOTES, { [SOURCE]: "日記" });
		await render((el) => el.createEl("p", { text: "食べ物" }));
		expect(linker.asked).toEqual([[SOURCE, 6]]);
	});

	it("AC-10.3: does nothing without a source file", async () => {
		const { render, linker } = mount();
		const section = await render((el) => el.createEl("p", { text: "食べ物" }), "Missing.md");
		expect(links(section)).toEqual([]);
		expect(linker.asked).toEqual([]);
	});

	it("renders a hostile title as text, never as markup", async () => {
		const hostile = "<img src=x onerror=alert(1)>";
		const { render } = mount({ "Vocab/evil.md": [hostile] });
		const section = await render((el) => el.createEl("p", { text: `a ${hostile} b` }));
		expect(section.querySelector("img")).toBeNull();
		expect(links(section).map((a) => a.textContent)).toEqual([hostile]);
		expect(section.textContent).toBe(`a ${hostile} b`);
	});

	it("leaves text without matches as the same node", async () => {
		const { render } = mount();
		const section = await render((el) => el.createEl("p", { text: "こんにちは" }));
		const p = section.querySelector("p")!;
		expect(p.childNodes).toHaveLength(1);
		expect(p.firstChild!.nodeType).toBe(Node.TEXT_NODE);
	});

	// Spec 005 own-note fallback (AC-3.1): a shared key links to the next owner.
	it("links a key the own note shares to the next owner", async () => {
		const notes = { "Vocab/さん.md": ["さん"], "Kanji/山.md": ["山", "さん"] };
		const { render } = mount(notes, { "Vocab/さん.md": "san" });
		const section = await render((el) => el.createEl("p", { text: "田中さん" }), "Vocab/さん.md");
		expect(links(section).map((a) => [a.textContent, a.getAttribute("data-href")])).toEqual([["さん", "Kanji/山"]]);
	});

	it("is usable directly on a section with a trie and own path", () => {
		const linker = new FeedLinker(NOTES);
		const el = document.body.createDiv();
		el.createEl("p", { text: "食べ物" });
		linkReadingSection(el, linker.config.trie, null, linker.config.display);
		expect(links(el)).toHaveLength(1);
	});
});

describe("registerReadingLinker", () => {
	async function openViews(app: App, modes: Array<"source" | "preview">): Promise<MarkdownView[]> {
		const views: MarkdownView[] = [];
		for (const mode of modes) {
			const leaf = app.workspace.getLeaf(true);
			await leaf.openFile(app.vault.getFileByPath(SOURCE)!);
			const view = leaf.view as MarkdownView;
			view._setMode(mode);
			views.push(view);
		}
		return views;
	}

	it("AC-10.1: re-renders every open Reading view after a linker change, not editing views", async () => {
		const { app, linker } = mount();
		const [reading, editing, reading2] = await openViews(app, ["preview", "source", "preview"]);
		vi.useFakeTimers();
		linker.publish({ "Vocab/猫.md": ["猫"] });
		expect(reading!.previewMode.rerender).not.toHaveBeenCalled();
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS);
		expect(reading!.previewMode.rerender).toHaveBeenCalledWith(true);
		expect(reading2!.previewMode.rerender).toHaveBeenCalledTimes(1);
		expect(editing!.previewMode.rerender).not.toHaveBeenCalled();
	});

	it("coalesces a burst of linker changes into one re-render per Reading view", async () => {
		const { app, linker } = mount();
		const [reading, reading2] = await openViews(app, ["preview", "preview"]);
		vi.useFakeTimers();
		linker.publish({ "Vocab/猫.md": ["猫"] });
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS - 1);
		linker.publish({ "Vocab/犬.md": ["犬"] });
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS - 1);
		linker.publish(NOTES);
		expect(reading!.previewMode.rerender).not.toHaveBeenCalled();
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS);
		expect(reading!.previewMode.rerender).toHaveBeenCalledTimes(1);
		expect(reading2!.previewMode.rerender).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS * 10);
		expect(reading!.previewMode.rerender).toHaveBeenCalledTimes(1);
	});

	it("drops a pending re-render on unload", async () => {
		const { app, plugin, linker } = mount();
		const [reading] = await openViews(app, ["preview"]);
		vi.useFakeTimers();
		linker.publish({ "Vocab/猫.md": ["猫"] });
		plugin._runCleanup();
		mounted.splice(mounted.indexOf(plugin), 1);
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS * 10);
		expect(reading!.previewMode.rerender).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("uses the latest trie after a change", async () => {
		const { render, linker } = mount();
		linker.publish({ "Vocab/猫.md": ["猫"] });
		const section = await render((el) => el.createEl("p", { text: "猫と食べ物" }));
		expect(links(section).map((a) => a.textContent)).toEqual(["猫"]);
	});

	it("registers one post-processor and removes it and the subscription on unload", async () => {
		const { app, plugin, linker } = mount();
		const [reading] = await openViews(app, ["preview"]);
		expect(app.postProcessors.size).toBe(1);
		expect(linker.listeners.size).toBe(1);
		plugin._runCleanup();
		mounted.splice(mounted.indexOf(plugin), 1);
		expect(app.postProcessors.size).toBe(0);
		expect(linker.listeners.size).toBe(0);
		vi.useFakeTimers();
		linker.publish(NOTES);
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS * 10);
		expect(reading!.previewMode.rerender).not.toHaveBeenCalled();
	});
});
