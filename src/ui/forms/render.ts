/**
 * FieldDef → DOM widgets (SDD Directory Map ui/forms/render.ts, ADR-2;
 * Interaction Design; mockups/index.html form screens). Every widget is
 * built once with `createEl` and refreshed through `update`, so typing never
 * loses the caret. Widgets: text, textarea (kanji reading rows as a row
 * grid), segmented (radio group, arrow keys), combobox (a dropdown without
 * new text, else an input with a suggestion list and a "create new" row),
 * multi (comma-separated), toggle (checkbox) and readonly.
 */

import type { Component } from "obsidian";
import type { FieldFlags } from "../../core/form/store";
import type { Settings } from "../../core/settings";
import type { FieldDef, FormState, IndexReader, Opt, Value } from "../../core/types";
import { parseReadingRows, type ReadingRow } from "../../kinds/kanji";
import { elementOf, legacyKeyCode } from "./input-guard";

export interface FieldContext {
	/** Owns DOM listeners. */
	owner: Component;
	/** Document-unique element id for a field. */
	idFor: (fieldId: string) => string;
	onInput: (fieldId: string, value: Value | undefined) => void;
	onBlur: (fieldId: string) => void;
	/** Current form state for suggestions and labels. */
	state: () => FormState;
	index: IndexReader;
	/** For readonly `compute`. */
	settings: Settings;
	/** An IME composes: stored values are not echoed back. */
	composing: () => boolean;
}

/** An extra line under the control: sanitised save name, rename notice, save error. */
export interface FieldNote {
	text: string;
	tone: "help" | "warn" | "error";
}

export interface FieldView {
	value: Value | undefined;
	flags: FieldFlags;
	/** Show the field's problem (after the first edit or a submit attempt). */
	showError: boolean;
	/** Context field: disabled, with a lock badge. */
	locked: boolean;
	/** Read-only form (handsoff note): disabled, no badge. */
	readOnly: boolean;
	note?: FieldNote | null;
	/** The current label (`FieldBase.labelOf`); the field's static label when absent. */
	label?: string;
}

export interface FieldControl {
	readonly field: FieldDef;
	readonly rowEl: HTMLElement;
	/** The element Enter → next and the initial focus go to. */
	focusTarget: () => HTMLElement | null;
	update: (view: FieldView) => void;
}

/** What a widget exposes to its row. */
interface Widget {
	/** Labelled element; also carries aria-describedby / aria-invalid. */
	main: HTMLElement;
	focus: () => HTMLElement | null;
	setValue: (v: Value | undefined, view: FieldView) => void;
	setDisabled: (disabled: boolean) => void;
}

const UNAVAILABLE_HINT = "Translation unavailable, enter manually.";
const EDITED_HINT = "You edited this field; suggestions will not replace it.";
const TARGET = "mnb-target";
/** keyCode of keys an IME processes. */
const IME_KEY_CODE = 229;

// ── Values ─────────────────────────────────────────────────────────────

export function valueText(v: Value | undefined): string {
	if (Array.isArray(v)) return v.join(", ");
	if (typeof v === "string" || typeof v === "number") return String(v);
	return "";
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, v: Value | undefined, ctx: FieldContext): void {
	const text = valueText(v);
	if (el.value !== text && !ctx.composing()) el.value = text;
}

// ── Row ────────────────────────────────────────────────────────────────

interface RowParts {
	rowEl: HTMLElement;
	labelEl: HTMLElement;
	lineEl: HTMLElement;
	controlEl: HTMLElement;
}

function rowParts(parent: HTMLElement, field: FieldDef, ctx: FieldContext, labelFor: boolean): RowParts {
	const rowEl = parent.createDiv({ cls: `mnb-row mnb-row-${field.type}`, attr: { "data-field": field.id } });
	const labelEl = labelFor
		? rowEl.createEl("label", { cls: "mnb-label", attr: { for: ctx.idFor(field.id) } })
		: rowEl.createDiv({ cls: "mnb-label", attr: { id: `${ctx.idFor(field.id)}-label` } });
	// The required star is drawn by CSS (`.is-required`), so the label text stays the field label.
	if (field.type !== "toggle") labelEl.appendText(field.label);
	const controlEl = rowEl.createDiv({ cls: "mnb-control" });
	const lineEl = controlEl.createDiv({ cls: "mnb-input-line" });
	return { rowEl, labelEl, lineEl, controlEl };
}

interface Messages {
	/** Persistent live region; the spinner is a class on it (never rebuilt). */
	status: HTMLElement;
	badges: HTMLElement;
	help: HTMLElement | null;
	hint: HTMLElement;
	note: HTMLElement;
	error: HTMLElement;
}

function messages(parts: RowParts, field: FieldDef, ctx: FieldContext): Messages {
	const id = ctx.idFor(field.id);
	const status = parts.lineEl.createSpan({ cls: "mnb-status", attr: { role: "status", "aria-live": "polite" } });
	const badges = parts.lineEl.createSpan({ cls: "mnb-badges" });
	const help = field.help ? parts.controlEl.createDiv({ cls: "mnb-help", text: field.help, attr: { id: `${id}-help` } }) : null;
	const hint = parts.controlEl.createDiv({ cls: "mnb-help mnb-hint", attr: { id: `${id}-hint` } });
	const note = parts.controlEl.createDiv({ cls: "mnb-note", attr: { id: `${id}-note` } });
	const error = parts.controlEl.createDiv({ cls: "mnb-error", attr: { id: `${id}-error` } });
	return { status, badges, help, hint, note, error };
}

function renderStatus(el: HTMLElement, pending: boolean): void {
	el.toggleClass("mnb-spinner", pending);
	const text = pending ? "Loading" : "";
	if (el.textContent !== text) el.setText(text);
}

function renderBadges(el: HTMLElement, field: FieldDef, view: FieldView): void {
	el.empty();
	if (view.locked) el.createSpan({ cls: "mnb-badge mod-lock", text: "🔒 locked" });
	else if (field.derive && view.flags.source === "auto") el.createSpan({ cls: "mnb-badge mod-auto", text: "automatic" });
	else if (field.derive && view.flags.source === "user") el.createSpan({ cls: "mnb-badge mod-user", text: "edited" });
}

function hintText(field: FieldDef, view: FieldView): string {
	if (view.flags.failed) return UNAVAILABLE_HINT;
	if (field.derive && view.flags.source === "user" && !view.locked && !view.readOnly) return EDITED_HINT;
	return "";
}

function showText(el: HTMLElement, text: string): void {
	el.setText(text);
	el.hidden = text === "";
}

function renderMessages(m: Messages, field: FieldDef, view: FieldView): void {
	renderStatus(m.status, view.flags.pending);
	renderBadges(m.badges, field, view);
	showText(m.hint, hintText(field, view));
	showText(m.note, view.note?.text ?? "");
	m.note.className = `mnb-note mod-${view.note?.tone ?? "help"}`;
	const problem = view.showError && view.flags.visible ? view.flags.error : null;
	showText(m.error, problem?.message ?? "");
	if (problem) m.error.setAttribute("role", "alert");
	else m.error.removeAttribute("role");
	m.error.toggleClass("mod-warning", problem?.severity === "warning");
}

function describe(main: HTMLElement, m: Messages, view: FieldView): void {
	const ids = [m.help, m.hint, m.note, m.error].filter((el): el is HTMLElement => el !== null && !el.hidden).map((el) => el.id);
	if (ids.length > 0) main.setAttribute("aria-describedby", ids.join(" "));
	else main.removeAttribute("aria-describedby");
	const invalid = view.showError && view.flags.visible && view.flags.error?.severity === "error";
	main.setAttribute("aria-invalid", invalid ? "true" : "false");
}

export function renderField(parent: HTMLElement, field: FieldDef, ctx: FieldContext): FieldControl {
	const parts = rowParts(parent, field, ctx, labelsWithFor(field));
	const widget = buildWidget(parts, field, ctx);
	const m = messages(parts, field, ctx);
	return {
		field,
		rowEl: parts.rowEl,
		focusTarget: widget.focus,
		update(view) {
			parts.rowEl.hidden = !view.flags.visible;
			if (field.type !== "toggle" && view.label !== undefined && parts.labelEl.textContent !== view.label) parts.labelEl.setText(view.label);
			parts.labelEl.toggleClass("is-required", view.flags.required);
			widget.setValue(view.value, view);
			widget.setDisabled(view.locked || view.readOnly);
			renderMessages(m, field, view);
			describe(widget.main, m, view);
		},
	};
}

function labelsWithFor(field: FieldDef): boolean {
	return field.type !== "segmented" && field.type !== "readonly" && field.type !== "toggle";
}

function buildWidget(parts: RowParts, field: FieldDef, ctx: FieldContext): Widget {
	switch (field.type) {
		case "text":
		case "multi":
			return textWidget(parts.lineEl, field, ctx, "input");
		case "textarea":
			return field.widget === "reading-rows" ? rowsWidget(parts.lineEl, field, ctx) : textWidget(parts.lineEl, field, ctx, "textarea");
		case "segmented":
			return segmentedWidget(parts.lineEl, field, field.options, ctx);
		case "combobox":
			return field.allowNew ? suggestWidget(parts.lineEl, field, ctx) : selectWidget(parts.lineEl, field, ctx);
		case "toggle":
			return toggleWidget(parts.lineEl, field, ctx);
		case "readonly":
			return readonlyWidget(parts.lineEl, field, ctx);
	}
}

// ── Text ───────────────────────────────────────────────────────────────

function textWidget(parent: HTMLElement, field: FieldDef, ctx: FieldContext, tag: "input" | "textarea"): Widget {
	const el = tag === "input" ? parent.createEl("input", { type: "text" }) : parent.createEl("textarea", { attr: { rows: "3" } });
	el.id = ctx.idFor(field.id);
	el.addClasses(["mnb-input", TARGET]);
	ctx.owner.registerDomEvent(el, "input", () => ctx.onInput(field.id, el.value));
	ctx.owner.registerDomEvent(el, "blur", () => ctx.onBlur(field.id));
	return {
		main: el,
		focus: () => el,
		setValue: (v) => setInputValue(el, v, ctx),
		setDisabled: (d) => (el.disabled = d),
	};
}

// ── Kanji reading rows ─────────────────────────────────────────────────

const CELL_LABELS = ["Reading", "Example word", "Meaning"] as const;

function rowText(row: ReadingRow): string {
	return `${row.reading} | ${row.example} | ${row.meaning}`;
}

function rowsWidget(parent: HTMLElement, field: FieldDef, ctx: FieldContext): Widget {
	const grid = parent.createDiv({ cls: "mnb-rows", attr: { role: "group" } });
	const add = parent.createEl("button", { cls: `mnb-add-row ${TARGET}`, text: "Add reading", attr: { type: "button" } });
	let cells: HTMLInputElement[][] = [];
	let written = "";
	const serialise = (): string =>
		cells
			.map(([r, e, m]) => ({ reading: r?.value.trim() ?? "", example: e?.value.trim() ?? "", meaning: m?.value.trim() ?? "" }))
			.filter((row) => row.reading !== "" || row.example !== "" || row.meaning !== "")
			.map(rowText)
			.join("\n");
	const write = (): void => {
		written = serialise();
		ctx.onInput(field.id, written);
	};
	const addRow = (row: ReadingRow): HTMLInputElement[] => {
		const n = cells.length;
		const inputs = CELL_LABELS.map((label, i) => {
			const input = grid.createEl("input", { type: "text", cls: `mnb-input ${TARGET}`, attr: { "aria-label": label, placeholder: i === 0 ? "" : label.toLowerCase() } });
			input.value = [row.reading, row.example, row.meaning][i] ?? "";
			ctx.owner.registerDomEvent(input, "input", write);
			ctx.owner.registerDomEvent(input, "blur", () => ctx.onBlur(field.id));
			return input;
		});
		if (n === 0) inputs[0]!.id = ctx.idFor(field.id);
		cells.push(inputs);
		return inputs;
	};
	const rebuild = (text: string): void => {
		grid.empty();
		cells = [];
		const rows = parseReadingRows(text);
		(rows.length > 0 ? rows : [{ reading: "", example: "", meaning: "" }]).forEach(addRow);
		written = serialise();
	};
	rebuild("");
	ctx.owner.registerDomEvent(add, "click", () => addRow({ reading: "", example: "", meaning: "" })[0]?.focus());
	return {
		main: grid,
		focus: () => cells[0]?.[0] ?? null,
		setValue: (v) => {
			const text = valueText(v);
			if (text !== written && !ctx.composing()) rebuild(text);
		},
		setDisabled: (d) => {
			for (const input of cells.flat()) input.disabled = d;
			add.disabled = d;
		},
	};
}

// ── Segmented ──────────────────────────────────────────────────────────

const PREVIOUS_KEYS: ReadonlySet<string> = new Set(["ArrowLeft", "ArrowUp"]);
const NEXT_KEYS: ReadonlySet<string> = new Set(["ArrowRight", "ArrowDown"]);

function segmentedWidget(parent: HTMLElement, field: FieldDef, options: Opt[], ctx: FieldContext): Widget {
	const group = parent.createDiv({ cls: "mnb-segmented", attr: { role: "radiogroup", "aria-labelledby": `${ctx.idFor(field.id)}-label` } });
	group.id = ctx.idFor(field.id);
	let selected: string | undefined;
	const buttons = options.map((opt) => group.createEl("button", { cls: TARGET, text: opt.label, attr: { type: "button", role: "radio", "data-value": opt.value } }));
	const paint = (): void => {
		const active = Math.max(0, options.findIndex((o) => o.value === selected));
		buttons.forEach((b, i) => {
			b.setAttribute("aria-checked", String(options[i]?.value === selected));
			b.toggleClass("is-active", options[i]?.value === selected);
			b.tabIndex = i === active ? 0 : -1;
		});
	};
	const choose = (i: number): void => {
		selected = options[i]?.value;
		paint();
		ctx.onInput(field.id, selected);
	};
	buttons.forEach((b, i) => {
		ctx.owner.registerDomEvent(b, "click", () => choose(i));
		ctx.owner.registerDomEvent(b, "keydown", (e) => {
			const step = PREVIOUS_KEYS.has(e.key) ? -1 : NEXT_KEYS.has(e.key) ? 1 : 0;
			if (step === 0) return;
			e.preventDefault();
			const next = (i + step + buttons.length) % buttons.length;
			choose(next);
			buttons[next]?.focus();
		});
	});
	paint();
	return {
		main: group,
		focus: () => buttons.find((b) => b.tabIndex === 0) ?? null,
		setValue: (v) => {
			selected = typeof v === "string" ? v : undefined;
			paint();
		},
		setDisabled: (d) => buttons.forEach((b) => (b.disabled = d)),
	};
}

// ── Combobox ───────────────────────────────────────────────────────────

type ComboField = Extract<FieldDef, { type: "combobox" }>;

function displayOf(field: ComboField, value: string, ix: IndexReader): string {
	return field.display ? field.display(value, ix) : value;
}

function selectWidget(parent: HTMLElement, field: ComboField, ctx: FieldContext): Widget {
	const select = parent.createEl("select", { cls: `dropdown mnb-select ${TARGET}` });
	select.id = ctx.idFor(field.id);
	let shown = "";
	const fill = (current: string): void => {
		const values = field.suggest(ctx.state(), ctx.index);
		const all = [...(values.includes("") ? [] : [""]), ...values, ...(current === "" || values.includes(current) ? [] : [current])];
		const key = JSON.stringify(all);
		if (key !== shown) {
			select.empty();
			for (const v of all) select.createEl("option", { text: v === "" && !values.includes("") ? "" : displayOf(field, v, ctx.index), attr: { value: v } });
			shown = key;
		}
		select.value = current;
	};
	ctx.owner.registerDomEvent(select, "change", () => ctx.onInput(field.id, select.value === "" ? undefined : select.value));
	ctx.owner.registerDomEvent(select, "blur", () => ctx.onBlur(field.id));
	fill("");
	return {
		main: select,
		focus: () => select,
		setValue: (v) => fill(valueText(v)),
		setDisabled: (d) => (select.disabled = d),
	};
}

interface SuggestRow {
	value: string;
	text: string;
	isNew: boolean;
}

function suggestRows(field: ComboField, ctx: FieldContext, typed: string): SuggestRow[] {
	const rows: SuggestRow[] = field.suggest(ctx.state(), ctx.index).map((v) => ({ value: v, text: displayOf(field, v, ctx.index), isNew: false }));
	const text = typed.trim();
	if (text !== "" && !rows.some((r) => r.value === text)) {
		rows.push({ value: text, text: field.newLabel ? field.newLabel(text) : `Create new “${text}”`, isNew: true });
	}
	return rows;
}

function suggestWidget(parent: HTMLElement, field: ComboField, ctx: FieldContext): Widget {
	const id = ctx.idFor(field.id);
	const input = parent.createEl("input", { type: "text", cls: `mnb-input ${TARGET}` });
	input.id = id;
	const list = parent.createDiv({ cls: "mnb-suggest", attr: { role: "listbox", id: `${id}-list` } });
	input.setAttrs({ role: "combobox", "aria-autocomplete": "list", "aria-controls": `${id}-list`, "aria-expanded": "false" });
	let rows: SuggestRow[] = [];
	let active = -1;
	let open = false;

	const paint = (): void => {
		list.empty();
		if (!open) rows = [];
		active = Math.min(active, rows.length - 1);
		list.hidden = rows.length === 0;
		input.setAttribute("aria-expanded", String(rows.length > 0));
		rows.forEach((row, i) => {
			const el = list.createDiv({ cls: row.isNew ? "mnb-suggest-new" : "mnb-suggest-item", text: row.text, attr: { role: "option", id: `${id}-opt-${i}`, "data-index": String(i), "aria-selected": String(i === active) } });
			el.toggleClass("is-selected", i === active);
		});
		if (active >= 0) input.setAttribute("aria-activedescendant", `${id}-opt-${active}`);
		else input.removeAttribute("aria-activedescendant");
	};
	const show = (): void => {
		rows = suggestRows(field, ctx, input.value);
		open = true;
		paint();
	};
	const close = (): void => {
		open = false;
		active = -1;
		paint();
	};
	const pick = (i: number): void => {
		const row = rows[i];
		if (!row) return;
		input.value = row.value;
		ctx.onInput(field.id, row.value);
		close();
	};

	ctx.owner.registerDomEvent(input, "input", () => {
		ctx.onInput(field.id, input.value);
		active = -1;
		show();
	});
	ctx.owner.registerDomEvent(input, "focus", show);
	// One delegated listener: mousedown keeps the focus in the input and picks the row.
	ctx.owner.registerDomEvent(list, "mousedown", (e) => {
		const option = elementOf(e.target)?.closest<HTMLElement>("[role=option]") ?? null;
		if (option === null) return;
		e.preventDefault();
		pick(Number(option.dataset.index));
	});
	ctx.owner.registerDomEvent(input, "blur", () => {
		close();
		ctx.onBlur(field.id);
	});
	ctx.owner.registerDomEvent(input, "keydown", (e) => onSuggestKey(e, { isOpen: () => open && rows.length > 0, count: () => rows.length, active: () => active, move: (i) => ((active = i), paint()), pick, close, show }));
	close();
	return {
		main: input,
		focus: () => input,
		setValue: (v) => {
			setInputValue(input, v, ctx);
			if (open && input.ownerDocument.activeElement === input) {
				rows = suggestRows(field, ctx, input.value);
				paint();
			}
		},
		setDisabled: (d) => (input.disabled = d),
	};
}

/** Next highlighted row with wrap-around; from no highlight (-1) Down goes to the first row, Up to the last. */
export function nextIndex(active: number, count: number, step: 1 | -1): number {
	if (count <= 0) return -1;
	if (active < 0) return step === 1 ? 0 : count - 1;
	return (active + step + count) % count;
}

interface SuggestKeys {
	isOpen: () => boolean;
	count: () => number;
	active: () => number;
	move: (i: number) => void;
	pick: (i: number) => void;
	close: () => void;
	show: () => void;
}

/** List keys; Enter and Esc are claimed only while they act on the open list. */
function onSuggestKey(e: KeyboardEvent, k: SuggestKeys): void {
	if (e.isComposing || legacyKeyCode(e) === IME_KEY_CODE) return;
	if (e.key === "ArrowDown" || e.key === "ArrowUp") {
		e.preventDefault();
		if (!k.isOpen()) return k.show();
		k.move(nextIndex(k.active(), k.count(), e.key === "ArrowDown" ? 1 : -1));
		return;
	}
	if (!k.isOpen()) return;
	if (e.key === "Escape") {
		e.preventDefault();
		k.close();
	} else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
		if (k.active() >= 0) {
			e.preventDefault();
			k.pick(k.active());
		} else k.close();
	}
}

// ── Toggle and readonly ────────────────────────────────────────────────

function toggleWidget(parent: HTMLElement, field: FieldDef, ctx: FieldContext): Widget {
	const label = parent.createEl("label", { cls: `mnb-check ${TARGET}`, attr: { for: ctx.idFor(field.id) } });
	const box = label.createEl("input", { type: "checkbox" });
	box.id = ctx.idFor(field.id);
	label.appendText(field.label);
	ctx.owner.registerDomEvent(box, "change", () => ctx.onInput(field.id, box.checked));
	return {
		main: box,
		focus: () => box,
		setValue: (v) => (box.checked = v === true),
		setDisabled: (d) => (box.disabled = d),
	};
}

function readonlyWidget(parent: HTMLElement, field: Extract<FieldDef, { type: "readonly" }>, ctx: FieldContext): Widget {
	const el = parent.createDiv({ cls: "mnb-readonly", attr: { "aria-labelledby": `${ctx.idFor(field.id)}-label`, "aria-live": "polite" } });
	el.id = ctx.idFor(field.id);
	return {
		main: el,
		focus: () => null,
		setValue: () => {
			const text = field.compute(ctx.state(), ctx.settings);
			if (el.textContent !== text) el.setText(text);
		},
		setDisabled: () => undefined,
	};
}
