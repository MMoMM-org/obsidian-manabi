/**
 * Live Preview linker registration (T6.2, SDD ADR-4): hover source, the
 * fallback hover/click handlers inside widgets, the onChange → updateOptions
 * hookup and a clean unload.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { mountEditor, type Editor, type EditorOptions } from "./linker-cm6.harness";

const NOTES = { "Vocab/友達.md": ["友達"] };

let editor: Editor | null = null;
afterEach(() => {
	editor?.destroy();
	editor = null;
});

function mount(opts: Partial<EditorOptions> = {}): Editor {
	editor = mountEditor({ doc: "友達と\n", notes: NOTES, ...opts });
	return editor;
}

function firstLink(e: Editor): HTMLAnchorElement {
	const [link] = e.links();
	if (!link) throw new Error("no automatic link rendered");
	return link;
}

function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
	return new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init });
}

describe("registerLivePreviewLinker", () => {
	it("registers the hover link source under the plugin id", () => {
		const e = mount();
		expect(e.app.hoverLinkSources.get("manabi")).toEqual({ display: "Manabi", defaultMod: true });
	});

	it("registers one editor extension and subscribes to linker changes", () => {
		const e = mount();
		expect(e.app.editorExtensions).toHaveLength(1);
		expect(e.linker.listeners.size).toBe(1);
	});

	it("unload leaves no editor extension, hover source or linker listener", () => {
		const e = mount();
		e.plugin._runCleanup();
		expect(e.app.editorExtensions).toEqual([]);
		expect(e.app.hoverLinkSources.size).toBe(0);
		expect(e.linker.listeners.size).toBe(0);
		e.linker.publish(NOTES);
		expect(e.app.workspace.updateOptions).not.toHaveBeenCalled();
	});
});

describe("fallback link events", () => {
	it("AC-10.4 hovering an automatic link triggers hover-link for page preview", () => {
		const e = mount();
		const seen: unknown[] = [];
		e.app.workspace.on("hover-link", (payload: unknown) => void seen.push(payload));
		const link = firstLink(e);
		const event = mouse("mouseover");
		link.dispatchEvent(event);
		expect(seen).toEqual([
			{ event, source: "manabi", hoverParent: e.info, targetEl: link, linktext: "Vocab/友達", sourcePath: "Diary/Today.md" },
		]);
	});

	it("AC-10.4 clicking an automatic link opens its note like an internal link", () => {
		const e = mount();
		const open = vi.spyOn(e.app.workspace, "openLinkText").mockResolvedValue(undefined);
		const link = firstLink(e);
		const down = mouse("mousedown");
		link.dispatchEvent(down);
		expect(down.defaultPrevented).toBe(true);
		const reachedObsidian: Event[] = [];
		const delegate = (event: Event): void => void reachedObsidian.push(event);
		document.addEventListener("click", delegate);
		link.dispatchEvent(mouse("click"));
		link.dispatchEvent(mouse("click", { ctrlKey: true }));
		expect(open.mock.calls).toEqual([
			["Vocab/友達", "Diary/Today.md", false],
			["Vocab/友達", "Diary/Today.md", "tab"],
		]);
		document.removeEventListener("click", delegate);
		expect(reachedObsidian).toEqual([]);
		expect(e.view.state.selection.main.head).toBe(e.view.state.doc.length);
	});

	it("ignores events outside automatic links and other mouse buttons", () => {
		const e = mount();
		const open = vi.spyOn(e.app.workspace, "openLinkText").mockResolvedValue(undefined);
		const seen: unknown[] = [];
		e.app.workspace.on("hover-link", (payload: unknown) => void seen.push(payload));
		const line = e.view.contentDOM.querySelector(".cm-line")!;
		line.dispatchEvent(mouse("mouseover"));
		line.dispatchEvent(mouse("click"));
		firstLink(e).dispatchEvent(mouse("click", { button: 2 }));
		expect(seen).toEqual([]);
		expect(open).not.toHaveBeenCalled();
	});

	it("AC-10.4 leaves hover and click to Obsidian when the fallback is disabled", () => {
		const e = mount({ options: { fallbackEvents: false } });
		const open = vi.spyOn(e.app.workspace, "openLinkText").mockResolvedValue(undefined);
		const seen: unknown[] = [];
		e.app.workspace.on("hover-link", (payload: unknown) => void seen.push(payload));
		const link = firstLink(e);
		link.dispatchEvent(mouse("mouseover"));
		link.dispatchEvent(mouse("click"));
		expect(seen).toEqual([]);
		expect(open).not.toHaveBeenCalled();
		expect(e.app.hoverLinkSources.has("manabi")).toBe(true);
	});
});
