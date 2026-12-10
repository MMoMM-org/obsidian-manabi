/**
 * Plugin wiring (T7.1): what `onload` registers and how the service graph is
 * connected — views, code blocks, commands, menus, ribbon, the linker's
 * editor extension, post-processor and hover source, the settings tab, the
 * index with the kinds' property whitelist.
 */

import { describe, expect, it, vi } from "vitest";
import { MarkdownView, renderCodeBlock } from "./__mocks__/obsidian";
import { loadPlugin, settle } from "./helpers/pluginEnv";
import { propWhitelist } from "../src/composition";
import { defaultData } from "../src/core/settings";
import { registry } from "../src/kinds/registry";
import { TargetController } from "../src/services/linker-targets";
import { VaultIndexService } from "../src/services/VaultIndexService";
import { FORM_VIEW_TYPE, FormView } from "../src/ui/forms/FormView";
import { SIDE_PANEL_VIEW_TYPE, SidePanelView } from "../src/ui/SidePanelView";
import { CODE_BLOCKS } from "../src/ui/views/registry";

const VOCAB = "Vocab/食べる.md";
const vocabNote = (reading: string) => `---\ntags: [manabi/vocab/verb]\nreading: ${reading}\n---\nBody\n`;

describe("ManabiPlugin onload registrations", () => {
	it("registers the form view and the side panel view", async () => {
		const { app } = await loadPlugin();
		const form = app.workspace.getLeaf("tab");
		await form.setViewState({ type: FORM_VIEW_TYPE, state: {} });
		expect(form.view).toBeInstanceOf(FormView);
		const side = app.workspace.getLeaf("tab");
		await side.setViewState({ type: SIDE_PANEL_VIEW_TYPE });
		expect(side.view).toBeInstanceOf(SidePanelView);
	});

	it("registers every manabi-* code block", async () => {
		const { app } = await loadPlugin();
		expect([...app.codeBlockProcessors.keys()].sort()).toEqual(CODE_BLOCKS.map((b) => b.language).sort());
	});

	it("registers the commands; the dev build adds the syntax-node dump", async () => {
		const { app } = await loadPlugin();
		const ids = Object.keys(app.commands.commands);
		for (const id of ["new-vocab", "new-any", "initialize-vault", "check-template-updates", "open-side-panel", "open-home", "add-example-sentence"]) {
			expect(ids).toContain(`manabi:${id}`);
		}
		expect(ids).toContain("manabi:dump-syntax-nodes");
	});

	it("registers the folder and editor menus", async () => {
		const { app } = await loadPlugin();
		const ws = app.workspace as unknown as { _listenerCount(name: string): number };
		expect(ws._listenerCount("file-menu")).toBe(1);
		expect(ws._listenerCount("editor-menu")).toBe(1);
	});

	it("AC-22.1 adds the ribbon icon while the setting is on", async () => {
		const on = await loadPlugin();
		expect(on.plugin.addRibbonIcon).toHaveBeenCalledTimes(1);
		const off = await loadPlugin({ stored: { schemaVersion: 1, initState: "done", settings: { ribbon: false } } });
		expect(off.plugin.addRibbonIcon).not.toHaveBeenCalled();
	});

	it("registers the linker's editor extension, Reading-view post-processor and hover source", async () => {
		const { app } = await loadPlugin();
		expect(app.editorExtensions).toHaveLength(1);
		expect(app.postProcessors.size).toBe(1);
		expect([...app.hoverLinkSources.keys()].sort()).toEqual(["manabi", "manabi-targets"]);
	});

	// Spec 005 T3.2: strip entries preview without the modifier key.
	it("registers the link-target hover source without the modifier key", async () => {
		const { app } = await loadPlugin();
		expect(app.hoverLinkSources.get("manabi-targets")).toEqual({ display: "Manabi link targets", defaultMod: false });
	});

	it("adds the target controller as a child that hides its strip on every linker change and on unload", async () => {
		const env = await loadPlugin();
		const controller = env.plugin.targets;
		expect(controller).toBeInstanceOf(TargetController);
		const hide = vi.spyOn(controller!, "hideStrip");
		env.plugin.settings.linker.numberedTargets = !env.plugin.settings.linker.numberedTargets;
		env.services().linker.refreshDisplay();
		expect(hide).toHaveBeenCalledTimes(1);
		env.host._runCleanup();
		expect(hide).toHaveBeenCalledTimes(2);
		expect(env.plugin.targets).toBeNull();
	});

	it("registers one settings tab", async () => {
		const { app } = await loadPlugin();
		expect(app.setting.pluginTabs).toHaveLength(1);
	});
});

describe("ManabiPlugin service graph", () => {
	it("whitelists the union of the kinds' out.property names", () => {
		const settings = defaultData().settings;
		const expected = new Set(registry.all(settings).flatMap((k) => k.fields.flatMap((f) => (f.out?.property === undefined ? [] : [f.out.property]))));
		const list = propWhitelist(registry, settings);
		expect(new Set(list)).toEqual(expected);
		expect(list).toHaveLength(expected.size);
		expect(list).toContain("reading");
	});

	it("builds the index after layout-ready with the property whitelist and the kinds' classification", async () => {
		const env = await loadPlugin({ files: { [VOCAB]: vocabNote("たべる") } });
		const { index } = env.services();
		expect(index).toBeInstanceOf(VaultIndexService);
		await index.whenReady();
		const summary = index.get(VOCAB);
		expect(summary?.kind).toBe("vocab");
		expect(summary?.props["reading"]).toBe("たべる");
	});

	it("does not start the index before layout-ready", async () => {
		const env = await loadPlugin({ files: { [VOCAB]: vocabNote("たべる") }, layoutReady: false });
		await settle();
		expect(env.services().index.state).toBe("building");
		env.app._simulateStartup();
		await env.services().index.whenReady();
		expect(env.services().index.get(VOCAB)?.kind).toBe("vocab");
	});

	it("shares one FormServices between the form view, the commands and the views", async () => {
		const env = await loadPlugin();
		const s = env.services();
		expect(s.commands.forms).toBe(s.forms);
		expect(s.forms.index).toBe(s.index);
		expect(s.forms.creator).toBe(s.creator);
		expect(s.forms.editor).toBe(s.editor);
		expect(s.forms.kinds).toBe(registry);
		expect(s.views.index).toBe(s.index);
		expect(s.sidePanel.actions).toBe(s.views.actions);
	});

	it("reuses the settings tab's services (one TemplateStore, one FolderRoles, one shim)", async () => {
		const env = await loadPlugin();
		const s = env.services();
		expect(s.commands.templates).toBe(s.templates);
		expect(s.commands.folders).toBe(s.folders);
		expect(s.templates.onCheckUpdates).toBe(s.commands.checkTemplateUpdates);
	});

	it("gives NoteCreator and NoteEditor the registry and the plugin shim", async () => {
		const env = await loadPlugin({ files: { [VOCAB]: vocabNote("たべる") } });
		const s = env.services();
		await s.index.whenReady();
		const file = env.app.vault.getFileByPath(VOCAB);
		if (file === null) throw new Error("no vocab note");
		const opened = await s.editor.open(file as never);
		expect("readOnly" in opened).toBe(false);
		const created = await s.creator.create(
			{ kind: "kanji", values: { title: "食", meaning: "eat" }, context: null, companions: [] },
			{ allowDuplicate: false, useDefaultTemplateOnce: false },
		);
		expect(created.ok).toBe(true);
	});

	it("opens the type picker from the side panel's New Manabi note", async () => {
		const env = await loadPlugin();
		env.services().sidePanel.newNote();
		expect(document.querySelector(".modal-container")).not.toBeNull();
	});

	it("renders a code block with the plugin's index", async () => {
		const env = await loadPlugin({ files: { "Manabi.md": "---\ncssclasses: [manabi-home]\n---\n", [VOCAB]: vocabNote("たべる") } });
		await env.services().index.whenReady();
		const block = await renderCodeBlock(env.app, "manabi-home", "", { sourcePath: "Manabi.md" });
		await settle();
		expect(block.el.querySelector(".mnb-home-counts")).not.toBeNull();
	});

	it("routes Initialize vault (command) to the set-up dialog at the preview", async () => {
		const env = await loadPlugin();
		expect(env.app.commands.executeCommandById("manabi:initialize-vault")).toBe(true);
		expect(document.querySelector(".modal-container .modal-title")?.textContent).toBe("Initialize vault: preview");
	});

	it("routes Check for template updates (command) to the template updates dialog", async () => {
		const env = await loadPlugin();
		env.app.commands.executeCommandById("manabi:check-template-updates");
		expect(document.querySelector(".modal-container .modal-title")?.textContent).toBe("Template updates");
		await settle();
	});

	it("adds an example sentence through the view actions with the plugin's forms", async () => {
		const env = await loadPlugin({ files: { [VOCAB]: vocabNote("たべる") } });
		await env.services().index.whenReady();
		env.services().views.actions.addExampleSentence(VOCAB);
		await settle(6);
		const leaves = env.app.workspace.getLeavesOfType(FORM_VIEW_TYPE);
		expect(leaves.map((l) => (l.view as unknown as FormView).target()?.mode)).toEqual(["sentence"]);
		expect(env.app.workspace.getLeavesOfType("markdown").some((l) => l.view instanceof MarkdownView)).toBe(true);
	});
});
