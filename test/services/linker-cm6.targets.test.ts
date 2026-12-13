/**
 * Live Preview wiring of ambiguous automatic links (spec 005 T3.4, SDD
 * Implementation Gotchas; AC-2.10 parity with Reading view): widgets carry
 * every target and the display, and the editor routes the events of ambiguous
 * anchors to the target controller. Single-target links keep their native
 * behaviour (covered in linker-cm6.events.test.ts).
 */

import { afterEach, describe, expect, it, type Mock, vi } from "vitest";
import type { TypedTarget } from "../../src/core/linker/wordType";
import { AutoLinkWidget, type AmbiguousLinkEvents } from "../../src/services/linker-cm6";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { mountEditor, type Editor, type EditorOptions } from "./linker-cm6.harness";

const SHARED = { "Vocab/友達.md": ["友達"], "Grammar/友達.md": ["友達"] };
const DOC = "友達と\n\nその他\n";
const PLAIN = linkerDisplay();
const NUMBERED = linkerDisplay(true);
const VOCAB: TypedTarget = { path: "Vocab/友達.md", kind: "vocab", wordType: null };
const GRAMMAR: TypedTarget = { path: "Grammar/友達.md", kind: "grammar", wordType: null };

let editor: Editor | null = null;
afterEach(() => {
	editor?.destroy();
	editor = null;
});

function spyController(): { [K in keyof AmbiguousLinkEvents]: Mock<AmbiguousLinkEvents[K]> } {
	return { open: vi.fn(), pointerEnter: vi.fn(), pointerLeave: vi.fn(), contextMenu: vi.fn(), pointerDown: vi.fn(), hideStrip: vi.fn() };
}

function mount(opts: Partial<EditorOptions> = {}): { e: Editor; controller: ReturnType<typeof spyController> } {
	const controller = spyController();
	editor = mountEditor({ doc: DOC, notes: SHARED, options: { targets: controller }, ...opts });
	return { e: editor, controller };
}

function firstLink(e: Editor): HTMLAnchorElement {
	const [link] = e.links();
	if (!link) throw new Error("no automatic link rendered");
	return link;
}

function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
	return new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init });
}

describe("AutoLinkWidget with several targets", () => {
	it("compares text, every target path and the numbered display", () => {
		const a = new AutoLinkWidget("友達", [VOCAB, GRAMMAR], PLAIN);
		expect(a.eq(new AutoLinkWidget("友達", [VOCAB, GRAMMAR], linkerDisplay()))).toBe(true);
		expect(a.eq(new AutoLinkWidget("友達", [VOCAB], PLAIN))).toBe(false);
		expect(a.eq(new AutoLinkWidget("友達", [VOCAB, { path: "Kanji/友.md", kind: "kanji", wordType: null }], PLAIN))).toBe(false);
		expect(a.eq(new AutoLinkWidget("友達", [GRAMMAR, VOCAB], PLAIN))).toBe(false);
		expect(a.eq(new AutoLinkWidget("友達", [VOCAB, GRAMMAR], NUMBERED))).toBe(false);
		expect(a.eq(new AutoLinkWidget("ともだち", [VOCAB, GRAMMAR], PLAIN))).toBe(false);
	});

	it("tells targets apart by kind: the strip and the menu render it", () => {
		const a = new AutoLinkWidget("友達", [VOCAB, GRAMMAR], PLAIN);
		expect(a.eq(new AutoLinkWidget("友達", [VOCAB, { ...GRAMMAR, kind: "kanji" }], PLAIN))).toBe(false);
	});
});

describe("Live Preview ambiguous links", () => {
	it("renders the ambiguous anchor for a term with several targets", () => {
		const { e } = mount();
		const link = firstLink(e);
		expect(link.classList.contains("mnb-ambiguous")).toBe(true);
		expect(link.classList.contains("internal-link")).toBe(false);
		expect(link.getAttribute("aria-label")).toBe("友達, 2 targets");
	});

	it("redraws with the target numbers when the display changes", () => {
		const { e } = mount();
		expect(e.view.contentDOM.querySelector(".mnb-target-numbers")).toBeNull();
		e.linker.config = { ...e.linker.config, display: NUMBERED, version: e.linker.config.version + 1 };
		for (const listener of e.linker.listeners) listener(e.linker.config);
		const numbers = e.view.contentDOM.querySelector(".mnb-target-numbers");
		expect(numbers?.querySelectorAll("a.internal-link")).toHaveLength(2);
	});

	it("keeps the cursor off the line on mousedown on the word and on a number", () => {
		const { e } = mount();
		const down = mouse("mousedown");
		firstLink(e).dispatchEvent(down);
		expect(down.defaultPrevented).toBe(true);
		e.linker.config = { ...e.linker.config, display: NUMBERED, version: e.linker.config.version + 1 };
		for (const listener of e.linker.listeners) listener(e.linker.config);
		const number = e.view.contentDOM.querySelector<HTMLElement>(".mnb-target-numbers a")!;
		const onNumber = mouse("mousedown");
		number.dispatchEvent(onNumber);
		expect(onNumber.defaultPrevented).toBe(true);
		expect(e.view.state.selection.main.head).toBe(e.view.state.doc.length);
	});

	// Spec 005 AC-2.5: a middle press must not reach CodeMirror or the browser (caret, autoscroll), or the anchor is gone before its auxclick.
	it("keeps a middle press on the word from the editor, so its auxclick reaches the word", () => {
		const { e } = mount();
		const middle = mouse("mousedown", { button: 1 });
		firstLink(e).dispatchEvent(middle);
		expect(middle.defaultPrevented).toBe(true);
		const right = mouse("mousedown", { button: 2 });
		firstLink(e).dispatchEvent(right);
		expect(right.defaultPrevented).toBe(false);
		expect(e.view.state.selection.main.head).toBe(e.view.state.doc.length);
	});

	it("opens the primary target through the controller on click and middle click, not through Obsidian", () => {
		const { e, controller } = mount();
		const link = firstLink(e);
		const reachedObsidian: Event[] = [];
		const delegate = (event: Event): void => void reachedObsidian.push(event);
		document.addEventListener("click", delegate);
		document.addEventListener("auxclick", delegate);
		const click = mouse("click");
		link.dispatchEvent(click);
		const middle = mouse("auxclick", { button: 1 });
		link.dispatchEvent(middle);
		link.dispatchEvent(mouse("auxclick", { button: 2 }));
		document.removeEventListener("click", delegate);
		document.removeEventListener("auxclick", delegate);
		const host = { workspace: e.app.workspace, sourcePath: "Diary/Today.md", hoverParent: e.info };
		expect(controller.open.mock.calls).toEqual([
			[link, expect.objectContaining(host), click],
			[link, expect.objectContaining(host), middle],
		]);
		expect(reachedObsidian).toHaveLength(1);
		expect(reachedObsidian[0]).not.toBe(click);
	});

	it("gives the controller a host that reports composition and restores editor focus", () => {
		const { e, controller } = mount();
		firstLink(e).dispatchEvent(mouse("click"));
		const host = controller.open.mock.calls[0]?.[1] as { isComposing: () => boolean; restoreFocus: () => void };
		expect(host.isComposing()).toBe(false);
		const focus = vi.spyOn(e.view, "focus");
		host.restoreFocus();
		expect(focus).toHaveBeenCalled();
	});

	it("routes mouseover and mouseout to pointerEnter and pointerLeave", () => {
		const { e, controller } = mount();
		const link = firstLink(e);
		link.dispatchEvent(mouse("mouseover"));
		link.dispatchEvent(mouse("mouseout"));
		expect(controller.pointerEnter.mock.calls).toEqual([[link, expect.objectContaining({ sourcePath: "Diary/Today.md" })]]);
		expect(controller.pointerLeave.mock.calls).toEqual([[link]]);
	});

	it("ignores mouseout into the link itself or a node inside it", () => {
		const { e, controller } = mount();
		const link = firstLink(e);
		const inside = link.firstChild;
		if (inside === null) throw new Error("ambiguous link has no child node");
		link.dispatchEvent(mouse("mouseout", { relatedTarget: link }));
		link.dispatchEvent(mouse("mouseout", { relatedTarget: inside as EventTarget }));
		expect(controller.pointerLeave).not.toHaveBeenCalled();
		link.dispatchEvent(mouse("mouseout", { relatedTarget: e.view.contentDOM }));
		expect(controller.pointerLeave.mock.calls).toEqual([[link]]);
	});

	it("routes contextmenu and pointerdown to the controller", () => {
		const { e, controller } = mount();
		const link = firstLink(e);
		controller.contextMenu.mockImplementation((_l: HTMLElement, _h: unknown, event: MouseEvent) => event.preventDefault());
		const menu = mouse("contextmenu", { button: 2 });
		link.dispatchEvent(menu);
		const down = new MouseEvent("pointerdown", { bubbles: true, cancelable: true });
		link.dispatchEvent(down);
		expect(controller.contextMenu.mock.calls).toEqual([[link, expect.objectContaining({ sourcePath: "Diary/Today.md" }), menu]]);
		expect(menu.defaultPrevented).toBe(true);
		expect(controller.pointerDown.mock.calls).toEqual([[link, expect.objectContaining({ sourcePath: "Diary/Today.md" }), down]]);
	});

	it("hides the strip on a document change and on a viewport change, not on a cursor move", () => {
		const filler = Array.from({ length: 5000 }, (_, i) => `line ${i}`).join("\n");
		const { e, controller } = mount({ doc: `\n友達と\n${filler}`, cursor: 0 });
		controller.hideStrip.mockClear();
		e.view.dispatch({ changes: { from: 0, insert: "x" } });
		expect(controller.hideStrip).toHaveBeenCalledTimes(1);
		e.moveCursor(1);
		expect(controller.hideStrip).toHaveBeenCalledTimes(1);
		e.view.dispatch({ selection: { anchor: e.view.state.doc.length }, scrollIntoView: true });
		expect(controller.hideStrip).toHaveBeenCalledTimes(2);
	});

	it("leaves the fallback handlers to single-target links", () => {
		const controller = spyController();
		const { e } = mount({ options: { fallbackEvents: true, targets: controller } });
		const open = vi.spyOn(e.app.workspace, "openLinkText").mockResolvedValue(undefined);
		const seen: unknown[] = [];
		e.app.workspace.on("hover-link", (payload: unknown) => void seen.push(payload));
		const link = firstLink(e);
		link.dispatchEvent(mouse("mouseover"));
		link.dispatchEvent(mouse("click"));
		expect(seen).toEqual([]);
		expect(open).not.toHaveBeenCalled();
		expect(controller.open).toHaveBeenCalledTimes(1);
	});

	it("leaves ambiguous links unhandled without a target controller", () => {
		editor = mountEditor({ doc: DOC, notes: SHARED, options: {} });
		const link = firstLink(editor);
		const reachedObsidian: Event[] = [];
		// Stands in for Obsidian's delegation; also keeps jsdom from navigating.
		const delegate = (event: Event): void => {
			reachedObsidian.push(event);
			event.preventDefault();
		};
		document.addEventListener("click", delegate);
		const click = mouse("click");
		expect(() => {
			link.dispatchEvent(mouse("mouseover"));
			link.dispatchEvent(mouse("mouseout"));
			link.dispatchEvent(mouse("contextmenu", { button: 2 }));
			link.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true }));
			link.dispatchEvent(click);
			editor?.view.dispatch({ changes: { from: 0, insert: "x" } });
		}).not.toThrow();
		document.removeEventListener("click", delegate);
		expect(link.classList.contains("mnb-ambiguous")).toBe(true);
		expect(reachedObsidian).toEqual([click]);
	});

	it("does not route single-target links to the controller", () => {
		const { e, controller } = mount({ notes: { "Vocab/友達.md": ["友達"] } });
		const link = firstLink(e);
		const reachedObsidian: Event[] = [];
		const delegate = (event: Event): void => void reachedObsidian.push(event);
		document.addEventListener("click", delegate);
		const click = mouse("click");
		link.dispatchEvent(mouse("mouseover"));
		link.dispatchEvent(mouse("mouseout"));
		link.dispatchEvent(mouse("contextmenu", { button: 2 }));
		link.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true }));
		link.dispatchEvent(click);
		document.removeEventListener("click", delegate);
		expect(reachedObsidian).toEqual([click]);
		expect(click.defaultPrevented).toBe(false);
		for (const method of ["open", "pointerEnter", "pointerLeave", "contextMenu", "pointerDown"] as const) {
			expect(controller[method]).not.toHaveBeenCalled();
		}
	});
});
