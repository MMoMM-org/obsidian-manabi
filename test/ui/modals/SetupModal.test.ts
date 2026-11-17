/**
 * "Set up Manabi" modal, intro and folder-names steps (mockups/index.html:
 * Dialogs → Set up, Folder names; SDD User Interface & UX "First run").
 */

import { afterEach, describe, expect, it } from "vitest";
import { Notice } from "../../__mocks__/obsidian";
import type { FolderRole } from "../../../src/core/settings";
import { SetupModal } from "../../../src/ui/modals/SetupModal";
import { FOLDERS, button, buttons, click, gate, modal, modalEnv, settle, texts, title, typeInto, type ModalEnv } from "./harness";

afterEach(() => {
	document.body.empty();
});

function open(env: ModalEnv, start: "intro" | "preview" = "intro") {
	const opened: string[] = [];
	const setup = new SetupModal(env.app as never, {
		initializer: env.init,
		folders: () => env.data.settings.folders,
		openPath: (p) => opened.push(p),
		createFirstVocab: () => opened.push("first vocab"),
	}, { start });
	setup.open();
	return { setup, opened };
}

function field(role: FolderRole): HTMLInputElement {
	const input = modal().querySelector<HTMLInputElement>(`input[data-role="${role}"]`);
	if (input === null) throw new Error(`no field ${role}`);
	return input;
}

function errorOf(role: FolderRole): string {
	const id = field(role).getAttribute("aria-describedby") ?? "";
	return modal().querySelector(`[id="${id}"]`)?.textContent ?? "";
}

describe("SetupModal intro", () => {
	it("AC-1.1 set up dialog offers Initialize / Choose folder names first / Not now", () => {
		open(modalEnv());
		expect(title()).toBe("Set up Manabi");
		expect(buttons()).toEqual(["Not now", "Choose folder names first", "Initialize"]);
		expect(button("Initialize").classList.contains("mod-cta")).toBe(true);
		expect(modal().textContent).toContain("nothing is written before you confirm");
	});

	it("Not now closes and writes nothing", () => {
		const env = modalEnv();
		open(env);
		click(button("Not now"));
		expect(document.querySelector(".modal-container")).toBeNull();
		expect(env.writes()).toBe(0);
	});

	it("Initialize goes straight to the preview", () => {
		open(modalEnv());
		click(button("Initialize"));
		expect(title()).toBe("Initialize vault: preview");
	});
});

describe("SetupModal folder names", () => {
	it("shows one field per role except the home note, pre-filled from the current settings", () => {
		const env = modalEnv();
		env.data.settings.folders.kanji = "Mine/Kanji";
		open(env);
		click(button("Choose folder names first"));
		expect(title()).toBe("Folder names");
		const inputs = Array.from(modal().querySelectorAll<HTMLInputElement>("input[data-role]"));
		expect(inputs.map((i) => i.dataset.role)).toEqual(["vocab", "kanji", "grammar", "collections", "notes", "books", "exercises", "templates"]);
		expect(inputs.map((i) => i.value)).toEqual([FOLDERS.vocab, "Mine/Kanji", FOLDERS.grammar, FOLDERS.collections, FOLDERS.notes, FOLDERS.books, FOLDERS.exercises, FOLDERS.templates]);
		expect(texts(".mnb-setup-field label").at(-1)).toBe("Template folder");
		expect(buttons()).toEqual(["Back", "Continue to preview"]);
	});

	it("AC-1.4 folder fields suggest existing folders and accept a new path", async () => {
		const env = modalEnv({ "Japanese/Words/a.md": "x" });
		open(env);
		click(button("Choose folder names first"));
		typeInto(field("vocab"), "Words");
		await settle();
		const rows = Array.from(document.querySelectorAll(".suggestion-container .suggestion-item"), (el) => el.textContent);
		expect(rows).toEqual(["Japanese/Wordsexisting folder", "＋ New folder “Words”"]);
		typeInto(field("vocab"), "Brand new/Vocab");
		click(button("Continue to preview"));
		await settle();
		expect(env.data.settings.folders.vocab).toBe("Brand new/Vocab");
		expect(title()).toBe("Initialize vault: preview");
	});

	it("validates each segment live and again on Continue; nothing is saved", async () => {
		const env = modalEnv();
		open(env);
		click(button("Choose folder names first"));
		typeInto(field("grammar"), "a/../b");
		expect(errorOf("grammar")).not.toBe("");
		expect(field("grammar").getAttribute("aria-invalid")).toBe("true");
		expect(modal().querySelector(`[id="${field("grammar").getAttribute("aria-describedby") ?? ""}"]`)?.getAttribute("role")).toBe("alert");
		typeInto(field("grammar"), FOLDERS.grammar);
		expect(errorOf("grammar")).toBe("");
		field("books").value = "a:b";
		click(button("Continue to preview"));
		await settle();
		expect(title()).toBe("Folder names");
		expect(errorOf("books")).not.toBe("");
		expect(env.data.settings.folders.books).toBe(FOLDERS.books);
	});

	it("keeps the home note folder unchanged", async () => {
		const env = modalEnv();
		env.data.settings.folders.home = "Start";
		open(env);
		click(button("Choose folder names first"));
		click(button("Continue to preview"));
		await settle();
		expect(env.data.settings.folders.home).toBe("Start");
	});

	/** Opens the folder names step with `saveFolderNames` replaced by a wrapper around the real one. */
	function foldersWith(env: ModalEnv, saveFolderNames: ModalEnv["init"]["saveFolderNames"]): SetupModal {
		const initializer = {
			plan: () => env.init.plan(),
			apply: (plan: Parameters<typeof env.init.apply>[0]) => env.init.apply(plan),
			saveFolderNames,
		};
		const setup = new SetupModal(env.app as never, { initializer, folders: () => env.data.settings.folders, openPath: () => undefined, createFirstVocab: () => undefined }, { start: "intro" });
		setup.open();
		click(button("Choose folder names first"));
		return setup;
	}

	function heldSave(env: ModalEnv) {
		const held = gate();
		let saves = 0;
		const setup = foldersWith(env, async (names) => {
			saves++;
			await held.wait;
			return env.init.saveFolderNames(names);
		});
		return { setup, held, saves: () => saves };
	}

	it("ignores a second Continue while saving and shows one preview", async () => {
		const env = modalEnv();
		const { held, saves } = heldSave(env);
		click(button("Continue to preview"));
		click(button("Continue to preview"));
		expect(button("Continue to preview").disabled).toBe(true);
		held.release();
		await settle(20);
		expect(saves()).toBe(1);
		expect(title()).toBe("Initialize vault: preview");
		expect(modal().querySelectorAll(".mnb-init-list")).toHaveLength(1);
	});

	it("closing while Continue saves leaves no content", async () => {
		const env = modalEnv();
		const { setup, held } = heldSave(env);
		click(button("Continue to preview"));
		setup.close();
		held.release();
		await settle(20);
		expect(setup.contentEl.childElementCount).toBe(0);
		expect(document.querySelector(".suggestion-container")).toBeNull();
	});

	it("a failed save shows a notice and enables the buttons again, so Continue can retry", async () => {
		const env = modalEnv();
		let saves = 0;
		foldersWith(env, async (names) => {
			if (++saves === 1) throw new Error("data.json is read-only");
			return env.init.saveFolderNames(names);
		});
		typeInto(field("vocab"), "Mine/Vocab");
		click(button("Continue to preview"));
		await settle();
		expect(Notice._instances.map((n) => n.message)).toContain("Saving the folder names failed: data.json is read-only");
		expect(title()).toBe("Folder names");
		expect(button("Back").disabled).toBe(false);
		expect(button("Continue to preview").disabled).toBe(false);
		expect(field("vocab").value).toBe("Mine/Vocab");
		click(button("Continue to preview"));
		await settle();
		expect(saves).toBe(2);
		expect(env.data.settings.folders.vocab).toBe("Mine/Vocab");
		expect(title()).toBe("Initialize vault: preview");
	});

	it("Back returns to the intro", () => {
		open(modalEnv());
		click(button("Choose folder names first"));
		click(button("Back"));
		expect(title()).toBe("Set up Manabi");
	});

	it("shows an invalid home note folder, which has no field, above the fields", async () => {
		const env = modalEnv();
		env.data.settings.folders.home = "../x";
		open(env);
		click(button("Choose folder names first"));
		click(button("Continue to preview"));
		await settle();
		expect(title()).toBe("Folder names");
		expect(modal().querySelector(".mnb-setup-general-error")?.textContent).toContain("Home note");
	});

	it("an invalid stored folder opens the folder names with the error at its field", () => {
		const env = modalEnv();
		env.data.settings.folders.kanji = "../x";
		open(env, "preview");
		expect(title()).toBe("Folder names");
		expect(errorOf("kanji")).not.toBe("");
		expect(field("kanji").value).toBe("../x");
	});
});
