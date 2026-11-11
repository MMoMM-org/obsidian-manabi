/**
 * Text-backed Editor: positions, selection and range edits over a string
 * (research §6.1: getCursor, replaceRange, getSelection, somethingSelected),
 * plus Obsidian's CM6 state fields as real `StateField`s so a real
 * `EditorView` works in jsdom (set them with `.init(() => value)`).
 */

import { StateField } from "@codemirror/state";
import type { TFile } from "./files";

/** Whether Live Preview is active; Obsidian's default editor mode. */
export const editorLivePreviewField = StateField.define<boolean>({ create: () => true, update: (value) => value });

/** The editor's `MarkdownFileInfo` (a HoverParent with the file). */
export interface FakeMarkdownFileInfo {
	file: TFile | null;
	hoverPopover: unknown;
	app?: unknown;
}

export const editorInfoField = StateField.define<FakeMarkdownFileInfo>({
	create: () => ({ file: null, hoverPopover: null }),
	update: (value) => value,
});

export interface EditorPosition {
	line: number;
	ch: number;
}

export class Editor {
	private doc: string;
	private anchor: EditorPosition = { line: 0, ch: 0 };
	private head: EditorPosition = { line: 0, ch: 0 };

	constructor(doc = "") {
		this.doc = doc;
	}

	getValue(): string {
		return this.doc;
	}

	setValue(content: string): void {
		this.doc = content;
		this.setCursor({ line: 0, ch: 0 });
	}

	getLine(line: number): string {
		return this.doc.split("\n")[line] ?? "";
	}

	lineCount(): number {
		return this.doc.split("\n").length;
	}

	lastLine(): number {
		return this.lineCount() - 1;
	}

	getCursor(which: "from" | "to" | "head" | "anchor" = "head"): EditorPosition {
		const [from, to] = this.ordered();
		const pos = { from, to, head: this.head, anchor: this.anchor }[which];
		return { ...pos };
	}

	setCursor(pos: EditorPosition | number, ch?: number): void {
		const p = typeof pos === "number" ? { line: pos, ch: ch ?? 0 } : pos;
		this.anchor = { ...p };
		this.head = { ...p };
	}

	setSelection(anchor: EditorPosition, head?: EditorPosition): void {
		this.anchor = { ...anchor };
		this.head = { ...(head ?? anchor) };
	}

	somethingSelected(): boolean {
		return this.posToOffset(this.anchor) !== this.posToOffset(this.head);
	}

	getSelection(): string {
		const [from, to] = this.ordered();
		return this.getRange(from, to);
	}

	replaceSelection(replacement: string): void {
		const [from, to] = this.ordered();
		this.replaceRange(replacement, from, to);
		const end = this.offsetToPos(this.posToOffset(from) + replacement.length);
		this.setCursor(end);
	}

	getRange(from: EditorPosition, to: EditorPosition): string {
		return this.doc.slice(this.posToOffset(from), this.posToOffset(to));
	}

	replaceRange(replacement: string, from: EditorPosition, to?: EditorPosition): void {
		const start = this.posToOffset(from);
		const end = to ? this.posToOffset(to) : start;
		this.doc = this.doc.slice(0, start) + replacement + this.doc.slice(end);
	}

	posToOffset(pos: EditorPosition): number {
		const lines = this.doc.split("\n");
		let offset = 0;
		for (let i = 0; i < pos.line && i < lines.length; i++) offset += (lines[i]?.length ?? 0) + 1;
		return Math.min(offset + pos.ch, this.doc.length);
	}

	offsetToPos(offset: number): EditorPosition {
		const before = this.doc.slice(0, offset).split("\n");
		return { line: before.length - 1, ch: before.slice(-1)[0]?.length ?? 0 };
	}

	private ordered(): [EditorPosition, EditorPosition] {
		return this.posToOffset(this.anchor) <= this.posToOffset(this.head) ? [this.anchor, this.head] : [this.head, this.anchor];
	}
}
