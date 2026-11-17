/**
 * FormView in create mode (T5.1; SDD User Interface & UX, Runtime View
 * Primary Flow, Error Handling): the fake app with the real services.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import YAML from "yaml";
import { MarkdownView, Notice, Platform } from "../../__mocks__/obsidian";
import { IME_PLATFORMS } from "../../helpers/ime";
import { formEnv, settle, type FormEnv } from "../../helpers/formView";
import { chapterContext } from "../../kinds/fixtures";
import { PROP, kindTag, vocabTag } from "../../../src/core/schema";
import type { KindId } from "../../../src/core/types";
import { registry } from "../../../src/kinds/registry";
import { FormView } from "../../../src/ui/forms/FormView";

afterEach(() => {
	document.body.empty();
});

const VOCAB = { mode: "create", kind: "vocab", context: null } as const;

async function vocabForm(env: FormEnv) {
	const view = await env.open(VOCAB);
	if (!view) throw new Error("no form");
	return { view, h: env.h(view) };
}

function input(h: ReturnType<FormEnv["h"]>, label: string): HTMLInputElement {
	return h.getByLabel(label) as HTMLInputElement;
}

/** An action-bar button by its leading text, else any button with exactly this text. */
function button(h: ReturnType<FormEnv["h"]>, text: string): HTMLButtonElement {
	const bar = h.queryAll<HTMLButtonElement>(".mnb-form-actions button").find((el) => el.textContent?.startsWith(text));
	const b = bar ?? h.queryAll<HTMLButtonElement>("button").find((el) => el.textContent === text);
	if (!b) throw new Error(`no button ${text}`);
	return b;
}

function frontmatter(env: FormEnv, path: string): Record<string, unknown> {
	const text = env.app.vault.contentOf(path) ?? "";
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(text);
	return (m ? YAML.parse(m[1] ?? "") : {}) as Record<string, unknown>;
}

function noticeTexts(): string[] {
	return Notice._instances.map((n) => n.message);
}

function files(env: FormEnv): string[] {
	return env.app.vault
		.getAllLoadedFiles()
		.map((f) => f.path)
		.filter((p) => p !== "/")
		.sort();
}

async function typeWord(h: ReturnType<FormEnv["h"]>, word: string, reading?: string) {
	h.type(input(h, "Word"), word);
	if (reading !== undefined) h.type(input(h, "Reading"), reading);
	await settle();
}

describe("FormView opening", () => {
	it("AC-2.2 opens in a new main-area tab with navigation = false, so opening a note never replaces it", async () => {
		const env = await formEnv({ files: { "Other.md": "x" } });
		const { view } = await vocabForm(env);
		expect(view.navigation).toBe(false);
		expect(view.leaf.getRoot()).toBe(env.app.workspace.rootSplit);
		await env.app.workspace.getLeaf(false).openFile(env.app.vault.getFileByPath("Other.md")!);
		expect(env.forms()).toEqual([view]);
		expect(view.leaf.view).toBe(view);
	});

	const kinds: Array<[KindId, Parameters<FormEnv["open"]>[0]]> = registry.ids().map((id) => [
		id,
		{ mode: "create", kind: id, context: id === "chapter" ? { ...chapterContext(), kind: "book", chapterCode: undefined, path: "Books/Genki.md", title: "Genki Vol 1" } : null },
	]);

	it.each(kinds)("AC-2.1 the %s form renders every create field of its spec and focuses the title", async (id, target) => {
		const env = await formEnv();
		const view = (await env.open(target))!;
		const h = env.h(view);
		const kind = registry.get(id, env.settings)!;
		for (const field of kind.fields.filter((f) => f.modes.includes("create"))) expect(h.query(`[data-field="${field.id}"]`)).not.toBeNull();
		expect(document.activeElement).toBe(h.query('[data-field="title"] input'));
		expect(h.query("h1")?.textContent).toContain(`New ${kind.label.toLowerCase()}`);
	});

	it("shows the heading with its Japanese form name and the tab title", async () => {
		const env = await formEnv();
		const { view, h } = await vocabForm(env);
		expect(h.query("h1")?.textContent).toBe("New vocab新しい語彙");
		expect(view.getDisplayText()).toBe("New vocab");
	});
});

describe("FormView vocab fields", () => {
	it("AC-3.1 pre-selects the last vocab type and remembers the type used", async () => {
		const env = await formEnv({ data: (d) => (d.ui.lastVocabType = "adjective") });
		const { h } = await vocabForm(env);
		expect(h.getByText("Adjective").getAttribute("aria-checked")).toBe("true");
		h.click(h.getByText("Verb"));
		await typeWord(h, "ねこ");
		h.click(button(h, "Create"));
		await settle(6);
		expect(env.data.ui.lastVocabType).toBe("verb");
		expect(env.saves()).toBe(1);
	});

	it("AC-3.2 a kanji word shows the required reading, Enter in the word moves there, romaji follows", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		const reading = h.query<HTMLElement>('[data-field="reading"]')!;
		expect(reading.hidden).toBe(true);
		h.type(input(h, "Word"), "食べる");
		expect(reading.hidden).toBe(false);
		expect(reading.querySelector(".mnb-label")?.classList.contains("is-required")).toBe(true);
		h.press(input(h, "Word"), "Enter");
		expect(document.activeElement).toBe(input(h, "Reading"));
		h.type(input(h, "Reading"), "たべる");
		expect(input(h, "Romaji").value).toBe("taberu");
		expect(h.query('[data-field="romaji"] .mnb-badge')?.textContent).toBe("automatic");
	});

	it("converts romaji typed into the reading to kana when kana assist is on", async () => {
		const env = await formEnv({ settings: { romaji: { kanaAssist: true } } });
		const { h } = await vocabForm(env);
		h.type(input(h, "Word"), "食べる");
		h.type(input(h, "Reading"), "tabe");
		expect(input(h, "Reading").value).toBe("たべ");
	});

	it("leaves the reading as typed while kana assist is off", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		h.type(input(h, "Word"), "食べる");
		h.type(input(h, "Reading"), "tabe");
		expect(input(h, "Reading").value).toBe("tabe");
	});

	it("shows the verb class as a dropdown for verbs", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		h.click(h.getByText("Verb"));
		const select = h.getByLabel("Verb class") as HTMLSelectElement;
		expect([...select.options].map((o) => o.text)).toEqual(["Godan (u-verb)", "Ichidan (ru-verb)", "Irregular (suru/kuru)", "Unknown"]);
	});
});

describe("FormView validation and preview", () => {
	it("AC-2.4 an empty title disables Create and shows Title is required at the field once touched", async () => {
		const env = await formEnv();
		const view = (await env.open({ mode: "create", kind: "grammar", context: null }))!;
		const h = env.h(view);
		expect(button(h, "Create").disabled).toBe(true);
		expect(h.query("[role=alert]")).toBeNull();
		const title = input(h, "Title");
		h.type(title, " ");
		title.dispatchEvent(new Event("blur"));
		expect(h.query('[data-field="title"] [role=alert]')?.textContent).toBe("Title is required");
		expect(button(h, "Create").disabled).toBe(true);
		h.type(title, "〜ている");
		expect(button(h, "Create").disabled).toBe(false);
	});

	it("AC-2.5 a title with characters not allowed in file names shows the sanitised save name", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		h.type(input(h, "Word"), "食べる/飲む");
		expect(h.query('[data-field="title"] .mnb-note')?.textContent).toBe("“/” is not allowed in file names; the note will be saved as 食べる飲む.md");
		expect(h.query(".mnb-saved")?.textContent).toBe("Saved as Vocab/食べる飲む.md");
	});

	it("shows the advanced group as More with its fields and the flashcard preview", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		const more = h.query<HTMLDetailsElement>("details.mnb-more")!;
		expect(more.open).toBe(true);
		expect(more.querySelector("summary")?.textContent).toBe("More (description, flashcard)");
		expect(more.querySelector('[data-field="description"]')).not.toBeNull();
	});
});

describe("FormView duplicates", () => {
	const existing = { "Vocab/食べる.md": `---\ntags: [${vocabTag("manabi", "verb")}]\naliases: [たべる]\n---\n` };

	it("AC-2.6 offers Open existing and Create anyway; Create stays disabled until acknowledged; the note gets the 2 suffix", async () => {
		const env = await formEnv({ files: existing });
		const { h } = await vocabForm(env);
		await typeWord(h, "食べる", "たべる");
		const banner = h.query(".mnb-banner.mod-warning")!;
		expect(banner.textContent).toContain("A vocab note “食べる” already exists.");
		expect(button(h, "Create").disabled).toBe(true);
		expect(h.query(".mnb-saved")?.textContent).toBe("Saved as Vocab/食べる 2.md");
		h.press(input(h, "Word"), "Enter", { ctrlKey: true });
		await settle(6);
		expect(files(env)).not.toContain("Vocab/食べる 2.md");
		h.click(button(h, "Create anyway"));
		await settle(6);
		expect(files(env)).toContain("Vocab/食べる 2.md");
		expect(env.forms()).toEqual([]);
	});

	it("Open existing opens the note and closes the form", async () => {
		const env = await formEnv({ files: existing });
		const { h } = await vocabForm(env);
		await typeWord(h, "たべる");
		expect(h.query(".mnb-banner")?.textContent).toContain("matched by alias “たべる”");
		h.click(button(h, "Open existing"));
		await settle();
		expect(env.openNotes()).toEqual(["Vocab/食べる.md"]);
		expect(env.forms()).toEqual([]);
	});

	it("AC-4.3 an existing kanji note offers only Open existing and Create stays disabled", async () => {
		const env = await formEnv({ files: { "Kanji/食.md": `---\ntags: [${kindTag("manabi", "kanji")}]\n---\n` } });
		const view = (await env.open({ mode: "create", kind: "kanji", context: null }))!;
		const h = env.h(view);
		h.type(input(h, "Kanji"), "食");
		expect(h.query(".mnb-banner")?.textContent).toContain("A kanji note for 食 already exists.");
		expect(h.queryAll(".mnb-banner button").map((b) => b.textContent)).toEqual(["Open existing"]);
		expect(button(h, "Create").disabled).toBe(true);
	});

	it("shows Loading index… and claims no duplicate until the index is ready", async () => {
		const env = await formEnv({ files: existing, indexReady: false });
		const { h } = await vocabForm(env);
		await typeWord(h, "食べる", "たべる");
		expect(h.query(".mnb-banner.mod-info")?.textContent).toBe("Loading index… The duplicate check runs once it is ready.");
		expect(h.query(".mnb-banner.mod-warning")).toBeNull();
		await env.startIndex();
		await settle();
		expect(h.query(".mnb-banner.mod-info")).toBeNull();
		expect(h.query(".mnb-banner.mod-warning")?.textContent).toContain("already exists");
	});
});

describe("FormView context", () => {
	it("AC-2.7 shows the locked context chip and the note gets the context tags", async () => {
		const env = await formEnv();
		const view = (await env.open({ mode: "create", kind: "vocab", context: chapterContext() }))!;
		const h = env.h(view);
		expect(h.query(".mnb-context-chip")?.textContent).toBe("Context GenSV1C01 - あいさつ 🔒");
		await typeWord(h, "ねこ");
		h.click(button(h, "Create"));
		await settle(6);
		expect(frontmatter(env, "Vocab/ねこ.md").tags).toEqual(expect.arrayContaining(["manabi/book/gensv1", "manabi/chapter/gensv1c01"]));
	});

	it("AC-2.7 locks the pre-filled book and chapter of an exercise", async () => {
		const env = await formEnv();
		const view = (await env.open({ mode: "create", kind: "exercise", context: chapterContext() }))!;
		const h = env.h(view);
		const book = h.getByLabel("Book") as HTMLSelectElement;
		expect(book.disabled).toBe(true);
		expect(book.value).toBe("GenSV1");
		expect(h.query(`[data-field="${PROP.chapterCode}"] .mnb-badge`)?.textContent).toBe("🔒 locked");
	});
});

describe("FormView translation feedback", () => {
	it("shows a spinner while the translation is pending, then the automatic value", async () => {
		const env = await formEnv({ plugins: { translate: { responses: { ねこ: "cat" } } } });
		const { h } = await vocabForm(env);
		h.type(input(h, "Word"), "ねこ");
		expect(h.query('[data-field="meaning_en"] .mnb-spinner')).not.toBeNull();
		env.clock.advance(400);
		await settle();
		expect(h.query('[data-field="meaning_en"] .mnb-spinner')).toBeNull();
		expect(input(h, "English").value).toBe("cat");
		expect(h.query('[data-field="meaning_en"] .mnb-badge')?.textContent).toBe("automatic");
	});

	it("says Translation unavailable, enter manually when Translate is missing; Create stays enabled", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		h.type(input(h, "Word"), "ねこ");
		env.clock.advance(400);
		await settle();
		expect(h.query('[data-field="meaning_en"]')?.textContent).toContain("Translation unavailable, enter manually.");
		expect(button(h, "Create").disabled).toBe(false);
	});

	it("uses window-bound timers as the store schedule when none is injected", async () => {
		const env = await formEnv({ windowTimers: true });
		const spy = vi.spyOn(activeWindow, "setTimeout");
		const view = (await env.open(VOCAB))!;
		env.h(view).type(env.h(view).getByLabel("Word") as HTMLInputElement, "ねこ");
		expect(spy.mock.calls.some(([, ms]) => ms === 400)).toBe(true);
		spy.mockRestore();
		view.leaf.detach();
	});
});

describe("FormView keyboard", () => {
	it.each(IME_PLATFORMS)("AC-18.1 committing an IME candidate with Enter on %s neither submits nor moves focus", async (platform) => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		const word = input(h, "Word");
		h.typeIme(word, "ねこ", platform);
		await settle(6);
		expect(document.activeElement).toBe(word);
		expect(files(env)).toEqual([]);
	});

	it("AC-18.2 plain Enter in a single-line field moves to the next visible field and never submits", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		h.type(input(h, "Word"), "ねこ");
		h.press(input(h, "Word"), "Enter");
		expect(document.activeElement).toBe(input(h, "Romaji"));
		await settle(6);
		expect(files(env)).toEqual([]);
	});

	it("AC-18.2 Mod+Enter submits from any field, and the button shows the platform shortcut", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		expect(button(h, "Create").textContent).toBe("CreateCtrl+↵");
		await typeWord(h, "ねこ");
		h.press(h.getByText("Noun"), "Enter", { ctrlKey: true });
		await settle(6);
		expect(files(env)).toContain("Vocab/ねこ.md");
	});

	/** Mod+Enter as Obsidian's keymap routes it: through the active view's scope, before any DOM listener (live 1.15.0, 2026-11-12). */
	function keymapModEnter(view: FormView, target: HTMLElement, init: KeyboardEventInit = {}): { handled: boolean; event: KeyboardEvent } {
		const event = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true, ...init });
		Object.defineProperty(event, "target", { value: target });
		const scope = view.scope as unknown as { _dispatch(evt: KeyboardEvent): boolean } | null;
		if (scope === null) throw new Error("the form view has no keymap scope");
		return { handled: scope._dispatch(event), event };
	}

	it("AC-18.2 Mod+Enter submits through the view's keymap scope, where Obsidian handles it before the DOM", async () => {
		const env = await formEnv();
		const { view, h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		const { handled, event } = keymapModEnter(view, input(h, "Word"));
		expect(handled).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		await settle(6);
		expect(files(env)).toContain("Vocab/ねこ.md");
	});

	it("AC-18.1 Mod+Enter through the keymap scope does nothing while an IME composes", async () => {
		const env = await formEnv();
		const { view, h } = await vocabForm(env);
		const word = input(h, "Word");
		h.type(word, "ねこ");
		word.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
		const { event } = keymapModEnter(view, word, { isComposing: true, keyCode: 229 } as KeyboardEventInit);
		expect(event.defaultPrevented).toBe(false);
		await settle(6);
		expect(files(env)).toEqual([]);
	});

	it("AC-18.2 submits once when the same Mod+Enter reaches both the keymap scope and the form's DOM listener", async () => {
		const env = await formEnv();
		const { view, h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		const word = input(h, "Word");
		const event = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true });
		const scope = view.scope as unknown as { _dispatch(evt: KeyboardEvent): boolean };
		Object.defineProperty(event, "target", { value: word, configurable: true });
		scope._dispatch(event);
		// The DOM listener then sees the cancelled event (the real target is set by dispatchEvent).
		Object.defineProperty(event, "target", { get: () => word });
		word.dispatchEvent(event);
		await settle(6);
		expect(files(env).filter((f) => f.startsWith("Vocab/"))).toEqual(["Vocab/ねこ.md"]);
	});

	it("leaves Mod+Enter outside the form to Obsidian", async () => {
		const env = await formEnv();
		const { view } = await vocabForm(env);
		const elsewhere = document.body.createDiv();
		expect(keymapModEnter(view, elsewhere).event.defaultPrevented).toBe(false);
		await settle(6);
		expect(files(env)).toEqual([]);
	});

	it("shows ⌘↵ on macOS", async () => {
		Platform.isMacOS = true;
		const env = await formEnv();
		const { h } = await vocabForm(env);
		expect(button(h, "Create").textContent).toBe("Create⌘↵");
	});

	it("AC-18.2 Tab order is DOM order: no positive tabindex", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		expect(h.queryAll("[tabindex]").filter((el) => el.tabIndex > 0)).toEqual([]);
	});

	it("AC-18.2 a field-local Enter (tag picker new-tag row) takes precedence over moving on", async () => {
		const env = await formEnv();
		const view = (await env.open({ mode: "create", kind: "note", context: null }))!;
		const h = env.h(view);
		const tag = input(h, "Personal tag");
		tag.focus();
		h.type(tag, "count");
		h.press(tag, "ArrowDown");
		h.press(tag, "Enter");
		expect(document.activeElement).toBe(tag);
		expect(tag.value).toBe("count");
		expect(h.query('[role="option"]')).toBeNull();
	});

	it("AC-2.3 Esc closes the form and writes nothing", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		const writes = env.app.vault.writeLog.length;
		h.press(input(h, "Word"), "Escape");
		await settle();
		expect(env.forms()).toEqual([]);
		expect(env.app.vault.writeLog.length).toBe(writes);
	});

	it("AC-2.3 Cancel closes the form and writes nothing", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		h.click(button(h, "Cancel"));
		await settle();
		expect(env.forms()).toEqual([]);
		expect(env.app.vault.writeLog).toEqual([]);
	});
});

describe("FormView submit", () => {
	it("disables Cancel while submitting and creates once on double activation", async () => {
		const env = await formEnv();
		const { h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		h.click(button(h, "Create"));
		expect(button(h, "Cancel").disabled).toBe(true);
		h.click(button(h, "Create"));
		h.press(input(h, "Word"), "Enter", { ctrlKey: true });
		await settle(8);
		expect(files(env).filter((p) => p.startsWith("Vocab/"))).toEqual(["Vocab/ねこ.md"]);
	});

	it("AC-2.8 a failed write keeps the form open with all input and the error", async () => {
		const env = await formEnv();
		const { view, h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		env.app.vault.failNext("create", new Error("disk full"));
		h.click(button(h, "Create"));
		await settle(8);
		expect(env.forms()).toEqual([view]);
		expect(input(h, "Word").value).toBe("ねこ");
		expect(h.query(".mnb-banner.mod-error")?.textContent).toContain("your input is kept.");
		expect(button(h, "Cancel").disabled).toBe(false);
	});

	it.each([
		["tab", true],
		["split", true],
		["none", false],
	] as const)("AC-2.9 places the note in its role folder and opens it per openAfterCreate = %s", async (mode, opened) => {
		const env = await formEnv({ settings: { openAfterCreate: mode } });
		const { h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		h.click(button(h, "Create"));
		await settle(8);
		expect(files(env)).toContain("Vocab/ねこ.md");
		expect(env.openNotes()).toEqual(opened ? ["Vocab/ねこ.md"] : []);
		const noteLeaves = env.app.workspace.getLeavesOfType("markdown").filter((l) => l.view instanceof MarkdownView && l.view.file?.path === "Vocab/ねこ.md");
		expect(noteLeaves.map((l) => l._paneType)).toEqual(opened ? [mode] : []);
		expect(env.forms()).toEqual([]);
	});

	it("offers Open template and Use default once on a template error; Use default once creates", async () => {
		const broken = "---\naliases: {{title}}\n  bad: : yaml\n---\n";
		const env = await formEnv({ files: { "Templates/vocab.md": broken } });
		const { h } = await vocabForm(env);
		await typeWord(h, "ねこ");
		h.click(button(h, "Create"));
		await settle(8);
		const banner = h.query(".mnb-banner.mod-error")!;
		expect([...banner.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Open template", "Use default once"]);
		h.click(button(h, "Use default once"));
		await settle(8);
		expect(files(env)).toContain("Vocab/ねこ.md");
	});
});

describe("FormView kanji companions", () => {
	it("AC-4.4 prefetches the ticked kanji's meanings in the background and lists the companions in one Notice", async () => {
		const env = await formEnv({ plugins: { translate: { responses: { 食: "eat" } } } });
		const { h } = await vocabForm(env);
		await typeWord(h, "食べる", "たべる");
		const toggle = h.getByLabel("Create kanji note 食") as HTMLInputElement;
		expect(toggle.checked).toBe(false);
		h.click(toggle);
		env.clock.advance(400);
		await settle();
		const translate = env.app.plugins.getPlugin("translate") as unknown as { api: { translate: { mock: { calls: unknown[][] } } } };
		expect(translate.api.translate.mock.calls.map((c) => c[0])).toContain("食");
		h.click(button(h, "Create"));
		await settle(10);
		expect(frontmatter(env, "Kanji/食.md")[PROP.meaningEn]).toBe("eat");
		expect(noticeTexts()).toContain("Created 食べる and 1 kanji note: 食.");
	});

	it("AC-4.4 Create never waits for the prefetch: the kanji note is created without a meaning", async () => {
		const env = await formEnv({ plugins: { translate: { responses: { 食: "eat" } } } });
		const { h } = await vocabForm(env);
		await typeWord(h, "食べる", "たべる");
		h.click(h.getByLabel("Create kanji note 食"));
		h.click(button(h, "Create"));
		await settle(10);
		expect(files(env)).toContain("Kanji/食.md");
		expect(frontmatter(env, "Kanji/食.md")[PROP.meaningEn]).toBeUndefined();
	});

	it("lists only kanji without a note", async () => {
		const env = await formEnv({ files: { "Kanji/食.md": `---\ntags: [${kindTag("manabi", "kanji")}]\n---\n` } });
		const { h } = await vocabForm(env);
		await typeWord(h, "食飲");
		expect(h.queryAll('[data-field="kanji-notes"] input').map((i) => i.id.endsWith("飲"))).toEqual([true]);
		expect(h.query('[data-field="kanji-notes"]')?.textContent).toContain("Only kanji without a note are listed.");
	});
});

describe("FormView view-owned flags", () => {
	it("keeps locked, touched, needsDupAck and plannedPath in the view, not in the store", async () => {
		const env = await formEnv({ files: { "Vocab/ねこ.md": `---\ntags: [${vocabTag("manabi", "noun")}]\n---\n` } });
		const view = (await env.open({ mode: "create", kind: "vocab", context: chapterContext() }))!;
		const h = env.h(view);
		await typeWord(h, "ねこ");
		expect(view.formFlags()).toEqual({ locked: [], touched: ["title"], needsDupAck: true, plannedPath: "Vocab/ねこ 2.md" });
		const draft = (view.getState() as { draft: { values: Record<string, unknown>; source: Record<string, unknown> } }).draft;
		for (const key of ["locked", "touched", "needsDupAck", "plannedPath"]) {
			expect(draft.values).not.toHaveProperty(key);
			expect(draft.source).not.toHaveProperty(key);
		}
		expect(view).toBeInstanceOf(FormView);
	});
});
