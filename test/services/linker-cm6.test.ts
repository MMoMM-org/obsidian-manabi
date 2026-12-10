/**
 * Live Preview linker (T6.2, SDD ADR-4): the pure range builder over the
 * exclude.ts helpers, the CM6 ViewPlugin + facet in a real EditorView, and the
 * widget's `eq()`. Hover, click and registration: linker-cm6.events.test.ts.
 */

import { EditorState } from "@codemirror/state";
import { afterEach, describe, expect, it } from "vitest";
import { cursorLineRanges, frontmatterRange, includedRanges, linkMatches, syntaxNodeRanges } from "../../src/core/linker/exclude";
import { AutoLinkWidget, autoLinkRanges, documentFrontmatter, type AutoLinkInput } from "../../src/services/linker-cm6";
import type { TypedTarget, WordTypeDisplay } from "../../src/core/linker/wordType";
import type { LinkerDisplay } from "../../src/services/Linker";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { mountEditor, realLinker, trieOf, type Editor } from "./linker-cm6.harness";

const PLAIN = linkerDisplay();

const NOTES = {
	"Vocab/食べ物.md": ["食べ物"],
	"Vocab/食べ.md": ["食べ"],
	"Vocab/友達.md": ["友達"],
};

function input(text: string, overrides: Partial<AutoLinkInput> = {}): AutoLinkInput {
	return {
		text,
		visibleRanges: [{ from: 0, to: text.length }],
		selections: [],
		nodes: [],
		ownPath: null,
		trie: trieOf(NOTES),
		...overrides,
	};
}

function linked(text: string, overrides: Partial<AutoLinkInput> = {}): string[] {
	return autoLinkRanges(input(text, overrides)).map((m) => `${text.slice(m.from, m.to)}→${m.target}`);
}

describe("autoLinkRanges", () => {
	it("AC-10.2 links the longest match: 食べ物 wins over 食べ", () => {
		expect(linked("今日は食べ物を食べた")).toEqual(["食べ物→Vocab/食べ物.md", "食べ→Vocab/食べ.md"]);
	});

	it("AC-10.3 never links on a line holding a cursor or a selection", () => {
		const text = "友達\n食べ物\n友達と食べ";
		expect(linked(text, { selections: [{ from: 4, to: 4 }] })).toEqual(["友達→Vocab/友達.md", "友達→Vocab/友達.md", "食べ→Vocab/食べ.md"]);
		expect(linked(text, { selections: [{ from: 9, to: 1 }] })).toEqual([]);
	});

	it("AC-10.3 never links inside frontmatter", () => {
		expect(linked("---\naliases: [友達]\n---\n友達")).toEqual(["友達→Vocab/友達.md"]);
	});

	it("AC-10.3 takes the document's frontmatter when given, even if the text ends inside it", () => {
		const text = "---\n友達\n友達";
		expect(linked(text)).toHaveLength(2);
		expect(linked(text, { frontmatter: { from: 0, to: 40 } })).toEqual([]);
		expect(linked("友達", { frontmatter: null })).toEqual(["友達→Vocab/友達.md"]);
	});

	it("AC-10.3 skips inline code and existing links, but links inside other syntax nodes", () => {
		const text = "`友達` [[友達]] **友達**";
		const nodes = [
			{ name: "inline-code", from: 0, to: 4 },
			{ name: "hmd-internal-link", from: 5, to: 11 },
			{ name: "strong", from: 12, to: 18 },
		];
		const matches = autoLinkRanges(input(text, { nodes }));
		expect(matches).toEqual([{ from: 14, to: 16, target: "Vocab/友達.md", targets: [{ path: "Vocab/友達.md", kind: "vocab" }] }]);
	});

	it("AC-10.3 never links to the note being viewed", () => {
		expect(linked("友達と食べ物", { ownPath: "Vocab/友達.md" })).toEqual(["食べ物→Vocab/食べ物.md"]);
	});

	it("scans only the visible ranges", () => {
		const text = "友達\n食べ物\n友達";
		expect(linked(text, { visibleRanges: [{ from: 3, to: 6 }] })).toEqual(["食べ物→Vocab/食べ物.md"]);
		expect(linked(text, { visibleRanges: [] })).toEqual([]);
	});

	it("ignores selections past the end of the text (a document prefix)", () => {
		expect(linked("友達\n食べ物", { selections: [{ from: 50, to: 60 }] })).toEqual(["友達→Vocab/友達.md", "食べ物→Vocab/食べ物.md"]);
	});

	it("composes exactly the exclusions of the exclude.ts helpers", () => {
		const text = "---\na: 友達\n---\n友達 `食べ物` 食べ\n友達\n食べ物";
		const nodes = [{ name: "inline-code", from: 17, to: 22 }];
		const selections = [{ from: 30, to: 30 }];
		const visibleRanges = [{ from: 0, to: 33 }];
		const trie = trieOf(NOTES);
		const expected = linkMatches(text, trie, {
			ownPath: null,
			excluded: [
				...includedRanges({ from: 0, to: text.length }, visibleRanges),
				...syntaxNodeRanges(nodes),
				...cursorLineRanges(text, selections),
				frontmatterRange(text)!,
			],
		});
		expect(expected.length).toBeGreaterThan(0);
		expect(autoLinkRanges({ text, visibleRanges, selections, nodes, ownPath: null, trie })).toEqual(expected);
	});
});

describe("documentFrontmatter", () => {
	const of = (doc: string) => documentFrontmatter(EditorState.create({ doc }));

	it("agrees with frontmatterRange over the whole document", () => {
		for (const doc of ["友達\n---\na\n---\n", "---\na: 1\n---\n友達", `---\n${"a: 友達\n".repeat(3000)}---\n友達`, "---\nno fence\n友達", ""]) {
			expect(of(doc)).toEqual(frontmatterRange(doc));
		}
	});

	it("never takes a longer fence line cut at the prefix end for the closing fence", () => {
		const head = `---\n${"x".repeat(4092)}\n`;
		const doc = `${head.slice(0, 4092)}\n----\n${"a\n".repeat(10)}---\n`;
		expect(of(doc)).toEqual(frontmatterRange(doc));
		expect(of(doc)?.to).toBe(doc.length - 1);
	});
});

const FRIEND: TypedTarget = { path: "Vocab/友達.md", kind: "vocab", wordType: null };

/** A fresh default display whose word type display is `change`d. */
function displayWith(change: (wordTypes: WordTypeDisplay) => WordTypeDisplay): LinkerDisplay {
	const display = linkerDisplay();
	return { ...display, wordTypes: change(display.wordTypes) };
}

describe("AutoLinkWidget", () => {
	it("eq() holds for the same text and target only", () => {
		const a = new AutoLinkWidget("友達", [FRIEND], PLAIN);
		expect(a.eq(new AutoLinkWidget("友達", [FRIEND], PLAIN))).toBe(true);
		expect(a.eq(new AutoLinkWidget("友達", [{ ...FRIEND, path: "Vocab/友人.md" }], PLAIN))).toBe(false);
		expect(a.eq(new AutoLinkWidget("ともだち", [FRIEND], PLAIN))).toBe(false);
	});

	// Spec 006 (SDD Implementation Gotchas): word type and word type display take part in equality.
	it("eq() is false when a target's word type differs", () => {
		const verb = new AutoLinkWidget("食べ", [{ path: "Vocab/食べる.md", kind: "vocab", wordType: "verb" }], PLAIN);
		expect(verb.eq(new AutoLinkWidget("食べ", [{ path: "Vocab/食べる.md", kind: "vocab", wordType: "verb" }], PLAIN))).toBe(true);
		expect(verb.eq(new AutoLinkWidget("食べ", [{ path: "Vocab/食べる.md", kind: "vocab", wordType: "noun" }], PLAIN))).toBe(false);
		expect(verb.eq(new AutoLinkWidget("食べ", [{ path: "Vocab/食べる.md", kind: "vocab", wordType: null }], PLAIN))).toBe(false);
	});

	it("eq() is false when the word type display differs, true for an equal copy", () => {
		const targets: TypedTarget[] = [{ path: "Vocab/食べる.md", kind: "vocab", wordType: "verb" }];
		const a = new AutoLinkWidget("食べ", targets, PLAIN);
		expect(a.eq(new AutoLinkWidget("食べ", targets, displayWith((w) => ({ ...w }))))).toBe(true);
		expect(a.eq(new AutoLinkWidget("食べ", targets, displayWith((w) => ({ ...w, enabled: false }))))).toBe(false);
		expect(a.eq(new AutoLinkWidget("食べ", targets, displayWith((w) => ({ ...w, verb: { ...w.verb, enabled: false } }))))).toBe(false);
		expect(a.eq(new AutoLinkWidget("食べ", targets, displayWith((w) => ({ ...w, verb: { ...w.verb, color: "#ff0000" } }))))).toBe(false);
		expect(a.eq(new AutoLinkWidget("食べ", targets, linkerDisplay(true)))).toBe(false);
	});

	it("lets the editor see events inside the link", () => {
		expect(new AutoLinkWidget("友達", [FRIEND], PLAIN).ignoreEvent()).toBe(false);
	});
});

describe("Live Preview linker view plugin", () => {
	let editor: Editor | null = null;
	afterEach(() => {
		editor?.destroy();
		editor = null;
	});

	function mount(...args: Parameters<typeof mountEditor>): Editor {
		editor = mountEditor(...args);
		return editor;
	}

	it("AC-10.1 renders a.internal-link widgets with data-href and leaves the document unchanged", () => {
		const doc = "今日は友達と食べ物を食べた。\n";
		const e = mount({ doc, notes: NOTES });
		const links = e.links();
		expect(links.map((a) => [a.textContent, a.getAttribute("data-href"), a.getAttribute("href")])).toEqual([
			["友達", "Vocab/友達", "Vocab/友達"],
			["食べ物", "Vocab/食べ物", "Vocab/食べ物"],
			["食べ", "Vocab/食べ", "Vocab/食べ"],
		]);
		expect(links.every((a) => a.classList.contains("internal-link"))).toBe(true);
		expect(e.view.state.doc.toString()).toBe(doc);
		expect(e.linker.asked).toContainEqual(["Diary/Today.md", doc.length]);
	});

	it("AC-10.3 does not link the cursor line, inline code or existing links", () => {
		const e = mount({ doc: "友達 `食べ物` [[友達]] 食べ\n友達", notes: NOTES, cursor: 20 });
		expect(e.links().map((a) => a.textContent)).toEqual(["友達", "食べ"]);
		e.moveCursor(0);
		expect(e.links().map((a) => a.textContent)).toEqual(["友達"]);
	});

	it("AC-10.3 draws nothing in source mode", () => {
		const e = mount({ doc: "友達\n", notes: NOTES, livePreview: false });
		expect(e.links()).toEqual([]);
	});

	it("AC-10.3 removes the links on a switch to source mode and redraws them on the way back", () => {
		const e = mount({ doc: "友達\n", notes: NOTES });
		expect(e.links()).toHaveLength(1);
		e.setLivePreview(false);
		expect(e.links()).toEqual([]);
		e.setLivePreview(true);
		expect(e.links()).toHaveLength(1);
	});

	it("AC-10.3 draws nothing in the target note itself", () => {
		const e = mount({ doc: "友達と食べ物\n", notes: NOTES, path: "Vocab/友達.md" });
		expect(e.links().map((a) => a.textContent)).toEqual(["食べ物"]);
	});

	// Spec 005 own-note fallback (AC-3.1): a shared key links to the next owner.
	it("links a key the own note shares to the next owner", () => {
		const e = mount({ doc: "田中さん\n", notes: { "Vocab/さん.md": ["さん"], "Kanji/山.md": ["山", "さん"] }, path: "Vocab/さん.md" });
		expect(e.links().map((a) => [a.textContent, a.getAttribute("data-href")])).toEqual([["さん", "Kanji/山"]]);
	});

	it("draws nothing while composing and redraws once the composition ends", async () => {
		const e = mount({ doc: "友達\n", notes: NOTES });
		expect(e.links()).toHaveLength(1);
		e.view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
		e.view.dispatch({ changes: { from: e.view.state.doc.length, insert: "た" } });
		expect(e.links()).toEqual([]);
		e.view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
		await Promise.resolve();
		expect(e.links()).toHaveLength(1);
	});

	it("rebuilds the links when the linker publishes a new config", () => {
		const e = mount({ doc: "友達と先生\n", notes: NOTES });
		expect(e.links().map((a) => a.textContent)).toEqual(["友達"]);
		e.linker.publish({ ...NOTES, "Vocab/先生.md": ["先生"] });
		expect(e.app.workspace.updateOptions).toHaveBeenCalledTimes(1);
		expect(e.links().map((a) => a.textContent)).toEqual(["友達", "先生"]);
	});

	it("AC-10.5 draws nothing in a document the linker refuses (excluded folder, too large, disabled)", () => {
		const e = mount({ doc: "友達\n", notes: NOTES, path: "Archive/Old.md", size: 600 * 1024 });
		e.linker.decision = { link: false, reason: "too-large" };
		e.linker.publish(NOTES);
		expect(e.links()).toEqual([]);
		expect(e.linker.asked).toContainEqual(["Archive/Old.md", 600 * 1024]);
	});

	it("AC-10.3 never links frontmatter whose closing fence lies beyond the viewport", () => {
		const doc = `---\n${"a: 友達\n".repeat(3000)}---\n友達\n`;
		const e = mount({ doc, notes: NOTES, cursor: 0 });
		const last = e.view.visibleRanges[e.view.visibleRanges.length - 1]!;
		expect(last.to).toBeLessThan(doc.indexOf("\n---\n"));
		expect(e.links()).toEqual([]);
	});

		it("draws nothing in an editor without a file", () => {
		const e = mount({ doc: "友達\n", notes: NOTES, path: null });
		expect(e.links()).toEqual([]);
	});

	// Spec 006 (PRD AC-1.4, AC-1.7, AC-4.1): colours in Live Preview, conjugated forms included.
	it("marks a conjugated form of a vocab verb with the verb word type", () => {
		const e = mount({ doc: "パンを食べた\n", notes: { "Vocab/食べる.md": ["食べる", "食べ"] }, wordTypes: { "Vocab/食べる.md": "verb" } });
		const [link] = e.links();
		expect(link?.textContent).toBe("食べ");
		expect(link?.getAttribute("data-mnb-word-type")).toBe("verb");
	});

	it("redraws a link when the word type of its vocab note changes", () => {
		const e = mount({ doc: "食べる\n\n", notes: { "Vocab/食べる.md": ["食べる"] }, wordTypes: { "Vocab/食べる.md": "verb" } });
		expect(e.links()[0]?.getAttribute("data-mnb-word-type")).toBe("verb");
		e.linker.publishWordType("Vocab/食べる.md", "noun");
		expect(e.links()[0]?.getAttribute("data-mnb-word-type")).toBe("noun");
		e.linker.publishWordType("Vocab/食べる.md", null);
		expect(e.links()).toHaveLength(1);
		expect(e.links()[0]?.hasAttribute("data-mnb-word-type")).toBe(false);
	});

	// PRD AC-4.3, SDD-13 (spec 006): an ambiguous link is coloured while its vocab targets agree, uncoloured while they disagree.
	it("redraws an ambiguous link between coloured and uncoloured as its vocab targets agree and disagree", () => {
		const notes = { "Vocab/橋.md": ["橋"], "Vocab/箸.md": ["箸", "橋"] };
		const e = mount({ doc: "橋\n\n", notes, wordTypes: { "Vocab/橋.md": "noun", "Vocab/箸.md": "noun" } });
		const wordType = (): string | null | undefined => e.links()[0]?.getAttribute("data-mnb-word-type");
		expect(e.links()[0]?.classList.contains("mnb-ambiguous")).toBe(true);
		expect(wordType()).toBe("noun");

		e.linker.publishWordType("Vocab/箸.md", "verb");
		expect(e.links()).toHaveLength(1);
		expect(wordType()).toBeNull();

		e.linker.publishWordType("Vocab/箸.md", "noun");
		expect(wordType()).toBe("noun");
	});

	// PRD AC-1.8, SDD-5 (spec 006): the real linker's settings gate links and word types alike.
	it.each<[string, string, Parameters<typeof realLinker>[1] | undefined, string[]]>([
		["a note outside excluded folders", "Diary/Today.md", undefined, ["verb"]],
		["a note while automatic links are off", "Diary/Today.md", (s) => (s.linker.enabled = false), []],
		["a note inside an excluded folder", "Archive/Old.md", (s) => (s.linker.excludedFolders = ["Archive"]), []],
	])("draws word types behind a real linker only where it links: %s", async (_label, path, change, expected) => {
		const real = await realLinker({ "Vocab/食べる.md": "---\ntags: [manabi/vocab/verb]\n---\nBody\n", [path]: "食べる" }, change);
		const e = mount({ doc: "食べる\n\n", path, linker: real.feed() });
		real.unload();
		expect(e.links().map((a) => a.getAttribute("data-mnb-word-type"))).toEqual(expected);
		expect(e.view.contentDOM.querySelector("[data-mnb-word-type]") !== null).toBe(expected.length > 0);
	});

	it("redraws coloured links when the word type display changes", () => {
		const e = mount({ doc: "食べる\n\n", notes: { "Vocab/食べる.md": ["食べる"] }, wordTypes: { "Vocab/食べる.md": "verb" } });
		e.linker.publishDisplay(displayWith((w) => ({ ...w, verb: { ...w.verb, color: "#ff0000" } })));
		expect(e.links()[0]?.style.getPropertyValue("--mnb-word-type-color")).toBe("#ff0000");
		e.linker.publishDisplay(displayWith((w) => ({ ...w, enabled: false })));
		expect(e.links()[0]?.hasAttribute("data-mnb-word-type")).toBe(false);
	});

	it("renders a hostile title as text", () => {
		const hostile = "<img src=x onerror=alert(1)>";
		const e = mount({ doc: `${hostile}\n`, notes: { "Vocab/evil.md": [hostile] } });
		const [link] = e.links();
		expect(link?.textContent).toBe(hostile);
		expect(link?.children).toHaveLength(0);
		expect(e.view.contentDOM.querySelector("img:not(.cm-widgetBuffer)")).toBeNull();
	});
});
