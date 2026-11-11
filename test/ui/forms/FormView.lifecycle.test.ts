/**
 * FormView lifecycle edge cases (T5.1 code review): closing during a build,
 * failures after a successful create, deferred leaves, index failures.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { MarkdownView, Notice, WorkspaceLeaf } from "../../__mocks__/obsidian";
import { formEnv, settle, type FormEnv } from "../../helpers/formView";
import { vocabTag } from "../../../src/core/schema";
import { FORM_VIEW_TYPE, FormView, type FormServices } from "../../../src/ui/forms/FormView";

afterEach(() => {
	vi.restoreAllMocks();
	document.body.empty();
});

const PATH = "Vocab/食べる.md";
const NOTE = `---\ntags:\n  - ${vocabTag("manabi", "verb")}\nreading: たべる\n---\nNotes\n毎朝パンを食べます。\n`;
const EDIT = { mode: "edit", path: PATH } as const;
const VOCAB = { mode: "create", kind: "vocab", context: null } as const;
const notices = () => Notice._instances.map((n) => n.message);

function formViews(env: FormEnv): FormView[] {
	return env.app.workspace.getLeavesOfType(FORM_VIEW_TYPE).flatMap((l) => (l.view instanceof FormView ? [l.view] : []));
}

function failingIndex(s: FormServices): FormServices {
	const index = Object.assign(Object.create(s.index) as FormServices["index"], { whenReady: () => Promise.reject(new Error("index broken")) });
	return { ...s, index };
}

async function createNeko(env: FormEnv) {
	const view = (await env.open(VOCAB))!;
	const h = env.h(view);
	h.click(h.getByText("Verb"));
	h.type(h.getByLabel("Word") as HTMLInputElement, "ねこ");
	await settle();
	h.click(h.query<HTMLButtonElement>(".mnb-form-actions .mod-cta")!);
	await settle(10);
	return { view, h };
}

describe("closing a form", () => {
	it("closing the leaf while Loading index… shows stops the build: no session, no form, no timers", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE }, indexReady: false });
		const leaf = env.app.workspace.getLeaf("tab");
		const pending = leaf.setViewState({ type: FORM_VIEW_TYPE, state: { target: EDIT } });
		await settle();
		const view = leaf.view as unknown as FormView;
		expect(view.contentEl.textContent).toContain("Loading index…");
		leaf.detach();
		await env.startIndex();
		await pending;
		await settle(6);
		expect(view.formFlags()).toBeNull();
		expect(view.contentEl.querySelector(".mnb-row")).toBeNull();
		expect(env.liveTimers()).toBe(0);
	});

	it("closing a form with pending debounced work leaves no timers", async () => {
		const env = await formEnv({ plugins: { translate: true } });
		const view = (await env.open(VOCAB))!;
		const h = env.h(view);
		h.type(h.getByLabel("Word") as HTMLInputElement, "ねこ");
		expect(env.liveTimers()).toBeGreaterThan(0);
		h.click(h.getByText("Cancel"));
		expect(env.liveTimers()).toBe(0);
	});
});

describe("after a successful create", () => {
	it("a failing saveData is reported in a Notice, not as a failed create; the form closes", async () => {
		const env = await formEnv({ services: (s) => ({ ...s, saveData: () => Promise.reject(new Error("disk full")) }) });
		await createNeko(env);
		expect(env.app.vault.getFileByPath("Vocab/ねこ.md")).not.toBeNull();
		expect(formViews(env)).toEqual([]);
		expect(notices()).toContain("Created ねこ, but the last vocab type could not be saved: disk full");
		expect(env.openNotes()).toEqual(["Vocab/ねこ.md"]);
	});

	it("a note that cannot be opened is reported in a Notice; the form still closes", async () => {
		const env = await formEnv();
		vi.spyOn(WorkspaceLeaf.prototype, "openFile").mockRejectedValueOnce(new Error("no leaf"));
		await createNeko(env);
		expect(env.app.vault.getFileByPath("Vocab/ねこ.md")).not.toBeNull();
		expect(formViews(env)).toEqual([]);
		expect(notices()).toContain("Created ねこ, but it could not be opened: no leaf");
	});
});

describe("deferred leaves", () => {
	it("sentence Insert loads a deferred note leaf and inserts there", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const note = env.app.workspace.getLeaf("tab");
		note._setDeferred(true);
		await note.setViewState({ type: "markdown", state: { file: PATH } });
		const target = { mode: "sentence", path: PATH, text: "毎朝パンを食べます。", from: { line: 6, ch: 0 }, to: { line: 6, ch: 10 } } as const;
		const view = (await env.open(target))!;
		const h = env.h(view);
		h.type(h.getByLabel("English") as HTMLInputElement, "I eat bread every morning.");
		h.click(h.query<HTMLButtonElement>(".mnb-form-actions .mod-cta")!);
		await settle();
		expect(note.view).toBeInstanceOf(MarkdownView);
		expect((note.view as MarkdownView).editor.getValue()).toContain("I eat bread every morning.");
		expect(formViews(env)).toEqual([]);
	});

	it("edit reuses a deferred tab that edits the same note", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE } });
		const leaf = env.app.workspace.getLeaf("tab");
		leaf._setDeferred(true);
		await leaf.setViewState({ type: FORM_VIEW_TYPE, state: { target: EDIT } });
		expect(leaf.view).not.toBeInstanceOf(FormView);
		const view = await env.open(EDIT);
		expect(view).toBe(leaf.view);
		expect(view).toBeInstanceOf(FormView);
		expect(env.app.workspace.getLeavesOfType(FORM_VIEW_TYPE)).toEqual([leaf]);
	});
});

describe("index failures", () => {
	it("a failing index build shows an error banner on a create form, without an unhandled rejection", async () => {
		const env = await formEnv({ indexReady: false, services: failingIndex });
		const view = (await env.open(VOCAB))!;
		await settle();
		expect(env.h(view).query(".mnb-banner.mod-error")?.textContent).toBe("The index could not be built: index broken");
	});

	it("a failing index build while an edit form waits shows a Notice and opens no form", async () => {
		const env = await formEnv({ files: { [PATH]: NOTE }, indexReady: false, services: failingIndex });
		const leaf = env.app.workspace.getLeaf("tab");
		await leaf.setViewState({ type: FORM_VIEW_TYPE, state: { target: EDIT } });
		await settle();
		expect(notices()).toContain(`Cannot edit “${PATH}”: the index could not be built: index broken`);
		expect(env.app.workspace.getLeavesOfType(FORM_VIEW_TYPE)).toEqual([]);
	});
});
