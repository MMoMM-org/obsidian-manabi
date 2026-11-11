/**
 * Side panel (T5.5; mockups/index.html: Side panel, states Active chapter,
 * Active vocab, Other note and Index loading; PRD AC-14.4; SDD
 * Implementation Gotchas: `navigation = false`, the panel's own leaf
 * becoming active).
 */

import { afterEach, describe, expect, it } from "vitest";
import { Plugin, type WorkspaceLeaf } from "../__mocks__/obsidian";
import type { IndexChange } from "../../src/core/types";
import { SIDE_PANEL_VIEW_TYPE, SidePanelView, openSidePanel } from "../../src/ui/SidePanelView";
import { BOOK, CH0, CH1, book, chapter, tagged, vocabIn } from "./views/fixtures";
import { R, button, buttons, links, note, settle, textOf, viewEnv, type ViewEnv, type ViewEnvOptions } from "./views/harness";

const C1 = "GenSV1C01";
const TABEMU = "Vocab/食べる.md";
const GREETINGS = `${R}/collection/greetings`;

interface PanelEnv extends ViewEnv {
	newNotes: number;
	openPanel(): Promise<{ leaf: WorkspaceLeaf; el: HTMLElement }>;
	show(path: string): Promise<void>;
}

async function panelEnv(files: Record<string, string>, opts: ViewEnvOptions = {}): Promise<PanelEnv> {
	const env = (await viewEnv({ files, ...opts })) as unknown as PanelEnv;
	env.newNotes = 0;
	const { app, index, settings, actions } = env.deps;
	const plugin = new Plugin(env.app);
	plugin.registerView(SIDE_PANEL_VIEW_TYPE, (leaf) => new SidePanelView(leaf as never, { app, index, settings, actions, newNote: () => (env.newNotes += 1) }) as never);
	env.openPanel = async () => {
		const leaf = (await openSidePanel(env.app.workspace as never)) as unknown as WorkspaceLeaf;
		await settle();
		return { leaf, el: (leaf.view as unknown as SidePanelView).contentEl };
	};
	env.show = async (path) => {
		const file = env.app.vault.getFileByPath(path);
		if (!file) throw new Error(`missing note ${path}`);
		await env.app.workspace.getLeaf(false).openFile(file);
		await settle();
	};
	return env;
}

/** Book, two chapters, a chapter with three vocab and a grammar note, a kanji and a collection. */
function studyVault(): Record<string, string> {
	return {
		[BOOK]: book(),
		[CH0]: chapter("GenSV1", 0),
		[CH1]: chapter("GenSV1", 1),
		"Vocab/こんにちは.md": vocabIn(C1),
		"Vocab/さようなら.md": vocabIn(C1),
		[TABEMU]: note([`${R}/vocab/verb`, `${R}/chapter/gensv1c01`, GREETINGS], { reading: "たべる", romaji: "taberu", meaning_en: "to eat" }),
		"Grammar/〜です.md": tagged("grammar", [`${R}/chapter/gensv1c01`]),
		"Kanji/食.md": tagged("kanji", []),
		"Collections/Greetings.md": tagged("collection", [GREETINGS, `${R}/book/gensv1`], { collection_code: "greetings" }),
		"Notes/Shopping list.md": note(["other"]),
	};
}

function headings(el: HTMLElement): string[] {
	return [...el.querySelectorAll("h4")].map((h) => textOf(h as HTMLElement));
}

/** The list rows under the heading. */
function rowsAfter(el: HTMLElement, heading: string): string[] {
	const h = [...el.querySelectorAll("h4")].find((x) => textOf(x as HTMLElement) === heading);
	const list = h?.nextElementSibling;
	if (!list) throw new Error(`no section ${heading} in: ${textOf(el)}`);
	return [...list.querySelectorAll("li")].map((li) => textOf(li as HTMLElement));
}

function crumbs(el: HTMLElement): string {
	return textOf(el.querySelector(".mnb-panel-crumbs") as HTMLElement);
}

/** Closes every note tab; Obsidian then fires `file-open` with null. */
async function closeAllNotes(env: PanelEnv): Promise<void> {
	env.app.workspace.detachLeavesOfType("markdown");
	env.app.workspace.trigger("file-open", null);
	await settle();
}

afterEach(() => {
	document.body.empty();
});

describe("SidePanelView opening", () => {
	it("opens once in the right sidebar via ensureSideLeaf and reveals it", async () => {
		const env = await panelEnv(studyVault());
		const first = await env.openPanel();
		const second = await env.openPanel();
		const { workspace } = env.app;
		expect(second.leaf).toBe(first.leaf);
		expect(workspace.getLeavesOfType(SIDE_PANEL_VIEW_TYPE)).toHaveLength(1);
		expect(first.leaf.getRoot()).toBe(workspace.rightSplit);
		expect(workspace.revealed).toEqual([first.leaf, first.leaf]);
	});

	it("has navigation = false, so opening a note never replaces the panel", async () => {
		const env = await panelEnv(studyVault());
		const { leaf } = await env.openPanel();
		env.app.workspace.setActiveLeaf(leaf);
		expect(leaf.view.navigation).toBe(false);
		expect(env.app.workspace.getLeaf(false)).not.toBe(leaf);
		expect(leaf.view.getViewType()).toBe(SIDE_PANEL_VIEW_TYPE);
	});
});

describe("SidePanelView for the active note", () => {
	it("AC-14.4 active chapter: actions first, then place and neighbours, then Continue with; no counts", async () => {
		const env = await panelEnv(studyVault());
		await env.show(CH1);
		const { el } = await env.openPanel();
		expect(headings(el)).toEqual(["This note · chapter", "Where this note belongs", "Neighbours", "In this chapter", "Continue with"]);
		expect(buttons(el)).toEqual([`＋ Add vocab to ${C1}`, "＋ Add grammar", "＋ Add exercise", "＋ Add", "＋ New Manabi note…"]);
		expect(crumbs(el)).toBe("📘 Genki Vol 1 📄 GenSV1C01 - あいさつ this note");
		expect(rowsAfter(el, "Neighbours")).toEqual(["← GenSV1C00 - Introduction previous", "no next chapter yet ＋ Add"]);
		expect(rowsAfter(el, "In this chapter")).toEqual(["こんにちは vocab", "さようなら vocab", "食べる vocab", "〜です grammar"]);
		expect(el.querySelector(".mnb-home-counts")).toBeNull();
	});

	it("AC-14.4 chapter actions open create forms with the chapter, and Add next chapter with the book", async () => {
		const env = await panelEnv(studyVault());
		await env.show(CH1);
		const { el } = await env.openPanel();
		button(el, `＋ Add vocab to ${C1}`).click();
		button(el, "＋ Add").click();
		await settle();
		expect(env.forms().map((f) => f.target())).toMatchObject([
			{ mode: "create", kind: "vocab", context: { path: CH1 } },
			{ mode: "create", kind: "chapter", context: { path: BOOK } },
		]);
	});

	it("AC-14.4 active vocab: Edit vocab and Add example sentence, then book › chapter › note, neighbours and related notes", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		expect(headings(el)).toEqual(["This note · vocab", "Where this note belongs", `Neighbours in ${C1}`, "Related", "Continue with"]);
		expect(crumbs(el)).toBe("📘 Genki Vol 1 📄 GenSV1C01 - あいさつ 語 食べる this note");
		expect(rowsAfter(el, `Neighbours in ${C1}`)).toEqual(["← さようなら previous", "〜です → next"]);
		expect(rowsAfter(el, "Related")).toEqual(["食 kanji", "Greetings collection"]);
		button(el, "＋ Add example sentence").click();
		expect(env.sentences).toEqual([TABEMU]);
		button(el, "✎ Edit vocab").click();
		await settle();
		expect(env.forms().map((f) => f.target())).toEqual([{ mode: "edit", path: TABEMU }]);
	});

	it("AC-14.4 a note that is not a Manabi note says so; New Manabi note… opens the type picker", async () => {
		const env = await panelEnv(studyVault());
		await env.show("Notes/Shopping list.md");
		const { el } = await env.openPanel();
		expect(headings(el)).toEqual(["This note", "Continue with"]);
		expect(textOf(el)).toContain("This plugin does not manage this note.");
		button(el, "＋ New Manabi note…").click();
		expect(env.newNotes).toBe(1);
	});

	it.each([
		[BOOK, "book", ["＋ Add chapter", "＋ Add collection", "＋ Add note", "＋ Add vocab"], "📘 Genki Vol 1 this note"],
		["Collections/Greetings.md", "collection", ["＋ Add vocab"], "📘 Genki Vol 1 📝 Greetings this note"],
		["Grammar/〜です.md", "grammar", ["＋ Add example sentence"], "📘 Genki Vol 1 📄 GenSV1C01 - あいさつ 文 〜です this note"],
		["Kanji/食.md", "kanji", ["＋ Add example sentence"], "字 食 this note"],
	])("AC-14.4 %s: actions and place for a %s note", async (path, kind, actions, place) => {
		const env = await panelEnv(studyVault());
		await env.show(path);
		const { el } = await env.openPanel();
		expect(headings(el)[0]).toBe(`This note · ${kind}`);
		expect(buttons(el)).toEqual([...actions, "＋ New Manabi note…"]);
		expect(crumbs(el)).toBe(place);
	});

	it("AC-14.4 book actions open create forms with the book as context", async () => {
		const env = await panelEnv(studyVault());
		await env.show(BOOK);
		const { el } = await env.openPanel();
		button(el, "＋ Add chapter").click();
		await settle();
		expect(env.forms().map((f) => f.target())).toMatchObject([{ mode: "create", kind: "chapter", context: { path: BOOK } }]);
	});

	it("AC-14.4 Continue with links the last chapter; Recent is collapsed and lists the recent notes", async () => {
		const env = await panelEnv(studyVault());
		const { el } = await env.openPanel();
		expect(headings(el)).toEqual(["Continue with"]);
		expect(links(el.querySelector(".mnb-panel-continue") as HTMLElement)).toEqual(["GenSV1C01 - あいさつ"]);
		const recent = el.querySelector("details.mnb-panel-recent") as HTMLDetailsElement;
		expect(recent.open).toBe(false);
		expect(textOf(recent.querySelector("summary") as HTMLElement)).toBe("Recent (6)");
		expect(links(recent)[0]).toBe("Greetings");
	});
});

describe("SidePanelView tracking the active note", () => {
	it("keeps Recent open across re-renders once the user opened it", async () => {
		const env = await panelEnv(studyVault());
		const { el } = await env.openPanel();
		const details = (): HTMLDetailsElement => el.querySelector("details.mnb-panel-recent") as HTMLDetailsElement;
		details().open = true;
		details().dispatchEvent(new Event("toggle"));
		await env.write("Vocab/あさ.md", vocabIn(C1));
		expect(links(details())[0]).toBe("あさ");
		expect(details().open).toBe(true);
	});

	it("starts with the active file and follows file-open", async () => {
		const env = await panelEnv(studyVault());
		await env.show(CH1);
		const { el } = await env.openPanel();
		expect(headings(el)[0]).toBe("This note · chapter");
		await env.show(TABEMU);
		expect(headings(el)[0]).toBe("This note · vocab");
	});

	it("keeps the last note when its own leaf or a form becomes active (active-leaf-change)", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el, leaf } = await env.openPanel();
		env.app.workspace.setActiveLeaf(leaf);
		await settle();
		expect(env.app.workspace.getActiveFile()?.path).toBe(TABEMU);
		expect(headings(el)[0]).toBe("This note · vocab");
		button(el, "✎ Edit vocab").click();
		await settle();
		expect(env.forms()).toHaveLength(1);
		expect(headings(el)[0]).toBe("This note · vocab");
	});

	it("drops the note section once no note is open (file-open with null)", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		await closeAllNotes(env);
		expect(headings(el)).toEqual(["Continue with"]);
	});

	it("does not bring a closed note back when its own leaf or a form becomes active", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el, leaf } = await env.openPanel();
		await closeAllNotes(env);
		env.app.workspace.setActiveLeaf(leaf);
		await settle();
		expect(env.app.workspace.getActiveFile()?.path).toBe(TABEMU);
		expect(headings(el)).toEqual(["Continue with"]);
		const form = await env.open({ mode: "create", kind: "vocab", context: null });
		await settle();
		expect(env.app.workspace.activeLeaf).toBe(form?.leaf);
		expect(env.app.workspace.getActiveFile()?.path).toBe(TABEMU);
		expect(headings(el)).toEqual(["Continue with"]);
	});

	it("shows a closed note again once a tab showing it becomes active, even without file-open", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		await closeAllNotes(env);
		const opened: unknown[] = [];
		env.app.workspace.on("file-open", (file: unknown) => opened.push(file));
		await env.show(TABEMU);
		expect(opened).toEqual([]);
		expect(headings(el)[0]).toBe("This note · vocab");
	});

	it("keeps the note on file-open with null while the note is still open in a tab (a form became active)", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		env.app.workspace.trigger("file-open", null);
		await settle();
		expect(headings(el)[0]).toBe("This note · vocab");
	});

	it("re-renders only for index changes that touch a Manabi note", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		const published: IndexChange[] = [];
		env.index.subscribe({}, (change) => published.push(change));
		const rendered = el.querySelector(".mnb-panel");
		await env.write("Notes/Shopping list.md", note(["other", "errands"]));
		expect(published).toHaveLength(1);
		expect(el.querySelector(".mnb-panel")).toBe(rendered);
		await env.write("Vocab/あさ.md", vocabIn(C1));
		expect(el.querySelector(".mnb-panel")).not.toBe(rendered);
	});

	it("updates when the index changes and follows a rename of the active note", async () => {
		const env = await panelEnv(studyVault());
		await env.show(CH1);
		const { el } = await env.openPanel();
		await env.write("Vocab/あさ.md", vocabIn(C1));
		expect(rowsAfter(el, "In this chapter")[0]).toBe("あさ vocab");
		const file = env.app.vault.getFileByPath(CH1);
		if (!file) throw new Error("missing chapter");
		await env.app.vault.rename(file, "Books/GenSV1C01 - Greetings.md");
		await settle();
		expect(crumbs(el)).toBe("📘 Genki Vol 1 📄 GenSV1C01 - Greetings this note");
	});

	it("shows Loading index… without note actions while the index builds", async () => {
		const env = await panelEnv(studyVault(), { indexReady: false });
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		expect(buttons(el)).toEqual(["＋ New Manabi note…"]);
		expect(textOf(el)).toBe("＋ New Manabi note… Loading index…");
		await env.startIndex();
		await settle();
		expect(headings(el)[0]).toBe("This note · vocab");
	});

	it("stops listening once closed", async () => {
		const env = await panelEnv(studyVault());
		await env.show(CH1);
		const { el, leaf } = await env.openPanel();
		leaf.detach();
		const before = textOf(el);
		await env.show(TABEMU);
		await env.write("Vocab/あさ.md", vocabIn(C1));
		expect(textOf(el)).toBe(before);
	});

	it("a link click opens the note in the main area, and the panel follows it", async () => {
		const env = await panelEnv(studyVault());
		await env.show(TABEMU);
		const { el } = await env.openPanel();
		const link = [...el.querySelectorAll<HTMLAnchorElement>("a.internal-link")].find((a) => a.textContent === "GenSV1C01 - あいさつ");
		const click = new MouseEvent("click", { bubbles: true, cancelable: true });
		link?.dispatchEvent(click);
		await settle();
		expect(click.defaultPrevented).toBe(true);
		expect(env.app.workspace.getActiveFile()?.path).toBe(CH1);
		expect(headings(el)[0]).toBe("This note · chapter");
	});

	it("shows invalid note data inside the panel and keeps the rest", async () => {
		const files = { ...studyVault(), [CH1]: note([`${R}/chapter`, `${R}/book/gensv1`], { book_code: "GenSV1", chapter_code: ["a", "b"], chapter_no: 1 }) };
		const env = await panelEnv(files);
		await env.show(CH1);
		const { el } = await env.openPanel();
		expect(textOf(el.querySelector(".mnb-view-error") as HTMLElement)).toContain("chapter_code");
		expect(buttons(el)).toEqual(["＋ New Manabi note…"]);
	});
});
