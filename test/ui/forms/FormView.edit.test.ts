/**
 * FormView in edit mode (T5.1; PRD Feature 11 UI; SDD ADR-7, Error
 * Handling): NoteEditor against the fake vault, driven through the form.
 */

import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";
import { Notice } from "../../__mocks__/obsidian";
import { formEnv, settle, type FormEnv } from "../../helpers/formView";

afterEach(() => {
	document.body.empty();
});

const PATH = "Vocab/食べる.md";
const FM = `tags:
  - manabi/vocab/verb
  - linker-include
aliases:
  - たべる
reading: たべる
romaji: taberu
meaning_en: to eat
verb_class: ichidan
forms_masu: 食べます
forms_te: 食べて
`;
const NOTE = `---\n${FM}---\nBody stays.\n`;
const EDIT = { mode: "edit", path: PATH } as const;

async function editForm(env: FormEnv) {
	const view = await env.open(EDIT);
	if (!view) throw new Error("no form");
	await settle();
	return { view, h: env.h(view) };
}

function input(h: ReturnType<FormEnv["h"]>, label: string): HTMLInputElement {
	return h.getByLabel(label) as HTMLInputElement;
}

function button(h: ReturnType<FormEnv["h"]>, text: string): HTMLButtonElement {
	const bar = h.queryAll<HTMLButtonElement>(".mnb-form-actions button").find((el) => el.textContent?.startsWith(text));
	const b = bar ?? h.queryAll<HTMLButtonElement>("button").find((el) => el.textContent === text);
	if (!b) throw new Error(`no button ${text}`);
	return b;
}

function frontmatter(env: FormEnv, path = PATH): Record<string, unknown> {
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(env.app.vault.contentOf(path) ?? "");
	return (m ? YAML.parse(m[1] ?? "") : {}) as Record<string, unknown>;
}

const notices = () => Notice._instances.map((n) => n.message);

describe("FormView edit mode", () => {
	it("AC-11.1 opens the vocab form with the note's current values and the forms group", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { view, h } = await editForm(env);
		expect(view.getDisplayText()).toBe("Edit vocab");
		expect(input(h, "Word").value).toBe("食べる");
		expect(input(h, "English").value).toBe("to eat");
		expect(h.query(".mnb-group-heading")?.textContent).toBe("Verb forms (6) · several variants separated by commas");
		expect(button(h, "Save").textContent).toBe("SaveCtrl+↵");
	});

	it("#29 the adjective form labels follow the adjective class", async () => {
		const ADJ = "Vocab/静か.md";
		const fm = "tags:\n  - manabi/vocab/adjective\nreading: しずか\nadjective_class: na\nforms_adj_adverb: 静かに\n";
		const env = await formEnv({ files: { [ADJ]: `---\n${fm}---\n` } });
		const view = await env.open({ mode: "edit", path: ADJ });
		if (!view) throw new Error("no form");
		await settle();
		const h = env.h(view);
		const labelOf = (field: string) => h.query(`[data-field="${field}"] .mnb-label`)?.textContent;
		expect(labelOf("forms_adj_adverb")).toBe("Adverb · 〜に");
		expect(labelOf("forms_adj_pres_neg_plain")).toBe("Present negative, plain · 〜じゃない");
		h.query<HTMLButtonElement>('[data-field="adjective_class"] button[data-value="i"]')?.click();
		await settle();
		expect(labelOf("forms_adj_adverb")).toBe("Adverb · 〜く");
		expect(input(h, "Present negative, plain · 〜くない")).toBeTruthy();
	});

	it("reuses the tab already editing the same note", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { view } = await editForm(env);
		await env.open({ mode: "create", kind: "grammar", context: null });
		const again = await env.open(EDIT);
		expect(again).toBe(view);
		expect(env.forms()).toHaveLength(2);
		expect(env.app.workspace.activeLeaf).toBe(view.leaf);
	});

	it("shows a Notice and no form when the note cannot be edited", async () => {
		const env = await formEnv({ files: { "Plain.md": "no tags" } });
		expect(await env.open({ mode: "edit", path: "Plain.md" })).toBeNull();
		expect(env.forms()).toEqual([]);
		expect(notices().some((m) => m.startsWith("Cannot edit “Plain.md”"))).toBe(true);
	});

	it("saves the changed properties and closes", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { h } = await editForm(env);
		const english = input(h, "English");
		english.value = "";
		h.type(english, "to eat (a meal)");
		h.click(button(h, "Save"));
		await settle(6);
		expect(frontmatter(env).meaning_en).toBe("to eat (a meal)");
		expect(env.forms()).toEqual([]);
	});

	it("AC-11.6 a managed field changed meanwhile offers Reload and Overwrite; Overwrite saves", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { h } = await editForm(env);
		await env.app.fileManager.processFrontMatter(env.app.vault.getFileByPath(PATH)!, (fm: Record<string, unknown>) => (fm.meaning_en = "to consume"));
		h.type(input(h, "Romaji"), "u");
		h.click(button(h, "Save"));
		await settle(6);
		const banner = h.query(".mnb-banner.mod-warning")!;
		expect(banner.textContent).toContain("English changed in the note since this form opened.");
		expect([...banner.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Reload", "Overwrite"]);
		h.click(button(h, "Overwrite"));
		await settle(6);
		expect(frontmatter(env)).toMatchObject({ romaji: "taberuu", meaning_en: "to eat" });
		expect(env.forms()).toEqual([]);
	});

	it("Reload refills the form from the note", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { view } = await editForm(env);
		let h = env.h(view);
		await env.app.fileManager.processFrontMatter(env.app.vault.getFileByPath(PATH)!, (fm: Record<string, unknown>) => (fm.meaning_en = "to consume"));
		h.type(input(h, "Romaji"), "u");
		h.click(button(h, "Save"));
		await settle(6);
		h.click(button(h, "Reload"));
		await settle(6);
		h = env.h(view);
		expect(input(h, "English").value).toBe("to consume");
		expect(input(h, "Romaji").value).toBe("taberu");
	});

	it("AC-11.4 a changed word shows the sanitised new file name", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { h } = await editForm(env);
		const word = input(h, "Word");
		expect(h.query('[data-field="title"] .mnb-note')?.textContent).toBe("Changing the word renames the note; links are updated.");
		word.value = "";
		h.type(word, "喰べる?");
		expect(h.query('[data-field="title"] .mnb-note')?.textContent).toBe("Saving renames the note to 喰べる.md; links to it are updated.");
	});

	it("AC-11.4 a taken new name shows path-blocked at the word and keeps the form open", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE, "Vocab/喰べる.md": "x" } });
		const { view, h } = await editForm(env);
		const word = input(h, "Word");
		word.value = "";
		h.type(word, "喰べる");
		h.click(button(h, "Save"));
		await settle(6);
		expect(env.forms()).toEqual([view]);
		expect(h.query('[data-field="title"] .mnb-note')?.className).toContain("mod-error");
		expect(env.app.vault.writeLog).toEqual([]);
	});

	it("a failed write keeps the form open with an error", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { view, h } = await editForm(env);
		h.type(input(h, "Romaji"), "u");
		env.app.vault.failNext("process", new Error("disk full"));
		env.app.vault.failNext("modify", new Error("disk full"));
		h.click(button(h, "Save"));
		await settle(6);
		expect(env.forms()).toEqual([view]);
		expect(h.query(".mnb-banner.mod-error")?.textContent).toContain("Your input is kept.");
	});

	it("AC-11.4 has no flashcard toggle: correcting the description updates the card line on Save, review data kept", async () => {
		const review = "<!--SR:!2026-11-20,3,250-->";
		const note = `---\n${FM}description: Eisen\n---\n## Flashcard\n食べる:=:Eisen ${review}\n`;
		const env = await formEnv({ files: { [PATH]: note } });
		const { h } = await editForm(env);
		expect(h.query('[data-field="update-card"]')).toBeNull();
		expect(h.queryAll("label").map((l) => l.textContent)).not.toContain("Also update flashcard line");
		input(h, "Description").value = "";
		h.type(input(h, "Description"), "Essen");
		h.click(button(h, "Save"));
		await settle(6);
		expect(env.app.vault.contentOf(PATH)).toContain(`食べる:=:Essen ${review}`);
		expect(env.forms()).toEqual([]);
	});

	it("after a flashcard-line miss the properties are saved, the form closes and a Notice says so", async () => {
		const note = `---\n${FM}description: to eat\n---\n喰う:=:to devour\n`;
		const env = await formEnv({ files: { [PATH]: note } });
		const { h } = await editForm(env);
		input(h, "Description").value = "";
		h.type(input(h, "Description"), "eat");
		h.click(button(h, "Save"));
		await settle(6);
		expect(frontmatter(env).description).toBe("eat");
		expect(notices()).toContain("Properties saved; flashcard line not updated.");
		expect(env.forms()).toEqual([]);
	});

	it("AC-11.5 a type change with filled forms asks to keep or remove them", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const { h } = await editForm(env);
		h.click(h.getByText("Noun"));
		const banner = h.query(".mnb-banner.mod-warning")!;
		expect(banner.textContent).toContain("is now a Noun");
		h.click(button(h, "Remove forms"));
		h.click(button(h, "Save"));
		await settle(6);
		expect(frontmatter(env).forms_masu).toBeUndefined();
	});

	it("AC-10.9 a handsoff note opens read-only and can't be saved", async () => {
		const env = await formEnv({ files: { [PATH]: `---\n${FM.replace("  - linker-include", "  - linker-include\n  - handsoff")}---\n` } });
		const { h } = await editForm(env);
		expect(h.query(".mnb-banner.mod-info")?.textContent).toBe("This note is tagged handsoff. Manabi never changes it; the form is read-only.");
		expect(input(h, "Word").disabled).toBe(true);
		expect(button(h, "Save").disabled).toBe(true);
	});

	it("waits for the index, showing Loading index…, before opening the note", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE }, indexReady: false });
		const leaf = env.app.workspace.getLeaf("tab");
		const pending = leaf.setViewState({ type: "manabi-form", state: { target: EDIT } });
		await settle();
		expect(leaf.view.containerEl.textContent).toContain("Loading index…");
		await env.startIndex();
		await pending;
		await settle();
		expect((env.h(env.forms()[0]!).getByLabel("Word") as HTMLInputElement).value).toBe("食べる");
	});
});
