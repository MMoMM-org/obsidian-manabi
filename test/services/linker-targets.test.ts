/**
 * The target strip and the controller of ambiguous automatic links (spec 005,
 * T3.2; SDD Example "Strip lifecycle and preview", Runtime View, state
 * diagram). Acceptance criteria of spec 005 are cited in comments only: the
 * traceability gate maps AC ids in titles to spec 001.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HoverParent, Workspace } from "obsidian";
import type { LinkTarget } from "../../src/core/linker/trie";
import { createAutoLink } from "../../src/services/autoLink";
import { TARGETS_HOVER_SOURCE, TargetController, type TargetHost } from "../../src/services/linker-targets";

const SAN: readonly LinkTarget[] = [
	{ path: "Vocab/さん.md", kind: "vocab" },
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

function mountLink(targets: readonly LinkTarget[] = SAN, rect: Rect = LINK_RECT): HTMLElement {
	const p = document.body.createEl("p");
	const link = createAutoLink("さん", targets, { numberedTargets: false });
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

	it("floats above the word, outside the text, without changing its layout", () => {
		const link = mountLink();
		const paragraph = link.parentElement!;
		const before = paragraph.innerHTML;
		controller.pointerEnter(link, host);
		const strip = theStrip();
		expect(paragraph.innerHTML).toBe(before);
		expect(strip.style.position).toBe("fixed");
		expect(strip.style.top).toBe(`${LINK_RECT.top - STRIP_SIZE.height - 4}px`);
		expect(strip.style.left).toBe(`${LINK_RECT.left - 6}px`);
	});

	it("opens below the word when there is no room above", () => {
		const link = mountLink(SAN, { top: 10, left: 100, width: 30, height: 20 });
		controller.pointerEnter(link, host);
		expect(theStrip().style.top).toBe(`${10 + 20 + 4}px`);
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

	it("leaves a mouse contextmenu alone (desktop menu comes separately)", () => {
		const link = mountLink();
		const menu = pointer("contextmenu", { pointerType: "mouse", button: 2 });
		controller.contextMenu(link, host, menu);
		expect(strips()).toHaveLength(0);
		expect(menu.defaultPrevented).toBe(false);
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
