/**
 * Template updates dialog and diff (mockups/index.html: Dialogs → Template
 * update · unchanged / modified; PRD Feature 16).
 */

import { afterEach, describe, expect, it } from "vitest";
import { Notice } from "../../__mocks__/obsidian";
import type { DiffLine } from "../../../src/core/types";
import { TemplateUpdateModal, renderDiff, type TemplateUpdateDeps } from "../../../src/ui/modals/TemplateDiff";
import { button, buttons, click, gate, modal, modalEnv, seedTemplates, settle, templatePath, texts, title, type ModalEnv } from "./harness";

afterEach(() => {
	document.body.empty();
});

type Templates = TemplateUpdateDeps["templates"];

/** The real store's methods, some replaced by wrappers around them. */
function storeWith(env: ModalEnv, wrappers: Partial<Templates>): Templates {
	const { store } = env;
	return {
		status: () => store.status(),
		diff: (id) => store.diff(id),
		update: (id) => store.update(id),
		saveNewNext: (id) => store.saveNewNext(id),
		skip: (id) => store.skip(id),
		restore: (id) => store.restore(id),
		...wrappers,
	};
}

async function open(env: ModalEnv): Promise<TemplateUpdateModal> {
	const dialog = new TemplateUpdateModal(env.app as never, { templates: env.store });
	dialog.open();
	await settle(20);
	return dialog;
}

function rows(): Array<[string, string]> {
	return Array.from(modal().querySelectorAll(".mnb-tpl-row"), (el) => [el.querySelector(".mnb-tpl-name")?.textContent ?? "", el.querySelector(".mnb-tpl-chip")?.textContent ?? ""]);
}

function row(name: string): HTMLElement {
	const found = Array.from(modal().querySelectorAll<HTMLElement>(".mnb-tpl-row")).find((el) => el.querySelector(".mnb-tpl-name")?.textContent === name);
	if (found === undefined) throw new Error(`no row ${name}`);
	return found;
}

const diffText = (): string[] => texts(".mnb-diff-line");

describe("TemplateUpdateModal", () => {
	it("AC-16.3 update dialog lists every pending template, selectable, with a scrollable diff", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update", grammar: "modified" });
		await open(env);
		expect(title()).toBe("Template updates");
		expect(rows()).toEqual([
			["Kanji", "update available"],
			["Grammar", "modified"],
		]);
		expect(modal().querySelector(".mnb-tpl-list")?.getAttribute("role")).toBe("radiogroup");
		expect(row("Kanji").getAttribute("aria-checked")).toBe("true");
		expect(modal().querySelector(".mnb-diff")?.classList.contains("mnb-diff-scroll")).toBe(true);
		expect(diffText()).toContain("- old kanji");
		expect(modal().querySelector(".mnb-tpl-diff-head")?.textContent).toBe("Kanji template → new default · scroll to see all changes");
		click(row("Grammar"));
		await settle();
		expect(row("Grammar").getAttribute("aria-checked")).toBe("true");
		expect(row("Kanji").getAttribute("aria-checked")).toBe("false");
		expect(diffText()).toContain("- my edit");
		expect(modal().querySelector(".mnb-tpl-diff-head")?.textContent).toBe("Your Grammar template → new default · scroll to see all changes");
	});

	it("selects a row with the keyboard", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update", grammar: "modified" });
		await open(env);
		row("Grammar").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		await settle();
		expect(row("Grammar").getAttribute("aria-checked")).toBe("true");
		expect(row("Grammar").tabIndex).toBe(0);
	});

	it("an unchanged template is updated in place", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update" });
		await open(env);
		expect(buttons()).toEqual(["Skip this update", "Update Kanji"]);
		click(button("Update Kanji"));
		await settle(20);
		expect(env.app.vault.contentOf(templatePath("kanji"))).toBe(env.store.bundledText("kanji"));
		expect(modal().textContent).toContain("All templates are up to date.");
	});

	it("AC-16.3 modified template offers Save new default next to it and Skip, never overwrites", async () => {
		const env = modalEnv();
		await seedTemplates(env, { grammar: "modified" });
		const before = env.app.vault.contentOf(templatePath("grammar"));
		await open(env);
		expect(buttons()).toEqual(["Skip this update", "Save new default next to it"]);
		expect(modal().textContent).toContain("Your edited template is never overwritten. The new default is saved as grammar.new.md so you can copy what you need.");
		click(button("Save new default next to it"));
		await settle(20);
		expect(env.app.vault.contentOf(templatePath("grammar"))).toBe(before);
		expect(env.app.vault.contentOf(templatePath("grammar").replace(/\.md$/, ".new.md"))).toBe(env.store.bundledText("grammar"));
	});

	it("a saved new default confirms with a notice and the next template is selected; no second save in the session", async () => {
		const env = modalEnv();
		await seedTemplates(env, { grammar: "modified", collection: "modified" });
		await open(env);
		click(button("Save new default next to it"));
		await settle(20);
		expect(Notice._instances.map((n) => n.message)).toContain(`Saved ${templatePath("grammar").replace(/\.md$/, ".new.md")} next to your template.`);
		expect(rows().map(([name]) => name)).toEqual(["Collection"]);
		expect(row("Collection").getAttribute("aria-checked")).toBe("true");
		click(button("Save new default next to it"));
		await settle(20);
		expect(modal().textContent).toContain("All templates are up to date.");
		expect(Notice._instances.map((n) => n.message).join(" ")).not.toContain("already exists");
		document.body.empty();
		await open(env);
		expect(modal().textContent).toContain("All templates are up to date.");
	});

	it("AC-16.4 skipped update is not offered again after reopening", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update", grammar: "modified" });
		await open(env);
		click(button("Skip this update"));
		await settle(20);
		expect(rows().map(([name]) => name)).toEqual(["Grammar"]);
		expect(row("Grammar").getAttribute("aria-checked")).toBe("true");
		document.body.empty();
		await open(env);
		expect(rows().map(([name]) => name)).toEqual(["Grammar"]);
	});

	it("AC-16.5 missing template is offered Restore", async () => {
		const env = modalEnv();
		await seedTemplates(env, { book: "missing" });
		await open(env);
		expect(rows()).toEqual([["Book", "missing"]]);
		expect(buttons()).toEqual(["Restore template"]);
		expect(diffText().every((l) => l.startsWith("+ "))).toBe(true);
		click(button("Restore template"));
		await settle(20);
		expect(env.app.vault.contentOf(templatePath("book"))).toBe(env.store.bundledText("book"));
	});

	it("shows the empty state when nothing is pending", async () => {
		const env = modalEnv();
		await seedTemplates(env, {});
		await open(env);
		expect(modal().textContent).toContain("All templates are up to date.");
		click(button("Close"));
		expect(document.querySelector(".modal-container")).toBeNull();
	});

	it("a failed action shows a notice and keeps the row", async () => {
		const env = modalEnv();
		await seedTemplates(env, { grammar: "modified" });
		await open(env);
		env.app.vault.failNext("create", new Error("disk full"));
		click(button("Save new default next to it"));
		await settle(20);
		expect(Notice._instances.map((n) => n.message).join(" ")).toContain("disk full");
		expect(rows().map(([name]) => name)).toEqual(["Grammar"]);
	});

	it("while an action runs, rows ignore clicks and Enter and the action runs once", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update", grammar: "modified" });
		const held = gate();
		let updates = 0;
		const templates = storeWith(env, {
			update: async (id) => {
				updates++;
				await held.wait;
				return env.store.update(id);
			},
		});
		new TemplateUpdateModal(env.app as never, { templates }).open();
		await settle(20);
		click(button("Update Kanji"));
		click(button("Update Kanji"));
		click(row("Grammar"));
		row("Grammar").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		await settle();
		expect(row("Kanji").getAttribute("aria-checked")).toBe("true");
		expect(diffText()).toContain("- old kanji");
		expect(updates).toBe(1);
		held.release();
		await settle(20);
		expect(rows().map(([name]) => name)).toEqual(["Grammar"]);
		expect(updates).toBe(1);
	});

	it("rows stay unselectable until the reload after an action has rendered the new rows", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update", grammar: "modified", collection: "modified" });
		const reload = gate();
		let checks = 0;
		const templates = storeWith(env, {
			status: async () => {
				if (++checks === 2) await reload.wait;
				return env.store.status();
			},
		});
		new TemplateUpdateModal(env.app as never, { templates }).open();
		await settle(20);
		click(button("Update Kanji"));
		await settle(20);
		expect(env.app.vault.contentOf(templatePath("kanji"))).toBe(env.store.bundledText("kanji"));
		click(row("Grammar"));
		expect(row("Kanji").getAttribute("aria-checked")).toBe("true");
		expect(button("Update Kanji").disabled).toBe(true);
		reload.release();
		await settle(20);
		expect(rows().map(([name]) => name)).toEqual(["Grammar", "Collection"]);
		click(row("Collection"));
		expect(row("Collection").getAttribute("aria-checked")).toBe("true");
	});

	it("a status that arrives after close renders nothing", async () => {
		const env = modalEnv();
		await seedTemplates(env, { kanji: "update" });
		const dialog = new TemplateUpdateModal(env.app as never, { templates: env.store });
		dialog.open();
		dialog.close();
		await settle(20);
		expect(dialog.contentEl.querySelector(".mnb-tpl-row")).toBeNull();
	});
});

describe("renderDiff", () => {
	it("renders unified lines as text nodes only", () => {
		const el = document.createElement("div");
		const lines: DiffLine[] = [
			{ op: "same", text: "---" },
			{ op: "del", text: "<img src=x onerror=alert(1)>" },
			{ op: "add", text: "<b>bold</b>" },
		];
		renderDiff(el, lines);
		const shown = Array.from(el.querySelectorAll(".mnb-diff-line"));
		expect(shown.map((l) => l.textContent)).toEqual(["  ---", "- <img src=x onerror=alert(1)>", "+ <b>bold</b>"]);
		expect(shown.map((l) => l.className)).toEqual(["mnb-diff-line", "mnb-diff-line mnb-diff-del", "mnb-diff-line mnb-diff-add"]);
		for (const line of shown) {
			expect(line.children).toHaveLength(0);
			expect(Array.from(line.childNodes).every((n) => n.nodeType === Node.TEXT_NODE)).toBe(true);
		}
		expect(el.querySelector("img, b")).toBeNull();
	});
});
