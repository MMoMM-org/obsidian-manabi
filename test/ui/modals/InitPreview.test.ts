/**
 * Init preview step of the setup modal (mockups/index.html: Dialogs → Init
 * preview; PRD AC-1.4, AC-1.6): planInit rows grouped create / keep / conflict,
 * Back / Cancel / Create, nothing written before Create.
 */

import { afterEach, describe, expect, it } from "vitest";
import { Notice } from "../../__mocks__/obsidian";
import { SetupModal } from "../../../src/ui/modals/SetupModal";
import { FOLDERS, button, buttons, click, modal, modalEnv, settle, title, type ModalEnv } from "./harness";

afterEach(() => {
	document.body.empty();
});

/** Books exists as a folder; Pillars/Grammar is a file where a folder is needed. */
const MIXED = { "Materials/Books/Genki.md": "x", "Pillars/Grammar": "a file" };

function openPreview(env: ModalEnv): void {
	new SetupModal(env.app as never, { initializer: env.init, folders: () => env.data.settings.folders, openPath: () => undefined, createFirstVocab: () => undefined }, { start: "preview" }).open();
}

/** Opens the preview with `apply` replaced by a wrapper around the real one. */
function previewWith(env: ModalEnv, apply: ModalEnv["init"]["apply"]): void {
	const initializer = {
		plan: () => env.init.plan(),
		saveFolderNames: (names: Parameters<typeof env.init.saveFolderNames>[0]) => env.init.saveFolderNames(names),
		apply,
	};
	new SetupModal(env.app as never, { initializer, folders: () => env.data.settings.folders, openPath: () => undefined, createFirstVocab: () => undefined }, { start: "preview" }).open();
}

function rows(): Array<[string, string]> {
	return Array.from(modal().querySelectorAll(".mnb-init-row"), (el) => [el.querySelector(".mnb-init-chip")?.textContent ?? "", el.querySelector(".mnb-init-text")?.textContent ?? ""]);
}

describe("InitPreview", () => {
	it("AC-1.4 preview groups create / keep / conflict before any write", () => {
		const env = modalEnv(MIXED);
		const before = env.writes();
		openPreview(env);
		expect(title()).toBe("Initialize vault: preview");
		const actions = rows().map(([chip]) => chip);
		const firstKeep = actions.indexOf("keep");
		const firstConflict = actions.indexOf("conflict");
		expect(actions.lastIndexOf("create")).toBeLessThan(firstKeep);
		expect(actions.lastIndexOf("keep")).toBeLessThan(firstConflict);
		expect(rows()).toContainEqual(["create", "Personal/"]);
		expect(rows()).toContainEqual(["keep", "Pillars/ (exists)"]);
		expect(rows()).toContainEqual(["create", "Pillars/Vocab/"]);
		expect(rows()).toContainEqual(["create", "Manabi.md (home)"]);
		expect(rows()).toContainEqual(["keep", "Materials/Books/ (exists)"]);
		expect(rows()).toContainEqual(["conflict", "“Pillars/Grammar” is a file, a folder is needed."]);
		expect(env.writes()).toBe(before);
	});

	it("summarises the templates in one row", () => {
		openPreview(modalEnv());
		expect(rows().filter(([, text]) => text.startsWith(`${FOLDERS.templates}/`) && text.endsWith("templates"))).toEqual([["create", `${FOLDERS.templates}/vocab.md … 9 templates`]]);
	});

	it("explains that conflicts are skipped and counts the items to create", () => {
		const env = modalEnv(MIXED);
		openPreview(env);
		const plan = env.init.plan();
		if (!plan.ok) throw new Error("plan failed");
		expect(modal().querySelector(".mnb-init-help")?.textContent).toBe("The conflicting item is skipped. Go back to choose another folder name, or create the rest now and fix it later.");
		expect(buttons()).toEqual(["Back", "Cancel", `Create ${plan.plan.counts.create} items`]);
	});

	it("words the conflict help for several conflicts", () => {
		openPreview(modalEnv({ ...MIXED, Personal: "a file" }));
		expect(modal().querySelector(".mnb-init-help")?.textContent).toMatch(/^The conflicting items are skipped\./);
	});

	it("shows no conflict help without conflicts", () => {
		openPreview(modalEnv());
		expect(modal().querySelector(".mnb-init-help")).toBeNull();
	});

	it("Back goes to the folder names with the values kept", () => {
		const env = modalEnv();
		openPreview(env);
		click(button("Back"));
		expect(title()).toBe("Folder names");
		expect(modal().querySelector<HTMLInputElement>('input[data-role="vocab"]')?.value).toBe(FOLDERS.vocab);
	});

	it("Cancel closes and writes nothing", () => {
		const env = modalEnv();
		openPreview(env);
		click(button("Cancel"));
		expect(document.querySelector(".modal-container")).toBeNull();
		expect(env.writes()).toBe(0);
	});

	it("Create applies once even when clicked twice, buttons disabled while applying", async () => {
		const env = modalEnv();
		let applies = 0;
		previewWith(env, (plan) => {
			applies++;
			return env.init.apply(plan);
		});
		const create = buttons().at(-1) ?? "";
		const b = button(create);
		click(b);
		expect(b.disabled).toBe(true);
		expect(button("Back").disabled).toBe(true);
		click(b);
		await settle(20);
		expect(applies).toBe(1);
		expect(title()).toBe("Manabi is set up");
		expect(env.app.vault.writeLog.filter((w) => w.path === "Manabi.md")).toHaveLength(1);
		expect(env.data.initState).toBe("done");
	});

	it("a failed Create shows a notice and enables the buttons again for a retry", async () => {
		const env = modalEnv();
		let applies = 0;
		previewWith(env, async (plan) => {
			if (++applies === 1) throw new Error("vault is busy");
			return env.init.apply(plan);
		});
		const create = button(buttons().at(-1) ?? "");
		click(create);
		await settle(20);
		expect(Notice._instances.map((n) => n.message)).toContain("Initialization failed: vault is busy");
		expect(title()).toBe("Initialize vault: preview");
		expect(create.disabled).toBe(false);
		expect(button("Back").disabled).toBe(false);
		click(create);
		await settle(20);
		expect(applies).toBe(2);
		expect(title()).toBe("Manabi is set up");
	});

	it("closing while Create runs shows no report afterwards", async () => {
		const env = modalEnv();
		const setup = new SetupModal(env.app as never, { initializer: env.init, folders: () => env.data.settings.folders, openPath: () => undefined, createFirstVocab: () => undefined }, { start: "preview" });
		setup.open();
		click(button(buttons().at(-1) ?? ""));
		setup.close();
		await settle(20);
		expect(setup.contentEl.childElementCount).toBe(0);
		expect(env.data.initState).toBe("done");
	});

	it("AC-1.6 empty plan reports Nothing to do and writes nothing", async () => {
		const env = modalEnv();
		openPreview(env);
		click(button(buttons().at(-1) ?? ""));
		await settle(20);
		document.body.empty();
		env.data.initState = "dismissed";
		const before = env.writes();
		openPreview(env);
		expect(rows().every(([chip]) => chip === "keep")).toBe(true);
		expect(buttons()).toEqual(["Back", "Cancel", "Finish"]);
		click(button("Finish"));
		await settle(20);
		expect(title()).toBe("Nothing to do");
		expect(env.writes()).toBe(before);
		expect(env.data.initState).toBe("done");
	});
});
