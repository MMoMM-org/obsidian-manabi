/**
 * The target strip and the controller of ambiguous automatic links (spec 005,
 * T3.2; SDD Example "Strip lifecycle and preview", Runtime View, state
 * diagram). Acceptance criteria of spec 005 are cited in comments only: the
 * traceability gate maps AC ids in titles to spec 001.
 */

import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HoverParent, Workspace } from "obsidian";
import { Menu, MarkdownView, Notice, Plugin } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import { LinkTrie, type LinkTarget } from "../../src/core/linker/trie";
import { typedTargets } from "../../src/core/linker/wordType";
import type { VocabType } from "../../src/core/types";
import { createAutoLink } from "../../src/services/autoLink";
import { TARGETS_HOVER_SOURCE, TargetController, registerTargetCommand, type TargetHost } from "../../src/services/linker-targets";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { FeedLinker, testMarkdown } from "./linker-cm6.harness";

const SAN: readonly LinkTarget[] = [
	{ path: "Vocab/さん.md", kind: "vocab" },
	{ path: "Kanji/山.md", kind: "kanji" },
];

/** SAN without word types, for the menu shown at a position. */
const UNTYPED_SAN = typedTargets(SAN, () => null);

/** A typed vocab target, an untyped one, grammar and kanji (spec 006 strip and menu text). */
const TYPED_MIX: readonly LinkTarget[] = [
	{ path: "Vocab/帰る.md", kind: "vocab" },
	{ path: "Vocab/さん.md", kind: "vocab" },
	{ path: "Grammar/〜さん.md", kind: "grammar" },
	{ path: "Kanji/山.md", kind: "kanji" },
];

const SOURCE = "Notes/日記.md";
const STRIP = ".mnb-target-strip";
const ENTRY = ".mnb-target-entry";

interface FakeWorkspace {
	trigger: ReturnType<typeof vi.fn>;
	openLinkText: ReturnType<typeof vi.fn>;
}

interface Rect {
	top: number;
	left: number;
	width: number;
	height: number;
}

const LINK_RECT: Rect = { top: 200, left: 100, width: 30, height: 20 };
const STRIP_SIZE = { width: 180, height: 26 };

let rects: Map<Element, Rect>;

function domRect({ top, left, width, height }: Rect): DOMRect {
	return { top, left, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

/** jsdom lays nothing out: the link gets its rect from `rects`, the strip a fixed size. */
function stubLayout(): void {
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
		const own = rects.get(this);
		if (own) return domRect(own);
		if (this.classList.contains("mnb-target-strip")) return domRect({ top: 0, left: 0, ...STRIP_SIZE });
		return domRect({ top: 0, left: 0, width: 0, height: 0 });
	});
}

function makeWorkspace(): FakeWorkspace {
	return { trigger: vi.fn(), openLinkText: vi.fn(async () => {}) };
}

function makeHost(workspace: FakeWorkspace, extra: Partial<TargetHost> = {}): TargetHost {
	const hoverParent: HoverParent = { hoverPopover: null };
	return { workspace: workspace as unknown as Workspace, sourcePath: SOURCE, hoverParent, ...extra };
}

/** Word types by target path; a path not listed has none. */
type WordTypes = Readonly<Record<string, VocabType>>;

function mountLink(targets: readonly LinkTarget[] = SAN, rect: Rect = LINK_RECT, wordTypes: WordTypes = {}): HTMLElement {
	const p = document.body.createEl("p");
	const link = createAutoLink("さん", typedTargets(targets, (path) => wordTypes[path] ?? null), linkerDisplay());
	p.append("田中", link, "は先生です。");
	rects.set(link, rect);
	return link;
}

function strips(doc: Document = document): HTMLElement[] {
	return Array.from(doc.querySelectorAll<HTMLElement>(STRIP));
}

function theStrip(): HTMLElement {
	const all = strips();
	expect(all).toHaveLength(1);
	return all[0]!;
}

function entries(): HTMLAnchorElement[] {
	return Array.from(theStrip().querySelectorAll<HTMLAnchorElement>(ENTRY));
}

function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
	return new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
}

/** jsdom has no PointerEvent: a MouseEvent with the pointer fields. */
function pointer(type: string, init: MouseEventInit & { pointerType?: string; pointerId?: number } = {}): PointerEvent {
	const { pointerType = "mouse", pointerId = 1, ...rest } = init;
	const event = mouse(type, rest);
	Object.defineProperties(event, { pointerType: { value: pointerType }, pointerId: { value: pointerId } });
	return event as PointerEvent;
}

let controller: TargetController;
let workspace: FakeWorkspace;
let host: TargetHost;

beforeEach(() => {
	vi.useFakeTimers();
	rects = new Map();
	stubLayout();
	controller = new TargetController();
	controller.load();
	workspace = makeWorkspace();
	host = makeHost(workspace);
});

afterEach(() => {
	controller.unload();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("TargetController strip", () => {
	// SDD AC-2.2, AC-7.3 (spec 005).
	it("shows one strip in the link's document listing every target as 'n title · kind' in ranking order", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		expect(entries().map((e) => e.textContent)).toEqual(["1さん · vocab", "2山 · kanji"]);
		expect(entries().map((e) => e.getAttribute("data-href"))).toEqual(["Vocab/さん", "Kanji/山"]);
		const [first] = entries();
		expect(first!.querySelector(".mnb-target-entry-number")?.textContent).toBe("1");
		expect(first!.querySelector(".mnb-target-entry-kind")?.textContent).toBe("· vocab");
		expect(theStrip().parentElement).toBe(document.body);
	});

	// Spec 006 PRD AC-2.4, SDD-7: a vocab entry names its word type, "other" included.
	it("names the word type of a typed vocab entry as 'n title · vocab · type'", () => {
		controller.pointerEnter(mountLink(SAN, LINK_RECT, { "Vocab/さん.md": "noun" }), host);
		expect(entries().map((e) => e.textContent)).toEqual(["1さん · vocab · noun", "2山 · kanji"]);
		expect(entries()[0]!.querySelector(".mnb-target-entry-kind")?.textContent).toBe("· vocab · noun");
	});

	it("names the word type 'other' like any other type", () => {
		controller.pointerEnter(mountLink(SAN, LINK_RECT, { "Vocab/さん.md": "other" }), host);
		expect(entries().map((e) => e.textContent)).toEqual(["1さん · vocab · other", "2山 · kanji"]);
	});

	it("leaves untyped vocab, kanji and grammar entries as 'n title · kind'", () => {
		controller.pointerEnter(mountLink(TYPED_MIX, LINK_RECT, { "Vocab/帰る.md": "verb" }), host);
		expect(entries().map((e) => e.textContent)).toEqual(["1帰る · vocab · verb", "2さん · vocab", "3〜さん · grammar", "4山 · kanji"]);
	});

	it("floats above the word, outside the text, without changing its layout", () => {
		const link = mountLink();
		const paragraph = link.parentElement!;
		const before = paragraph.innerHTML;
		controller.pointerEnter(link, host);
		const strip = theStrip();
		expect(paragraph.innerHTML).toBe(before);
		expect(strip.hasClass("mnb-target-strip")).toBe(true);
		expect(strip.style.top).toBe(`${LINK_RECT.top - STRIP_SIZE.height - 4}px`);
		expect(strip.style.left).toBe(`${LINK_RECT.left - 6}px`);
	});

	it("opens below the word when there is no room above", () => {
		const link = mountLink(SAN, { top: 10, left: 100, width: 30, height: 20 });
		controller.pointerEnter(link, host);
		expect(theStrip().style.top).toBe(`${10 + 20 + 4}px`);
	});

	// SDD AC-2.2 (spec 005): "below when no room" is measured against the view, not the window.
	it("opens below the word when it sits at the top of its view", () => {
		const view = document.body.createDiv({ cls: "view-content" });
		rects.set(view, { top: 80, left: 0, width: 800, height: 600 });
		const link = mountLink(SAN, { top: 90, left: 100, width: 30, height: 20 });
		view.appendChild(link.parentElement!);
		controller.pointerEnter(link, host);
		expect(theStrip().style.top).toBe(`${90 + 20 + 4}px`);
	});

	it("opens above the word when its view has room above it", () => {
		const view = document.body.createDiv({ cls: "view-content" });
		rects.set(view, { top: 80, left: 0, width: 800, height: 600 });
		const link = mountLink();
		view.appendChild(link.parentElement!);
		controller.pointerEnter(link, host);
		expect(theStrip().style.top).toBe(`${LINK_RECT.top - STRIP_SIZE.height - 4}px`);
	});

	it("measures the room above from the window when the word is in no view", () => {
		const link = mountLink(SAN, { top: 40, left: 100, width: 30, height: 20 });
		controller.pointerEnter(link, host);
		expect(theStrip().style.top).toBe(`${40 - STRIP_SIZE.height - 4}px`);
	});

	it("keeps the strip inside the window horizontally", () => {
		const link = mountLink(SAN, { top: 200, left: window.innerWidth - 20, width: 20, height: 20 });
		controller.pointerEnter(link, host);
		expect(theStrip().style.left).toBe(`${window.innerWidth - STRIP_SIZE.width}px`);
		const leftEdge = mountLink(SAN, { top: 200, left: 2, width: 20, height: 20 });
		controller.pointerEnter(leftEdge, host);
		expect(theStrip().style.left).toBe("0px");
	});

	// SDD AC-2.9 (spec 005).
	it("lists long titles in full in ellipsis entries of a wrapping strip", () => {
		const long = "とても長いタイトルのノートとても長いタイトルのノート";
		const targets: LinkTarget[] = [{ path: `Vocab/${long}.md`, kind: "vocab" }, ...SAN];
		controller.pointerEnter(mountLink(targets), host);
		expect(theStrip().classList.contains("mnb-target-strip")).toBe(true);
		const all = entries();
		expect(all).toHaveLength(3);
		expect(all.every((e) => e.classList.contains("mnb-target-entry"))).toBe(true);
		expect(all[0]!.textContent).toBe(`1${long} · vocab`);
	});

	// SDD AC-7.3 (spec 005).
	it("replaces the first strip when another word is entered", () => {
		const first = mountLink();
		const second = mountLink([...SAN].reverse(), { top: 300, left: 50, width: 30, height: 20 });
		controller.pointerEnter(first, host);
		controller.pointerEnter(second, host);
		expect(entries().map((e) => e.getAttribute("data-href"))).toEqual(["Kanji/山", "Vocab/さん"]);
	});

	it("shows nothing for a link without targets", () => {
		const plain = document.body.createEl("a", { text: "x" });
		controller.pointerEnter(plain, host);
		expect(strips()).toHaveLength(0);
	});

	// SDD AC-7.2 (spec 005).
	it("shows no strip while an input method is composing, and hides on composition start", () => {
		let composing = true;
		const imeHost = makeHost(workspace, { isComposing: () => composing });
		const link = mountLink();
		controller.pointerEnter(link, imeHost);
		expect(strips()).toHaveLength(0);
		composing = false;
		controller.pointerEnter(link, imeHost);
		expect(strips()).toHaveLength(1);
		document.dispatchEvent(new Event("compositionstart", { bubbles: true }));
		expect(strips()).toHaveLength(0);
	});
});

describe("TargetController strip entries", () => {
	// SDD AC-2.3, AC-2.4 (spec 005).
	it("asks for a page preview of the entry's target with the strip as hover parent", () => {
		controller.pointerEnter(mountLink(), host);
		const entry = entries()[1]!;
		const event = mouse("mouseover");
		entry.dispatchEvent(event);
		expect(workspace.trigger).toHaveBeenCalledTimes(1);
		const [name, payload] = workspace.trigger.mock.calls[0] as [string, Record<string, unknown>];
		expect(name).toBe("hover-link");
		expect(payload).toMatchObject({ event, source: TARGETS_HOVER_SOURCE, targetEl: entry, linktext: "Kanji/山", sourcePath: SOURCE });
		expect(payload["hoverParent"]).toBe(controller.strip);
		expect(TARGETS_HOVER_SOURCE).toBe("manabi-targets");
	});

	// SDD AC-2.4 (spec 005).
	it("opens the entry's target on click and hides the strip", () => {
		controller.pointerEnter(mountLink(), host);
		const click = mouse("click");
		entries()[1]!.dispatchEvent(click);
		expect(workspace.openLinkText).toHaveBeenCalledWith("Kanji/山", SOURCE, false);
		expect(click.defaultPrevented).toBe(true);
		expect(strips()).toHaveLength(0);
	});

	it("opens the entry in a new tab with the modifier key or the middle button", () => {
		controller.pointerEnter(mountLink(), host);
		entries()[0]!.dispatchEvent(mouse("click", { ctrlKey: true }));
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Vocab/さん", SOURCE, "tab");
		controller.pointerEnter(mountLink(), host);
		entries()[1]!.dispatchEvent(mouse("auxclick", { button: 1 }));
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Kanji/山", SOURCE, "tab");
	});

	it("ignores a right-button auxclick on an entry", () => {
		controller.pointerEnter(mountLink(), host);
		entries()[1]!.dispatchEvent(mouse("auxclick", { button: 2 }));
		expect(workspace.openLinkText).not.toHaveBeenCalled();
		expect(strips()).toHaveLength(1);
	});
});

describe("TargetController open", () => {
	// SDD AC-2.5 (spec 005).
	it("opens the primary target of the word", () => {
		const link = mountLink();
		const click = mouse("click");
		controller.open(link, host, click);
		expect(workspace.openLinkText).toHaveBeenCalledWith("Vocab/さん", SOURCE, false);
		expect(click.defaultPrevented).toBe(true);
	});

	it("opens the primary in a new tab with the modifier key, the middle button or Mod+Enter", () => {
		const link = mountLink();
		controller.open(link, host, mouse("click", { ctrlKey: true }));
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Vocab/さん", SOURCE, "tab");
		controller.open(link, host, mouse("auxclick", { button: 1 }));
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Vocab/さん", SOURCE, "tab");
		controller.open(link, host, new KeyboardEvent("keydown", { key: "Enter" }));
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Vocab/さん", SOURCE, false);
	});

	it("hides an open strip when the word is opened", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		controller.open(link, host, mouse("click"));
		expect(strips()).toHaveLength(0);
	});
});

describe("TargetController hiding", () => {
	// SDD AC-2.6 (spec 005).
	it("hides 300 ms after the pointer leaves the word", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		vi.advanceTimersByTime(299);
		expect(strips()).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(strips()).toHaveLength(0);
	});

	it("stays while the pointer moves from the word onto the strip", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		theStrip().dispatchEvent(mouse("mouseover"));
		vi.advanceTimersByTime(1000);
		expect(strips()).toHaveLength(1);
	});

	it("hides 300 ms after the pointer leaves the strip for other text", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		theStrip().dispatchEvent(mouse("mouseover"));
		link.parentElement!.dispatchEvent(mouse("mouseover"));
		vi.advanceTimersByTime(300);
		expect(strips()).toHaveLength(0);
	});

	it("cancels the hide when the pointer re-enters the word in time", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		vi.advanceTimersByTime(200);
		controller.pointerEnter(link, host);
		vi.advanceTimersByTime(1000);
		expect(strips()).toHaveLength(1);
	});

	it("counts the strip's page preview as part of the hover area", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		const popoverEl = document.body.createDiv({ cls: "popover hover-popover" });
		const preview = { hoverEl: popoverEl, unload: vi.fn() };
		controller.strip.hoverPopover = preview as never;
		controller.pointerLeave(link);
		popoverEl.dispatchEvent(mouse("mouseover"));
		vi.advanceTimersByTime(1000);
		expect(strips()).toHaveLength(1);
		document.body.dispatchEvent(mouse("mouseover"));
		vi.advanceTimersByTime(300);
		expect(strips()).toHaveLength(0);
		expect(preview.unload).toHaveBeenCalled();
		expect(controller.strip.hoverPopover).toBeNull();
	});

	// SDD AC-7.1 (spec 005).
	it("hides at once on scroll, but not on a scroll inside the strip's preview", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		const popoverEl = document.body.createDiv();
		controller.strip.hoverPopover = { hoverEl: popoverEl, unload: vi.fn() } as never;
		popoverEl.dispatchEvent(new Event("scroll"));
		expect(strips()).toHaveLength(1);
		link.parentElement!.dispatchEvent(new Event("scroll"));
		expect(strips()).toHaveLength(0);
	});

	it("hides at once on Escape", () => {
		controller.pointerEnter(mountLink(), host);
		document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
		expect(strips()).toHaveLength(1);
		document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		expect(strips()).toHaveLength(0);
	});

	it("hides at once on a pointerdown outside the strip, not on one inside", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		entries()[0]!.dispatchEvent(pointer("pointerdown"));
		expect(strips()).toHaveLength(1);
		link.parentElement!.dispatchEvent(pointer("pointerdown"));
		expect(strips()).toHaveLength(0);
	});

	it("hides at once on hideStrip and stops listening", () => {
		const link = mountLink();
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		controller.hideStrip();
		expect(strips()).toHaveLength(0);
		expect(vi.getTimerCount()).toBe(0);
		const remove = vi.spyOn(document, "removeEventListener");
		document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		expect(remove).not.toHaveBeenCalled();
	});

	it("removes the element, its document listeners and timers on unload", () => {
		const link = mountLink();
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		controller.pointerDown(link, host, pointer("pointerdown", { pointerType: "touch", clientX: 0, clientY: 0 }));
		controller.unload();
		expect(strips()).toHaveLength(0);
		expect(vi.getTimerCount()).toBe(0);
		expect(add.mock.calls.length).toBeGreaterThan(0);
		expect(remove.mock.calls.map((c) => c[0]).sort()).toEqual(add.mock.calls.map((c) => c[0]).sort());
	});
});

describe("TargetController long-press", () => {
	function press(link: HTMLElement, pointerType = "touch"): void {
		controller.pointerDown(link, host, pointer("pointerdown", { pointerType, clientX: 100, clientY: 200 }));
	}

	// SDD AC-2.7 (spec 005).
	it("shows the strip after a 500 ms touch hold and swallows the following click", () => {
		const link = mountLink();
		press(link);
		vi.advanceTimersByTime(499);
		expect(strips()).toHaveLength(0);
		vi.advanceTimersByTime(1);
		expect(strips()).toHaveLength(1);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		const click = mouse("click");
		controller.open(link, host, click);
		expect(workspace.openLinkText).not.toHaveBeenCalled();
		expect(click.defaultPrevented).toBe(true);
		expect(strips()).toHaveLength(1);
		controller.open(link, host, mouse("click"));
		expect(workspace.openLinkText).toHaveBeenCalledTimes(1);
	});

	it("works the same for a pen", () => {
		const link = mountLink();
		press(link, "pen");
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(1);
	});

	it("ignores a mouse pointerdown", () => {
		press(mountLink(), "mouse");
		vi.advanceTimersByTime(1000);
		expect(strips()).toHaveLength(0);
	});

	it("keeps the press within 10 px and cancels it beyond", () => {
		const link = mountLink();
		press(link);
		document.dispatchEvent(pointer("pointermove", { pointerType: "touch", clientX: 106, clientY: 208 }));
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(1);
		controller.hideStrip();
		press(link);
		document.dispatchEvent(pointer("pointermove", { pointerType: "touch", clientX: 100, clientY: 211 }));
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(0);
	});

	it("cancels on an early release or pointercancel, so a brief tap opens the primary", () => {
		const link = mountLink();
		press(link);
		vi.advanceTimersByTime(200);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(0);
		controller.open(link, host, mouse("click"));
		expect(workspace.openLinkText).toHaveBeenCalledWith("Vocab/さん", SOURCE, false);
		press(link);
		document.dispatchEvent(pointer("pointercancel", { pointerType: "touch" }));
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(0);
	});

	it("does not start while an input method is composing", () => {
		const link = mountLink();
		controller.pointerDown(link, makeHost(workspace, { isComposing: () => true }), pointer("pointerdown", { pointerType: "touch" }));
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(0);
	});

	it("shows the strip for a touch contextmenu and swallows the following click", () => {
		const link = mountLink();
		const menu = pointer("contextmenu", { pointerType: "touch" });
		controller.contextMenu(link, host, menu);
		expect(strips()).toHaveLength(1);
		expect(menu.defaultPrevented).toBe(true);
		controller.open(link, host, mouse("click"));
		expect(workspace.openLinkText).not.toHaveBeenCalled();
	});

	it("treats a contextmenu during a touch press as touch", () => {
		const link = mountLink();
		press(link);
		const menu = mouse("contextmenu");
		controller.contextMenu(link, host, menu);
		expect(strips()).toHaveLength(1);
		vi.advanceTimersByTime(500);
		expect(strips()).toHaveLength(1);
	});

	it("does not swallow a click after the strip was dismissed by a new press", () => {
		const link = mountLink();
		press(link);
		vi.advanceTimersByTime(500);
		press(link);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		controller.open(link, host, mouse("click"));
		expect(workspace.openLinkText).toHaveBeenCalledTimes(1);
	});
});

// Touch browsers fire compatibility mouseover/mouseout after a tap or a hold;
// they must not act as desktop hover (spec 005 SDD AC-2.7 vs AC-2.2).
describe("TargetController hover after touch", () => {
	function press(link: HTMLElement, pointerType: string): void {
		controller.pointerDown(link, host, pointer("pointerdown", { pointerType, clientX: 100, clientY: 200 }));
	}

	it("shows no strip for the compatibility mouseover of a brief tap, and the click opens the primary", () => {
		const link = mountLink();
		press(link, "touch");
		vi.advanceTimersByTime(100);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		controller.pointerEnter(link, host);
		expect(strips()).toHaveLength(0);
		controller.open(link, host, mouse("click"));
		expect(workspace.openLinkText).toHaveBeenCalledWith("Vocab/さん", SOURCE, false);
	});

	it("keeps the strip of a pen hold through the compatibility mouseout", () => {
		const link = mountLink();
		press(link, "pen");
		vi.advanceTimersByTime(500);
		document.dispatchEvent(pointer("pointerup", { pointerType: "pen" }));
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		vi.advanceTimersByTime(1000);
		expect(strips()).toHaveLength(1);
	});

	it("keeps the strip of a touch hold through the compatibility mouseout", () => {
		const link = mountLink();
		press(link, "touch");
		vi.advanceTimersByTime(500);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		controller.pointerEnter(link, host);
		controller.pointerLeave(link);
		vi.advanceTimersByTime(1000);
		expect(strips()).toHaveLength(1);
	});

	it("shows the strip on hover after a mouse pointerdown as before", () => {
		const link = mountLink();
		press(link, "mouse");
		controller.pointerEnter(link, host);
		expect(strips()).toHaveLength(1);
		controller.pointerLeave(link);
		vi.advanceTimersByTime(300);
		expect(strips()).toHaveLength(0);
	});

	it("hovers again once a mouse moves after a touch (hybrid devices)", () => {
		const link = mountLink();
		press(link, "touch");
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		controller.pointerEnter(link, host);
		expect(strips()).toHaveLength(0);
		document.dispatchEvent(pointer("pointermove", { pointerType: "mouse" }));
		controller.pointerEnter(link, host);
		expect(strips()).toHaveLength(1);
	});

	it("hovers again after a mouse pointerdown on a link following a touch", () => {
		const link = mountLink();
		press(link, "touch");
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		press(link, "mouse");
		controller.pointerEnter(link, host);
		expect(strips()).toHaveLength(1);
	});
});

// The guard's two capture listeners share one handler; a touch press adds its
// own capture `pointermove` too, so the guard is found by its `pointerdown`.
describe("TargetController touch guard lifecycle", () => {
	/** The recorded calls of a spied `addEventListener`: type, listener, options. */
	interface AddSpy {
		mock: { calls: readonly (readonly unknown[])[] };
	}

	function touch(link: HTMLElement): void {
		controller.pointerDown(link, host, pointer("pointerdown", { pointerType: "touch", clientX: 100, clientY: 200 }));
	}

	function guardListenerOf(add: AddSpy): unknown {
		const calls = add.mock.calls.filter(([type, , capture]) => type === "pointerdown" && capture === true);
		expect(calls).toHaveLength(1);
		return calls[0]![1];
	}

	function expectGuardRemoved(remove: unknown, listener: unknown): void {
		expect(remove).toHaveBeenCalledWith("pointermove", listener, true);
		expect(remove).toHaveBeenCalledWith("pointerdown", listener, true);
	}

	it("removes both capture listeners on unload, and hovers normally after a re-load or in a fresh controller", () => {
		const link = mountLink();
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		touch(link);
		const listener = guardListenerOf(add);
		controller.unload();
		expectGuardRemoved(remove, listener);
		controller.load();
		controller.pointerEnter(link, host);
		expect(strips()).toHaveLength(1);
		controller.unload();
		const fresh = new TargetController();
		fresh.load();
		fresh.pointerEnter(link, host);
		expect(strips()).toHaveLength(1);
		fresh.unload();
	});

	it("adds the guard listeners once for two touches in the same document", () => {
		const link = mountLink();
		const add = vi.spyOn(document, "addEventListener");
		touch(link);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		touch(link);
		const listener = guardListenerOf(add);
		const guardCalls = add.mock.calls.filter(([, fn, capture]) => fn === listener && capture === true);
		expect(guardCalls.map(([type]) => type).sort()).toEqual(["pointerdown", "pointermove"]);
	});

	it("removes both capture listeners when a mouse moves in the document", () => {
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		touch(mountLink());
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		const listener = guardListenerOf(add);
		document.dispatchEvent(pointer("pointermove", { pointerType: "mouse" }));
		expectGuardRemoved(remove, listener);
	});

	it("removes both capture listeners on a mouse pointerdown on an ambiguous link", () => {
		const link = mountLink();
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		touch(link);
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		const listener = guardListenerOf(add);
		controller.pointerDown(link, host, pointer("pointerdown", { pointerType: "mouse" }));
		expectGuardRemoved(remove, listener);
	});

	it("removes the first document's listeners when a touch arms the guard in another document", () => {
		const popout = document.implementation.createHTMLDocument("popout");
		const other = popout.body.createEl("p").appendChild(createAutoLink("さん", typedTargets(SAN, () => null), linkerDisplay()));
		const add = vi.spyOn(document, "addEventListener");
		const remove = vi.spyOn(document, "removeEventListener");
		const popoutAdd = vi.spyOn(popout, "addEventListener");
		touch(mountLink());
		document.dispatchEvent(pointer("pointerup", { pointerType: "touch" }));
		const listener = guardListenerOf(add);
		touch(other);
		expectGuardRemoved(remove, listener);
		guardListenerOf(popoutAdd);
	});
});

function lastMenu(): Menu {
	const menu = Menu._instances.at(-1);
	expect(menu).toBeDefined();
	return menu!;
}

function titles(menu: Menu): string[] {
	return menu.items.map((item) => item.title);
}

describe("TargetController target menu", () => {
	// SDD AC-5.1 (spec 005).
	it("shows a menu of every target as 'n title · kind' in ranking order on a desktop right-click", () => {
		const link = mountLink();
		const event = pointer("contextmenu", { pointerType: "mouse", button: 2 });
		const stop = vi.spyOn(event, "stopPropagation");
		controller.contextMenu(link, host, event);
		const menu = lastMenu();
		expect(titles(menu)).toEqual(["1 さん · vocab", "2 山 · kanji"]);
		expect(menu.shown).toBe(true);
		expect(menu.mouseEvent).toBe(event);
		expect(event.defaultPrevented).toBe(true);
		expect(stop).toHaveBeenCalled();
		expect(strips()).toHaveLength(0);
	});

	// Spec 006 PRD AC-2.4, SDD-7: the menu titles follow the strip text.
	it("names the word type of typed vocab targets in menu titles, 'other' included", () => {
		controller.contextMenu(mountLink(TYPED_MIX, LINK_RECT, { "Vocab/帰る.md": "verb" }), host, mouse("contextmenu", { button: 2 }));
		expect(titles(lastMenu())).toEqual(["1 帰る · vocab · verb", "2 さん · vocab", "3 〜さん · grammar", "4 山 · kanji"]);
		controller.contextMenu(mountLink(SAN, LINK_RECT, { "Vocab/さん.md": "other" }), host, mouse("contextmenu", { button: 2 }));
		expect(titles(lastMenu())).toEqual(["1 さん · vocab · other", "2 山 · kanji"]);
	});

	it("treats a plain mouse contextmenu (no pointer type) as desktop", () => {
		controller.contextMenu(mountLink(), host, mouse("contextmenu", { button: 2 }));
		expect(titles(lastMenu())).toEqual(["1 さん · vocab", "2 山 · kanji"]);
	});

	// SDD AC-5.1 (spec 005).
	it("opens the chosen target, in a new tab with Mod", () => {
		controller.contextMenu(mountLink(), host, mouse("contextmenu", { button: 2 }));
		lastMenu()._click("2 山 · kanji");
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Kanji/山", SOURCE, false);
		controller.contextMenu(mountLink(), host, mouse("contextmenu", { button: 2 }));
		lastMenu()._click("1 さん · vocab", mouse("click", { ctrlKey: true }));
		expect(workspace.openLinkText).toHaveBeenLastCalledWith("Vocab/さん", SOURCE, "tab");
	});

	// SDD AC-5.3 (spec 005).
	it("returns focus to the link when the menu closes", () => {
		const link = mountLink();
		controller.contextMenu(link, host, mouse("contextmenu", { button: 2 }));
		expect(document.activeElement).not.toBe(link);
		lastMenu().hide();
		expect(document.activeElement).toBe(link);
	});

	// SDD AC-5.3 (spec 005).
	it("returns focus through the host when it has its own focus target (the editor)", () => {
		const restoreFocus = vi.fn();
		const link = mountLink();
		controller.contextMenu(link, makeHost(workspace, { restoreFocus }), mouse("contextmenu", { button: 2 }));
		lastMenu()._click("1 さん · vocab");
		expect(restoreFocus).toHaveBeenCalledTimes(1);
		expect(document.activeElement).not.toBe(link);
	});

	it("shows the strip instead of a menu for a touch contextmenu", () => {
		controller.contextMenu(mountLink(), host, pointer("contextmenu", { pointerType: "touch" }));
		expect(strips()).toHaveLength(1);
		expect(Menu._instances).toHaveLength(0);
	});

	// SDD AC-5.4 (spec 005).
	it("adds no menu to a link with one target and leaves the right-click to Obsidian", () => {
		const single = mountLink([SAN[0]!]);
		const event = mouse("contextmenu", { button: 2 });
		const stop = vi.spyOn(event, "stopPropagation");
		controller.contextMenu(single, host, event);
		expect(Menu._instances).toHaveLength(0);
		expect(event.defaultPrevented).toBe(false);
		expect(stop).not.toHaveBeenCalled();
	});

	it("shows the menu at a position in the given document", () => {
		controller.showMenuAt(UNTYPED_SAN, host, { x: 12, y: 34, doc: document });
		const menu = lastMenu();
		expect(titles(menu)).toEqual(["1 さん · vocab", "2 山 · kanji"]);
		expect(menu.position).toEqual({ x: 12, y: 34, doc: document });
	});

	/**
	 * Obsidian closes an open menu on a window contextmenu, which the
	 * right-click handler stops, and keeps hotkeys working while a menu is
	 * open: a second menu would stack on the first, and Escape would close
	 * only the top one.
	 */
	it("closes its open menu before it shows another, whichever way each was opened", () => {
		const link = mountLink();
		controller.contextMenu(link, host, mouse("contextmenu", { button: 2 }));
		const first = lastMenu();
		controller.contextMenu(link, host, mouse("contextmenu", { button: 2 }));
		const second = lastMenu();
		controller.showMenuAt(UNTYPED_SAN, host, { x: 12, y: 34, doc: document });
		expect(Menu._instances.map((m) => m.shown)).toEqual([false, false, true]);
		expect(first).not.toBe(second);
	});

	it("closes its open menu on unload", () => {
		controller.showMenuAt(UNTYPED_SAN, host, { x: 12, y: 34, doc: document });
		controller.unload();
		expect(lastMenu().shown).toBe(false);
	});

	it("forgets a menu closed by Obsidian, so a later menu does not close it again", () => {
		const restoreFocus = vi.fn();
		controller.showMenuAt(UNTYPED_SAN, makeHost(workspace, { restoreFocus }), { x: 12, y: 34, doc: document });
		lastMenu().hide();
		controller.showMenuAt(UNTYPED_SAN, host, { x: 12, y: 34, doc: document });
		expect(restoreFocus).toHaveBeenCalledTimes(1);
		expect(lastMenu().shown).toBe(true);
	});
});

const NOTE = "Diary/Today.md";
const COMMAND = "manabi:show-link-targets";
const NO_LINK = "No automatic link at the cursor.";

function rankedTrie(): LinkTrie {
	const trie = new LinkTrie();
	trie.setNote("Vocab/さん.md", [{ key: "さん", source: "title" }], "vocab");
	trie.setNote("Kanji/山.md", [{ key: "さん", source: "alias" }], "kanji");
	trie.setNote("Vocab/先生.md", [{ key: "先生", source: "title" }], "vocab");
	return trie;
}

interface CommandEnv {
	app: ReturnType<typeof makeApp>;
	linker: FeedLinker;
	view: MarkdownView;
	cm: EditorView | null;
	run(): boolean;
}

let editors: EditorView[] = [];

afterEach(() => {
	for (const cm of editors) cm.destroy();
	editors = [];
});

async function commandEnv(doc: string, cursor: number, opts: { editor?: boolean } = {}): Promise<CommandEnv> {
	const app = makeApp({ files: { [NOTE]: doc } });
	const plugin = new Plugin(app, { id: "manabi", name: "Manabi" });
	const linker = new FeedLinker({});
	linker.config = { ...linker.config, trie: rankedTrie() };
	registerTargetCommand(plugin as never, linker, controller);
	const leaf = app.workspace.getLeaf(false);
	await leaf.openFile(app.vault.getFileByPath(NOTE)!);
	const view = leaf.view as MarkdownView;
	let cm: EditorView | null = null;
	if (opts.editor ?? true) {
		const state = EditorState.create({ doc, selection: EditorSelection.cursor(cursor), extensions: [testMarkdown] });
		cm = new EditorView({ state, parent: view.contentEl });
		editors.push(cm);
	}
	return { app, linker, view, cm, run: () => app.commands.executeCommandById(COMMAND) };
}

/** jsdom lays nothing out: character n starts at x = 10 n, the line spans y 40–60. */
function stubCoords(): void {
	vi.spyOn(EditorView.prototype, "coordsAtPos").mockImplementation((pos: number) => ({ left: pos * 10, right: pos * 10 + 10, top: 40, bottom: 60 }));
}

function notices(): string[] {
	return Notice._instances.map((n) => n.message);
}

describe("show link targets command", () => {
	it("registers 'Show all targets of the link at the cursor'", async () => {
		const env = await commandEnv("田中さん", 3);
		expect(env.app.commands.findCommand(COMMAND)?.name).toBe("Show all targets of the link at the cursor");
	});

	// SDD AC-5.2 (spec 005).
	it("shows the menu at the term when the cursor is inside it", async () => {
		stubCoords();
		const env = await commandEnv("田中さんは先生です。", 3);
		expect(env.run()).toBe(true);
		const menu = lastMenu();
		expect(titles(menu)).toEqual(["1 さん · vocab", "2 山 · kanji"]);
		expect(menu.position).toEqual({ x: 20, y: 60, doc: document });
		expect(notices()).toEqual([]);
	});

	// Spec 006 PRD AC-2.4, SDD-7: the command's menu names word types like the right-click menu.
	it("names the word types of the term's vocab targets", async () => {
		stubCoords();
		const env = await commandEnv("田中さんは先生です。", 3);
		env.linker.config = { ...env.linker.config, wordTypeOf: (path) => (path === "Vocab/さん.md" ? "noun" : null) };
		env.run();
		expect(titles(lastMenu())).toEqual(["1 さん · vocab · noun", "2 山 · kanji"]);
	});

	// SDD AC-5.2 (spec 005).
	it("finds the term when the cursor touches its start or end", async () => {
		stubCoords();
		for (const cursor of [2, 4]) {
			const env = await commandEnv("田中さんは先生です。", cursor);
			env.run();
			expect(titles(lastMenu())).toEqual(["1 さん · vocab", "2 山 · kanji"]);
		}
	});

	it("lists the single target of an unambiguous term", async () => {
		stubCoords();
		const env = await commandEnv("田中さんは先生です。", 6);
		env.run();
		expect(titles(lastMenu())).toEqual(["1 先生 · vocab"]);
		expect(lastMenu().position).toEqual({ x: 50, y: 60, doc: document });
	});

	it("reads the cursor line of a longer note", async () => {
		stubCoords();
		const doc = "先生\n田中さん";
		const env = await commandEnv(doc, doc.length);
		env.run();
		expect(titles(lastMenu())).toEqual(["1 さん · vocab", "2 山 · kanji"]);
	});

	// SDD AC-5.3 (spec 005).
	it("returns focus to the editor when the menu closes", async () => {
		stubCoords();
		const env = await commandEnv("田中さん", 3);
		const focus = vi.spyOn(env.cm!, "focus");
		env.run();
		expect(focus).not.toHaveBeenCalled();
		lastMenu().hide();
		expect(focus).toHaveBeenCalledTimes(1);
	});

	// SDD AC-5.2 (spec 005).
	it("shows a notice when no linked term is at the cursor", async () => {
		const env = await commandEnv("田中さんは先生です。", 0);
		expect(env.run()).toBe(true);
		expect(notices()).toEqual([NO_LINK]);
		expect(Menu._instances).toHaveLength(0);
	});

	it("does not offer a term in syntax the linker leaves alone", async () => {
		const env = await commandEnv("田中`さん`です", 4);
		env.run();
		expect(notices()).toEqual([NO_LINK]);
	});

	it("is hidden without an editor view", async () => {
		const env = await commandEnv("田中さん", 3, { editor: false });
		expect(env.run()).toBe(false);
		expect(notices()).toEqual([]);
	});

	it("is hidden in Reading view", async () => {
		const env = await commandEnv("田中さん", 3);
		env.view._setMode("preview");
		expect(env.run()).toBe(false);
	});

	/** Obsidian 1.15 does not call an editor command in Reading view; the callback stays inert there on its own too. */
	it("does nothing when run without the check in Reading view", async () => {
		const env = await commandEnv("田中さんは先生です。", 0);
		env.view._setMode("preview");
		const command = env.app.commands.findCommand(COMMAND);
		expect(command?.editorCheckCallback?.(false, env.view.editor, env.view)).toBe(false);
		expect(notices()).toEqual([]);
		expect(Menu._instances).toHaveLength(0);
	});

	it("is hidden when automatic links are off for the note", async () => {
		const env = await commandEnv("田中さん", 3);
		env.linker.decision = { link: false, reason: "excluded" };
		expect(env.run()).toBe(false);
		expect(env.linker.asked).toEqual([[NOTE, new TextEncoder().encode("田中さん").length]]);
		expect(Menu._instances).toHaveLength(0);
	});
});
