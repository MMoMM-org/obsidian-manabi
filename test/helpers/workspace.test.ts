/**
 * Self-test of the mock Workspace (research §6.1). Encodes the SDD gotcha that
 * `getLeaf(false)` reuses the active tab unless its view sets
 * `navigation = false`.
 */

import { describe, expect, it } from "vitest";
import { App, ItemView, Plugin, type TFile, type WorkspaceLeaf } from "../__mocks__/obsidian";

class FormLikeView extends ItemView {
	navigation = false;
	getViewType(): string {
		return "form-like";
	}
}

class PanelView extends ItemView {
	getViewType(): string {
		return "panel";
	}
}

function appWithViews(): App {
	const app = new App();
	const plugin = new Plugin(app);
	plugin.registerView("form-like", (leaf: WorkspaceLeaf) => new FormLikeView(leaf));
	plugin.registerView("panel", (leaf: WorkspaceLeaf) => new PanelView(leaf));
	return app;
}

describe("Workspace.onLayoutReady", () => {
	it("queues callbacks until the layout is ready, then runs them in order", () => {
		const app = new App();
		const calls: string[] = [];
		app.workspace.onLayoutReady(() => calls.push("a"));
		app.workspace.onLayoutReady(() => calls.push("b"));

		expect(app.workspace.layoutReady).toBe(false);
		expect(calls).toEqual([]);
		app.workspace._setLayoutReady();

		expect(app.workspace.layoutReady).toBe(true);
		expect(calls).toEqual(["a", "b"]);
	});

	it("runs the callback immediately once the layout is ready", () => {
		const app = new App();
		app.workspace._setLayoutReady();
		let ran = false;

		app.workspace.onLayoutReady(() => {
			ran = true;
		});

		expect(ran).toBe(true);
	});
});

describe("Workspace.getLeaf", () => {
	it("getLeaf(false) reuses the active navigable leaf", async () => {
		const app = appWithViews();
		const leaf = app.workspace.getLeaf(false);
		app.workspace.setActiveLeaf(leaf);

		expect(app.workspace.getLeaf(false)).toBe(leaf);
	});

	it("getLeaf(false) opens a new leaf when the active view has navigation = false", async () => {
		const app = appWithViews();
		const formLeaf = app.workspace.getLeaf(true);
		await formLeaf.setViewState({ type: "form-like", active: true });

		expect(app.workspace.getLeaf(false)).not.toBe(formLeaf);
	});

	it("getLeaf(true) and getLeaf('tab') always create a new leaf", () => {
		const app = new App();
		const first = app.workspace.getLeaf(true);

		expect(app.workspace.getLeaf("tab")).not.toBe(first);
		expect(app.workspace.getLeaf(true).getRoot()).toBe(app.workspace.rootSplit);
	});

	it("records the pane type a new leaf was created as; a reused leaf has none", () => {
		const app = new App();
		expect(app.workspace.getLeaf(true)._paneType).toBe("tab");
		expect(app.workspace.getLeaf("tab")._paneType).toBe("tab");
		expect(app.workspace.getLeaf("split")._paneType).toBe("split");
		expect(app.workspace.getLeaf("window")._paneType).toBe("window");
		expect(new App().workspace.getLeaf(false)._paneType).toBeNull();
	});
});

describe("Workspace.ensureSideLeaf", () => {
	it("creates the side leaf once with the view state, then reuses it", async () => {
		const app = appWithViews();

		const leaf = await app.workspace.ensureSideLeaf("panel", "right", { state: { tab: "kanji" } });
		const again = await app.workspace.ensureSideLeaf("panel", "right");

		expect(again).toBe(leaf);
		expect(leaf.getRoot()).toBe(app.workspace.rightSplit);
		expect(leaf.view).toBeInstanceOf(PanelView);
		expect(leaf.getViewState()).toMatchObject({ type: "panel", state: { tab: "kanji" } });
		expect(app.workspace.getLeavesOfType("panel")).toEqual([leaf]);
		expect(app.workspace.revealed).toContain(leaf);
	});

	it("honours reveal: false", async () => {
		const app = appWithViews();

		const leaf = await app.workspace.ensureSideLeaf("panel", "left", { reveal: false });

		expect(leaf.getRoot()).toBe(app.workspace.leftSplit);
		expect(app.workspace.revealed).not.toContain(leaf);
	});
});

describe("Workspace active file", () => {
	it("getActiveFile is null until a file is opened, then tracks the active file", async () => {
		const app = new App();
		app.vault.seed({ "a.md": "A" });
		const file = app.vault.getFileByPath("a.md") as TFile;

		expect(app.workspace.getActiveFile()).toBeNull();
		await app.workspace.getLeaf(false).openFile(file);

		expect(app.workspace.getActiveFile()).toBe(file);
	});

	it("getActiveFile returns the most recently active file while a view without a file (sidebar panel) is active", async () => {
		const app = appWithViews();
		app.vault.seed({ "a.md": "A" });
		const file = app.vault.getFileByPath("a.md") as TFile;
		await app.workspace.getLeaf(false).openFile(file);

		const panel = await app.workspace.ensureSideLeaf("panel", "right", { active: true });

		expect(app.workspace.activeLeaf).toBe(panel);
		expect(app.workspace.getActiveFile()).toBe(file);
	});

	it("getActiveFile is null once the most recently active file is deleted", async () => {
		const app = appWithViews();
		app.vault.seed({ "a.md": "A" });
		const file = app.vault.getFileByPath("a.md") as TFile;
		await app.workspace.getLeaf(false).openFile(file);
		await app.workspace.ensureSideLeaf("panel", "right", { active: true });

		await app.vault.delete(file);

		expect(app.workspace.getActiveFile()).toBeNull();
	});

	it("getActiveFile prefers the active file view's own file over the most recently active one", async () => {
		const app = new App();
		app.vault.seed({ "a.md": "A", "b.md": "B" });
		const b = app.vault.getFileByPath("b.md") as TFile;
		const leaf = app.workspace.getLeaf(false);
		await leaf.openFile(app.vault.getFileByPath("a.md") as TFile);

		await leaf.openFile(b, { active: false });

		expect(app.workspace.activeLeaf).toBe(leaf);
		expect(app.workspace.getActiveFile()).toBe(b);
	});

	it("setActiveLeaf fires active-leaf-change and file-open", async () => {
		const app = new App();
		app.vault.seed({ "a.md": "A" });
		const file = app.vault.getFileByPath("a.md") as TFile;
		const leaf = app.workspace.getLeaf(true);
		await leaf.openFile(file, { active: false });
		const log: string[] = [];
		app.workspace.on("active-leaf-change", (l: unknown) => log.push(l === leaf ? "leaf" : "other"));
		app.workspace.on("file-open", (f: unknown) => log.push(`open ${(f as TFile | null)?.path}`));

		app.workspace.setActiveLeaf(leaf);

		expect(log).toEqual(["leaf", "open a.md"]);
	});

	it("openLinkText resolves through the metadata cache and opens the file", async () => {
		const app = new App();
		app.vault.seed({ "V/食べる.md": "x" });
		const opened: string[] = [];
		app.workspace.on("file-open", (f: unknown) => opened.push((f as TFile).path));

		await app.workspace.openLinkText("食べる", "", false);

		expect(opened).toEqual(["V/食べる.md"]);
		expect(app.workspace.getActiveFile()?.path).toBe("V/食べる.md");
	});

	it("getActiveViewOfType returns the active view only when it matches", async () => {
		const app = appWithViews();
		const leaf = app.workspace.getLeaf(true);
		await leaf.setViewState({ type: "panel", active: true });

		expect(app.workspace.getActiveViewOfType(PanelView)).toBe(leaf.view);
		expect(app.workspace.getActiveViewOfType(FormLikeView)).toBeNull();
	});
});

describe("Workspace recording and teardown", () => {
	it("records requestSaveLayout and updateOptions calls", () => {
		const app = new App();

		app.workspace.requestSaveLayout();
		app.workspace.updateOptions();

		expect(app.workspace.requestSaveLayout).toHaveBeenCalledTimes(1);
		expect(app.workspace.updateOptions).toHaveBeenCalledTimes(1);
	});

	it("detachLeavesOfType closes and removes those leaves", async () => {
		const app = appWithViews();
		const leaf = app.workspace.getLeaf(true);
		await leaf.setViewState({ type: "panel" });
		const view = leaf.view as PanelView;
		let closed = false;
		view.register(() => {
			closed = true;
		});

		app.workspace.detachLeavesOfType("panel");

		expect(closed).toBe(true);
		expect(app.workspace.getLeavesOfType("panel")).toEqual([]);
	});
});
