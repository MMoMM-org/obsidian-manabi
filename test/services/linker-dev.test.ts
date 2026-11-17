/**
 * Dev-only syntax-node dump (T6.4, SDD ADR-4 trade-offs): the command that
 * lists the CM6 syntax-node names of the active editor so the linker's
 * exclusion list can be checked against a real Obsidian build.
 */

import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { MarkdownView, Plugin, App } from "../__mocks__/obsidian";
import { DUMP_SYNTAX_NODES_COMMAND_ID, collectSyntaxNodes, registerSyntaxNodeDump } from "../../src/services/linker-dev";
import { mountEditor, type Editor } from "./linker-cm6.harness";

const COMMAND = `manabi:${DUMP_SYNTAX_NODES_COMMAND_ID}`;
const DOC = "see `code` and [[Note]] or **bold** then `more`";

/** Puts the harness editor inside an active MarkdownView, as Obsidian does. */
function activate(editor: Editor): MarkdownView {
	const leaf = editor.app.workspace.getLeaf(false);
	const view = new MarkdownView(leaf);
	leaf.view = view;
	view.contentEl.appendChild(editor.view.dom);
	editor.app.workspace.setActiveLeaf(leaf);
	return view;
}

describe("registerSyntaxNodeDump", () => {
	it("dev: true registers the command with an editor callback and a sentence-case name", () => {
		const plugin = new Plugin(new App(), { id: "manabi", name: "Manabi" });
		registerSyntaxNodeDump(plugin as never, { dev: true });
		const command = plugin.app.commands.findCommand(COMMAND);
		expect(command?.editorCallback).toBeTypeOf("function");
		expect(command?.name).toBe("Dump syntax nodes of the active editor");
	});

	it("dev: false registers no command", () => {
		const plugin = new Plugin(new App(), { id: "manabi", name: "Manabi" });
		registerSyntaxNodeDump(plugin as never, { dev: false });
		expect(plugin.addCommand).not.toHaveBeenCalled();
		expect(plugin.app.commands.listCommands()).toEqual([]);
	});

	it("defaults to the build flag, which vitest defines as a dev build", () => {
		const plugin = new Plugin(new App(), { id: "manabi", name: "Manabi" });
		registerSyntaxNodeDump(plugin as never);
		expect(plugin.app.commands.findCommand(COMMAND)).toBeDefined();
	});
});

describe("syntax-node dump", () => {
	let editor: Editor;
	let debug: MockInstance<typeof console.debug>;
	let log: MockInstance<typeof console.log>;

	beforeEach(() => {
		debug = vi.spyOn(console, "debug").mockImplementation(() => undefined);
		log = vi.spyOn(console, "log").mockImplementation(() => undefined);
		editor = mountEditor({ doc: DOC, notes: {} });
	});

	afterEach(() => {
		editor.destroy();
		vi.restoreAllMocks();
	});

	it("AC-10.3 logs each node name once, sorted, with a sample range and whether EXCLUDED_NODE_PATTERNS excludes it", () => {
		registerSyntaxNodeDump(editor.plugin as never, { dev: true });
		activate(editor);

		expect(editor.app.commands.executeCommandById(COMMAND)).toBe(true);

		expect(debug).toHaveBeenCalledTimes(1);
		const [label, nodes] = debug.mock.calls[0] as [string, unknown];
		expect(label).toContain("syntax nodes");
		const names = (nodes as Array<{ name: string }>).map((n) => n.name);
		expect(names).toEqual([...names].sort());
		expect(new Set(names).size).toBe(names.length);
		expect(nodes).toEqual(
			expect.arrayContaining([
				{ name: "inline-code", count: 2, from: 4, to: 10, text: "`code`", excluded: true },
				{ name: "hmd-internal-link", count: 1, from: 15, to: 23, text: "[[Note]]", excluded: true },
				{ name: "strong", count: 1, from: 27, to: 35, text: "**bold**", excluded: false },
			]),
		);
		expect(log).not.toHaveBeenCalled();
		expect(editor.app.vault.writeLog).toEqual([]);
		expect(editor.view.state.doc.toString()).toBe(DOC);
	});

	it("logs a notice line and no nodes when the active view holds no CM6 editor", () => {
		registerSyntaxNodeDump(editor.plugin as never, { dev: true });
		const view = activate(editor);
		view.contentEl.empty();

		editor.app.commands.executeCommandById(COMMAND);

		expect(debug).toHaveBeenCalledTimes(1);
		expect(debug.mock.calls[0]).toEqual([expect.stringContaining("no editor view")]);
		expect(log).not.toHaveBeenCalled();
	});
});

describe("collectSyntaxNodes", () => {
	it("truncates long sample text", () => {
		const long = `\`${"x".repeat(100)}\``;
		const editor = mountEditor({ doc: long, notes: {} });
		try {
			const code = collectSyntaxNodes(editor.view.state).find((n) => n.name === "inline-code");
			expect(code?.text.length).toBeLessThanOrEqual(41);
			expect(code?.text.endsWith("…")).toBe(true);
			expect(code).toMatchObject({ from: 0, to: long.length });
		} finally {
			editor.destroy();
		}
	});
});
