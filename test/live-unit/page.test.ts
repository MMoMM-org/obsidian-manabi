// @vitest-environment jsdom
/**
 * Page-side snippets of the live tests (plan T7.3), run against a DOM shaped
 * like Manabi's form, modals and rendered notes, with a fake `app`. jsdom has
 * no layout, so `__mnbLaidOut` treats every connected element as laid out.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	activeElementSnippet,
	boxOfSnippet,
	ambiguousLinksSnippet,
	dispatchScrollSnippet,
	hoverPopoversSnippet,
	hoverSourceSnippet,
	linkStyleSnippet,
	wordTypeLinksSnippet,
	themeColoursRemovedSnippet,
	NO_THEME_COLOURS_ID,
	tooltipsSnippet,
	colourPickerSnippet,
	pickColourSnippet,
	type WordTypeLinksSeen,
	type ColourPickerSeen,
	menuSnippet,
	keymapTopSnippet,
	recordKeysSnippet,
	keysSeenSnippet,
	clearNoticesSnippet,
	type KeymapTop,
	type KeySeen,
	targetStripSnippet,
	stripEntriesLayoutSnippet,
	type StripEntryLayout,
	type AmbiguousLinkSeen,
	type FocusSeen,
	type LinkStyle,
	type MenuSeen,
	type PopoverSeen,
	type TargetStripSeen,
	autoLinksSnippet,
	captureDebugSnippet,
	endCompositionSnippet,
	inputEventsSnippet,
	recordInputEventsSnippet,
	type InputEventSeen,
	centerOfSnippet,
	clickButtonSnippet,
	clickSettingRowSnippet,
	type SettingRowClick,
	focusFieldSnippet,
	formStateSnippet,
	FLOATING_NAV,
	floatingNavOverlapSnippet,
	type NavOverlap,
	installLinkProbeSnippet,
	linkEventsSnippet,
	lit,
	modalsSnippet,
	openContainersSnippet,
	focusTopDialogSnippet,
	clickBackdropsSnippet,
	type EscapeTarget,
	applyThemeSnippet,
	themeProbeSnippet,
	markWindowSnippet,
	markedSettingsWindowSnippet,
	unmarkWindowSnippet,
	CAPTURE_MARK,
	type MarkResult,
	scrollOverflowSnippet,
	runningAnimationsSnippet,
	scrollScrollerSnippet,
	SCROLLER_MARK,
	twoFramesSnippet,
	type ScrollOverflow,
	noticesSnippet,
	openSettingsSnippet,
	setFieldSnippet,
	setLabeledCheckSnippet,
	typeInModalSnippet,
	workspaceStateSnippet,
	SETTINGS_OPEN,
	MANABI_TAB_SHOWN,
	SETTINGS_ROOT,
	closeSettingsSnippet,
	settingsProbeSnippet,
	settingsLayoutSnippet,
	templateRowsSnippet,
	type SettingsLayout,
	modKeydownSnippet,
	activateSearchResultSnippet,
	searchKeySnippet,
	settingShownSnippet,
	settingsSearchProbeSnippet,
	type WorkspaceState,
	type ClickResult,
	type FormState,
	type LinkEvents,
	type ModalState,
	type SetFieldResult,
	type SearchResultClick,
	type SearchKeyResult,
	type SettingShown,
	regionRectSnippet,
	cleanStateSnippet,
	undoCleanStateSnippet,
	CLEAN_STATE_MARK,
	type Box,
	centerInScrollerSnippet,
	unwrapWordSnippet,
	wordLayoutSnippet,
	wrapWordSnippet,
	closeLeavesOnSnippet,
	coordsAtSnippet,
	cursorLineOnSnippet,
	editorComposingSnippet,
	editorHasFocusSnippet,
	executeCommandSnippet,
	commandAvailabilitySnippet,
	type CommandAvailability,
	focusSnippet,
	insertAtLineSnippet,
	leavesOnSnippet,
	refocusEditorSnippet,
	resetTargetsSnippet,
	restoreLineSnippet,
	scrollToLineSnippet,
	setCursorSnippet,
	undoInsertAtLineSnippet,
} from "../live/page";

type Global = typeof globalThis & { app?: unknown; __mnbLaidOut?: (el: Element) => boolean; __mnbMarked?: unknown };
const g = globalThis as Global;

function run<T>(expression: string): T {
	// Indirect eval: the snippet sees only globals, as in the Obsidian window.
	return (0, eval)(expression) as T;
}

/** The document of another open window (settings, popout); jsdom gives a created document no window, Chromium does. */
function otherDocument(title: string, view: { closed: boolean } = window): Document {
	const doc = document.implementation.createHTMLDocument(title);
	Object.defineProperty(doc, "defaultView", { get: () => view });
	return doc;
}

function html(markup: string): HTMLElement {
	const el = document.createElement("div");
	el.innerHTML = markup;
	document.body.append(el);
	return el;
}

const FORM = `
<div class="mnb-form">
  <h1>New vocab<small>新しい語彙</small></h1>
  <div class="mnb-banners"><div class="mnb-banner mod-warning"><p>A vocab note 食べる exists.</p><button>Open existing</button><button class="mod-warning">Create anyway</button></div></div>
  <div class="mnb-group mnb-group-main">
    <div class="mnb-row mnb-row-segmented" data-field="type"><div class="mnb-label">Type</div><div class="mnb-control"><div class="mnb-segmented">
      <button role="radio" data-value="verb" aria-checked="false">Verb</button><button role="radio" data-value="noun" aria-checked="true">Noun</button></div></div></div>
    <div class="mnb-row mnb-row-text" data-field="title"><label class="mnb-label">Word</label><div class="mnb-control"><div class="mnb-input-line"><input type="text" value="食べる"><span class="mnb-badges"></span></div><div class="mnb-error">Title is required</div></div></div>
    <div class="mnb-row mnb-row-text" data-field="romaji"><label class="mnb-label">Romaji</label><div class="mnb-control"><div class="mnb-input-line"><input type="text" value="taberu"><span class="mnb-badges"><span class="mnb-badge mod-auto">automatic</span></span></div></div></div>
    <div class="mnb-row mnb-row-multi" data-field="on_reading_rows"><div class="mnb-label">On'yomi</div><div class="mnb-control"><div class="mnb-rows"><input value="ショク"><input value="ジキ"></div></div></div>
    <div class="mnb-row" data-field="reading" hidden><label class="mnb-label">Reading</label><div class="mnb-control"><input type="text" value=""></div></div>
    <div class="mnb-row" data-field="kanji-notes"><div class="mnb-label">Kanji notes</div><div class="mnb-control"><div class="mnb-kanji-list">
      <label class="mnb-check mnb-target" for="k1"><input type="checkbox" id="k1">Create kanji note 食</label></div></div></div>
  </div>
  <details class="mnb-more"><summary>More</summary><div class="mnb-group mnb-group-advanced">
    <div class="mnb-row mnb-row-toggle" data-field="add_flashcard"><div class="mnb-label">Add flashcard line</div><div class="mnb-control"><label class="mnb-check"><input type="checkbox" checked></label></div></div>
  </div></details>
  <div class="mnb-saved">Saved as <code>Vocab/食べる.md</code></div>
</div>
<div class="mnb-form-actions"><button class="mnb-target">Cancel</button><button class="mod-cta mnb-target">Create<kbd>⌘↵</kbd></button></div>`;

let formRoot: HTMLElement;

beforeEach(() => {
	g.__mnbLaidOut = () => true;
	formRoot = html(FORM);
	formRoot.classList.add("mnb-form-view");
	const leaf = { view: { contentEl: formRoot } };
	g.app = { workspace: { getLeavesOfType: (type: string) => (type === "manabi-form" ? [leaf] : []), activeLeaf: leaf } };
});

afterEach(() => {
	document.body.innerHTML = "";
	document.body.className = "";
	document.documentElement.removeAttribute(CAPTURE_MARK);
	delete g.__mnbMarked;
	delete g.app;
	delete g.__mnbLaidOut;
});

describe("lit", () => {
	it("embeds values as JSON literals, so quotes and code in arguments stay data", () => {
		const evil = `"); alert("x`;
		expect(run<string>(lit(evil))).toBe(evil);
		expect(lit({ a: [1, "b"] })).toBe('{"a":[1,"b"]}');
		expect(lit(undefined)).toBe("undefined");
	});

	it("escapes <, >, / and the line separators, so the literal is the same value and never closes a script", () => {
		const tricky = "</script><b>a/b</b>\u2028\u2029";
		const literal = lit(tricky);
		expect(literal).not.toMatch(/[<>/\u2028\u2029]/);
		expect(literal).toBe('"\\u003c\\u002fscript\\u003e\\u003cb\\u003ea\\u002fb\\u003c\\u002fb\\u003e\\u2028\\u2029"');
		expect(run<string>(literal)).toBe(tricky);
		expect(run<unknown>(`(${lit({ path: "Vocab/<x>.md", n: [1, 2] })})`)).toEqual({ path: "Vocab/<x>.md", n: [1, 2] });
	});
});

describe("formStateSnippet", () => {
	it("reads heading, field values by type, hidden rows, badges, messages, banners, kanji toggles and actions", () => {
		const state = run<FormState>(formStateSnippet());
		expect(state.open).toBe(true);
		expect(state.heading).toBe("New vocab新しい語彙");
		expect(state.fields["type"]).toMatchObject({ value: "noun", visible: true, label: "Type" });
		expect(state.fields["title"]).toMatchObject({ value: "食べる", messages: ["Title is required"] });
		expect(state.fields["romaji"]?.badges).toEqual(["automatic"]);
		expect(state.fields["on_reading_rows"]?.value).toEqual(["ショク", "ジキ"]);
		expect(state.fields["reading"]?.visible).toBe(false);
		expect(state.fields["add_flashcard"]).toMatchObject({ value: true, visible: false });
		expect(state.fields["kanji-notes"]).toBeUndefined();
		expect(state.kanji).toEqual([{ label: "Create kanji note 食", checked: false }]);
		expect(state.banners).toEqual([{ text: "A vocab note 食べる exists.", buttons: ["Open existing", "Create anyway"] }]);
		expect(state.actions).toEqual(["Cancel", "Create"]);
		expect(state.submitDisabled).toBe(false);
		expect(state.saved).toBe("Saved as Vocab/食べる.md");
		expect(state.moreOpen).toBe(false);
	});

	it("names the focused field", () => {
		formRoot.querySelector<HTMLInputElement>('[data-field="romaji"] input')?.focus();
		expect(run<FormState>(formStateSnippet()).focused).toBe("romaji");
	});

	it("reports no form when no form leaf is open", () => {
		g.app = { workspace: { getLeavesOfType: () => [], activeLeaf: null } };
		expect(run<FormState>(formStateSnippet())).toMatchObject({ open: false, fields: {} });
	});
});

describe("setFieldSnippet / setLabeledCheckSnippet / focusFieldSnippet", () => {
	it("types into a text field with an input event", () => {
		const input = formRoot.querySelector<HTMLInputElement>('[data-field="title"] input');
		const events: string[] = [];
		input?.addEventListener("input", () => events.push(input.value));
		expect(run<SetFieldResult>(setFieldSnippet("title", "学生"))).toEqual({ ok: true, how: "text" });
		expect(events).toEqual(["学生"]);
		expect(document.activeElement).toBe(input);
	});

	it("presses a segmented option by value or label", () => {
		const verb = formRoot.querySelector<HTMLButtonElement>('[data-value="verb"]');
		let clicks = 0;
		verb?.addEventListener("click", () => clicks++);
		expect(run<SetFieldResult>(setFieldSnippet("type", "verb")).ok).toBe(true);
		expect(run<SetFieldResult>(setFieldSnippet("type", "Verb")).ok).toBe(true);
		expect(clicks).toBe(2);
		expect(run<SetFieldResult>(setFieldSnippet("type", "pronoun"))).toEqual({ ok: false, how: "no option pronoun; options: verb, noun" });
	});

	it("sets one row of a multi-row field and clears a checkbox only when it differs", () => {
		run(setFieldSnippet("on_reading_rows", "ショッ", 1));
		expect(formRoot.querySelectorAll<HTMLInputElement>(".mnb-rows input")[1]?.value).toBe("ショッ");
		const box = formRoot.querySelector<HTMLInputElement>('[data-field="add_flashcard"] input');
		run(setFieldSnippet("add_flashcard", true));
		expect(box?.checked).toBe(true);
		run(setFieldSnippet("add_flashcard", false));
		expect(box?.checked).toBe(false);
	});

	it("explains a missing field with the fields there are", () => {
		const result = run<SetFieldResult>(setFieldSnippet("meaning_fr", "x"));
		expect(result.ok).toBe(false);
		expect(result.how).toContain("no field meaning_fr; fields: type, title, romaji");
	});

	it("ticks a kanji companion by its label", () => {
		expect(run<SetFieldResult>(setLabeledCheckSnippet("Create kanji note 食", true)).ok).toBe(true);
		expect(formRoot.querySelector<HTMLInputElement>("#k1")?.checked).toBe(true);
		expect(run<SetFieldResult>(setLabeledCheckSnippet("Create kanji note 飲", true)).how).toContain("toggles: Create kanji note 食");
	});

	it("focuses a field's input", () => {
		expect(run<boolean>(focusFieldSnippet("romaji"))).toBe(true);
		expect(run<boolean>(focusFieldSnippet("nope"))).toBe(false);
	});
});

describe("clickButtonSnippet / modalsSnippet / noticesSnippet", () => {
	it("clicks a form button by its label without the shortcut hint", () => {
		let created = 0;
		formRoot.querySelector(".mod-cta")?.addEventListener("click", () => created++);
		expect(run<ClickResult>(clickButtonSnippet("form", "Create"))).toEqual({ clicked: true, labels: ["Open existing", "Create anyway", "Verb", "Noun", "Cancel", "Create"] });
		expect(created).toBe(1);
	});

	it("clicks in the top modal and lists the labels when the label is missing", () => {
		html(`<div class="modal-container"><div class="modal"><div class="modal-title">Old</div><div class="modal-content"><button>Initialize</button></div></div></div>
			<div class="modal-container"><div class="modal"><div class="modal-title">Set up Manabi</div><div class="modal-content"><p>Manabi can create its folders.</p><button>Not now</button><button class="mod-cta">Initialize</button></div></div></div>`);
		const [first, top] = [...document.querySelectorAll(".modal-content button")].filter((b) => b.textContent === "Initialize");
		let hits = "";
		first?.addEventListener("click", () => (hits += "old"));
		top?.addEventListener("click", () => (hits += "top"));
		expect(run<ClickResult>(clickButtonSnippet("modal", "Initialize")).clicked).toBe(true);
		expect(hits).toBe("top");
		expect(run<ClickResult>(clickButtonSnippet("modal", "Create"))).toEqual({ clicked: false, labels: ["Not now", "Initialize"] });
		expect(run<ModalState[]>(modalsSnippet())).toEqual([
			{ kind: "modal", title: "Old", placeholder: "", text: "Initialize", buttons: ["Initialize"] },
			{ kind: "modal", title: "Set up Manabi", placeholder: "", text: "Manabi can create its folders.Not nowInitialize", buttons: ["Not now", "Initialize"] },
		]);
	});

	it("clicks inside a selector scope and reports no scope", () => {
		html(`<div class="setting-item"><button>Change</button></div>`);
		expect(run<ClickResult>(clickButtonSnippet({ selector: ".setting-item" }, "Change")).clicked).toBe(true);
		expect(run<ClickResult>(clickButtonSnippet({ selector: ".nothing" }, "Change"))).toEqual({ clicked: false, labels: [] });
		expect(run<ClickResult>(clickButtonSnippet("modal", "Change"))).toEqual({ clicked: false, labels: [] });
	});

	it("lists a SuggestModal prompt (no .modal, no title) with its placeholder", () => {
		html(`<div class="modal-container mod-dim"><div class="modal-bg"></div><div class="prompt"><div class="prompt-input-container"><input class="prompt-input" placeholder="Type to filter…"></div><div class="prompt-results"><div class="suggestion-item">Vocab</div><div class="suggestion-item">Kanji</div></div></div></div>`);
		expect(run<ModalState[]>(modalsSnippet())).toEqual([{ kind: "prompt", title: "", placeholder: "Type to filter…", text: "VocabKanji", buttons: [] }]);
	});

	it("reads notice texts", () => {
		html(`<div class="notice-container"><div class="notice">Created 食べる and 1 kanji note: 食.</div></div>`);
		expect(run<string[]>(noticesSnippet())).toEqual(["Created 食べる and 1 kanji note: 食."]);
	});
});

describe("autoLinksSnippet", () => {
	it("lists automatic links with their line marker and flags excluded ancestors", () => {
		html(`<div class="view-content"><div class="cm-content">
			<div class="cm-line">PLAIN <a class="internal-link mnb-auto-link" data-href="Vocab/学生">学生</a>です。</div>
			<div class="cm-line">INLINECODE <code><a class="internal-link mnb-auto-link" data-href="Vocab/学生">学生</a></code></div>
			<div class="cm-line">WIKILINK <a class="internal-link">学生</a></div>
		</div></div>`);
		expect(run(autoLinksSnippet(".view-content"))).toEqual([
			{ text: "学生", href: "Vocab/学生", marker: "PLAIN", inside: "" },
			{ text: "学生", href: "Vocab/学生", marker: "INLINECODE", inside: "code" },
		]);
		expect(run(autoLinksSnippet(".nothing"))).toEqual([]);
	});

	it("names an excluded ancestor with all its classes, split on whitespace", () => {
		html(`<div class="view-content"><div class="cm-line">X <span class="tag  mods	sss"><a class="mnb-auto-link" data-href="Vocab/学生">学生</a></span></div></div>`);
		const [link] = run<Array<{ inside: string }>>(autoLinksSnippet(".view-content"));
		expect(link?.inside).toBe("span.tag.mods.sss");
	});
});

describe("centerOfSnippet", () => {
	it("returns null for no match and a point for a match", () => {
		html(`<a class="x">link</a>`);
		Element.prototype.scrollIntoView ??= () => undefined;
		expect(run(centerOfSnippet(".none"))).toBeNull();
		expect(run(centerOfSnippet(".x"))).toEqual({ x: 0, y: 0 });
	});
});

describe("link probe", () => {
	it("counts hover-link triggers by source and link opens, then resets", () => {
		const opened: string[] = [];
		const workspace = {
			trigger: (_name: string, ..._args: unknown[]) => undefined,
			openLinkText: (link: string, _source: string) => void opened.push(link),
		};
		g.app = { workspace };
		run(installLinkProbeSnippet());
		run(installLinkProbeSnippet()); // idempotent: wraps once
		workspace.trigger("hover-link", { source: "manabi" });
		workspace.trigger("hover-link", { source: "preview" });
		workspace.trigger("hover-link", { source: "manabi" });
		workspace.trigger("layout-change");
		workspace.openLinkText("Vocab/学生", "Sample.md");
		const events = run<LinkEvents>(linkEventsSnippet());
		expect(events.hover).toEqual({ manabi: 2, preview: 1 });
		expect(events.opens.map((o) => o.linktext)).toEqual(["Vocab/学生"]);
		expect(opened).toEqual(["Vocab/学生"]);
		expect(run<LinkEvents>(linkEventsSnippet())).toEqual({ hover: {}, opens: [] });
	});

	it("reads empty counts before the probe is installed", () => {
		g.app = { workspace: {} };
		expect(run<LinkEvents>(linkEventsSnippet())).toEqual({ hover: {}, opens: [] });
	});
});

describe("captureDebugSnippet", () => {
	it("collects console.debug calls with the prefix while the expression runs, then restores console.debug", async () => {
		const original = console.debug;
		const seen = await run<Promise<unknown[]>>(
			captureDebugSnippet("[manabi]", `(async () => { console.debug("[manabi] syntax nodes", [{ name: "hmd-codeblock" }]); console.debug("other"); })()`),
		);
		expect(seen).toEqual([["[manabi] syntax nodes", [{ name: "hmd-codeblock" }]]]);
		expect(console.debug).toBe(original);
	});
});

describe("settings snippets", () => {
	it("activates a setting row by name: its button first, else the row", () => {
		html(`<div class="setting-item"><div class="setting-item-info"><div class="setting-item-name">Vocab</div></div><div class="setting-item-control"><button>Change</button></div></div>
			<div class="setting-item mod-clickable"><div class="setting-item-info"><div class="setting-item-name">Kanji</div></div></div>`);
		const hits: string[] = [];
		document.querySelector(".setting-item-control button")?.addEventListener("click", () => hits.push("vocab-button"));
		document.querySelectorAll(".setting-item")[1]?.addEventListener("click", () => hits.push("kanji-row"));
		expect(run<SettingRowClick>(clickSettingRowSnippet("Vocab"))).toEqual({ clicked: true, labels: ["Change"], matches: [""] });
		expect(run<SettingRowClick>(clickSettingRowSnippet("Kanji"))).toEqual({ clicked: true, labels: ["(row)"], matches: [""] });
		expect(hits).toEqual(["vocab-button", "kanji-row"]);
		expect(run<SettingRowClick>(clickSettingRowSnippet("Grammar"))).toEqual({ clicked: false, labels: ["Vocab", "Kanji"], matches: [] });
	});

	it("activates the row of the named group when another group has a row of the same name, and lists every match", () => {
		html(`<div class="setting-group"><div class="setting-item setting-item-heading"><div class="setting-item-name">Target order</div></div>
				<div class="setting-item"><div class="setting-item-info"><div class="setting-item-name">Vocab</div></div><div class="setting-item-control"><span class="clickable-icon">drag</span></div></div></div>
			<div class="setting-group"><div class="setting-item setting-item-heading"><div class="setting-item-name">Folders</div></div>
				<div class="setting-item mod-clickable"><div class="setting-item-info"><div class="setting-item-name">Vocab</div></div></div></div>`);
		const hits: string[] = [];
		document.querySelector(".clickable-icon")?.addEventListener("click", () => hits.push("drag-handle"));
		document.querySelectorAll(".setting-item.mod-clickable")[0]?.addEventListener("click", () => hits.push("folders-vocab"));
		expect(run<SettingRowClick>(clickSettingRowSnippet("Vocab", "Folders"))).toEqual({ clicked: true, labels: ["(row)"], matches: ["Target order", "Folders"] });
		expect(hits).toEqual(["folders-vocab"]);
		expect(run<SettingRowClick>(clickSettingRowSnippet("Vocab", "Templates"))).toEqual({ clicked: false, labels: ["Target order", "Vocab", "Folders", "Vocab"], matches: ["Target order", "Folders"] });
		expect(hits).toEqual(["folders-vocab"]);
	});

	it("types into the top modal's input with an input event", () => {
		html(`<div class="modal-container"><div class="modal"><input type="search"></div></div>`);
		const input = document.querySelector<HTMLInputElement>(".modal input");
		const seen: string[] = [];
		input?.addEventListener("input", () => seen.push(input.value));
		expect(run<boolean>(typeInModalSnippet("input[type=search]", "romaji-to-kana"))).toBe(true);
		expect(seen).toEqual(["romaji-to-kana"]);
		expect(run<boolean>(typeInModalSnippet("textarea", "x"))).toBe(false);
	});

	it("opens settings at Manabi's tab or the first tab", () => {
		const calls: string[] = [];
		g.app = { setting: { open: () => calls.push("open"), openTabById: (id: string) => calls.push(id) } };
		run(openSettingsSnippet("manabi"));
		run(openSettingsSnippet("first"));
		expect(calls).toEqual(["open", "manabi", "open"]);
	});
});

describe("workspaceStateSnippet", () => {
	it("reports modals, settings, the active leaf, all leaves, notices, body classes and the index state", () => {
		html(`<div class="modal-container mod-dim"><div class="modal mod-settings"><div class="modal-title">Settings</div></div></div><div class="notice">Saved</div>`);
		document.body.className = "theme-light is-mobile is-phone other";
		const settings = document.createElement("div");
		document.body.append(settings);
		const leaf = { view: { getViewType: () => "markdown", file: { path: "Notes/A.md" }, getMode: () => "preview" } };
		const form = { view: { getViewType: () => "manabi-form", file: null } };
		g.app = {
			workspace: { layoutReady: true, activeLeaf: leaf, iterateAllLeaves: (cb: (l: unknown) => void) => [leaf, form].forEach(cb) },
			setting: { containerEl: settings },
			plugins: { plugins: { manabi: { services: { index: { state: "building" } } } } },
		};
		expect(run<WorkspaceState>(workspaceStateSnippet())).toEqual({
			layoutReady: true,
			documents: 1,
			isMobile: { app: null, emulated: null },
			modals: [{ container: "modal-container mod-dim", modal: "modal mod-settings", title: "Settings" }],
			settingsOpen: true,
			active: { type: "markdown", file: "Notes/A.md", mode: "preview" },
			leaves: ["markdown:Notes/A.md", "manabi-form:"],
			notices: ["Saved"],
			body: ["theme-light", "is-mobile", "is-phone"],
			indexState: "building",
		});
		document.body.className = "";
	});

	it("works before Manabi or the settings exist", () => {
		g.app = { workspace: { layoutReady: false, activeLeaf: null }, plugins: { plugins: {} } };
		expect(run<WorkspaceState>(workspaceStateSnippet())).toMatchObject({ layoutReady: false, settingsOpen: false, active: null, leaves: [], indexState: null });
	});
});

describe("input event log", () => {
	it("records composition, key and input events on a form field in the capture phase", async () => {
		const input = formRoot.querySelector<HTMLInputElement>('[data-field="title"] input');
		input?.addEventListener("keydown", (e) => e.preventDefault());
		expect(run<boolean>(recordInputEventsSnippet("title"))).toBe(true);
		input?.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
		input?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true, cancelable: true }));
		input?.focus();
		expect(run<boolean>(endCompositionSnippet())).toBe(true);
		await Promise.resolve();
		expect(run<InputEventSeen[]>(inputEventsSnippet())).toEqual([
			{ type: "compositionstart", detail: "" },
			{ type: "document-keydown", detail: "Enter meta=true ctrl=false target=input" },
			{ type: "keydown", detail: "Enter composing=false keyCode=0 meta=true ctrl=false prevented=true" },
			{ type: "compositionend", detail: "食べる" },
		]);
	});

	it("is false for a field without an input and empty before recording", () => {
		delete (window as { __mnbInputLog?: unknown }).__mnbInputLog;
		expect(run<boolean>(recordInputEventsSnippet("type"))).toBe(false);
		expect(run<InputEventSeen[]>(inputEventsSnippet())).toEqual([]);
	});
});

describe("settings detection", () => {
	it("finds the settings by the settings object's container, a .mod-settings modal or the vertical tab layout", () => {
		g.app = { workspace: {} };
		expect(run<boolean>(SETTINGS_OPEN)).toBe(false);

		const container = html(`<div class="modal-container"><div class="modal mod-settings"><div class="vertical-tab-content"></div></div></div>`);
		expect(run<Element | null>(SETTINGS_ROOT)).toBe(container.querySelector(".modal-container"));
		container.remove();

		const tabs = html(`<div class="workspace-leaf"><div class="vertical-tab-content-container"></div></div>`);
		expect(run<Element | null>(SETTINGS_ROOT)).toBe(tabs.querySelector(".workspace-leaf"));
		tabs.remove();

		const own = document.createElement("section");
		document.body.append(own);
		g.app = { workspace: {}, setting: { containerEl: own } };
		expect(run<Element | null>(SETTINGS_ROOT)).toBe(own);
		expect(run<boolean>(SETTINGS_OPEN)).toBe(true);
	});

	it("looks into popout windows' documents", () => {
		const popout = otherDocument("popout");
		popout.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"></div></div>`;
		g.app = { workspace: { floatingSplit: { children: [{ doc: popout }] } } };
		expect(run<Element | null>(SETTINGS_ROOT)).toBe(popout.querySelector(".modal-container"));
	});

	it("closes the settings' own window too (Obsidian 1.15 desktop), but never the main one or a workspace popout", () => {
		const closedWindows: string[] = [];
		const settingsWindow = { closed: false, close: () => closedWindows.push("settings") };
		const doc = otherDocument("settings window", settingsWindow);
		doc.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"></div></div>`;
		g.app = { workspace: {}, setting: { containerEl: doc.querySelector(".modal-container"), close: () => undefined } };
		expect(run<boolean>(closeSettingsSnippet())).toBe(true);
		expect(closedWindows).toEqual(["settings"]);

		const popout = otherDocument("popout", { closed: false, close: () => closedWindows.push("popout") } as unknown as { closed: boolean });
		popout.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"></div></div>`;
		g.app = { workspace: { floatingSplit: { children: [{ doc: popout }] } }, setting: { containerEl: popout.querySelector(".modal-container"), close: () => undefined } };
		expect(run<boolean>(closeSettingsSnippet())).toBe(true);
		expect(closedWindows).toEqual(["settings"]);
	});

	it("closes open settings only", () => {
		const closed: string[] = [];
		g.app = { workspace: {}, setting: { close: () => closed.push("close") } };
		expect(run<boolean>(closeSettingsSnippet())).toBe(false);
		html(`<div class="modal-container"><div class="modal mod-settings"></div></div>`);
		expect(run<boolean>(closeSettingsSnippet())).toBe(true);
		expect(closed).toEqual(["close"]);
	});

	it("probes the settings object and the document for a failure message", () => {
		const settings = document.createElement("div");
		settings.className = "modal-container";
		g.app = { workspace: {}, setting: { containerEl: settings, isOpen: false, activeTab: "about" } };
		const probe = run<Record<string, unknown>>(settingsProbeSnippet());
		expect(probe).toMatchObject({ exists: true, flags: { isOpen: false, activeTab: "about" }, containerEl: { tag: "DIV", connected: false, mainDocument: true }, root: null });
		expect(probe["keys"]).toEqual(["containerEl", "isOpen", "activeTab"]);
		expect(Array.isArray(probe["bodyChildren"])).toBe(true);
	});

	it("names elements by all their classes, split on whitespace (not on the letter s)", () => {
		html(`<div class="modal-container mod-settings  is-shown"><div class="modal mod-settings"></div></div>`);
		g.app = { workspace: {}, setting: {} };
		const probe = run<{ root: string | null; bodyChildren: string[] }>(settingsProbeSnippet());
		expect(probe.root).toBe("div.modal-container.mod-settings.is-shown");
	});
});

describe("modKeydownSnippet", () => {
	it("dispatches Cmd or Ctrl + key on the focused element and reports whether a handler took it", () => {
		const input = formRoot.querySelector<HTMLInputElement>('[data-field="title"] input');
		const seen: string[] = [];
		input?.addEventListener("keydown", (e) => {
			seen.push(`${e.key} meta=${e.metaKey} ctrl=${e.ctrlKey}`);
			if (e.metaKey) e.preventDefault();
		});
		input?.focus();
		expect(run<boolean>(modKeydownSnippet("Enter", true))).toBe(true);
		expect(run<boolean>(modKeydownSnippet("Enter", false))).toBe(false);
		expect(seen).toEqual(["Enter meta=true ctrl=false", "Enter meta=false ctrl=true"]);
	});

	it("marks a key typed during a composition as an IME key (isComposing, keyCode 229)", () => {
		const input = formRoot.querySelector<HTMLInputElement>('[data-field="title"] input');
		const seen: string[] = [];
		input?.addEventListener("keydown", (e) => seen.push(`${String(e.isComposing)} ${e.keyCode}`));
		input?.focus();
		run(modKeydownSnippet("Enter", true, true));
		expect(seen).toEqual(["true 229"]);
	});
});

describe("settings search snippets", () => {
	/** The 1.15.0 search result markup (host run 4 probe). */
	const RESULTS = `<div class="setting-search-container"><div class="search-input-container"><input type="search" value="tag"></div></div>
		<div class="setting-search-results">
			<div class="setting-search-result-group">
				<div class="vertical-tab-nav-item setting-search-result-tab tappable"><div class="setting-search-result-tab-text"><div class="setting-search-result-tab-label">Other plugin</div></div></div>
				<div class="setting-search-result-group-items"><div class="vertical-tab-nav-item setting-search-result-item tappable">Tag root</div></div>
			</div>
			<div class="setting-search-result-group">
				<div class="vertical-tab-nav-item setting-search-result-tab tappable"><div class="setting-search-result-tab-text"><div class="setting-search-result-tab-label">Manabi</div></div></div>
				<div class="setting-search-result-group-items">
					<div class="vertical-tab-nav-item setting-search-result-item tappable">Tag root help</div>
					<div class="vertical-tab-nav-item setting-search-result-item tappable">Tag root</div>
				</div>
			</div>
		</div>`;

	it("chooses the exact hit in the Manabi group with click() or pointer and mouse events", () => {
		html(RESULTS);
		Element.prototype.scrollIntoView ??= () => undefined;
		const items = [...document.querySelectorAll(".setting-search-result-item")];
		const seen: string[] = [];
		items.forEach((el, i) => ["pointerdown", "mousedown", "click"].forEach((type) => el.addEventListener(type, () => seen.push(`${i}:${type}`))));

		const click = run<SearchResultClick>(activateSearchResultSnippet("Tag root", "click"));
		expect(click).toEqual({ clicked: true, seen: ["Manabi › Tag root"], mainDocument: true, center: { x: 0, y: 0 } });
		expect(seen).toEqual(["2:click"]);

		seen.length = 0;
		run(activateSearchResultSnippet("tag root", "pointer"));
		expect(seen).toEqual(["2:pointerdown", "2:mousedown", "2:click"]);
	});

	it("falls back to a starts-with hit and lists the hits when none matches", () => {
		html(RESULTS);
		Element.prototype.scrollIntoView ??= () => undefined;
		expect(run<SearchResultClick>(activateSearchResultSnippet("Tag root h", "click")).seen).toEqual(["Manabi › Tag root help"]);
		expect(run<SearchResultClick>(activateSearchResultSnippet("Romaji", "click"))).toEqual({
			clicked: false,
			seen: ["Other plugin › Tag root", "Manabi › Tag root help", "Manabi › Tag root"],
			mainDocument: false,
			center: null,
		});
	});

	it("sends keys to the search input and reports the hit marked selected", () => {
		html(RESULTS);
		const input = document.querySelector<HTMLInputElement>(".setting-search-container input");
		const items = [...document.querySelectorAll(".setting-search-result-item")];
		let index = -1;
		input?.addEventListener("keydown", (e) => {
			if (e.key !== "ArrowDown") return;
			items.forEach((el) => el.classList.remove("is-selected"));
			index++;
			items[index]?.classList.add("is-selected");
		});
		expect(run<SearchKeyResult>(searchKeySnippet("ArrowDown"))).toEqual({ sent: true, selected: "Tag root" });
		expect(run<SearchKeyResult>(searchKeySnippet("ArrowDown"))).toEqual({ sent: true, selected: "Tag root help" });
		expect(document.activeElement).toBe(input);
	});

	it("reports no search input", () => {
		expect(run<SearchKeyResult>(searchKeySnippet("Enter"))).toEqual({ sent: false, selected: null });
	});

	it("tells the active settings tab and whether the row is shown", () => {
		const root = html(`<div class="modal-container"><div class="modal mod-settings"><div class="vertical-tab-nav-item is-active">Manabi</div><div class="setting-item"><div class="setting-item-name">Tag root</div></div></div></div>`);
		g.app = { workspace: {}, setting: { containerEl: root.querySelector(".modal-container") } };
		expect(run<SettingShown>(settingShownSnippet("Tag root"))).toEqual({ tab: "Manabi", row: true });
		expect(run<SettingShown>(settingShownSnippet("Book folder pattern"))).toEqual({ tab: "Manabi", row: false });
	});

	it("probes the focused element and the search containers", () => {
		html(`<div class="setting-search"><input type="search" value="tag"></div>`);
		document.querySelector<HTMLInputElement>(".setting-search input")?.focus();
		const probe = run<{ active: string[]; containers: Array<{ el: string }> }>(settingsSearchProbeSnippet());
		expect(probe.active).toEqual(['input value="tag"']);
		expect(probe.containers.map((c) => c.el)).toEqual(["div.setting-search"]);
		html(`<svg class="search-icon"></svg>`);
		expect(run<{ containers: Array<{ el: string }> }>(settingsSearchProbeSnippet()).containers.map((c) => c.el)).toContain("svg.search-icon");
	});
});

describe("documents", () => {
	it("finds dialogs in the settings' own document", () => {
		const other = otherDocument("settings window");
		other.body.innerHTML = `<div class="modal-container"><div class="modal"><div class="modal-title">Change folder</div><button>Save</button></div></div>`;
		g.app = { workspace: {}, setting: { containerEl: other.body } };
		expect(run<ModalState[]>(modalsSnippet()).map((m) => m.title)).toEqual(["Change folder"]);
	});
});

const PROMPT = `<div class="modal-container mod-dim"><div class="modal-bg"></div><div class="prompt"><input class="prompt-input" placeholder="Type to filter…"><div class="prompt-results"></div></div></div>`;
const MODAL = `<div class="modal-container"><div class="modal-bg"></div><div class="modal"><div class="modal-title">Set up Manabi</div><div class="modal-content"></div></div></div>`;

describe("closing dialogs (openContainersSnippet / focusTopDialogSnippet / clickBackdropsSnippet)", () => {
	it("describes every container left, prompts by placeholder and other windows marked", () => {
		html(MODAL + PROMPT + `<div class="modal-container mod-odd"></div>`);
		const other = otherDocument("settings window");
		other.body.innerHTML = MODAL;
		g.app = { workspace: {}, setting: { containerEl: other.body } };
		expect(run<string[]>(openContainersSnippet())).toEqual([
			'modal "Set up Manabi" (modal-container)',
			'prompt "Type to filter…" (modal-container mod-dim)',
			"container (modal-container mod-odd)",
			'modal "Set up Manabi" (modal-container) in another window',
		]);
	});

	it("reports nothing to close", () => {
		expect(run<string[]>(openContainersSnippet())).toEqual([]);
		expect(run<EscapeTarget>(focusTopDialogSnippet())).toEqual({ found: false, main: true, focused: "" });
		expect(run<number>(clickBackdropsSnippet())).toBe(0);
	});

	it("focuses the top prompt's input, so a CDP Escape reaches the SuggestModal", () => {
		html(MODAL + PROMPT);
		expect(run<EscapeTarget>(focusTopDialogSnippet())).toEqual({ found: true, main: true, focused: "input" });
		expect(document.activeElement).toBe(document.querySelector(".prompt-input"));
	});

	it("focuses a modal without input itself", () => {
		html(MODAL);
		expect(run<EscapeTarget>(focusTopDialogSnippet())).toMatchObject({ found: true, focused: "modal" });
		expect(document.activeElement).toBe(document.querySelector(".modal"));
	});

	it("dispatches Escape itself in another window, which a CDP key press does not reach", () => {
		const other = otherDocument("settings window");
		other.body.innerHTML = PROMPT;
		g.app = { workspace: {}, setting: { containerEl: other.body } };
		const keys: string[] = [];
		other.addEventListener("keydown", (e) => keys.push(e.key));
		expect(run<EscapeTarget>(focusTopDialogSnippet())).toEqual({ found: true, main: false, focused: "input" });
		expect(keys).toEqual(["Escape"]);
	});

	it("clicks every backdrop, top first", () => {
		html(MODAL + PROMPT);
		const order: string[] = [];
		document.querySelectorAll(".modal-bg").forEach((bg, i) => bg.addEventListener("click", () => order.push(i === 0 ? "modal" : "prompt")));
		expect(run<number>(clickBackdropsSnippet())).toBe(2);
		expect(order).toEqual(["prompt", "modal"]);
	});

	it("skips the document of a closed window (it keeps its elements)", () => {
		const closed = otherDocument("closed settings window", { closed: true });
		closed.body.innerHTML = MODAL;
		g.app = { workspace: {}, setting: { containerEl: closed.body } };
		expect(run<string[]>(openContainersSnippet())).toEqual([]);
		expect(run<ModalState[]>(modalsSnippet())).toEqual([]);
	});
});

describe("themes (applyThemeSnippet / themeProbeSnippet)", () => {
	it("switches the body classes of every window and reports the API it used", () => {
		const other = otherDocument("settings window");
		const calls: string[] = [];
		g.app = { workspace: {}, setting: { containerEl: other.body }, changeTheme: (name: string) => calls.push(name) };
		expect(run<string>(applyThemeSnippet("dark"))).toBe("app.changeTheme");
		expect(calls).toEqual(["obsidian"]);
		for (const body of [document.body, other.body]) expect([body.classList.contains("theme-dark"), body.classList.contains("theme-light")]).toEqual([true, false]);
		g.app = { workspace: {} };
		expect(run<string>(applyThemeSnippet("light"))).toBe("body classes");
		expect(document.body.classList.contains("theme-light")).toBe(true);
	});

	it("probes the main window's classes and the first opaque background", () => {
		html(`<div class="workspace" style="background-color: rgba(0, 0, 0, 0)"></div>`);
		document.body.className = "theme-dark";
		document.body.style.backgroundColor = "rgb(30, 30, 30)";
		expect(run(themeProbeSnippet())).toEqual({ dark: true, light: false, background: "rgb(30, 30, 30)" });
		document.querySelector<HTMLElement>(".workspace")?.style.setProperty("background-color", "rgb(250, 250, 250)");
		expect(run(themeProbeSnippet())).toMatchObject({ background: "rgb(250, 250, 250)" });
		document.body.style.backgroundColor = "";
	});

	it("probes the marked window when one is marked", () => {
		const other = otherDocument("settings window");
		other.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"></div></div>`;
		other.body.className = "theme-light";
		g.app = { workspace: {}, setting: { containerEl: other.querySelector(".modal-container") } };
		document.body.className = "theme-dark";
		expect(run<MarkResult>(markWindowSnippet("t1", "capture"))).toMatchObject({ where: "other" });
		expect(run(themeProbeSnippet())).toMatchObject({ dark: false, light: true });
	});
});

describe("window marks (markWindowSnippet / unmarkWindowSnippet)", () => {
	it("marks the main window when settings and dialogs are there", () => {
		html(`<div class="modal-container"><div class="modal mod-settings"></div></div>`);
		g.app = { workspace: {} };
		expect(run<MarkResult>(markWindowSnippet("t1", "capture"))).toEqual({ where: "main", title: document.title });
		expect(document.documentElement.getAttribute(CAPTURE_MARK)).toBe("t1");
	});

	it("marks the settings' own window, for the screenshot and the close", () => {
		const view = { closed: false };
		const other = otherDocument("Settings", view);
		other.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"></div></div>`;
		g.app = { workspace: {}, setting: { containerEl: other.querySelector(".modal-container") } };
		expect(run<MarkResult>(markWindowSnippet("t2", "settings"))).toEqual({ where: "other", title: "Settings" });
		expect(other.documentElement.getAttribute(CAPTURE_MARK)).toBe("t2");
		expect(document.documentElement.hasAttribute(CAPTURE_MARK)).toBe(false);
		expect(run<boolean>(unmarkWindowSnippet())).toBe(true);
		expect(other.documentElement.hasAttribute(CAPTURE_MARK)).toBe(false);
	});

	it("tells a closed, hidden or emptied settings window from one that still shows the settings", () => {
		const view = { closed: false };
		const other = otherDocument("Settings", view);
		other.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"></div></div>`;
		const setting = { containerEl: other.querySelector(".modal-container") };
		g.app = { workspace: {}, setting };
		run(markWindowSnippet("t5", "settings"));
		expect(run(markedSettingsWindowSnippet())).toBe("open");
		// Obsidian 1.15 may keep the window and only move the settings out of it.
		other.body.innerHTML = "";
		expect(run(markedSettingsWindowSnippet())).toBe("empty");
		Object.defineProperty(other, "visibilityState", { get: () => "hidden" });
		expect(run(markedSettingsWindowSnippet())).toBe("hidden");
		view.closed = true;
		expect(run(markedSettingsWindowSnippet())).toBe("closed");
		run(unmarkWindowSnippet());
		expect(run(markedSettingsWindowSnippet())).toBe("closed");
	});

	it("marks a popout that holds the top dialog for a capture", () => {
		const popout = otherDocument("popout");
		popout.body.innerHTML = `<div class="modal-container"><div class="modal"></div></div>`;
		g.app = { workspace: { floatingSplit: { children: [{ doc: popout }] } } };
		expect(run<MarkResult>(markWindowSnippet("t3", "capture")).where).toBe("other");
		expect(run<MarkResult>(markWindowSnippet("t3", "settings")).where).toBe("none");
	});

	it("reports no settings to mark", () => {
		g.app = { workspace: {} };
		expect(run<MarkResult>(markWindowSnippet("t4", "settings"))).toEqual({ where: "none", title: "" });
		expect(run(markedSettingsWindowSnippet())).toBe("closed");
	});
});

describe("capture fitting (scrollOverflowSnippet / scrollScrollerSnippet / twoFramesSnippet)", () => {
	type Box = { top: number; bottom: number };
	/** jsdom has no layout: give an element the box and sizes a browser would. */
	function layout(el: Element | null, box: Box, sizes: { scroll?: number; client?: number } = {}): void {
		if (el === null) throw new Error("no element");
		el.getBoundingClientRect = () => ({ top: box.top, bottom: box.bottom, left: 0, right: 100, width: 100, height: box.bottom - box.top, x: 0, y: box.top, toJSON: () => ({}) });
		if (sizes.scroll !== undefined) Object.defineProperty(el, "scrollHeight", { get: () => sizes.scroll });
		if (sizes.client !== undefined) Object.defineProperty(el, "clientHeight", { get: () => sizes.client });
	}

	it("measures only the page shown: not the main list still laid out beside it (sub-page slide), nor hidden or transparent content", () => {
		// Obsidian 1.15 desktop keeps the main settings list in the DOM while a sub-page (Templates) slides in.
		const root = html(`<div class="vertical-tab-content" style="overflow-y: auto"><div class="old-page"><div class="setting-item-name">Tag root</div></div><div class="new-page"><div class="setting-item-name">Kanji</div><span class="hidden" style="visibility: hidden">x</span><span class="faded" style="opacity: 0">y</span></div></div>`);
		const rect = (el: Element | null, left: number, top: number, bottom: number): void => {
			if (el === null) throw new Error("no element");
			el.getBoundingClientRect = () => ({ top, bottom, left, right: left + 700, width: 700, height: bottom - top, x: left, y: top, toJSON: () => ({}) });
		};
		const scroller = root.querySelector(".vertical-tab-content");
		rect(scroller, 0, 0, 800);
		Object.defineProperty(scroller, "clientHeight", { get: () => 800 });
		Object.defineProperty(scroller, "scrollHeight", { get: () => 4300 });
		rect(root.querySelector(".old-page .setting-item-name"), -700, 4200, 4263); // slid out to the left
		rect(root.querySelector(".new-page .setting-item-name"), 0, 700, 720);
		rect(root.querySelector(".hidden"), 0, 2000, 2020);
		rect(root.querySelector(".faded"), 0, 3000, 3020);
		expect(run<ScrollOverflow>(scrollOverflowSnippet()).scrollers[0]?.content).toBe(720);
	});

	it("clips content to an inner scrolling pane: the Template updates dialog's diff does not run past the modal", () => {
		const root = html(`<div class="modal" style="overflow: auto"><div class="modal-content"><p class="head">Kanji</p><div class="mnb-diff mnb-diff-scroll" style="overflow: auto"><div class="line first">a</div><div class="line last">z</div></div><button>Update</button></div></div>`);
		const rect = (el: Element | null, top: number, bottom: number): void => {
			if (el === null) throw new Error("no element");
			el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 600, width: 600, height: bottom - top, x: 0, y: top, toJSON: () => ({}) });
		};
		const modal = root.querySelector(".modal");
		rect(modal, 100, 600);
		Object.defineProperty(modal, "clientHeight", { get: () => 500 });
		rect(root.querySelector(".modal-content"), 100, 600);
		rect(root.querySelector(".head"), 120, 140);
		rect(root.querySelector(".mnb-diff"), 150, 390); // max-height 240
		rect(root.querySelector(".line.first"), 150, 170);
		rect(root.querySelector(".line.last"), 990, 1010); // far down inside the diff's own scroll area
		rect(root.querySelector("button"), 400, 430);
		const probe = run<ScrollOverflow>(scrollOverflowSnippet());
		expect(probe.scrollers.map((sc) => [sc.el, sc.content, sc.clips])).toEqual([
			["div.modal", 330, true],
			["div.modal-content", 330, false],
		]);
	});

	it("measures the real content, not the scroll-past-end padding after it", () => {
		const root = html(`<div class="view-content" style="overflow-y: auto"><div class="markdown-preview-sizer"><p>first</p><p class="last">last line</p><div class="mod-footer"></div></div></div>`);
		const scroller = root.querySelector(".view-content");
		layout(scroller, { top: 100, bottom: 860 }, { scroll: 2400, client: 760 });
		layout(root.querySelector(".markdown-preview-sizer"), { top: 100, bottom: 2500 }); // padded far past the text
		layout(root.querySelector("p"), { top: 120, bottom: 140 });
		layout(root.querySelector(".last"), { top: 1300, bottom: 1320 });
		layout(root.querySelector(".mod-footer"), { top: 1320, bottom: 2400 });
		const probe = run<ScrollOverflow>(scrollOverflowSnippet());
		expect(probe.viewport).toBe(window.innerHeight);
		expect(probe.scrollers).toEqual([{ el: "div.view-content", index: 0, content: 1220, client: 760, scrollable: true, clips: true, parent: null }]);
		expect(scroller?.getAttribute(SCROLLER_MARK)).toBe("0");
	});

	it("counts media and form controls, measures from the scrolled top, and skips hidden scrollers", () => {
		const root = html(`<div class="vertical-tab-content" style="overflow-y: scroll"><img><input></div><div class="modal"><span>fits</span></div><div class="view-content" hidden><p>hidden tab</p></div>`);
		const list = root.querySelector(".vertical-tab-content") as HTMLElement;
		list.scrollTop = 0;
		Object.defineProperty(list, "scrollTop", { get: () => 300, set: () => undefined });
		layout(list, { top: 0, bottom: 700 }, { scroll: 2000, client: 700 });
		layout(root.querySelector("img"), { top: 100, bottom: 400 });
		layout(root.querySelector("input"), { top: 1400, bottom: 1430 }); // 1430 below the visible top, scrolled by 300
		layout(root.querySelector(".modal"), { top: 0, bottom: 400 }, { client: 400 });
		layout(root.querySelector(".modal span"), { top: 20, bottom: 40 });
		g.__mnbLaidOut = (el: Element) => !el.closest("[hidden]");
		const probe = run<ScrollOverflow>(scrollOverflowSnippet());
		expect(probe.scrollers).toEqual([
			{ el: "div.vertical-tab-content", index: 0, content: 1730, client: 700, scrollable: true, clips: true, parent: null },
			{ el: "div.modal", index: 1, content: 40, client: 400, scrollable: false, clips: false, parent: null },
		]);
	});

	it("counts boxes with a background or border, progress bars and details, but not CodeMirror's structure", () => {
		const root = html(`<div class="view-content" style="overflow-y: auto"><div class="cm-gutters" style="background-color: rgb(20, 20, 20)"></div><div class="swatch" style="background-color: rgb(200, 0, 0)"></div><div class="framed" style="border-bottom: 1px solid red"></div><progress></progress><details></details><div class="clear" style="background-color: rgba(0, 0, 0, 0)"></div></div>`);
		const scroller = root.querySelector(".view-content");
		layout(scroller, { top: 0, bottom: 500 }, { scroll: 9000, client: 500 });
		layout(root.querySelector(".cm-gutters"), { top: 0, bottom: 9000 });
		layout(root.querySelector(".clear"), { top: 0, bottom: 8000 });
		const bottoms: Array<[string, number]> = [[".swatch", 600], [".framed", 700], ["progress", 800], ["details", 900]];
		for (const [selector, bottom] of bottoms) {
			layout(root.querySelector(selector), { top: bottom - 10, bottom });
			expect(run<ScrollOverflow>(scrollOverflowSnippet()).scrollers[0]?.content, selector).toBe(bottom);
			root.querySelector(selector)?.remove();
		}
	});

	it("counts CodeMirror lines not rendered yet: scroll height without the scroll-past-end padding", () => {
		const root = html(`<div class="cm-scroller" style="overflow-y: auto; padding-bottom: 10px"><div class="cm-sizer"><div class="cm-contentContainer"><div class="cm-content" style="padding-bottom: 400px"><div class="cm-line">first</div></div></div></div></div>`);
		layout(root.querySelector(".cm-scroller"), { top: 0, bottom: 800 }, { scroll: 5410, client: 800 });
		layout(root.querySelector(".cm-line"), { top: 0, bottom: 20 });
		expect(run<ScrollOverflow>(scrollOverflowSnippet()).scrollers[0]?.content).toBe(5000);
	});

	it("counts Reading view content by its sizer without the padding below it", () => {
		const root = html(`<div class="markdown-preview-view" style="overflow-y: auto"><div class="markdown-preview-sizer" style="padding-bottom: 300px"><p>first</p></div></div>`);
		layout(root.querySelector(".markdown-preview-view"), { top: 50, bottom: 850 }, { scroll: 3000, client: 800 });
		layout(root.querySelector(".markdown-preview-sizer"), { top: 50, bottom: 3050 });
		layout(root.querySelector("p"), { top: 60, bottom: 80 });
		expect(run<ScrollOverflow>(scrollOverflowSnippet()).scrollers[0]?.content).toBe(2700);
	});

	it("names each scroller's nearest measured parent, and numbers them only after measuring; unmark removes the numbers", () => {
		const root = html(`<div class="view-content"><div class="cm-scroller"><span>x</span></div></div><div class="modal"><span>y</span></div>`);
		const probe = run<ScrollOverflow>(scrollOverflowSnippet());
		expect(probe.scrollers.map((sc) => [sc.el, sc.parent])).toEqual([["div.view-content", null], ["div.cm-scroller", 0], ["div.modal", null]]);
		expect([...root.querySelectorAll(`[${SCROLLER_MARK}]`)].map((el) => el.getAttribute(SCROLLER_MARK))).toEqual(["0", "1", "2"]);
		run(unmarkWindowSnippet());
		expect(root.querySelectorAll(`[${SCROLLER_MARK}]`)).toHaveLength(0);
	});

	it("measures in the marked window (the settings' own window)", () => {
		const other = otherDocument("Settings");
		other.body.innerHTML = `<div class="modal-container"><div class="modal mod-settings"><div class="vertical-tab-content"><p>list</p></div></div></div>`;
		layout(other.querySelector(".vertical-tab-content"), { top: 0, bottom: 600 }, { client: 600 });
		layout(other.querySelector(".mod-settings"), { top: 0, bottom: 600 }, { client: 600 });
		layout(other.querySelector("p"), { top: 1400, bottom: 1500 });
		g.app = { workspace: {}, setting: { containerEl: other.querySelector(".modal-container") } };
		html(`<div class="view-content"><p>main</p></div>`);
		run<MarkResult>(markWindowSnippet("t5", "capture"));
		expect(run<ScrollOverflow>(scrollOverflowSnippet()).scrollers.map((sc) => [sc.el, sc.content])).toEqual([
			["div.modal.mod-settings", 1500],
			["div.vertical-tab-content", 1500],
		]);
	});

	it("scrolls the scroller it numbered, and reports one that is gone", () => {
		html(`<div class="view-content" style="overflow-y: auto"><p>x</p></div>`);
		run<ScrollOverflow>(scrollOverflowSnippet());
		expect(run<number | null>(scrollScrollerSnippet(0, 640))).toBe(640);
		expect(document.querySelector<HTMLElement>(".view-content")?.scrollTop).toBe(640);
		expect(run<number | null>(scrollScrollerSnippet(5, 10))).toBeNull();
	});

	it("counts running finite animations of the capture window (none in jsdom)", () => {
		expect(run<number>(runningAnimationsSnippet())).toBe(0);
		const finite = { playState: "running", effect: { getComputedTiming: () => ({ iterations: 1 }) } };
		const blink = { playState: "running", effect: { getComputedTiming: () => ({ iterations: Number.POSITIVE_INFINITY }) } };
		const done = { playState: "finished", effect: { getComputedTiming: () => ({ iterations: 1 }) } };
		Object.defineProperty(document, "getAnimations", { configurable: true, value: () => [finite, blink, done] });
		try {
			expect(run<number>(runningAnimationsSnippet())).toBe(1);
		} finally {
			delete (document as { getAnimations?: unknown }).getAnimations;
		}
	});

	it("waits two animation frames", async () => {
		await expect(run<Promise<boolean>>(twoFramesSnippet())).resolves.toBe(true);
	});
});

describe("settingsLayoutSnippet", () => {
	const STYLE = `.vertical-tab-content { max-width: 700px; margin-left: auto; margin-right: auto; padding-left: 12px }
	@media (min-width: 1px) { .vertical-tab-content .setting-item { padding-left: 4px } }
	.unrelated { max-width: 1px }
	.vertical-tab-content { color: red }`;

	function settings(): HTMLElement {
		const root = html(`<style id="obsidian-app-css">${STYLE}</style><div class="modal-container"><div class="modal mod-settings"><div class="vertical-tab-nav-item is-active">Manabi</div><div class="vertical-tab-content"><div class="mnb-settings"><div class="setting-item"><div class="setting-item-name">Tag root</div></div></div></div></div></div>`);
		g.app = { workspace: {}, setting: { containerEl: root.querySelector(".modal-container") } };
		return root;
	}

	it("reports the content column and its first row: box, computed spacing and the rules that set it, with their stylesheet", () => {
		const root = settings();
		const content = root.querySelector(".vertical-tab-content");
		if (content) content.getBoundingClientRect = () => ({ left: 735, width: 700, top: 0, bottom: 0, right: 1435, height: 0, x: 735, y: 0, toJSON: () => ({}) });
		const layout = run<SettingsLayout>(settingsLayoutSnippet());
		expect(layout.tab).toBe("Manabi");
		expect(layout.elements.map((e) => e.role)).toEqual(["content", "first child", "first row"]);
		const [col, child, row] = layout.elements;
		expect(col).toMatchObject({ el: "div.vertical-tab-content", left: 735, width: 700, maxWidth: "700px", paddingLeft: "12px" });
		expect(col?.rules).toEqual([{ selector: ".vertical-tab-content", props: { "max-width": "700px", "margin-left": "auto", "margin-right": "auto", "padding-left": "12px" }, source: "style#obsidian-app-css" }]);
		expect(child?.el).toBe("div.mnb-settings");
		expect(row?.rules).toEqual([{ selector: ".vertical-tab-content .setting-item", props: { "padding-left": "4px" }, source: "style#obsidian-app-css (@media (min-width: 1px))" }]);
	});

	it("tells a stylesheet whose rules cannot be read, and reports no settings", () => {
		settings();
		const sheet = document.styleSheets[0];
		if (sheet) Object.defineProperty(sheet, "cssRules", { get: () => { throw new Error("SecurityError"); } });
		const layout = run<SettingsLayout>(settingsLayoutSnippet());
		expect(layout.unreadable).toEqual(["style#obsidian-app-css"]);
		expect(layout.elements[0]?.rules).toEqual([]);
		document.body.innerHTML = "";
		g.app = { workspace: {} };
		expect(run<SettingsLayout>(settingsLayoutSnippet())).toEqual({ tab: "", elements: [], unreadable: [] });
	});
});

describe("MANABI_TAB_SHOWN", () => {
	const settings = (nav: string, body: string): void => {
		const root = html(`<div class="modal-container"><div class="modal mod-settings"><div class="vertical-tab-nav-item is-active">${nav}</div><div class="vertical-tab-content">${body}</div></div></div>`);
		g.app = { workspace: {}, setting: { containerEl: root.querySelector(".modal-container") } };
	};

	it("is false on a core tab, although it has setting rows", () => {
		settings("General", `<div class="setting-item"><div class="setting-item-name">Language</div></div>`);
		expect(run<boolean>(MANABI_TAB_SHOWN)).toBe(false);
	});

	it("is true on Manabi's tab, by its header row or its tab name", () => {
		settings("General", `<div class="setting-item mnb-settings-header"></div><div class="setting-item">Tag root</div>`);
		expect(run<boolean>(MANABI_TAB_SHOWN)).toBe(true);
		document.body.innerHTML = "";
		settings("Manabi", `<div class="setting-item">Tag root</div>`);
		expect(run<boolean>(MANABI_TAB_SHOWN)).toBe(true);
	});

	it("is false before the rows are rendered and with no settings open", () => {
		settings("Manabi", "");
		expect(run<boolean>(MANABI_TAB_SHOWN)).toBe(false);
		document.body.innerHTML = "";
		g.app = { workspace: {} };
		expect(run<boolean>(MANABI_TAB_SHOWN)).toBe(false);
	});
});

describe("templateRowsSnippet", () => {
	it("reads each template row's label, status class and button; a loading row has no status", () => {
		const root = html(`<div class="modal-container"><div class="modal mod-settings"><div class="vertical-tab-content">
			<div class="setting-item"><div class="setting-item-name">Kanji</div><div class="setting-item-control"><span class="mnb-template-status mnb-template-status-update">update available</span><button>Open</button></div></div>
			<div class="setting-item"><div class="setting-item-name">Chapter</div><div class="setting-item-control"><span class="mnb-template-status mnb-template-status-missing">missing</span><button>Restore</button></div></div>
			<div class="setting-item"><div class="setting-item-name">Home</div><div class="setting-item-control"><span class="mnb-template-status">…</span></div></div>
			<div class="setting-item"><div class="setting-item-name">Validate templates</div><div class="setting-item-control"><button>Validate templates</button></div></div>
		</div></div></div>`);
		g.app = { workspace: {}, setting: { containerEl: root.querySelector(".modal-container") } };
		expect(run(templateRowsSnippet())).toEqual([
			{ name: "Kanji", status: "update", button: "Open" },
			{ name: "Chapter", status: "missing", button: "Restore" },
			{ name: "Home", status: "", button: "" },
		]);
	});

	it("is empty without settings", () => {
		g.app = { workspace: {} };
		expect(run(templateRowsSnippet())).toEqual([]);
	});
});

describe("floatingNavOverlapSnippet (Obsidian's floating navigation bar over the form footer)", () => {
	const rect = (el: Element | null, x: number, y: number, width: number, height: number): void => {
		if (el === null) throw new Error("no element");
		el.getBoundingClientRect = () => ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON: () => ({}) });
	};

	function footer(): void {
		const actions = formRoot.querySelector(".mnb-form-actions");
		const [cancel, create] = [...(actions?.querySelectorAll("button") ?? [])];
		rect(cancel ?? null, 200, 780, 80, 44);
		rect(create ?? null, 290, 780, 90, 44);
	}

	it("selects Obsidian's mobile bottom navbar, floating or not", () => {
		const bar = html(`<div class="mobile-navbar mod-raised"></div>`).querySelector(".mobile-navbar");
		expect(document.querySelector(FLOATING_NAV)).toBe(bar);
		document.body.classList.add("is-floating-nav");
		expect(document.querySelector(FLOATING_NAV)).toBe(bar);
	});

	it("names the footer buttons the bar covers", () => {
		document.body.classList.add("is-floating-nav");
		const nav = html(`<div class="mobile-navbar mod-raised"></div>`).querySelector(".mobile-navbar");
		rect(nav, 37, 770, 316, 48);
		footer();
		const result = run<NavOverlap>(floatingNavOverlapSnippet());
		expect(result.nav).toEqual({ x: 37, y: 770, width: 316, height: 48 });
		expect(result.overlapping.map((o) => o.label)).toEqual(["Cancel", "Create"]);
	});

	it("is clear when the footer sits above the bar, and when there is no bar", () => {
		document.body.classList.add("is-floating-nav");
		const nav = html(`<div class="mobile-navbar mod-raised"></div>`).querySelector(".mobile-navbar");
		rect(nav, 37, 830, 316, 48);
		footer();
		expect(run<NavOverlap>(floatingNavOverlapSnippet()).overlapping).toEqual([]);
		nav?.remove();
		expect(run<NavOverlap>(floatingNavOverlapSnippet())).toEqual({ nav: null, overlapping: [] });
	});
});

describe("region rects (regionRectSnippet)", () => {
	/** jsdom has no layout: give an element the box a browser would. */
	function place(el: Element | null, left: number, top: number, right: number, bottom: number): void {
		if (el === null) throw new Error("no element");
		el.getBoundingClientRect = () => ({ x: left, y: top, left, top, right, bottom, width: right - left, height: bottom - top, toJSON: () => ({}) });
	}

	/** The settings' own window, marked for the capture, holding `markup`. */
	function settingsWindow(markup: string): Document {
		const other = otherDocument("Settings");
		other.body.innerHTML = markup;
		g.__mnbMarked = other;
		return other;
	}

	const heading = (name: string) => `<div class="setting-item setting-item-heading"><div class="setting-item-info"><div class="setting-item-name">${name}</div></div><div class="setting-item-control"></div></div>`;
	const row = (id: string) => `<div class="setting-item" id="${id}"><div class="setting-item-name">${id}</div></div>`;

	it("measures a selector in the captured window's document, rounded outward", () => {
		html(`<div class="mnb-form-actions"></div>`);
		place(document.querySelector(".mnb-form-actions"), 0, 0, 50, 50);
		const other = settingsWindow(`<div class="mnb-form-actions"></div>`);
		place(other.querySelector(".mnb-form-actions"), 10.6, 20.2, 310.1, 170.9);
		expect(run<Box | null>(regionRectSnippet(".mnb-form-actions"))).toEqual({ x: 10, y: 20, width: 301, height: 151 });
	});

	it("measures in the main window while no window is marked", () => {
		const el = html(`<div class="mnb-target-box"></div>`).querySelector(".mnb-target-box");
		place(el, 5, 6, 105, 56);
		expect(run<Box | null>(regionRectSnippet(".mnb-target-box"))).toEqual({ x: 5, y: 6, width: 100, height: 50 });
	});

	it("is null when the element is absent or has no size", () => {
		const other = settingsWindow(`<div class="empty"></div>`);
		place(other.querySelector(".empty"), 10, 10, 10, 40);
		expect(run<Box | null>(regionRectSnippet(".missing"))).toBeNull();
		expect(run<Box | null>(regionRectSnippet(".empty"))).toBeNull();
	});

	it("spans a settings group from its heading to the next heading of the same level", () => {
		const other = settingsWindow(`<div class="vertical-tab-content">
			<div class="setting-group" id="g1">${heading("Notes")}<div class="setting-items">${row("a1")}${row("a2")}</div></div>
			<div class="setting-group" id="g2">${heading("Flashcards")}<div class="setting-items">${row("b1")}</div></div>
		</div>`);
		const [h1, h2] = [...other.querySelectorAll(".setting-item-heading")];
		place(other.querySelector("#g1"), 30.4, 0.6, 630.2, 200.1);
		place(h1 ?? null, 30.4, 0.6, 630.2, 40);
		place(other.querySelector("#a1"), 30.4, 40, 630.2, 120);
		place(other.querySelector("#a2"), 30.4, 120, 630.2, 200.1);
		place(other.querySelector("#g2"), 30.4, 220, 630.2, 400);
		place(h2 ?? null, 30.4, 220, 630.2, 260);
		place(other.querySelector("#b1"), 30.4, 260, 630.2, 400);
		expect(run<Box | null>(regionRectSnippet({ heading: "Notes" }))).toEqual({ x: 30, y: 0, width: 601, height: 201 });
		expect(run<Box | null>(regionRectSnippet({ heading: "Flashcards" }))).toEqual({ x: 30, y: 220, width: 601, height: 180 });
	});

	it("spans flat headings to the next one of the same level, keeping deeper headings inside", () => {
		const other = settingsWindow(`<div class="vertical-tab-content">
			${heading("Templates")}${row("t1")}
			<div class="setting-group" id="sub">${heading("Kanji")}<div class="setting-items">${row("k1")}</div></div>
			${heading("Advanced")}${row("x1")}
		</div>`);
		const [templates, kanji, advanced] = [...other.querySelectorAll(".setting-item-heading")];
		place(templates ?? null, 0, 0, 600, 40);
		place(other.querySelector("#t1"), 0, 40, 600, 100);
		place(other.querySelector("#sub"), 0, 110, 600, 250);
		place(kanji ?? null, 0, 110, 600, 150);
		place(other.querySelector("#k1"), 0, 150, 600, 250);
		place(advanced ?? null, 0, 260, 600, 300);
		place(other.querySelector("#x1"), 0, 300, 600, 360);
		expect(run<Box | null>(regionRectSnippet({ heading: "Templates" }))).toEqual({ x: 0, y: 0, width: 600, height: 250 });
		expect(run<Box | null>(regionRectSnippet({ heading: "Advanced" }))).toEqual({ x: 0, y: 260, width: 600, height: 100 });
	});

	it("is null for a heading the captured window does not show", () => {
		settingsWindow(`<div class="vertical-tab-content">${heading("Notes")}</div>`);
		expect(run<Box | null>(regionRectSnippet({ heading: "Nowhere" }))).toBeNull();
		expect(run<Box | null>(regionRectSnippet({ heading: "Notes" }))).toBeNull(); // not laid out: no size
	});

	it("takes a following group that does not start with a heading whole, headings inside it included (Display's line order)", () => {
		const other = settingsWindow(`<div class="vertical-tab-content">
			<div class="setting-group" id="g1">${heading("Display")}<div class="setting-items">${row("d1")}</div></div>
			<div class="setting-group" id="g2"><div class="setting-items">${row("help")}${heading("Sentence line order")}${row("ja")}${row("en")}</div></div>
			<div class="setting-group" id="g3">${heading("Folders")}<div class="setting-items">${row("f1")}</div></div>
		</div>`);
		const [display, order, folders] = [...other.querySelectorAll(".setting-item-heading")];
		place(other.querySelector("#g1"), 0, 0, 600, 100);
		place(display ?? null, 0, 0, 600, 40);
		place(other.querySelector("#d1"), 0, 40, 600, 100);
		place(other.querySelector("#g2"), 0, 120, 600, 400);
		place(other.querySelector("#help"), 0, 120, 600, 180);
		place(order ?? null, 0, 180, 600, 220);
		place(other.querySelector("#ja"), 0, 220, 600, 300);
		place(other.querySelector("#en"), 0, 300, 600, 380);
		place(other.querySelector("#g3"), 0, 420, 600, 500);
		place(folders ?? null, 0, 420, 600, 460);
		place(other.querySelector("#f1"), 0, 460, 600, 500);
		expect(run<Box | null>(regionRectSnippet({ heading: "Display" }))).toEqual({ x: 0, y: 0, width: 600, height: 400 });
		expect(run<Box | null>(regionRectSnippet({ heading: "Folders" }))).toEqual({ x: 0, y: 420, width: 600, height: 80 });
	});

	it("with `through`, runs on to the end of that later heading's section", () => {
		const other = settingsWindow(`<div class="vertical-tab-content">
			<div class="setting-group" id="g1">${heading("Display")}<div class="setting-items">${row("d1")}</div></div>
			<div class="setting-group" id="g2"><div class="setting-items">${row("help")}</div></div>
			<div class="setting-group" id="g3">${heading("Sentence line order")}<div class="setting-items">${row("ja")}</div></div>
			<div class="setting-group" id="g4"><div class="setting-items">${row("icon")}</div></div>
			<div class="setting-group" id="g5">${heading("Folders")}<div class="setting-items">${row("f1")}</div></div>
		</div>`);
		const [display, order, folders] = [...other.querySelectorAll(".setting-item-heading")];
		place(other.querySelector("#g1"), 0, 0, 600, 100);
		place(display ?? null, 0, 0, 600, 40);
		place(other.querySelector("#d1"), 0, 40, 600, 100);
		place(other.querySelector("#g2"), 0, 120, 600, 180);
		place(other.querySelector("#help"), 0, 120, 600, 180);
		place(other.querySelector("#g3"), 0, 200, 600, 300);
		place(order ?? null, 0, 200, 600, 240);
		place(other.querySelector("#ja"), 0, 240, 600, 300);
		place(other.querySelector("#g4"), 0, 320, 600, 360);
		place(other.querySelector("#icon"), 0, 320, 600, 360);
		place(other.querySelector("#g5"), 0, 400, 600, 500);
		place(folders ?? null, 0, 400, 600, 440);
		place(other.querySelector("#f1"), 0, 440, 600, 500);
		expect(run<Box | null>(regionRectSnippet({ heading: "Display" }))).toEqual({ x: 0, y: 0, width: 600, height: 180 });
		expect(run<Box | null>(regionRectSnippet({ heading: "Display", through: "Sentence line order" }))).toEqual({ x: 0, y: 0, width: 600, height: 360 });
		expect(run<Box | null>(regionRectSnippet({ heading: "Display", through: "Nowhere" }))).toBeNull();
	});
});

describe("editor line regions (regionRectSnippet with editorLines)", () => {
	/** A CodeMirror view of `lines`, each 20 px high from `documentTop`, its content column 100–700 px. */
	function editor(lines: string[], documentTop: number): void {
		const contentDOM = document.createElement("div");
		contentDOM.getBoundingClientRect = () => ({ x: 100, y: 0, left: 100, top: 0, right: 700, bottom: 0, width: 600, height: 0, toJSON: () => ({}) });
		const starts = lines.map((_, i) => lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0));
		const doc = { lines: lines.length, line: (n: number) => ({ number: n, from: starts[n - 1] ?? 0, text: lines[n - 1] ?? "" }) };
		const lineBlockAt = (pos: number) => {
			const i = starts.filter((s) => s <= pos).length - 1;
			return { top: i * 20, bottom: i * 20 + 20 };
		};
		const cm = { state: { doc }, lineBlockAt, documentTop, contentDOM };
		g.app = { workspace: { activeLeaf: { view: { editor: { cm } } } } };
	}

	const NOTE = ["# Word", "", "Some text above.", "", "## Flashcard", "word:=:meaning", "", ""];

	it("spans the lines from the one with the text (and `before` lines above) to the last non-empty line, padded", () => {
		editor(NOTE, 50);
		// Lines 3–6 (0-based 2–5): 40–120 below documentTop 50, padded 12 px.
		expect(run<Box | null>(regionRectSnippet({ editorLines: { from: "## Flashcard", before: 2 } }))).toEqual({ x: 88, y: 78, width: 624, height: 104 });
		expect(run<Box | null>(regionRectSnippet({ editorLines: { from: "## Flashcard", before: 0 } }))).toEqual({ x: 88, y: 118, width: 624, height: 64 });
	});

	it("is null without the line or without an editor", () => {
		editor(NOTE, 50);
		expect(run<Box | null>(regionRectSnippet({ editorLines: { from: "## Nowhere", before: 2 } }))).toBeNull();
		g.app = { workspace: { activeLeaf: { view: {} } } };
		expect(run<Box | null>(regionRectSnippet({ editorLines: { from: "## Flashcard", before: 2 } }))).toBeNull();
	});
});

describe("the clean state (cleanStateSnippet / undoCleanStateSnippet)", () => {
	const styles = (doc: Document) => doc.querySelectorAll(`style[${CLEAN_STATE_MARK}]`);

	afterEach(() => {
		delete g.__mnbMarked;
		run(undoCleanStateSnippet());
	});

	it("adds one style hiding the caret, tooltips, hover popovers and notices, and blurs the active element", () => {
		const input = html(`<input id="focused"><div class="notice-container"><div class="notice">Saved</div></div><div class="tooltip">Tip</div><div class="popover hover-popover"></div>`).querySelector("input");
		input?.focus();
		expect(document.activeElement).toBe(input);
		expect(run<boolean>(cleanStateSnippet())).toBe(true);
		run(cleanStateSnippet());
		expect(styles(document)).toHaveLength(1);
		expect(document.activeElement).not.toBe(input);
		const css = styles(document)[0]?.textContent ?? "";
		expect(css).toMatch(/caret-color: transparent/);
		for (const selector of [".notice", ".tooltip", ".popover.hover-popover"]) {
			const el = document.querySelector(selector);
			expect(el && getComputedStyle(el).display, selector).toBe("none");
		}
		expect(getComputedStyle(input as Element).display).not.toBe("none");
	});

	it("hides the status bar only when asked (clipped shots), also when the style is already there", () => {
		const bar = html(`<div class="status-bar">1 backlink</div>`).querySelector(".status-bar") as Element;
		run(cleanStateSnippet());
		expect(getComputedStyle(bar).display).not.toBe("none");
		run(cleanStateSnippet({ hideStatusBar: true }));
		expect(styles(document)).toHaveLength(1);
		expect(getComputedStyle(bar).display).toBe("none");
		run(cleanStateSnippet({ hideStatusBar: false }));
		expect(getComputedStyle(bar).display).not.toBe("none");
	});

	it("always hides Spaced Repetition's due count, which changes from day to day (README shots keep the status bar)", () => {
		const bar = html(`<div class="status-bar"><div class="status-bar-item plugin-obsidian-spaced-repetition">240 card(s) due</div><div class="status-bar-item">1 backlink</div></div>`);
		const [due, backlinks] = [...bar.querySelectorAll(".status-bar-item")] as Element[];
		run(cleanStateSnippet());
		expect(getComputedStyle(due!).display).toBe("none");
		expect(getComputedStyle(backlinks!).display).not.toBe("none");
	});

	it("puts the style into the captured window, and the undo removes it", () => {
		const other = otherDocument("Settings");
		g.__mnbMarked = other;
		run(cleanStateSnippet());
		expect(styles(other)).toHaveLength(1);
		expect(styles(document)).toHaveLength(0);
		expect(run<boolean>(undoCleanStateSnippet())).toBe(true);
		expect(styles(other)).toHaveLength(0);
	});
});

// ── Ambiguous automatic links (spec 005, #46) ─────────────────────────

const AMBIGUOUS_DOM = `<div class="view-content"><div class="markdown-preview-view">
	<p>田中<span class="mnb-ambiguous-group"><a class="mnb-auto-link mnb-ambiguous" role="link" tabindex="0" aria-label="さん, 3 targets" data-href="Vocab/さん" style="color: rgb(1, 2, 3); border-bottom: 3px double rgb(1, 2, 3)">さん</a><span class="mnb-target-numbers" aria-hidden="true">[<a class="internal-link" href="Vocab/さん" data-href="Vocab/さん" tabindex="-1">1</a>|<a class="internal-link" href="Grammar/〜さん" data-href="Grammar/〜さん" tabindex="-1">2</a>]</span></span>は先生です。</p>
	<p><a class="internal-link mnb-auto-link" href="Kanji/山" data-href="Kanji/山">山</a>に登りました。</p>
	<p><a class="mnb-auto-link mnb-ambiguous" role="link" tabindex="0" aria-label="かみ, 2 targets" data-href="Vocab/神">かみ</a></p>
</div></div>`;

describe("ambiguousLinksSnippet", () => {
	it("lists ambiguous anchors with their name, primary target, focusability and target numbers; single-target links are left out", () => {
		html(AMBIGUOUS_DOM);
		expect(run<AmbiguousLinkSeen[]>(ambiguousLinksSnippet(".markdown-preview-view"))).toEqual([
			{ text: "さん", href: "Vocab/さん", label: "さん, 3 targets", role: "link", tabindex: "0", hasHref: false, internal: false, numbers: "[1|2]", numberHrefs: ["Vocab/さん", "Grammar/〜さん"] },
			{ text: "かみ", href: "Vocab/神", label: "かみ, 2 targets", role: "link", tabindex: "0", hasHref: false, internal: false, numbers: null, numberHrefs: [] },
		]);
		expect(run(ambiguousLinksSnippet(".nothing"))).toEqual([]);
	});
});

describe("linkStyleSnippet", () => {
	it("reads the computed underline and colour of the first visible match and leaves no probe behind", () => {
		html(AMBIGUOUS_DOM);
		const style = run<LinkStyle | null>(linkStyleSnippet("a.mnb-ambiguous"));
		expect(style).toMatchObject({ borderBottomStyle: "double", borderBottomWidth: "3px", color: "rgb(1, 2, 3)" });
		expect(typeof style?.linkColor).toBe("string");
		expect(document.querySelectorAll("[data-mnb-color-probe]")).toHaveLength(0);
		expect(run(linkStyleSnippet(".none"))).toBeNull();
	});
});

const STRIP_DOM = `<div class="mnb-target-strip" style="position: fixed; top: 10px; left: 20px; z-index: 30">
	<a class="mnb-target-entry" data-href="Vocab/さん"><span class="mnb-target-entry-number">1</span>さん <span class="mnb-target-entry-kind">· vocab</span></a><a class="mnb-target-entry" data-href="Grammar/〜さん"><span class="mnb-target-entry-number">2</span>〜さん <span class="mnb-target-entry-kind">· grammar</span></a>
</div>`;

describe("targetStripSnippet", () => {
	it("reads the visible strip's entries as number, title, kind and link text", () => {
		html(STRIP_DOM);
		const strip = run<TargetStripSeen>(targetStripSnippet());
		expect(strip.shown).toBe(true);
		expect(strip.entries).toEqual([
			{ number: "1", title: "さん", kind: "vocab", href: "Vocab/さん" },
			{ number: "2", title: "〜さん", kind: "grammar", href: "Grammar/〜さん" },
		]);
		expect(strip.zIndex).toBe("30");
		expect(strip.rect).toMatchObject({ width: 0, height: 0 });
	});

	it("reports no strip when none is in the document (hidden strips are detached)", () => {
		expect(run<TargetStripSeen>(targetStripSnippet())).toEqual({ shown: false, entries: [], rect: null, zIndex: "" });
	});
});

describe("stripEntriesLayoutSnippet", () => {
	it("reads each entry's row, ellipsis styles and overflow", () => {
		html(STRIP_DOM);
		const [first, second] = [...document.querySelectorAll<HTMLElement>(".mnb-target-entry")];
		if (first === undefined || second === undefined) throw new Error("no entries");
		first.style.cssText = "white-space: nowrap; text-overflow: ellipsis; overflow: hidden";
		Object.defineProperties(first, { scrollWidth: { value: 400 }, clientWidth: { value: 254 } });
		second.getBoundingClientRect = () => ({ x: 0, y: 30.4, width: 60, height: 18, left: 0, top: 30.4, right: 60, bottom: 48.4, toJSON: () => ({}) }) as DOMRect;
		expect(run<StripEntryLayout[]>(stripEntriesLayoutSnippet())).toEqual([
			{ href: "Vocab/さん", top: 0, textOverflow: "ellipsis", whiteSpace: "nowrap", overflows: true },
			{ href: "Grammar/〜さん", top: 30, textOverflow: expect.any(String) as string, whiteSpace: expect.any(String) as string, overflows: false },
		]);
	});

	it("reads nothing without a strip", () => {
		expect(run(stripEntriesLayoutSnippet())).toEqual([]);
	});
});

describe("hoverPopoversSnippet", () => {
	it("lists visible hover popovers with their text and box", () => {
		html(`<div class="popover hover-popover"><div class="markdown-embed"><h1>〜さん</h1>
<p>polite</p></div></div><div class="popover">not a hover</div>`);
		expect(run<PopoverSeen[]>(hoverPopoversSnippet())).toEqual([{ text: "〜さん polite", rect: { x: 0, y: 0, width: 0, height: 0 }, zIndex: "" }]);
	});
});

describe("menuSnippet", () => {
	it("reads the item titles of the visible menu, or null without one", () => {
		expect(run(menuSnippet())).toBeNull();
		html(`<div class="menu"><div class="menu-scroll"><div class="menu-item"><div class="menu-item-icon"></div><div class="menu-item-title">1 さん · vocab</div></div><div class="menu-separator"></div><div class="menu-item"><div class="menu-item-title">2 山 · kanji</div></div></div></div>`);
		expect(run<MenuSeen>(menuSnippet())).toEqual({ items: ["1 さん · vocab", "2 山 · kanji"], rect: { x: 0, y: 0, width: 0, height: 0 }, count: 1 });
	});

	it("counts the visible menus, so a menu stacked on another shows", () => {
		html(`<div class="menu"><div class="menu-item"><div class="menu-item-title">old</div></div></div><div class="menu"><div class="menu-item"><div class="menu-item-title">top</div></div></div>`);
		expect(run<MenuSeen>(menuSnippet())).toMatchObject({ items: ["top"], count: 2 });
	});
});

describe("keymapTopSnippet / recordKeysSnippet / keysSeenSnippet", () => {
	afterEach(() => {
		delete g.app;
	});

	it("lists the keys of the top keymap scope of the active window and how many scopes lie below it", () => {
		const top = { keys: [{ key: "ArrowUp" }, { key: "Escape" }, { key: null }] };
		g.app = { keymap: { getWindowStack: (win: Window) => (win === window ? { scope: top, prevScopes: [{}, {}] } : null) } };
		expect(run<KeymapTop>(keymapTopSnippet())).toEqual({ keys: ["ArrowUp", "Escape", null], below: 2 });
	});

	it("reports no keymap without the internal stack", () => {
		g.app = { keymap: {} };
		expect(run(keymapTopSnippet())).toBeNull();
	});

	it("records the keydowns that reach the window, with their target and whether they were handled", () => {
		html(`<p><a id="word" tabindex="0">さん</a></p>`);
		const word = document.getElementById("word") as HTMLElement;
		expect(run<boolean>(recordKeysSnippet())).toBe(true);
		word.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		const handled = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		handled.preventDefault();
		document.body.dispatchEvent(handled);
		expect(run<KeySeen[]>(keysSeenSnippet())).toEqual([
			{ key: "Escape", target: "a", defaultPrevented: false },
			{ key: "Enter", target: "body", defaultPrevented: true },
		]);
		// Reading stops the recording.
		word.dispatchEvent(new KeyboardEvent("keydown", { key: "x", bubbles: true }));
		expect(run<KeySeen[]>(keysSeenSnippet())).toEqual([]);
	});
});

describe("clearNoticesSnippet", () => {
	it("removes the notices on screen and resolves to how many", () => {
		html(`<div class="notice-container"><div class="notice">No automatic link at the cursor.</div><div class="notice">Other</div></div>`);
		expect(run<number>(clearNoticesSnippet())).toBe(2);
		expect(run<string[]>(noticesSnippet())).toEqual([]);
	});
});

describe("activeElementSnippet", () => {
	it("names the focused element with its accessible name", () => {
		html(AMBIGUOUS_DOM);
		document.querySelector<HTMLElement>("a.mnb-ambiguous")?.focus();
		expect(run<FocusSeen>(activeElementSnippet())).toEqual({ name: "a.mnb-auto-link.mnb-ambiguous", label: "さん, 3 targets", text: "さん" });
	});
});

describe("hoverSourceSnippet", () => {
	it("reads a registered hover link source from Obsidian's object or a Map, null when missing", () => {
		g.app = { workspace: { hoverLinkSources: { "manabi-targets": { display: "Manabi link targets", defaultMod: false } } } };
		expect(run(hoverSourceSnippet("manabi-targets"))).toEqual({ display: "Manabi link targets", defaultMod: false });
		expect(run(hoverSourceSnippet("other"))).toBeNull();
		g.app = { workspace: { hoverLinkSources: new Map([["manabi-targets", { display: "X", defaultMod: true }]]) } };
		expect(run(hoverSourceSnippet("manabi-targets"))).toEqual({ display: "X", defaultMod: true });
		g.app = { workspace: {} };
		expect(run(hoverSourceSnippet("manabi-targets"))).toBeNull();
	});
});

describe("dispatchScrollSnippet", () => {
	it("fires a scroll event on the first visible match, seen by capture listeners on the document", () => {
		html(`<div class="markdown-preview-view"><p>x</p></div>`);
		const seen: string[] = [];
		const listener = (e: Event) => seen.push((e.target as Element).className);
		document.addEventListener("scroll", listener, true);
		try {
			expect(run(dispatchScrollSnippet(".markdown-preview-view"))).toBe(true);
			expect(run(dispatchScrollSnippet(".none"))).toBe(false);
		} finally {
			document.removeEventListener("scroll", listener, true);
		}
		expect(seen).toEqual(["markdown-preview-view"]);
	});
});

describe("boxOfSnippet", () => {
	it("reads the box of the index-th visible match in any window without scrolling it into view, null when none", () => {
		html(STRIP_DOM);
		let scrolled = false;
		Element.prototype.scrollIntoView = () => {
			scrolled = true;
		};
		expect(run(boxOfSnippet(".mnb-target-entry", 1))).toEqual({ x: 0, y: 0, width: 0, height: 0 });
		expect(run(boxOfSnippet(".mnb-target-entry", 2))).toBeNull();
		expect(scrolled).toBe(false);
	});
});

describe("word layout (wordLayoutSnippet / wrapWordSnippet / unwrapWordSnippet / centerInScrollerSnippet)", () => {
	const WORD_DOM = `<div class="markdown-preview-view"><p id="para">田中<a class="mnb-auto-link mnb-ambiguous">さん</a>は先生です。</p></div>`;
	const rect = (x: number, y: number) => ({ x, y, width: 20, height: 18, left: x, top: y, right: x + 20, bottom: y + 18, toJSON: () => ({}) }) as DOMRect;

	it("reads the word's line boxes and the window size; null without a match", () => {
		html(WORD_DOM);
		const word = document.querySelector("a.mnb-ambiguous") as HTMLElement;
		word.getClientRects = () => [rect(700, 300), rect(10, 330)] as unknown as DOMRectList;
		const seen = run<{ lines: Box[]; viewport: { width: number; height: number } } | null>(wordLayoutSnippet("a.mnb-ambiguous"));
		expect(seen?.lines).toEqual([
			{ x: 700, y: 300, width: 20, height: 18 },
			{ x: 10, y: 330, width: 20, height: 18 },
		]);
		expect(seen?.viewport).toEqual({ width: window.innerWidth, height: window.innerHeight });
		expect(run(wordLayoutSnippet(".none"))).toBeNull();
	});

	it("narrows the word's paragraph to end inside the word, marks it, and restores it", () => {
		html(WORD_DOM);
		const para = document.getElementById("para") as HTMLElement;
		para.style.width = "";
		expect(run<{ lines: number; width: string } | null>(wrapWordSnippet("a.mnb-ambiguous"))).toMatchObject({ lines: 0, width: "0px", computed: { width: "0px", wordBreak: "break-all" } });
		// Important, so a theme's width on the paragraph cannot win; any character may end the line.
		expect(para.style.getPropertyValue("width")).toBe("0px");
		expect(para.style.getPropertyPriority("width")).toBe("important");
		expect(para.style.getPropertyValue("max-width")).toBe("0px");
		expect(para.style.getPropertyValue("word-break")).toBe("break-all");
		expect(para.hasAttribute("data-mnb-wrapped")).toBe(true);
		expect(run(unwrapWordSnippet())).toBe(1);
		expect(para.getAttribute("style")).toBe("");
		expect(para.hasAttribute("data-mnb-wrapped")).toBe(false);
		expect(run(wrapWordSnippet(".none"))).toBeNull();
	});

	it("narrows the paragraph below the word's width but wider than one of its characters, so each line holds one character", () => {
		html(WORD_DOM);
		const word = document.querySelector("a.mnb-ambiguous") as HTMLElement;
		// さん laid out as in Obsidian 1.15 (live run 2026-12-04): 29.56 px wide, 14.78 px per character.
		word.getBoundingClientRect = () => ({ ...rect(829, 300), width: 29.5625 }) as DOMRect;
		const seen = run<{ width: string } | null>(wrapWordSnippet("a.mnb-ambiguous"));
		expect(seen?.width).toBe("18px");
		run(unwrapWordSnippet());
	});

	it("scrolls the word to the middle of its scroller and reports the scroller's offset; null without a match", () => {
		html(WORD_DOM);
		const calls: unknown[] = [];
		const word = document.querySelector("a.mnb-ambiguous") as HTMLElement;
		word.scrollIntoView = (arg?: boolean | ScrollIntoViewOptions) => void calls.push(arg);
		(document.querySelector(".markdown-preview-view") as HTMLElement).scrollTop = 0;
		expect(run(centerInScrollerSnippet("a.mnb-ambiguous"))).toEqual({ scrollTop: 0 });
		expect(calls).toEqual([{ block: "center" }]);
		expect(run(centerInScrollerSnippet(".none"))).toBeNull();
	});
});

describe("editor and workspace snippets of the ambiguous-link tests", () => {
	/** A fake Markdown view on `path` whose editor holds `lines`, with the calls the snippets make recorded. */
	function fakeView(path: string, lines: string[], mode: "source" | "preview" = "source") {
		const calls: unknown[][] = [];
		let cursor = { line: 0, ch: 0 };
		let focused = false;
		const starts = () => lines.map((_, i) => lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0));
		const contentDOM = { blur: () => { focused = false; calls.push(["blur"]); } };
		const cm = {
			compositionStarted: false,
			contentDOM,
			state: { doc: { line: (n: number) => { if (n < 1 || n > lines.length) throw new RangeError(`no line ${n}`); return { from: starts()[n - 1] ?? 0 }; } } },
			coordsAtPos: (pos: number) => ({ left: pos * 10, right: pos * 10 + 10, top: 5, bottom: 25 }),
		};
		const editor = {
			cm,
			focus: () => { focused = true; calls.push(["focus"]); },
			hasFocus: () => focused,
			setCursor: (pos: { line: number; ch: number }) => { cursor = pos; calls.push(["setCursor", pos]); },
			getCursor: () => cursor,
			getLine: (n: number) => lines[n] ?? "",
			setLine: (n: number, text: string) => { lines[n] = text; },
			replaceRange: (text: string, from: { line: number; ch: number }, to?: { line: number; ch: number }) => {
				const line = lines[from.line] ?? "";
				lines[from.line] = line.slice(0, from.ch) + text + line.slice((to ?? from).ch);
			},
			scrollIntoView: (range: unknown, center: boolean) => calls.push(["scrollIntoView", range, center]),
		};
		const view = { file: { path }, editor, getMode: () => mode, previewMode: { applyScroll: (line: number) => calls.push(["applyScroll", line]) } };
		const leaf = { view, detached: false, detach() { this.detached = true; } };
		return { leaf, lines, calls, cm };
	}

	function install(active: ReturnType<typeof fakeView>, others: ReturnType<typeof fakeView>[] = []) {
		const all = [active, ...others];
		g.app = { workspace: { activeLeaf: active.leaf, getLeavesOfType: (type: string) => (type === "markdown" ? all.map((v) => v.leaf).filter((l) => l.detached === false) : []) } };
	}

	it("setCursorSnippet focuses the active editor and sets the cursor (ch 0 by default)", () => {
		const v = fakeView("a.md", ["one", "two"]);
		install(v);
		expect(run<boolean>(setCursorSnippet(1, 2))).toBe(true);
		expect(run<boolean>(setCursorSnippet(0))).toBe(true);
		expect(v.calls).toEqual([["focus"], ["setCursor", { line: 1, ch: 2 }], ["focus"], ["setCursor", { line: 0, ch: 0 }]]);
	});

	it("leavesOnSnippet counts and closeLeavesOnSnippet detaches the Markdown leaves on a path, quotes kept as data", () => {
		const odd = `a "b".md`;
		const a = fakeView(odd, []);
		const b = fakeView(odd, []);
		const c = fakeView("c.md", []);
		install(a, [b, c]);
		expect(run<number>(leavesOnSnippet(odd))).toBe(2);
		expect(run<number>(leavesOnSnippet("none.md"))).toBe(0);
		expect(run<boolean>(closeLeavesOnSnippet(odd))).toBe(true);
		expect([a.leaf.detached, b.leaf.detached, c.leaf.detached]).toEqual([true, true, false]);
		expect(run<number>(leavesOnSnippet(odd))).toBe(0);
	});

	it("cursorLineOnSnippet reads the cursor line of the first leaf on a path; null when none", () => {
		const v = fakeView("d.md", ["x", "y"]);
		install(fakeView("other.md", []), [v]);
		v.leaf.view.editor.setCursor({ line: 1, ch: 0 });
		expect(run<number | null>(cursorLineOnSnippet("d.md"))).toBe(1);
		expect(run<number | null>(cursorLineOnSnippet("none.md"))).toBeNull();
	});

	it("coordsAtSnippet reads the screen coordinates of line/ch (0-based) in the active editor; null for a missing line", () => {
		const v = fakeView("a.md", ["abc", "田中さん"]);
		install(v);
		// Line 1 starts at offset 4; ch 2 is offset 6.
		expect(run(coordsAtSnippet(1, 2))).toEqual({ left: 60, bottom: 25 });
		expect(run(coordsAtSnippet(9, 0))).toBeNull();
	});

	it("insertAtLineSnippet / undoInsertAtLineSnippet add text at a line start and remove it only when the line is that text", () => {
		const v = fakeView("a.md", ["one", ""]);
		install(v);
		expect(run<boolean>(insertAtLineSnippet(1, "x"))).toBe(true);
		expect(v.lines).toEqual(["one", "x"]);
		expect(run<boolean>(undoInsertAtLineSnippet(1, "x"))).toBe(true);
		expect(v.lines).toEqual(["one", ""]);
		v.lines[1] = "xy";
		expect(run<boolean>(undoInsertAtLineSnippet(1, "x"))).toBe(false);
		expect(v.lines).toEqual(["one", "xy"]);
	});

	it("restoreLineSnippet sets a changed line back and reports whether it holds the wanted text", () => {
		const v = fakeView("a.md", ["one", "たべ山です"]);
		install(v);
		expect(run<boolean>(restoreLineSnippet(1, "山です"))).toBe(true);
		expect(v.lines).toEqual(["one", "山です"]);
		expect(run<boolean>(restoreLineSnippet(1, "山です"))).toBe(true);
	});

	it("scrollToLineSnippet scrolls the editor to the line, or the preview in Reading view", () => {
		const live = fakeView("a.md", ["a", "b"]);
		install(live);
		expect(run<boolean>(scrollToLineSnippet(1))).toBe(true);
		expect(live.calls).toEqual([["scrollIntoView", { from: { line: 1, ch: 0 }, to: { line: 1, ch: 0 } }, true]]);
		const reading = fakeView("a.md", ["a", "b"], "preview");
		install(reading);
		expect(run<boolean>(scrollToLineSnippet(1))).toBe(true);
		expect(reading.calls).toEqual([["applyScroll", 1]]);
	});

	it("editorComposingSnippet reads CodeMirror's composition flag; refocusEditorSnippet blurs then focuses the editor", () => {
		const v = fakeView("a.md", []);
		install(v);
		expect(run<boolean>(editorComposingSnippet())).toBe(false);
		v.cm.compositionStarted = true;
		expect(run<boolean>(editorComposingSnippet())).toBe(true);
		expect(run<boolean>(refocusEditorSnippet())).toBe(true);
		expect(v.calls).toEqual([["blur"], ["focus"]]);
		expect(run<boolean>(editorHasFocusSnippet())).toBe(true);
		g.app = { workspace: { activeLeaf: null } };
		expect(run<boolean>(editorComposingSnippet())).toBe(false);
		expect(run<boolean>(editorHasFocusSnippet())).toBe(false);
	});

	it("resetTargetsSnippet hides the strip and removes hover popovers; works without the plugin", () => {
		html(`<div class="popover hover-popover">a</div><div class="popover hover-popover">b</div><div class="popover other">c</div>`);
		const hidden: string[] = [];
		g.app = { workspace: {}, plugins: { plugins: { manabi: { targets: { hideStrip: () => hidden.push("hide") } } } } };
		expect(run<boolean>(resetTargetsSnippet())).toBe(true);
		expect(hidden).toEqual(["hide"]);
		expect(document.querySelectorAll(".popover.hover-popover")).toHaveLength(0);
		expect(document.querySelectorAll(".popover")).toHaveLength(1);
		g.app = { workspace: {}, plugins: { plugins: {} } };
		expect(run<boolean>(resetTargetsSnippet())).toBe(true);
	});

	it("focusSnippet focuses the first match; false when none", () => {
		html(`<a id="w" tabindex="0">さん</a>`);
		expect(run<boolean>(focusSnippet("#w"))).toBe(true);
		expect(document.activeElement?.id).toBe("w");
		expect(run<boolean>(focusSnippet(".none"))).toBe(false);
	});

	it("executeCommandSnippet returns what executeCommandById returns", () => {
		const ran: string[] = [];
		g.app = { workspace: {}, commands: { executeCommandById: (id: string) => (ran.push(id), id === "manabi:ok") } };
		expect(run<boolean>(executeCommandSnippet("manabi:ok"))).toBe(true);
		expect(run<boolean>(executeCommandSnippet("manabi:off"))).toBe(false);
		expect(ran).toEqual(["manabi:ok", "manabi:off"]);
	});

	it("commandAvailabilitySnippet asks the editor check with checking=true, runs nothing and reports the palette list", () => {
		const calls: unknown[][] = [];
		const editor = { id: "editor" };
		const view = { editor, getViewType: () => "markdown", getMode: () => "preview" };
		const command = { id: "manabi:show", editorCheckCallback: (...args: unknown[]) => (calls.push(args), false) };
		g.app = { workspace: { activeEditor: view }, commands: { findCommand: () => command, listCommands: () => [command] } };
		expect(run<CommandAvailability>(commandAvailabilitySnippet("manabi:show"))).toEqual({ editorCheck: false, listed: true, active: { type: "markdown", mode: "preview", hasEditor: true } });
		expect(calls).toEqual([[true, editor, view]]);
		g.app = { workspace: { activeEditor: null }, commands: { findCommand: () => command, listCommands: () => [] } };
		expect(run<CommandAvailability>(commandAvailabilitySnippet("manabi:show"))).toEqual({ editorCheck: null, listed: false, active: null });
	});
});

describe("word type snippets (spec 006)", () => {
	it("lists automatic links with word type, name, description, custom colour and plain class, and flags typed elements that are not links", () => {
		html(`<div class="markdown-preview-view manabi-plain">
			<p>VERB <a class="internal-link mnb-auto-link" data-href="Vocab/食べる" data-mnb-word-type="verb" aria-description="verb" style="--mnb-word-type-color: #aa3300; border-bottom: 1px dotted rgb(170, 51, 0)">食べます</a>。</p>
			<p>DISAGREE <a class="mnb-auto-link mnb-ambiguous" data-href="Vocab/帰る" aria-label="かえる, 2 targets" title="x" style="border-bottom: 3px double rgb(1, 2, 3)">かえる</a></p>
			<p>LEGEND <span data-mnb-word-type="noun">noun</span></p>
		</div>`);
		const seen = run<WordTypeLinksSeen>(wordTypeLinksSnippet(".markdown-preview-view"));
		expect(seen.links.map(({ color: _c, linkColor: _l, linkHoverColor: _h, textColor: _t, backgrounds: _b, ...rest }) => rest)).toEqual([
			{ text: "食べます", marker: "VERB", wordType: "verb", label: null, description: "verb", hasTitle: false, ambiguous: false, customColor: "#aa3300", borderBottomColor: "rgb(170, 51, 0)", borderBottomStyle: "dotted", plain: true, inCallout: false },
			{ text: "かえる", marker: "DISAGREE", wordType: null, label: "かえる, 2 targets", description: null, hasTitle: true, ambiguous: true, customColor: "", borderBottomColor: "rgb(1, 2, 3)", borderBottomStyle: "double", plain: true, inCallout: false },
		]);
		expect(typeof seen.links[0]?.linkColor).toBe("string");
		expect(typeof seen.links[0]?.linkHoverColor).toBe("string");
		expect(typeof seen.links[0]?.textColor).toBe("string");
		expect(seen.strays).toEqual(["span"]);
		expect(document.querySelectorAll("[data-mnb-color-probe]")).toHaveLength(0);
		expect(run<WordTypeLinksSeen>(wordTypeLinksSnippet(".none"))).toEqual({ links: [], strays: [] });
	});

	it("reads the background of a link and each ancestor, innermost first, and marks links inside a callout", () => {
		html(`<div class="markdown-preview-view" style="background-color: rgb(255, 255, 255)">
			<div class="callout" data-callout="note" style="background-color: rgba(8, 109, 221, 0.1)"><div class="callout-content">
				<p>VERB <a class="internal-link mnb-auto-link" data-mnb-word-type="verb" aria-description="verb">食べます</a></p>
			</div></div>
		</div>`);
		const [link] = run<WordTypeLinksSeen>(wordTypeLinksSnippet(".markdown-preview-view")).links;
		expect(link?.inCallout).toBe(true);
		const chain = [...(link?.backgrounds ?? [])];
		// a, p, .callout-content, .callout, the view, then the test root up to <html>.
		expect(chain.slice(3, 5)).toEqual(["rgba(8, 109, 221, 0.1)", "rgb(255, 255, 255)"]);
		expect(chain.length).toBeGreaterThan(5);
	});

	it("adds and removes the style that emulates a theme without the word type colour variables, in every window", () => {
		expect(typeof run<string>(themeColoursRemovedSnippet(true))).toBe("string");
		const style = document.getElementById(NO_THEME_COLOURS_ID);
		expect(style?.textContent).toMatch(/--color-blue: initial !important;.*--color-cyan: initial !important;/);
		run<string>(themeColoursRemovedSnippet(true));
		expect(document.querySelectorAll(`#${NO_THEME_COLOURS_ID}`)).toHaveLength(1);
		run<string>(themeColoursRemovedSnippet(false));
		expect(document.getElementById(NO_THEME_COLOURS_ID)).toBeNull();
	});

	it("reads visible tooltips only", () => {
		html(`<div class="tooltip">食べます, verb</div><div hidden><div class="tooltip">hidden</div></div>`);
		expect(run<string[]>(tooltipsSnippet())).toEqual(["食べます, verb"]);
	});

	it("reads a colour picker by its name with the visible legend span, and sets it with the given events", () => {
		const root = html(`<div class="modal-container"><div class="modal mod-settings">
			<div class="setting-item"><div class="setting-item-description"><div class="mnb-word-type-legend"><span data-mnb-word-type="verb" style="color: rgb(1, 2, 3)">verb</span></div></div></div>
			<div class="setting-item"><div class="setting-item-control"><span class="mnb-word-type-legend" hidden><span data-mnb-word-type="verb" style="color: rgb(9, 9, 9)"></span></span><input type="color" aria-label="Verbs colour" value="#102030"></div></div>
		</div></div>`);
		g.app = { workspace: {}, setting: { containerEl: root.querySelector(".modal-container") } };
		expect(run<ColourPickerSeen | null>(colourPickerSnippet("Verbs colour", "verb"))).toEqual({ value: "#102030", disabled: false, legendColor: "rgb(1, 2, 3)" });
		const events: string[] = [];
		const input = root.querySelector("input");
		for (const type of ["input", "change"]) input?.addEventListener(type, (e) => events.push(`${e.type} ${(e.target as HTMLInputElement).value}`));
		expect(run<boolean>(pickColourSnippet("Verbs colour", "#405060"))).toBe(true);
		expect(run<boolean>(pickColourSnippet("Verbs colour", "#506070", ["input", "change"]))).toBe(true);
		expect(run<boolean>(pickColourSnippet("Verbs colour", "#607080", ["change"]))).toBe(true);
		expect(events).toEqual(["input #405060", "input #506070", "change #506070", "change #607080"]);
		expect(run(colourPickerSnippet("Nouns colour", "noun"))).toBeNull();
		expect(run<boolean>(pickColourSnippet("Nouns colour", "#000000"))).toBe(false);
	});
});
