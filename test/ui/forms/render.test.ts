/**
 * Form widgets (SDD Directory Map: ui/forms/render.ts; Interaction Design):
 * every FieldDef type renders with createEl, writes user input back and
 * reflects the store's flags.
 */

import { afterEach, describe, expect, it } from "vitest";
import { Component } from "../../__mocks__/obsidian";
import { mountForm, type FormHarness } from "../../helpers/formHarness";
import { emptyIndex, portsFor, settingsWith } from "../../kinds/fixtures";
import { createFormStore, type FormStore } from "../../../src/core/form/store";
import type { FieldDef, Value } from "../../../src/core/types";
import { ON_ROWS_FIELD } from "../../../src/kinds/kanji";
import { renderField, type FieldControl, type FieldContext } from "../../../src/ui/forms/render";

const settings = settingsWith();

interface Setup {
	h: FormHarness;
	store: FormStore;
	controls: Map<string, FieldControl>;
	inputs: Array<[string, Value | undefined]>;
	refresh: (opts?: { touched?: boolean; locked?: boolean }) => void;
}

let owner: Component | null = null;
let harness: FormHarness | null = null;

afterEach(() => {
	owner?.unload();
	harness?.unmount();
	owner = null;
	harness = null;
});

function base(id: string, type: FieldDef["type"], extra: Record<string, unknown> = {}): FieldDef {
	return { id, label: id[0]!.toUpperCase() + id.slice(1), type, modes: ["create", "edit"], group: "main", ...extra } as FieldDef;
}

function setup(fields: FieldDef[], values: Record<string, Value> = {}): Setup {
	const h = mountForm();
	harness = h;
	owner = new Component();
	owner.load();
	const store = createFormStore({ mode: "create", fields, settings, ports: portsFor(settings), index: emptyIndex, values, schedule: () => () => undefined });
	const inputs: Setup["inputs"] = [];
	const ctx: FieldContext = {
		owner: owner as never,
		idFor: (id) => `t-${id}`,
		onInput: (id, v) => {
			inputs.push([id, v]);
			store.set(id, v);
		},
		onBlur: () => undefined,
		state: () => store.state(),
		index: emptyIndex,
		settings,
		composing: () => false,
	};
	const controls = new Map(fields.map((f) => [f.id, renderField(h.container, f, ctx)]));
	const refresh = (opts: { touched?: boolean; locked?: boolean } = {}) => {
		for (const [id, c] of controls) {
			c.update({ value: store.state().values[id], flags: store.flags(id), showError: opts.touched ?? false, locked: opts.locked ?? false, readOnly: false });
		}
	};
	refresh();
	return { h, store, controls, inputs, refresh };
}

describe("text, textarea and multi widgets", () => {
	it("render labelled controls and write typed text back", () => {
		const { h, store } = setup([base("title", "text"), base("notes", "textarea"), base("forms", "multi")]);
		h.type(h.getByLabel("Title") as HTMLInputElement, "食べる");
		h.type(h.getByLabel("Notes") as HTMLTextAreaElement, "a");
		h.type(h.getByLabel("Forms") as HTMLInputElement, "x, y");
		expect(store.state().values).toMatchObject({ title: "食べる", notes: "a", forms: "x, y" });
		expect(h.getByLabel("Notes").tagName).toBe("TEXTAREA");
	});

	it("shows a multi list value as comma-separated text", () => {
		const { h } = setup([base("forms", "multi")], { forms: ["食べます", "食べました"] });
		expect((h.getByLabel("Forms") as HTMLInputElement).value).toBe("食べます, 食べました");
	});

	it("echoes a rewritten value (kana assist) back into the input", () => {
		const assisted = base("reading", "text", { assist: (s: string) => s.replace("ta", "た") });
		const { h, refresh } = setup([assisted]);
		const input = h.getByLabel("Reading") as HTMLInputElement;
		h.type(input, "ta");
		refresh();
		expect(input.value).toBe("た");
	});

	it("renders a hostile title as text", () => {
		const { h } = setup([base("title", "text")], { title: "<img src=x onerror=alert(1)>" });
		expect(h.query("img")).toBeNull();
		expect((h.getByLabel("Title") as HTMLInputElement).value).toBe("<img src=x onerror=alert(1)>");
	});
});

describe("errors, badges and flags", () => {
	it("shows the error only once touched, linked by aria-describedby with role alert", () => {
		const { h, refresh } = setup([base("title", "text", { required: () => true })]);
		expect(h.query("[role=alert]")).toBeNull();
		refresh({ touched: true });
		const alert = h.query("[role=alert]")!;
		expect(alert.textContent).toBe("Title is required");
		const input = h.getByLabel("Title");
		expect(input.getAttribute("aria-describedby")).toContain(alert.id);
		expect(input.getAttribute("aria-invalid")).toBe("true");
		expect(h.query('[data-field="title"] .mnb-label')?.classList.contains("is-required")).toBe(true);
	});

	it("marks derived values automatic, user edits edited, and failed requests with a hint", () => {
		const derived = base("romaji", "text", { derive: { deps: ["reading"], sync: (s: { values: Record<string, Value | undefined> }) => (s.values.reading ? "taberu" : undefined) } });
		const { h, store, refresh } = setup([base("reading", "text"), derived]);
		store.set("reading", "たべる");
		refresh();
		expect(h.query('[data-field="romaji"] .mnb-badge')?.textContent).toBe("automatic");
		store.set("romaji", "tabe");
		refresh();
		expect(h.query('[data-field="romaji"] .mnb-badge')?.textContent).toBe("edited");
		expect(h.query('[data-field="romaji"]')?.textContent).toContain("You edited this field; suggestions will not replace it.");
	});

	it("shows a spinner while pending and the unavailable hint after a failure", async () => {
		let reject: (e: Error) => void = () => undefined;
		const meaning = base("meaning", "text", { derive: { deps: ["title"], async: () => new Promise((_, r) => (reject = r)) } });
		const { h, store, refresh } = setup([base("title", "text"), meaning]);
		store.set("title", "食");
		refresh();
		expect(h.query('[data-field="meaning"] .mnb-spinner')).not.toBeNull();
		reject(new Error("timeout"));
		await new Promise((r) => setTimeout(r, 0));
		refresh();
		expect(h.query('[data-field="meaning"] .mnb-spinner')).toBeNull();
		expect(h.query('[data-field="meaning"]')?.textContent).toContain("Translation unavailable, enter manually.");
	});

	it("keeps one persistent status element for the spinner and only updates it", async () => {
		let resolve: (v: Value) => void = () => undefined;
		const meaning = base("meaning", "text", { derive: { deps: ["title"], async: (s: { values: Record<string, Value | undefined> }) => (s.values.title ? new Promise<Value>((r) => (resolve = r)) : Promise.resolve(undefined)) } });
		const { h, store, refresh } = setup([base("title", "text"), meaning]);
		await new Promise((r) => setTimeout(r, 0));
		refresh();
		const status = h.query('[data-field="meaning"] [role=status]')!;
		expect(status.textContent).toBe("");
		store.set("title", "食");
		refresh();
		expect(h.query('[data-field="meaning"] [role=status]')).toBe(status);
		expect(status.textContent).toBe("Loading");
		expect(status.classList.contains("mnb-spinner")).toBe(true);
		refresh();
		expect(h.queryAll('[data-field="meaning"] [role=status]')).toEqual([status]);
		resolve("eat");
		await new Promise((r) => setTimeout(r, 0));
		refresh();
		expect(h.query('[data-field="meaning"] [role=status]')).toBe(status);
		expect(status.textContent).toBe("");
		expect(status.classList.contains("mnb-spinner")).toBe(false);
	});

	it("hides invisible rows and disables locked controls with a lock badge", () => {
		const { h, store, refresh } = setup([base("title", "text"), base("reading", "text", { visible: (s: { values: Record<string, Value | undefined> }) => s.values.title === "食" })]);
		expect(h.query<HTMLElement>('[data-field="reading"]')!.hidden).toBe(true);
		store.set("title", "食");
		refresh({ locked: true });
		expect(h.query<HTMLElement>('[data-field="reading"]')!.hidden).toBe(false);
		expect((h.getByLabel("Title") as HTMLInputElement).disabled).toBe(true);
		expect(h.query('[data-field="title"] .mnb-badge')?.textContent).toBe("🔒 locked");
	});
});

describe("segmented widget", () => {
	const type = base("type", "segmented", {
		options: [
			{ value: "verb", label: "Verb" },
			{ value: "noun", label: "Noun" },
			{ value: "adjective", label: "Adjective" },
		],
	});

	it("is a radio group whose buttons select on click", () => {
		const { h, store, refresh } = setup([type], { type: "noun" });
		expect(h.query("[role=radiogroup]")).not.toBeNull();
		h.click(h.getByText("Adjective"));
		refresh();
		expect(store.state().values.type).toBe("adjective");
		expect(h.getByText("Adjective").getAttribute("aria-checked")).toBe("true");
		expect(h.getByText("Noun").getAttribute("aria-checked")).toBe("false");
	});

	it("moves the choice with arrow keys, one tab stop for the group", () => {
		const { h, store, refresh } = setup([type], { type: "noun" });
		const noun = h.getByText("Noun");
		expect(h.queryAll("[role=radio]").map((b) => b.tabIndex)).toEqual([-1, 0, -1]);
		h.press(noun, "ArrowRight");
		refresh();
		expect(store.state().values.type).toBe("adjective");
		expect(document.activeElement).toBe(h.getByText("Adjective"));
		h.press(h.getByText("Adjective"), "ArrowRight");
		refresh();
		expect(store.state().values.type).toBe("verb");
		h.press(h.getByText("Verb"), "ArrowLeft");
		refresh();
		expect(store.state().values.type).toBe("adjective");
		expect(h.queryAll("[role=radio]").map((b) => b.tabIndex)).toEqual([-1, -1, 0]);
	});
});

describe("combobox widget", () => {
	const verbClass = base("verb_class", "combobox", {
		allowNew: false,
		suggest: () => ["godan", "ichidan", ""],
		display: (v: string) => ({ godan: "Godan (u-verb)", ichidan: "Ichidan (ru-verb)", "": "Unknown" })[v] ?? v,
	});

	it("without new text is a dropdown of the suggested values with display labels", () => {
		const { h, store } = setup([verbClass]);
		const select = h.getByLabel("Verb_class") as HTMLSelectElement;
		expect(select.tagName).toBe("SELECT");
		expect([...select.options].map((o) => o.text)).toEqual(["Godan (u-verb)", "Ichidan (ru-verb)", "Unknown"]);
		expect(select.value).toBe("");
		select.value = "ichidan";
		select.dispatchEvent(new Event("change", { bubbles: true }));
		expect(store.state().values.verb_class).toBe("ichidan");
	});

	it("rebuilds its options when the suggestions change", () => {
		const chapter = base("chapter", "combobox", { allowNew: false, suggest: (s: { values: Record<string, Value | undefined> }) => (s.values.book === "A" ? ["A1", "A2"] : []) });
		const { h, store, refresh } = setup([base("book", "text"), chapter]);
		const select = h.getByLabel("Chapter") as HTMLSelectElement;
		expect([...select.options].map((o) => o.value)).toEqual([""]);
		store.set("book", "A");
		refresh();
		expect([...select.options].map((o) => o.value)).toEqual(["", "A1", "A2"]);
	});

	const subtag = base("subtag", "combobox", {
		allowNew: true,
		suggest: (s: { values: Record<string, Value | undefined> }) => ["counting-rules", "grammar"].filter((t) => t.includes(String(s.values.subtag ?? ""))),
		newLabel: (v: string) => `Create new tag “manabi/note/${v}”`,
	});

	it("with new text lists suggestions and a create-new row as you type", () => {
		const { h, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		expect(input.getAttribute("role")).toBe("combobox");
		expect(input.getAttribute("aria-expanded")).toBe("true");
		expect(h.queryAll("[role=option]").map((o) => o.textContent)).toEqual(["counting-rules", "Create new tag “manabi/note/count”"]);
	});

	it("Enter on a highlighted row picks it and takes precedence over moving on", () => {
		const { h, store, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		h.press(input, "ArrowDown");
		h.press(input, "ArrowDown");
		const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		input.dispatchEvent(enter);
		expect(enter.defaultPrevented).toBe(true);
		expect(store.state().values.subtag).toBe("count");
		expect(input.getAttribute("aria-expanded")).toBe("false");

		h.type(input, "");
		input.value = "gram";
		input.dispatchEvent(new InputEvent("input", { bubbles: true }));
		refresh();
		h.press(input, "ArrowDown");
		h.press(input, "Enter");
		expect(store.state().values.subtag).toBe("grammar");
	});

	it("Enter without a highlighted row and Esc on a closed list are left to the form", () => {
		const { h, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		input.dispatchEvent(esc);
		expect(esc.defaultPrevented).toBe(true);
		const esc2 = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		input.dispatchEvent(esc2);
		expect(esc2.defaultPrevented).toBe(false);
		const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		input.dispatchEvent(enter);
		expect(enter.defaultPrevented).toBe(false);
	});

	const selected = (h: FormHarness) => h.queryAll("[role=option]").findIndex((o) => o.getAttribute("aria-selected") === "true");

	it("ArrowUp with nothing highlighted goes to the last row", () => {
		const { h, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		expect(selected(h)).toBe(-1);
		h.press(input, "ArrowUp");
		expect(selected(h)).toBe(1);
		expect(input.getAttribute("aria-activedescendant")).toBe(h.queryAll("[role=option]")[1]!.id);
	});

	it("arrow keys wrap around in both directions", () => {
		const { h, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		h.press(input, "ArrowDown");
		expect(selected(h)).toBe(0);
		h.press(input, "ArrowUp");
		expect(selected(h)).toBe(1);
		h.press(input, "ArrowDown");
		expect(selected(h)).toBe(0);
		h.press(input, "ArrowDown");
		h.press(input, "ArrowDown");
		expect(selected(h)).toBe(0);
	});

	it("clamps the highlighted row when the rows shrink on repaint", () => {
		const { h, store, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		h.press(input, "ArrowUp");
		expect(selected(h)).toBe(1);
		store.set("subtag", "counting-rules");
		refresh();
		expect(h.queryAll("[role=option]").map((o) => o.textContent)).toEqual(["counting-rules"]);
		expect(selected(h)).toBe(0);
		expect(input.getAttribute("aria-activedescendant")).toBe(h.queryAll("[role=option]")[0]!.id);
	});

	it("a mouse press on a row picks it", () => {
		const { h, store, refresh } = setup([subtag]);
		const input = h.getByLabel("Subtag") as HTMLInputElement;
		input.focus();
		h.type(input, "count");
		refresh();
		const option = h.queryAll("[role=option]")[0]!;
		const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
		option.dispatchEvent(press);
		expect(press.defaultPrevented).toBe(true);
		expect(store.state().values.subtag).toBe("counting-rules");
		expect(h.query("[role=option]")).toBeNull();
	});

	it("uses the generic create-new label without newLabel", () => {
		const generic = base("family", "combobox", { allowNew: true, suggest: () => [] });
		const { h, refresh } = setup([generic]);
		const input = h.getByLabel("Family") as HTMLInputElement;
		input.focus();
		h.type(input, "Genki");
		refresh();
		expect(h.queryAll("[role=option]").map((o) => o.textContent)).toEqual(["Create new “Genki”"]);
	});
});

describe("toggle and readonly widgets", () => {
	it("a toggle is a labelled checkbox writing true / false", () => {
		const { h, store } = setup([base("add_flashcard", "toggle", { label: "Add flashcard line" })]);
		const box = h.getByLabel("Add flashcard line") as HTMLInputElement;
		expect(box.type).toBe("checkbox");
		h.click(box);
		expect(store.state().values.add_flashcard).toBe(true);
		h.click(box);
		expect(store.state().values.add_flashcard).toBe(false);
	});

	it("a readonly field shows its computed text", () => {
		const preview = base("preview", "readonly", { compute: (s: { values: Record<string, Value | undefined> }) => `Saved as ${String(s.values.title ?? "")}.md` });
		const { h, store, refresh } = setup([base("title", "text"), preview]);
		store.set("title", "食べる");
		refresh();
		expect(h.query('[data-field="preview"] .mnb-readonly')?.textContent).toBe("Saved as 食べる.md");
	});
});

describe("kanji reading rows widget", () => {
	const rows = base(ON_ROWS_FIELD, "textarea", { label: "On'yomi", widget: "reading-rows" });

	it("is chosen by the field's widget, not its id", () => {
		const { h } = setup([base("readings", "textarea", { label: "Readings", widget: "reading-rows" }), base(ON_ROWS_FIELD, "textarea", { label: "Plain" })]);
		expect(h.queryAll('[data-field="readings"] input')).toHaveLength(3);
		expect(h.query('[data-field="readings"] textarea')).toBeNull();
		expect(h.query(`[data-field="${ON_ROWS_FIELD}"] textarea`)).not.toBeNull();
		expect(h.queryAll(`[data-field="${ON_ROWS_FIELD}"] input`)).toHaveLength(0);
	});

	it("AC-4.2 edits reading | example | meaning rows and writes the textarea format", () => {
		const { h, store } = setup([rows]);
		const reading = h.getByLabel("On'yomi") as HTMLInputElement;
		h.type(reading, "ショク");
		const cells = h.queryAll<HTMLInputElement>('[data-field="on_reading_rows"] input');
		h.type(cells[1]!, "食事");
		h.type(cells[2]!, "meal");
		expect(store.state().values[ON_ROWS_FIELD]).toBe("ショク | 食事 | meal");
		h.click(h.getByText("Add reading"));
		const added = h.queryAll<HTMLInputElement>('[data-field="on_reading_rows"] input');
		expect(added).toHaveLength(6);
		h.type(added[3]!, "ジキ");
		expect(store.state().values[ON_ROWS_FIELD]).toBe("ショク | 食事 | meal\nジキ |  | ");
	});

	it("shows stored rows (draft restore) as cells", () => {
		const { h } = setup([rows], { [ON_ROWS_FIELD]: "ショク | 食事 | meal\nジキ" });
		const cells = h.queryAll<HTMLInputElement>('[data-field="on_reading_rows"] input').map((c) => c.value);
		expect(cells).toEqual(["ショク", "食事", "meal", "ジキ", "", ""]);
	});
});
