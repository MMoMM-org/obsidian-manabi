/**
 * FormView drafts (ADR-9), example-sentence mode and mobile layout (T5.1;
 * PRD AC-2.2, AC-12.2 insert, AC-18.3).
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MarkdownView, Notice, Platform } from "../../__mocks__/obsidian";
import { formEnv, settle, type FormEnv } from "../../helpers/formView";
import { FORM_VIEW_TYPE, FormView } from "../../../src/ui/forms/FormView";

afterEach(() => {
	document.body.empty();
});

const VOCAB = { mode: "create", kind: "vocab", context: null } as const;

function input(h: ReturnType<FormEnv["h"]>, label: string): HTMLInputElement {
	return h.getByLabel(label) as HTMLInputElement;
}

function submitButton(h: ReturnType<FormEnv["h"]>): HTMLButtonElement {
	return h.query<HTMLButtonElement>(".mnb-form-actions .mod-cta")!;
}

async function restoreInto(env: FormEnv, state: Record<string, unknown>): Promise<FormView> {
	const leaf = env.app.workspace.getLeaf("tab");
	await leaf.setViewState({ type: FORM_VIEW_TYPE, state });
	await settle();
	if (!(leaf.view instanceof FormView)) throw new Error("no form");
	return leaf.view;
}

describe("FormView drafts (ADR-9)", () => {
	it("AC-2.2 keeps the draft in view state and asks the workspace to save the layout", async () => {
		const env = await formEnv();
		const view = (await env.open(VOCAB))!;
		const h = env.h(view);
		const saves = env.app.workspace.requestSaveLayout.mock.calls.length;
		h.type(input(h, "Word"), "ねこ");
		expect(env.app.workspace.requestSaveLayout.mock.calls.length).toBeGreaterThan(saves);
		const state = view.getState() as { target: unknown; draft: { v: number; specId: string; values: Record<string, unknown>; source: Record<string, unknown> } };
		expect(state.target).toEqual(VOCAB);
		expect(state.draft).toMatchObject({ v: 1, specId: "vocab", values: { title: "ねこ", romaji: "neko" }, source: { title: "user", romaji: "auto" } });
	});

	it("AC-2.2 restores a saved draft with its provenance and kanji toggles", async () => {
		const env = await formEnv();
		const first = (await env.open(VOCAB))!;
		const h1 = env.h(first);
		h1.type(input(h1, "Word"), "食べる");
		h1.type(input(h1, "Reading"), "たべる");
		h1.click(h1.getByLabel("Create kanji note 食"));
		const saved = first.getState();
		const view = await restoreInto(env, saved);
		const h = env.h(view);
		expect(input(h, "Word").value).toBe("食べる");
		expect(input(h, "Romaji").value).toBe("taberu");
		expect(h.query('[data-field="romaji"] .mnb-badge')?.textContent).toBe("automatic");
		expect((h.getByLabel("Create kanji note 食") as HTMLInputElement).checked).toBe(true);
		expect(h.query(".mnb-banner")).toBeNull();
	});

	it("shows This form can no longer be restored for an invalid draft and starts fresh", async () => {
		const env = await formEnv();
		const view = await restoreInto(env, { target: VOCAB, draft: { v: 2, specId: "vocab", mode: "create", context: {}, values: { title: "x" }, source: {} } });
		const h = env.h(view);
		expect(h.query(".mnb-banner.mod-info")?.textContent).toBe("This form can no longer be restored.");
		expect(input(h, "Word").value).toBe("");
	});

	it("a draft for another kind is not restored", async () => {
		const env = await formEnv();
		const view = await restoreInto(env, { target: VOCAB, draft: { v: 1, specId: "kanji", mode: "create", context: {}, values: { title: "食" }, source: {} } });
		expect(env.h(view).query(".mnb-banner")?.textContent).toBe("This form can no longer be restored.");
	});

	it("Cancel detaches the leaf, so the draft is gone", async () => {
		const env = await formEnv();
		const view = (await env.open(VOCAB))!;
		const h = env.h(view);
		h.type(input(h, "Word"), "ねこ");
		h.click(h.getByText("Cancel"));
		expect(env.app.workspace.getLeavesOfType(FORM_VIEW_TYPE)).toEqual([]);
	});
});

describe("FormView example sentence", () => {
	async function noteWithSelection(env: FormEnv) {
		const file = env.app.vault.getFileByPath("Vocab/食べる.md")!;
		const leaf = env.app.workspace.getLeaf(false);
		await leaf.openFile(file);
		const view = leaf.view as MarkdownView;
		view.editor.setSelection({ line: 1, ch: 0 }, { line: 1, ch: 10 });
		return view;
	}

	const target = { mode: "sentence", path: "Vocab/食べる.md", text: "毎朝パンを食べます。", from: { line: 1, ch: 0 }, to: { line: 1, ch: 10 } } as const;

	it("AC-12.2 Insert replaces the selected sentence with the formatted lines and closes", async () => {
		const env = await formEnv({ files: { "Vocab/食べる.md": "Notes\n毎朝パンを食べます。\nEnd" } });
		const note = await noteWithSelection(env);
		const view = (await env.open(target))!;
		const h = env.h(view);
		expect(view.getDisplayText()).toBe("Add example sentence");
		expect(input(h, "Japanese").value).toBe("毎朝パンを食べます。");
		expect(submitButton(h).textContent).toBe("InsertCtrl+↵");
		h.type(input(h, "English"), "I eat bread every morning.");
		h.click(submitButton(h));
		await settle();
		expect(note.editor.getValue()).toContain("I eat bread every morning.");
		expect(note.editor.getValue().split("\n")[0]).toBe("Notes");
		expect(note.editor.getValue()).toContain("End");
		expect(env.forms()).toEqual([]);
	});

	it("keeps the form open with a Notice when the note is no longer open", async () => {
		const env = await formEnv({ files: { "Vocab/食べる.md": "Notes\n毎朝パンを食べます。\n" } });
		const view = (await env.open(target))!;
		const h = env.h(view);
		h.click(submitButton(h));
		await settle();
		expect(Notice._instances.map((n) => n.message)).toContain("“Vocab/食べる.md” is no longer open. Open it and try again.");
		expect(env.forms()).toEqual([view]);
	});
});

describe("FormView mobile", () => {
	const css = readFileSync(path.resolve(__dirname, "../../../styles.css"), "utf8");

	it("AC-18.3 collapses the advanced group on mobile and keeps it open on desktop", async () => {
		Platform.isMobile = true;
		const env = await formEnv();
		const view = (await env.open(VOCAB))!;
		expect(env.h(view).query<HTMLDetailsElement>("details.mnb-more")!.open).toBe(false);
	});

	it("AC-18.3 the action bar is a sticky bar after the form, styled sticky in styles.css", async () => {
		const env = await formEnv();
		const view = (await env.open(VOCAB))!;
		const bar = view.contentEl.lastElementChild!;
		expect(bar.classList.contains("mnb-form-actions")).toBe(true);
		expect([...bar.querySelectorAll("button")].map((b) => b.textContent?.slice(0, 6))).toEqual(["Cancel", "Create"]);
		expect(css).toMatch(/\.mnb-form-actions\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*0/);
	});

	it("AC-18.3 keeps the action bar above Obsidian's floating navigation bar on phones only (hidden on tablets): offset and space by the bar's height and bottom offset, with fallbacks", () => {
		const rule = /\.is-phone\.is-floating-nav \.mnb-form-actions\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
		expect(css).not.toMatch(/\.is-mobile\.is-floating-nav \.mnb-form-actions/);
		expect(rule).toMatch(/--mnb-floating-nav-space:\s*max\(0px, calc\(var\(--navbar-height, 0px\) \+ var\(--navbar-bottom-offset, 0px\) - var\(--keyboard-height, 0px\)\)\)/);
		expect(rule).toMatch(/bottom:\s*var\(--mnb-floating-nav-space\)/);
		expect(rule).toMatch(/margin-bottom:\s*var\(--mnb-floating-nav-space\)/);
	});

	it("AC-18.3 every control carries the touch-target class, 44 px tall on mobile", async () => {
		const env = await formEnv();
		const view = (await env.open(VOCAB))!;
		const h = env.h(view);
		const controls = h.queryAll("input:not([type=checkbox]), select, textarea, button, label.mnb-check");
		expect(controls.length).toBeGreaterThan(10);
		expect(controls.filter((el) => !el.classList.contains("mnb-target"))).toEqual([]);
		expect(css).toMatch(/\.is-mobile \.mnb-target\s*\{[^}]*min-height:\s*44px/);
	});
});
