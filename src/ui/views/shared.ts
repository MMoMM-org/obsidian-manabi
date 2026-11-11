/**
 * Building blocks of the in-note views (PRD Feature 13; SDD System-Wide
 * Patterns): internal links built with `createEl` (text only, never parsed
 * markup), empty / missing / error / loading states, lists capped at
 * LIST_CAP rows with "Show more", and property readers that turn invalid
 * values into a `ViewDataError` shown inside the block (AC-13.4).
 */

import { MarkdownRenderer, type App, type Component } from "obsidian";
import { KIND_IDS, PROP, VOCAB_TYPES, vocabTag } from "../../core/schema";
import { errorText, nk, tagKey } from "../../core/text";
import type { IndexReader, NoteSummary, VocabType } from "../../core/types";

export const LIST_CAP = 100;
export const LOADING_TEXT = "Loading index…";

/** Invalid note data; the message is the reason shown in the block. */
export class ViewDataError extends Error {
	constructor(reason: string) {
		super(reason);
		this.name = "ViewDataError";
	}
}

/** Link text Obsidian resolves: the vault path without `.md`. */
function linkText(path: string): string {
	return path.replace(/\.md$/i, "");
}

/** `a.internal-link[data-href]`; Obsidian handles click and hover preview. */
export function noteLink(parent: HTMLElement, note: Pick<NoteSummary, "path" | "title">): HTMLAnchorElement {
	const target = linkText(note.path);
	return parent.createEl("a", {
		cls: "internal-link",
		text: note.title,
		href: target,
		attr: { "data-href": target, target: "_blank", rel: "noopener" },
	});
}

export interface ViewButton {
	label: string;
	onClick: () => void;
	cta?: boolean;
}

export function actionButton(scope: Component, parent: HTMLElement, button: ViewButton): HTMLButtonElement {
	const el = parent.createEl("button", { text: button.label, cls: button.cta === true ? "mod-cta" : "" });
	scope.registerDomEvent(el, "click", () => button.onClick());
	return el;
}

/** "No … yet." with its action buttons and an optional help line. */
export function renderEmpty(scope: Component, el: HTMLElement, message: string, buttons: readonly ViewButton[], help?: string): void {
	const box = el.createDiv({ cls: "mnb-view-empty" });
	box.createSpan({ text: message });
	for (const b of buttons) actionButton(scope, box, b);
	if (help !== undefined) el.createDiv({ cls: "mnb-view-help", text: help });
}

/** A quiet one-line message, e.g. the block is used in the wrong note. */
export function renderNotice(el: HTMLElement, message: string): void {
	el.createDiv({ cls: "mnb-view-empty", text: message });
}

export function renderMissing(el: HTMLElement, message: string): void {
	el.createDiv({ cls: "mnb-view-missing", text: `Missing: ${message}` });
}

export function renderLoading(el: HTMLElement): void {
	el.createDiv({ cls: "mnb-view-empty", text: LOADING_TEXT });
}

export function renderBlockError(el: HTMLElement, error: unknown): void {
	const text =
		error instanceof ViewDataError
			? `This view could not be shown: ${error.message}. Edit the note to fix it.`
			: `This view could not be shown: ${errorText(error)}.`;
	el.createDiv({ cls: "mnb-view-error", text, attr: { role: "alert" } });
}

/** `ul` of the first LIST_CAP rows; each "Show more" adds the next LIST_CAP. */
export function cappedList<T>(scope: Component, parent: HTMLElement, items: readonly T[], renderRow: (li: HTMLLIElement, item: T) => void): HTMLUListElement {
	const list = parent.createEl("ul", { cls: "mnb-view-list" });
	let shown = 0;
	const more = items.length > LIST_CAP ? parent.createEl("button", { cls: "mnb-view-more", text: "Show more" }) : null;
	const showNext = (): void => {
		const end = Math.min(items.length, shown + LIST_CAP);
		for (; shown < end; shown++) renderRow(list.createEl("li"), items[shown] as T);
		if (more !== null && shown >= items.length) more.detach();
	};
	if (more !== null) scope.registerDomEvent(more, "click", showNext);
	showNext();
	return list;
}

/** A list row: the note link, then muted details (omitted when blank). */
export function noteRow(li: HTMLLIElement, note: NoteSummary, details: string): void {
	noteLink(li, note);
	if (details !== "") li.createSpan({ cls: "mnb-view-meta", text: details });
}

/** `label value` row of a key-value card. */
export function kvRow(parent: HTMLElement, label: string | ((el: HTMLElement) => void)): HTMLElement {
	const row = parent.createDiv({ cls: "mnb-view-row" });
	const key = row.createSpan({ cls: "mnb-view-key" });
	if (typeof label === "string") key.setText(label);
	else label(key);
	return row.createSpan({ cls: "mnb-view-value" });
}

// ── Icons ───────────────────────────────────────────────────────────────

const IMAGE_EMBED = /^!\[/;

/** Text or emoji as text; an image embed rendered by Obsidian, owned by `scope`. */
export function renderIcon(app: App, scope: Component, parent: HTMLElement, icon: string, sourcePath: string): void {
	const value = icon.trim();
	if (value === "") return;
	const span = parent.createSpan({ cls: "mnb-view-icon" });
	if (IMAGE_EMBED.test(value)) {
		MarkdownRenderer.render(app, value, span, sourcePath, scope).catch((e: unknown) => console.error("manabi: icon could not be rendered", e));
	} else span.setText(value);
	parent.appendText(" ");
}

// ── Property readers ────────────────────────────────────────────────────

function describeValue(v: unknown): string {
	if (Array.isArray(v)) return "a list";
	if (typeof v === "boolean") return "true or false";
	return "an object";
}

function invalid(prop: string, v: unknown): ViewDataError {
	return new ViewDataError(`the property “${prop}” has an invalid value (${describeValue(v)})`);
}

/** Text or number as trimmed text; missing or null is "". */
export function textProp(note: NoteSummary, prop: string): string {
	const v = note.props[prop];
	if (v === undefined || v === null) return "";
	if (typeof v === "string") return v.trim();
	if (typeof v === "number") return String(v);
	throw invalid(prop, v);
}

/** A text or a list of texts (form variants), joined with ", ". */
export function listProp(note: NoteSummary, prop: string): string {
	const v = note.props[prop];
	if (!Array.isArray(v)) return textProp(note, prop);
	if (!v.every((x) => typeof x === "string" || typeof x === "number")) throw invalid(prop, v);
	return v
		.map((x) => String(x).trim())
		.filter((x) => x !== "")
		.join(", ");
}

/** A non-empty code property, else a `ViewDataError`. */
export function requiredProp(note: NoteSummary, prop: string): string {
	const v = textProp(note, prop);
	if (v === "") throw new ViewDataError(`the property “${prop}” is empty`);
	return v;
}

export function joinDetails(...parts: string[]): string {
	return parts.filter((p) => p !== "").join(" · ");
}

/** Code-point order of titles, so lists are stable across locales. */
export function byTitle(a: NoteSummary, b: NoteSummary): number {
	return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
}

/** Every Manabi note of the index, by kind. */
export function manabiNotes(index: Pick<IndexReader, "byKind">): NoteSummary[] {
	return KIND_IDS.flatMap((k) => index.byKind(k));
}

// ── Note details ────────────────────────────────────────────────────────

/** Native meaning, else the English one. */
export function meaningOf(note: NoteSummary): string {
	return textProp(note, PROP.meaningNative) || textProp(note, PROP.meaningEn);
}

/** Row details: vocab `romaji · meaning`, every other kind its description. */
export function studyDetails(note: NoteSummary): string {
	if (note.kind === "vocab") return joinDetails(textProp(note, PROP.romaji), meaningOf(note));
	return textProp(note, PROP.description);
}

/** The vocab type from the `R/vocab/<type>` tag; null when there is none. */
export function vocabTypeOf(note: NoteSummary, root: string): VocabType | null {
	const keys = new Set(note.tags.map(tagKey));
	return VOCAB_TYPES.find((t) => keys.has(tagKey(vocabTag(root, t)))) ?? null;
}

/** Does any of the tags equal `tag` (matching keys)? */
export function hasTag(note: NoteSummary, tag: string): boolean {
	const key = tagKey(tag);
	return note.tags.some((t) => tagKey(t) === key);
}

/** A code property equals `code` (matching keys; numbers as text). */
export function sameCode(value: unknown, code: string): boolean {
	const text = typeof value === "number" ? String(value) : typeof value === "string" ? value : null;
	return text !== null && nk(text) === nk(code);
}
