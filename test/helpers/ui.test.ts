/**
 * Self-test of the mock's editor, commands, modals, menus, notices and the
 * Setting extras (research §6.1).
 */

import { describe, expect, it } from "vitest";
import {
	App,
	Editor,
	FuzzySuggestModal,
	MarkdownView,
	Menu,
	Modal,
	Notice,
	Plugin,
	Setting,
	SuggestModal,
	type TFile,
} from "../__mocks__/obsidian";

describe("Editor", () => {
	it("tracks cursor and selection and replaces ranges", () => {
		const editor = new Editor("line one\nline two");

		editor.setSelection({ line: 1, ch: 5 }, { line: 1, ch: 8 });
		expect(editor.somethingSelected()).toBe(true);
		expect(editor.getSelection()).toBe("two");
		editor.replaceSelection("2");

		expect(editor.getValue()).toBe("line one\nline 2");
		expect(editor.getCursor()).toEqual({ line: 1, ch: 6 });
		expect(editor.somethingSelected()).toBe(false);
		editor.replaceRange("first", { line: 0, ch: 5 }, { line: 0, ch: 8 });
		expect(editor.getLine(0)).toBe("line first");
		expect(editor.lineCount()).toBe(2);
		expect(editor.getRange({ line: 0, ch: 0 }, { line: 0, ch: 4 })).toBe("line");
	});

	it("inserts at a position when replaceRange has no end", () => {
		const editor = new Editor("ab");

		editor.replaceRange("X", { line: 0, ch: 1 });

		expect(editor.getValue()).toBe("aXb");
		expect(editor.offsetToPos(editor.posToOffset({ line: 0, ch: 2 }))).toEqual({ line: 0, ch: 2 });
	});
});

describe("commands", () => {
	it("addCommand registers a plugin-prefixed command that executeCommandById runs", () => {
		const app = new App();
		const plugin = new Plugin(app);
		let runs = 0;
		plugin.addCommand({ id: "create-vocab", name: "Create vocab", callback: () => runs++ });

		expect(app.commands.executeCommandById("test-plugin:create-vocab")).toBe(true);
		expect(runs).toBe(1);
		expect(app.commands.executeCommandById("test-plugin:missing")).toBe(false);
	});

	it("checkCallback runs only when the check passes", () => {
		const app = new App();
		const plugin = new Plugin(app);
		let available = false;
		const calls: boolean[] = [];
		plugin.addCommand({
			id: "c",
			name: "C",
			checkCallback: (checking: boolean) => {
				calls.push(checking);
				return available;
			},
		});

		expect(app.commands.executeCommandById("test-plugin:c")).toBe(false);
		available = true;
		expect(app.commands.executeCommandById("test-plugin:c")).toBe(true);
		expect(calls).toEqual([true, true, false]);
	});

	it("editor commands receive the active markdown editor, or are unavailable without one", async () => {
		const app = new App();
		const plugin = new Plugin(app);
		app.vault.seed({ "a.md": "text" });
		const received: string[] = [];
		plugin.addCommand({ id: "e", name: "E", editorCallback: (editor: Editor) => received.push(editor.getValue()) });

		expect(app.commands.executeCommandById("test-plugin:e")).toBe(false);
		await app.workspace.getLeaf(false).openFile(app.vault.getFileByPath("a.md") as TFile);
		expect(app.workspace.getActiveViewOfType(MarkdownView)).not.toBeNull();
		expect(app.commands.executeCommandById("test-plugin:e")).toBe(true);
		expect(received).toEqual(["text"]);
	});

	it("plugin unload removes its commands", () => {
		const app = new App();
		const plugin = new Plugin(app);
		plugin.addCommand({ id: "x", name: "X", callback: () => {} });

		plugin._runCleanup();

		expect(app.commands.commands["test-plugin:x"]).toBeUndefined();
	});
});

describe("Modal", () => {
	it("open mounts and calls onOpen, close unmounts and calls onClose once", () => {
		const log: string[] = [];
		class M extends Modal {
			onOpen(): void {
				log.push("open");
				this.setTitle("Title");
			}
			onClose(): void {
				log.push("close");
			}
		}
		const modal = new M(new App());

		modal.open();
		expect(document.body.contains(modal.containerEl)).toBe(true);
		expect(modal.titleEl.textContent).toBe("Title");
		modal.close();
		modal.close();

		expect(log).toEqual(["open", "close"]);
		expect(document.body.contains(modal.containerEl)).toBe(false);
	});
});

describe("SuggestModal", () => {
	class WordModal extends SuggestModal<string> {
		chosen: string[] = [];
		getSuggestions(query: string): string[] {
			return ["食べる", "飲む", "見る"].filter((w) => w.includes(query));
		}
		renderSuggestion(value: string, el: HTMLElement): void {
			el.setText(value);
		}
		onChooseSuggestion(item: string): void {
			this.chosen.push(item);
		}
	}

	it("renders suggestions for the typed query and chooses one", async () => {
		const modal = new WordModal(new App());
		modal.open();
		modal.inputEl.value = "る";
		modal.inputEl.dispatchEvent(new Event("input"));
		await modal._settled();

		const items = [...modal.resultContainerEl.querySelectorAll(".suggestion-item")].map((el) => el.textContent);
		expect(items).toEqual(["食べる", "見る"]);
		await modal._choose(1);
		expect(modal.chosen).toEqual(["見る"]);
		expect(modal.isOpen).toBe(false);
	});

	it("shows the empty state text when nothing matches", async () => {
		const modal = new WordModal(new App());
		modal.emptyStateText = "Nothing";
		modal.open();
		modal.inputEl.value = "zzz";
		modal.inputEl.dispatchEvent(new Event("input"));
		await modal._settled();

		expect(modal.resultContainerEl.textContent).toBe("Nothing");
	});
});

describe("FuzzySuggestModal", () => {
	it("filters items by their text and passes the item to onChooseItem", async () => {
		const chosen: string[] = [];
		class Fuzzy extends FuzzySuggestModal<{ id: string }> {
			getItems() {
				return [{ id: "taberu" }, { id: "nomu" }];
			}
			getItemText(item: { id: string }): string {
				return item.id;
			}
			onChooseItem(item: { id: string }): void {
				chosen.push(item.id);
			}
		}
		const modal = new Fuzzy(new App());
		modal.open();
		modal.inputEl.value = "tb";
		modal.inputEl.dispatchEvent(new Event("input"));
		await modal._settled();

		expect(modal.resultContainerEl.textContent).toBe("taberu");
		await modal._choose(0);
		expect(chosen).toEqual(["taberu"]);
	});
});

describe("Notice", () => {
	it("exposes noticeEl, setMessage and hide", () => {
		const notice = new Notice("Created", 3000);

		notice.setMessage("Updated");
		notice.hide();

		expect(notice.noticeEl.textContent).toBe("Updated");
		expect(notice.message).toBe("Updated");
		expect(notice.hidden).toBe(true);
		expect(Notice._instances).toContain(notice);
	});
});

describe("Menu", () => {
	it("collects items and clicks them by title", () => {
		const menu = new Menu();
		const clicked: string[] = [];
		menu.addItem((item) => item.setTitle("Create kanji note").setIcon("plus").onClick(() => clicked.push("kanji")));

		menu._click("Create kanji note");

		expect(menu.items.map((i) => i.title)).toEqual(["Create kanji note"]);
		expect(clicked).toEqual(["kanji"]);
	});
});

describe("Setting extras", () => {
	it("setDisabled disables its controls, addExtraButton and controlEl exist", () => {
		const container = document.createElement("div");
		let clicked = 0;
		const setting = new Setting(container)
			.addText(() => {})
			.addExtraButton((b) => b.setIcon("reset").onClick(() => clicked++));

		setting.setDisabled(true);
		setting.controlEl.querySelector<HTMLElement>(".extra-setting-button")?.click();

		expect(setting.settingEl.classList.contains("is-disabled")).toBe(true);
		expect(setting.controlEl.querySelector("input")?.disabled).toBe(true);
		expect(clicked).toBe(0);
	});
});
