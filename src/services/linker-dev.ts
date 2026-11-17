/**
 * Dev-only syntax-node dump (SDD ADR-4 trade-offs, PRD AC-10.3): a command
 * that logs the CM6 syntax-node names of the active editor via
 * `console.debug`, so `EXCLUDED_NODE_PATTERNS` can be checked against a real
 * Obsidian build. Wire it behind the build flag so production drops it:
 * `if (__MANABI_DEV__) registerSyntaxNodeDump(this);`
 */

import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { MarkdownView, type MarkdownFileInfo, type Plugin } from "obsidian";
import { isExcludedNode } from "../core/linker/exclude";

export const DUMP_SYNTAX_NODES_COMMAND_ID = "dump-syntax-nodes";

const SAMPLE_LENGTH = 40;
const LOG_PREFIX = "[manabi]";

/** One distinct node name with its first occurrence as the sample. */
export interface SyntaxNodeSample {
	name: string;
	count: number;
	from: number;
	to: number;
	text: string;
	/** Whether `EXCLUDED_NODE_PATTERNS` already excludes this name. */
	excluded: boolean;
}

/** Every syntax-node name in the parsed document, once each, sorted by name. */
export function collectSyntaxNodes(state: EditorState): SyntaxNodeSample[] {
	const byName = new Map<string, SyntaxNodeSample>();
	syntaxTree(state).iterate({
		enter: (node) => {
			const seen = byName.get(node.name);
			if (seen) {
				seen.count++;
				return;
			}
			const raw = state.sliceDoc(node.from, node.to);
			const text = raw.length > SAMPLE_LENGTH ? `${raw.slice(0, SAMPLE_LENGTH)}…` : raw;
			byName.set(node.name, { name: node.name, count: 1, from: node.from, to: node.to, text, excluded: isExcludedNode(node.name) });
		},
	});
	return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The CM6 view of a Markdown editor: Obsidian mounts it inside the view's content element. */
function editorViewOf(ctx: MarkdownView | MarkdownFileInfo): EditorView | null {
	return ctx instanceof MarkdownView ? EditorView.findFromDOM(ctx.contentEl) : null;
}

export interface SyntaxNodeDumpOptions {
	/** Register the command; defaults to the `__MANABI_DEV__` build flag. */
	dev?: boolean;
}

/** Registers the dump command in dev builds; does nothing otherwise. */
export function registerSyntaxNodeDump(plugin: Plugin, options: SyntaxNodeDumpOptions = {}): void {
	if (!(options.dev ?? __MANABI_DEV__)) return;
	plugin.addCommand({
		id: DUMP_SYNTAX_NODES_COMMAND_ID,
		name: "Dump syntax nodes of the active editor",
		editorCallback: (_editor, ctx) => {
			const view = editorViewOf(ctx);
			if (!view) {
				console.debug(`${LOG_PREFIX} syntax nodes: no editor view in the active view`);
				return;
			}
			console.debug(`${LOG_PREFIX} syntax nodes`, collectSyntaxNodes(view.state));
		},
	});
}
