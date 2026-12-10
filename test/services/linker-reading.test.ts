/**
 * Reading-view linker (T6.3, SDD ADR-4): the markdown post-processor that
 * splits rendered text nodes into automatic `a.internal-link` anchors, and the
 * re-render of open Reading views on every linker change.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { MarkdownView, Plugin, type App, type MarkdownPostProcessorContext, type MarkdownRenderChild } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import {
	READING_RERENDER_DELAY_MS,
	linkReadingSection,
	registerReadingLinker,
	type ReadingLinkerOptions,
} from "../../src/services/linker-reading";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { FeedLinker, realLinker } from "./linker-cm6.harness";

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
	/** Children the post-processors added to the last rendered section (loaded, as Obsidian does). */
	children: MarkdownRenderChild[];
	/** Renders `build` into a section and runs every registered post-processor on it. */
	render(build: (section: HTMLElement) => void, sourcePath?: string): Promise<HTMLElement>;
}

const mounted: Plugin[] = [];

function mount(
	notes: Record<string, string[]> = NOTES,
	files: Record<string, string> = { [SOURCE]: "diary" },
	options?: ReadingLinkerOptions,
): Mounted {
	const app = makeApp({ files });
	const plugin = new Plugin(app, { id: "manabi", name: "Manabi" });
	plugin.load();
	mounted.push(plugin);
	const linker = new FeedLinker(notes);
	registerReadingLinker(plugin as never, linker, options);
	const children: MarkdownRenderChild[] = [];
	return {
		app,
		plugin,
		linker,
		children,
		async render(build, sourcePath = SOURCE) {
			children.length = 0;
			const section = document.body.createDiv();
			build(section);
			const ctx: MarkdownPostProcessorContext = {
				docId: "doc",
				sourcePath,
				frontmatter: undefined,
				addChild: (child) => {
					children.push(child);
					child.load();
				},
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
		linkReadingSection(el, linker.config, null);
		expect(links(el)).toHaveLength(1);
	});
});

// Spec 006 (PRD AC-1.4, AC-1.7, AC-1.8, AC-4.1): word type colours in the Reading view.
describe("word types in the Reading view", () => {
	it("marks links to typed vocab notes, a conjugated form of a verb included", async () => {
		const { render, linker } = mount();
		linker.wordTypes.set("Vocab/食べる.md", "verb");
		linker.wordTypes.set("Vocab/友達.md", "noun");
		const section = await render((el) => el.createEl("p", { text: "友達と食べた" }));
		expect(links(section).map((a) => [a.textContent, a.getAttribute("data-mnb-word-type")])).toEqual([
			["友達", "noun"],
			["食べ", "verb"],
		]);
	});

	it("leaves links to untyped notes without a word type", async () => {
		const { render } = mount();
		const section = await render((el) => el.createEl("p", { text: "食べ物" }));
		expect(links(section)).toHaveLength(1);
		expect(section.querySelector("[data-mnb-word-type]")).toBeNull();
	});

	it.each(["disabled", "excluded", "too-large"] as const)("adds no links and no word types when the linker says %s", async (reason) => {
		const { render, linker } = mount();
		linker.wordTypes.set("Vocab/食べる.md", "verb");
		linker.decision = { link: false, reason };
		const section = await render((el) => el.createEl("p", { text: "食べた" }));
		expect(links(section)).toEqual([]);
		expect(section.querySelector("[data-mnb-word-type]")).toBeNull();
	});

	it("never marks text outside automatic links", async () => {
		const { render, linker } = mount();
		linker.wordTypes.set("Vocab/食べる.md", "verb");
		const section = await render((el) => {
			el.createEl("code", { text: "食べた" });
			el.createEl("p", { text: "食べた" });
		});
		expect([...section.querySelectorAll("[data-mnb-word-type]")].map((n) => n.matches("a.mnb-auto-link"))).toEqual([true]);
	});
});

// PRD AC-1.8, SDD-5 (spec 006): the real linker's settings gate links and word types alike.
describe("word types behind a real linker in the Reading view", () => {
	const TYPED = { "Vocab/食べる.md": "---\ntags: [manabi/vocab/verb]\n---\nBody\n", "Diary/Today.md": "食べる", "Archive/Old.md": "食べる" };

	async function renderWith(sourcePath: string, change?: Parameters<typeof realLinker>[1]): Promise<HTMLElement> {
		const real = await realLinker(TYPED, change);
		const plugin = new Plugin(real.app, { id: "manabi", name: "Manabi" });
		plugin.load();
		mounted.push(plugin);
		registerReadingLinker(plugin as never, real.linker);
		const section = document.body.createDiv();
		section.createEl("p", { text: "食べる" });
		const ctx: MarkdownPostProcessorContext = { docId: "doc", sourcePath, frontmatter: undefined, addChild: () => {}, getSectionInfo: () => null };
		for (const processor of real.app.postProcessors) await processor(section, ctx);
		real.unload();
		return section;
	}

	it("marks the link to a typed vocab note with its word type", async () => {
		const section = await renderWith("Diary/Today.md");
		expect(links(section).map((a) => a.getAttribute("data-mnb-word-type"))).toEqual(["verb"]);
	});

	it("renders no link and no word type while automatic links are off", async () => {
		const section = await renderWith("Diary/Today.md", (s) => (s.linker.enabled = false));
		expect(links(section)).toEqual([]);
		expect(section.querySelector("[data-mnb-word-type]")).toBeNull();
	});

	it("renders no link and no word type in a note inside an excluded folder", async () => {
		const section = await renderWith("Archive/Old.md", (s) => (s.linker.excludedFolders = ["Archive"]));
		expect(links(section)).toEqual([]);
		expect(section.querySelector("[data-mnb-word-type]")).toBeNull();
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

// Spec 005 Reading-view wiring (T3.5; parity with Live Preview, AC-2.10):
// ambiguous anchors route their events to the target controller.
describe("ambiguous links in the Reading view", () => {
	/** "橋" is owned by two notes; the title owner ranks first. */
	const AMBIGUOUS = { "Vocab/橋.md": ["橋"], "Vocab/箸.md": ["箸", "橋"], "Vocab/友達.md": ["友達"] };

	function spyController() {
		return {
			open: vi.fn(),
			pointerEnter: vi.fn(),
			pointerLeave: vi.fn(),
			contextMenu: vi.fn(),
			pointerDown: vi.fn(),
			showMenuAt: vi.fn(),
		};
	}

	function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
		return new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
	}

	async function mountAmbiguous(numberedTargets = false) {
		const controller = spyController();
		const m = mount(AMBIGUOUS, { [SOURCE]: "diary" }, { targets: controller });
		m.linker.config = { ...m.linker.config, display: linkerDisplay(numberedTargets) };
		const section = await m.render((el) => el.createEl("p", { text: "橋と友達" }));
		const link = section.querySelector<HTMLElement>("a.mnb-ambiguous")!;
		return { ...m, controller, section, link };
	}

	it("renders an ambiguous match as the ambiguous anchor, with numbers when on", async () => {
		const off = await mountAmbiguous(false);
		expect(off.link).toMatchObject({ textContent: "橋" });
		expect(off.link.getAttribute("aria-label")).toBe("橋, 2 targets");
		expect(off.section.querySelector(".mnb-target-numbers")).toBeNull();
		const on = await mountAmbiguous(true);
		const numbers = on.section.querySelectorAll(".mnb-target-numbers a.internal-link");
		expect([...numbers].map((a) => a.getAttribute("data-href"))).toEqual(["Vocab/橋", "Vocab/箸"]);
	});

	it("routes click and middle click to open, keeping Obsidian's delegation out", async () => {
		const { link, controller, section } = await mountAmbiguous();
		const outer = vi.fn();
		section.addEventListener("click", outer);
		const click = mouse("click");
		link.dispatchEvent(click);
		expect(controller.open).toHaveBeenCalledWith(link, expect.anything(), click);
		expect(outer).not.toHaveBeenCalled();
		link.dispatchEvent(mouse("click", { button: 2 }));
		expect(controller.open).toHaveBeenCalledTimes(1);
		const middle = mouse("auxclick", { button: 1 });
		link.dispatchEvent(middle);
		expect(controller.open).toHaveBeenLastCalledWith(link, expect.anything(), middle);
		link.dispatchEvent(mouse("auxclick", { button: 2 }));
		expect(controller.open).toHaveBeenCalledTimes(2);
	});

	it("routes Enter to open", async () => {
		const { link, controller } = await mountAmbiguous();
		link.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
		expect(controller.open).not.toHaveBeenCalled();
		const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		link.dispatchEvent(enter);
		expect(controller.open).toHaveBeenCalledWith(link, expect.anything(), enter);
	});

	it("routes mouseover to pointerEnter and mouseout to pointerLeave unless the pointer stays inside", async () => {
		const { link, controller, section } = await mountAmbiguous();
		link.dispatchEvent(mouse("mouseover"));
		expect(controller.pointerEnter).toHaveBeenCalledWith(link, expect.anything());
		link.dispatchEvent(mouse("mouseout", { relatedTarget: link.firstChild }));
		expect(controller.pointerLeave).not.toHaveBeenCalled();
		link.dispatchEvent(mouse("mouseout", { relatedTarget: section }));
		expect(controller.pointerLeave).toHaveBeenCalledWith(link);
	});

	it("routes a mouse context menu and pointerdown to the controller", async () => {
		const { link, controller } = await mountAmbiguous();
		const menu = mouse("contextmenu", { button: 2, clientX: 40, clientY: 30 });
		link.dispatchEvent(menu);
		expect(controller.contextMenu).toHaveBeenCalledWith(link, expect.anything(), menu);
		const down = mouse("pointerdown");
		link.dispatchEvent(down);
		expect(controller.pointerDown).toHaveBeenCalledWith(link, expect.anything(), down);
	});

	it("shows the menu at the anchor for a keyboard context menu (Shift+F10, Menu key)", async () => {
		const { link, controller } = await mountAmbiguous();
		link.getBoundingClientRect = () => ({ left: 12, top: 20, bottom: 36, right: 30, width: 18, height: 16, x: 12, y: 20, toJSON: () => ({}) });
		const focus = vi.spyOn(link, "focus");
		const menu = mouse("contextmenu");
		link.dispatchEvent(menu);
		expect(controller.contextMenu).not.toHaveBeenCalled();
		expect(menu.defaultPrevented).toBe(true);
		const [targets, host, position] = controller.showMenuAt.mock.calls[0]!;
		expect(targets.map((t: { path: string }) => t.path)).toEqual(["Vocab/橋.md", "Vocab/箸.md"]);
		expect(position).toEqual({ x: 12, y: 36, doc: document });
		host.restoreFocus();
		expect(focus).toHaveBeenCalled();
	});

	it("gives the controller a host for the section's source path, with the section's render child as hover parent", async () => {
		const { link, controller, app, children } = await mountAmbiguous();
		link.dispatchEvent(mouse("mouseover"));
		const host = controller.pointerEnter.mock.calls[0]![1];
		expect(host.workspace).toBe(app.workspace);
		expect(host.sourcePath).toBe(SOURCE);
		expect(children).toHaveLength(1);
		expect(host.hoverParent).toBe(children[0]);
		expect(host.restoreFocus).toBeUndefined();
	});

	it("removes the listeners with the section's render child", async () => {
		const { link, controller, children } = await mountAmbiguous();
		children[0]!.unload();
		link.dispatchEvent(mouse("click"));
		expect(controller.open).not.toHaveBeenCalled();
	});

	it("leaves single-target links and the numbers to Obsidian", async () => {
		const { section, controller, children } = await mountAmbiguous(true);
		const single = section.querySelector<HTMLElement>('a.internal-link[data-href="Vocab/友達"]')!;
		const number = section.querySelector<HTMLElement>(".mnb-target-numbers a")!;
		for (const el of [single, number]) {
			for (const type of ["click", "mouseover", "mouseout", "contextmenu", "pointerdown"]) el.dispatchEvent(mouse(type, { clientX: 5, clientY: 5 }));
		}
		for (const spy of Object.values(controller)) expect(spy).not.toHaveBeenCalled();
		expect(single.classList.contains("mnb-auto-link")).toBe(true);
		expect(children).toHaveLength(1);
	});

	it("adds no render child to a section without ambiguous links", async () => {
		const { render, children } = mount(AMBIGUOUS, { [SOURCE]: "diary" }, { targets: spyController() });
		await render((el) => el.createEl("p", { text: "友達" }));
		expect(children).toEqual([]);
	});

	it("re-renders open Reading views after a display change, coalesced", async () => {
		const { app, linker } = mount(AMBIGUOUS, { [SOURCE]: "diary" }, { targets: spyController() });
		const leaf = app.workspace.getLeaf(true);
		await leaf.openFile(app.vault.getFileByPath(SOURCE)!);
		const view = leaf.view as MarkdownView;
		view._setMode("preview");
		vi.useFakeTimers();
		for (const numberedTargets of [true, false, true]) {
			linker.config = { ...linker.config, display: linkerDisplay(numberedTargets) };
			for (const listener of linker.listeners) listener(linker.config);
		}
		vi.advanceTimersByTime(READING_RERENDER_DELAY_MS - 1);
		expect(view.previewMode.rerender).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(view.previewMode.rerender).toHaveBeenCalledTimes(1);
	});

	it("renders ambiguous anchors without listeners when no controller is given", async () => {
		const { render, children } = mount(AMBIGUOUS);
		const section = await render((el) => el.createEl("p", { text: "橋" }));
		expect(section.querySelector("a.mnb-ambiguous")).not.toBeNull();
		expect(children).toEqual([]);
	});
});
