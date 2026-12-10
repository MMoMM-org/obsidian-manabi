/**
 * SettingsTab: linking, flashcards and sentence order (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it, onTestFinished, vi } from "vitest";
import { COLOUR_SAVE_DELAY_MS, THEME_COLOUR_FRAMES } from "../../../src/ui/settings/definitions/linking";
import { SR_PLUGIN_URL } from "../../../src/ui/settings/links";
import { openSettingPage, reorderSettingList } from "../../__mocks__/obsidian";
import { button, clickToggle, descOf, groupIn, isDisabled, openTab, savedCount, type Harness, type HarnessOptions } from "./harness";

/** The Linking page opened from the main page (spec 005 Phase 4, mockup states linking-page*). */
async function linkingPage(options: HarnessOptions = {}): Promise<Harness> {
	const h = await openTab(options);
	openSettingPage(h.tab as never, "Linking");
	await h.flush();
	return h;
}

const LINKING_ROWS = ["Automatic links", "Double linking", "Excluded folders help", "Target order help", "Numbered targets"];

function listRows(root: ParentNode, heading: string): string[] {
	return Array.from(groupIn(root, heading).querySelectorAll<HTMLElement>(".setting-item")).map((r) => r.dataset["settingName"] ?? "");
}

function dragHandles(root: ParentNode, heading: string): number {
	return groupIn(root, heading).querySelectorAll(".setting-list-drag").length;
}

describe("SettingsTab linking page entry", () => {
	// Spec 005 AC-4.1: one "Linking" page entry; none of the linking rows stay on the main page.
	it("shows one Linking page entry and none of the linking rows on the main page", async () => {
		const h = await openTab();
		const root = h.tab.containerEl;
		expect(root.querySelectorAll('[data-setting-name="Linking"]')).toHaveLength(1);
		const entry = h.row("Linking");
		expect(entry.dataset["page"]).toBe("true");
		expect(descOf(entry)).toBe("Automatic links, excluded folders, target order, numbered targets and word type colours.");
		for (const name of LINKING_ROWS) expect(root.querySelector(`[data-setting-name="${name}"]`)).toBeNull();
		expect(() => groupIn(root, "Excluded folders")).toThrow();
		expect(() => groupIn(root, "Target order")).toThrow();
	});

	// Spec 005 AC-4.2: the entry's display value says whether links are on.
	it.each<[string, HarnessOptions, string]>([
		["links on", {}, "On"],
		["links turned off", { stored: { settings: { linker: { enabled: false } } } }, "Off"],
		["Virtual Linker enabled", { plugins: { virtualLinker: true } }, "Off — Virtual Linker"],
		["Virtual Linker enabled, links turned off", { plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: false } } } }, "Off"],
		["both linkers on", { plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: true } } } }, "On"],
	])("shows the linking state as the entry's value: %s", async (_case, options, value) => {
		const h = await openTab(options);
		expect(h.row("Linking").querySelector(".setting-page-value")?.textContent).toBe(value);
	});

	it("opens the page from the entry", async () => {
		const h = await openTab();
		h.row("Linking").click();
		await h.flush();
		expect(h.row("Automatic links")).toBeTruthy();
	});
});

describe("SettingsTab linking", () => {
	it("AC-10.6 explains that automatic links start off while Virtual Linker is enabled", async () => {
		const h = await linkingPage({ plugins: { virtualLinker: true } });
		const row = h.row("Automatic links");
		expect(descOf(row)).toContain("Off by default because Virtual Linker is enabled. You can turn it on.");
		expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(h.row("Double linking").hidden).toBe(true);
	});

	it("AC-10.6 lets the user turn links on despite Virtual Linker and then warns about double links", async () => {
		const h = await linkingPage({ plugins: { virtualLinker: true } });
		clickToggle(h.row("Automatic links"));
		await h.flush();

		expect(h.plugin.settings.linker.enabled).toBe(true);
		expect(descOf(h.row("Automatic links"))).toContain("words may be linked twice");
		const warning = h.row("Double linking");
		expect(warning.hidden).toBe(false);
		expect(warning.textContent).toContain("Both this plugin and the virtual linker plugin add links.");

		button(warning, "Open virtual linker settings").click();
		expect(h.app.setting._opened).toEqual({ open: true, tabId: "virtual-linker" });
	});

	it("AC-10.6 hides the Virtual Linker settings button when the settings window cannot be opened", async () => {
		const h = await linkingPage({ plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: true } } } });
		delete (h.app as unknown as Record<string, unknown>)["setting"];
		h.tab.update();
		expect(h.row("Double linking").querySelector("button")).toBeNull();
	});

	it("AC-10.5 shows links on without Virtual Linker and lets the user turn them off", async () => {
		const h = await linkingPage();
		expect(h.row("Automatic links").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
		expect(descOf(h.row("Automatic links"))).toContain("Link words, forms and readings to their notes while reading.");
		expect(h.row("Double linking").hidden).toBe(true);

		clickToggle(h.row("Automatic links"));
		await h.flush();
		expect(h.plugin.settings.linker.enabled).toBe(false);
		expect(h.row("Automatic links").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
	});

	it("AC-10.5 adds an excluded folder through the folder picker, once, in NFC", async () => {
		const folder = "練習";
		const h = await linkingPage({ files: { [`${folder.normalize("NFD")}/a.md`]: "x" } });
		const add = h.tab.containerEl.querySelector<HTMLElement>(".setting-list-add");
		expect(add?.getAttribute("aria-label")).toBe("Add folder");

		add?.click();
		await h.flush();
		document.querySelector<HTMLElement>(".modal-container .suggestion-item")?.click();
		await h.flush();
		h.tab.containerEl.querySelector<HTMLElement>(".setting-list-add")?.click();
		await h.flush();
		document.querySelector<HTMLElement>(".modal-container .suggestion-item")?.click();
		await h.flush();

		expect(h.plugin.settings.linker.excludedFolders).toEqual([folder]);
		expect(h.row(folder)).toBeTruthy();
	});

	it("AC-10.5 removes an excluded folder and shows the empty state", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { excludedFolders: ["Inbox"] } } } });
		groupIn(h.tab.containerEl, "Excluded folders").querySelector<HTMLElement>(".setting-list-delete")?.click();
		await h.flush();
		expect(h.plugin.settings.linker.excludedFolders).toEqual([]);
		expect(h.tab.containerEl.querySelector(".setting-list-empty")?.textContent).toBe("No excluded folders.");
	});

	it("AC-10.5 states above the list, empty or not, that excluded notes are neither linked nor link targets", async () => {
		const statement = "Notes in excluded folders get no automatic links and are not linked to from other notes.";
		for (const excludedFolders of [["Inbox"], []]) {
			const h = await linkingPage({ stored: { settings: { linker: { excludedFolders } } } });
			const help = h.row("Excluded folders help");
			expect(help.hidden).toBe(false);
			expect(help.textContent).toBe(statement);
			const list = groupIn(h.tab.containerEl, "Excluded folders");
			expect(help.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
	});
});

describe("SettingsTab linking targets", () => {
	// Spec 005 PRD F1.4 / AC-4.1: the kind order is a reorderable list on the Linking page.
	it("lists the target order in the stored order with help above it", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { kindOrder: ["grammar", "kanji", "vocab"] } } } });
		const root = h.tab.containerEl;
		expect(listRows(root, "Target order")).toEqual(["Grammar", "Kanji", "Vocab"]);
		const help = h.row("Target order help");
		expect(help.textContent).toBe(
			"Which note a word with several targets opens first. A note whose title is the word always comes first. Drag to reorder.",
		);
		expect(help.compareDocumentPosition(groupIn(root, "Target order")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(dragHandles(root, "Target order")).toBe(3);
	});

	it("shows the default target order Vocab, Grammar, Kanji", async () => {
		const h = await linkingPage();
		expect(listRows(h.tab.containerEl, "Target order")).toEqual(["Vocab", "Grammar", "Kanji"]);
	});

	it("saves the new order when a kind is dragged, e.g. Kanji to the top", async () => {
		const h = await linkingPage();
		reorderSettingList(h.tab as never, "Target order", 2, 0);
		await h.flush();
		expect(h.plugin.settings.linker.kindOrder).toEqual(["kanji", "vocab", "grammar"]);
		expect(savedCount(h.plugin)).toBeGreaterThan(0);
		expect(listRows(h.tab.containerEl, "Target order")).toEqual(["Kanji", "Vocab", "Grammar"]);
	});

	it("binds the Numbered targets toggle to linker.numberedTargets", async () => {
		const h = await linkingPage();
		const row = h.row("Numbered targets");
		expect(descOf(row)).toBe("Show numbers after words with several targets, like さん[1|2], so every target is one click away.");
		expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(isDisabled(row)).toBe(false);

		clickToggle(row);
		await h.flush();
		expect(h.plugin.settings.linker.numberedTargets).toBe(true);
		expect(h.row("Numbered targets").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
	});

	// Spec 005 AC-4.2: with automatic links off, target order and numbered targets are disabled.
	it.each<[string, HarnessOptions]>([
		["links turned off", { stored: { settings: { linker: { enabled: false } } } }],
		["Virtual Linker enabled", { plugins: { virtualLinker: true } }],
	])("disables target order and numbered targets while links are off: %s", async (_case, options) => {
		const h = await linkingPage(options);
		const root = h.tab.containerEl;
		expect(isDisabled(h.row("Numbered targets"))).toBe(true);
		expect(groupIn(root, "Target order").classList.contains("mnb-settings-disabled")).toBe(true);
		expect(dragHandles(root, "Target order")).toBe(0);
		expect(isDisabled(h.row("Automatic links"))).toBe(false);
	});

	it("enables target order and numbered targets again when links are turned on", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { enabled: false } } } });
		clickToggle(h.row("Automatic links"));
		await h.flush();
		expect(isDisabled(h.row("Numbered targets"))).toBe(false);
		expect(groupIn(h.tab.containerEl, "Target order").classList.contains("mnb-settings-disabled")).toBe(false);
		expect(dragHandles(h.tab.containerEl, "Target order")).toBe(3);
	});

	// Spec 005 AC-4.4: settings from a newer schema render the Linking page read-only.
	it("renders the page read-only for data from a newer schema", async () => {
		const h = await linkingPage({ stored: { schemaVersion: 99, settings: { linker: { excludedFolders: ["Inbox"] } } } });
		const root = h.tab.containerEl;
		expect(isDisabled(h.row("Automatic links"))).toBe(true);
		expect(isDisabled(h.row("Numbered targets"))).toBe(true);
		expect(dragHandles(root, "Target order")).toBe(0);
		expect(groupIn(root, "Excluded folders").querySelector(".setting-list-delete")).toBeNull();
		expect(groupIn(root, "Excluded folders").querySelector(".setting-list-add")).toBeNull();
		expect(listRows(root, "Excluded folders")).toEqual(["Inbox"]);
	});
});

/** The word type rows of the section, in order (spec 006 mockup state linking-page-word-types). */
const WORD_TYPE_ROWS = [
	["Verbs", "verb", "blue"],
	["Nouns", "noun", "orange"],
	["Adjectives", "adjective", "purple"],
	["Adverbs", "adverb", "cyan"],
] as const;

const WORD_TYPE_SECTION = ["Word type colours", ...WORD_TYPE_ROWS.map(([name]) => name), "Word type colours tip"];

/** Theme colours as a stylesheet would give them; jsdom has no var() or color-mix(), so plain rgb() stands in. */
const THEME_CSS = `
.mnb-word-type-legend span[data-mnb-word-type="verb"] { color: rgb(37, 99, 235); }
.mnb-word-type-legend span[data-mnb-word-type="noun"] { color: rgb(234, 88, 12); }
.mnb-word-type-legend span[data-mnb-word-type="adjective"] { color: rgb(147, 51, 234); }
.mnb-word-type-legend span[data-mnb-word-type="adverb"] { color: rgb(8, 145, 178); }`;

/** One animation frame of the tab's window. */
function nextFrame(h: Harness): Promise<void> {
	return new Promise((resolve) => h.tab.containerEl.win.requestAnimationFrame(() => resolve()));
}

/**
 * The Linking page with the theme stylesheet, attached to the document after
 * rendering (as Obsidian attaches rows only after their render calls), then
 * one animation frame later, so computed colours resolve.
 */
async function styledLinkingPage(options: HarnessOptions = {}): Promise<Harness> {
	const style = document.head.appendChild(document.createElement("style"));
	style.textContent = THEME_CSS;
	const h = await linkingPage(options);
	document.body.appendChild(h.tab.containerEl);
	onTestFinished(() => {
		style.remove();
		h.tab.containerEl.remove();
	});
	await nextFrame(h);
	return h;
}

/**
 * Animation frames run by hand: every `requestAnimationFrame` of the window is
 * queued until `run` plays one frame; `pending` counts the queued callbacks.
 */
function manualFrames(): { run: (frames?: number) => void; pending: () => number } {
	let queue = new Map<number, FrameRequestCallback>();
	let lastId = 0;
	const request = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
		queue.set(++lastId, callback);
		return lastId;
	});
	const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => void queue.delete(id));
	onTestFinished(() => {
		request.mockRestore();
		cancel.mockRestore();
	});
	const runOne = (): void => {
		const frame = queue;
		queue = new Map();
		for (const callback of frame.values()) callback(performance.now());
	};
	return { run: (frames = 1) => Array.from({ length: frames }).forEach(runOne), pending: () => queue.size };
}

/** The theme stylesheet in the document for the rest of the test. */
function themeStyle(): void {
	const style = document.head.appendChild(document.createElement("style"));
	style.textContent = THEME_CSS;
	onTestFinished(() => style.remove());
}

function picker(row: HTMLElement): HTMLInputElement {
	const input = row.querySelector<HTMLInputElement>("input[type=color]");
	if (!input) throw new Error("no colour picker");
	return input;
}

/** Moves the picker through `hexes` without committing: one `input` event per step. */
function slide(row: HTMLElement, ...hexes: string[]): void {
	const input = picker(row);
	for (const hex of hexes) {
		input.value = hex;
		input.dispatchEvent(new Event("input"));
	}
}

/** Drags the picker through `hexes` as the native picker reports it: `input` per step, `change` on the last. */
function drag(row: HTMLElement, ...hexes: string[]): void {
	slide(row, ...hexes);
	picker(row).dispatchEvent(new Event("change"));
}

/** Fake timers from here on (after the page has rendered with real ones); `settle` passes the save delay. */
function fakeClock(): { settle: (ms?: number) => Promise<void> } {
	vi.useFakeTimers();
	onTestFinished(() => void vi.useRealTimers());
	return { settle: (ms = COLOUR_SAVE_DELAY_MS) => vi.advanceTimersByTimeAsync(ms).then(() => undefined) };
}

/** A complete pick: the value rests long enough to be saved. */
async function pick(row: HTMLElement, hex: string): Promise<void> {
	const clock = fakeClock();
	drag(row, hex);
	await clock.settle();
}

/** Real time past the colour save delay, so a pending save would have happened. */
function pastSaveDelay(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, COLOUR_SAVE_DELAY_MS + 100));
}

function storedColours(h: Harness): (string | null)[] {
	return WORD_TYPE_ROWS.map(([, type]) => h.plugin.settings.linker.wordTypes[type].color);
}

function resetButton(row: HTMLElement): HTMLElement {
	const reset = row.querySelector<HTMLElement>(".extra-setting-button");
	if (!reset) throw new Error("no reset button");
	return reset;
}

function legendSpan(h: Harness, type: string): HTMLElement {
	const span = h.row("Word type colours").querySelector<HTMLElement>(`.mnb-word-type-legend span[data-mnb-word-type="${type}"]`);
	if (!span) throw new Error(`no legend span ${type}`);
	return span;
}

function isOn(row: HTMLElement): boolean {
	return row.querySelector("[role=switch]")?.getAttribute("aria-checked") === "true";
}

function sectionRows(h: Harness): HTMLElement[] {
	return Array.from(groupIn(h.tab.containerEl, "Word type colours").querySelectorAll<HTMLElement>(".setting-item"));
}

describe("SettingsTab word type colours", () => {
	// Spec 006 PRD AC-3.3, SDD-10: heading, main toggle with legend, a row per type, then the manabi-plain tip.
	it("shows the section below Numbered targets with main toggle, legend, four type rows and the tip", async () => {
		const h = await linkingPage();
		const group = groupIn(h.tab.containerEl, "Word type colours");
		expect(h.row("Numbered targets").compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(sectionRows(h).map((row) => row.dataset["settingName"])).toEqual(WORD_TYPE_SECTION);

		const main = h.row("Word type colours");
		expect(descOf(main)).toContain("Colour linked words by the word type of their vocab note.");
		expect(isOn(main)).toBe(true);
		const legend = main.querySelectorAll<HTMLElement>(".mnb-word-type-legend span[data-mnb-word-type]");
		expect(Array.from(legend).map((span) => [span.dataset["mnbWordType"], span.textContent])).toEqual([
			["verb", "verb"],
			["noun", "noun"],
			["adjective", "adjective"],
			["adverb", "adverb"],
		]);

		expect(h.row("Word type colours tip").textContent).toBe("Tip: add manabi-plain to a note's cssclasses to turn colours off there.");
		expect(Array.from(h.row("Word type colours tip").querySelectorAll("code")).map((code) => code.textContent)).toEqual(["manabi-plain", "cssclasses"]);
	});

	it.each(WORD_TYPE_ROWS)("gives %s a toggle, a colour picker and a reset button", async (name, _type, theme) => {
		const h = await linkingPage();
		const row = h.row(name);
		expect(descOf(row)).toBe(`Theme colour (${theme}), toned for contrast.`);
		expect(isOn(row)).toBe(true);
		expect(picker(row)).toBeTruthy();
		expect(resetButton(row).getAttribute("aria-label")).toBe("Restore default");
		expect(isDisabled(row)).toBe(false);
	});

	it.each(WORD_TYPE_ROWS)("names the %s colour picker for screen readers", async (name) => {
		const h = await linkingPage();
		expect(picker(h.row(name)).getAttribute("aria-label")).toBe(`${name} colour`);
	});

	it("binds the main toggle to linker.wordTypes.enabled", async () => {
		const h = await linkingPage();
		clickToggle(h.row("Word type colours"));
		await h.flush();
		expect(h.plugin.settings.linker.wordTypes.enabled).toBe(false);
		expect(savedCount(h.plugin)).toBeGreaterThan(0);
		expect(isOn(h.row("Word type colours"))).toBe(false);
	});

	// Spec 006 PRD AC-3.6: one type can be turned off on its own.
	it("binds each type toggle to linker.wordTypes.<type>.enabled", async () => {
		const h = await linkingPage();
		clickToggle(h.row("Nouns"));
		await h.flush();
		expect(h.plugin.settings.linker.wordTypes.noun.enabled).toBe(false);
		expect(h.plugin.settings.linker.wordTypes.verb.enabled).toBe(true);
		expect(isOn(h.row("Nouns"))).toBe(false);
	});

	// Spec 006 PRD AC-3.8, SDD-12: the whole section follows automatic links, like Numbered targets.
	it.each<[string, HarnessOptions]>([
		["links turned off", { stored: { settings: { linker: { enabled: false } } } }],
		["Virtual Linker enabled", { plugins: { virtualLinker: true } }],
	])("disables the whole section while links are off: %s", async (_case, options) => {
		const h = await linkingPage(options);
		expect(groupIn(h.tab.containerEl, "Word type colours").classList.contains("mnb-settings-disabled")).toBe(true);
		for (const name of ["Word type colours", ...WORD_TYPE_ROWS.map(([n]) => n)]) expect(isDisabled(h.row(name))).toBe(true);

		const before = savedCount(h.plugin);
		clickToggle(h.row("Verbs"));
		resetButton(h.row("Verbs")).click();
		await pick(h.row("Verbs"), "#123456");
		expect(savedCount(h.plugin)).toBe(before);
		expect(h.plugin.settings.linker.wordTypes.verb).toEqual({ enabled: true, color: null });
	});

	it("enables the section again when links are turned on", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { enabled: false } } } });
		clickToggle(h.row("Automatic links"));
		await h.flush();
		expect(groupIn(h.tab.containerEl, "Word type colours").classList.contains("mnb-settings-disabled")).toBe(false);
		for (const name of ["Word type colours", ...WORD_TYPE_ROWS.map(([n]) => n)]) expect(isDisabled(h.row(name))).toBe(false);
	});

	// Spec 006 PRD AC-3.7, SDD-12: main off disables the type rows; their values stay.
	it("disables the type rows while the main toggle is off and keeps their values", async () => {
		const stored = { settings: { linker: { wordTypes: { noun: { enabled: false, color: "#aa5500" } } } } };
		const h = await linkingPage({ stored });
		clickToggle(h.row("Word type colours"));
		await h.flush();

		expect(isDisabled(h.row("Word type colours"))).toBe(false);
		for (const [name] of WORD_TYPE_ROWS) expect(isDisabled(h.row(name))).toBe(true);
		expect(h.plugin.settings.linker.wordTypes.noun).toEqual({ enabled: false, color: "#aa5500" });
		expect(isOn(h.row("Nouns"))).toBe(false);
		expect(picker(h.row("Nouns")).value).toBe("#aa5500");

		clickToggle(h.row("Word type colours"));
		await h.flush();
		for (const [name] of WORD_TYPE_ROWS) expect(isDisabled(h.row(name))).toBe(false);
		expect(h.plugin.settings.linker.wordTypes.noun).toEqual({ enabled: false, color: "#aa5500" });
	});

	// SDD Implementation Gotchas "Colour control": a null colour shows the computed theme colour and stays null.
	it("shows the computed theme colour while no colour is stored, without saving it", async () => {
		const h = await styledLinkingPage();
		const before = savedCount(h.plugin);
		h.tab.update();
		await h.flush();
		await nextFrame(h);

		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
		expect(picker(h.row("Nouns")).value).toBe("#ea580c");
		expect(picker(h.row("Adjectives")).value).toBe("#9333ea");
		expect(picker(h.row("Adverbs")).value).toBe("#0891b2");
		expect(savedCount(h.plugin)).toBe(before);
		expect(h.plugin.settings.linker.wordTypes.verb.color).toBeNull();
	});

	// Obsidian's ColorComponent.setValue fires onChange (observed live, 1.15.0): showing a colour must not save it.
	it("saves nothing when the page opens and shows the theme colours, also after the save delay", async () => {
		themeStyle();
		const h = await linkingPage();
		const before = savedCount(h.plugin);
		document.body.appendChild(h.tab.containerEl);
		onTestFinished(() => h.tab.containerEl.remove());
		await nextFrame(h);
		await nextFrame(h);
		await pastSaveDelay();

		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
		expect(savedCount(h.plugin)).toBe(before);
		expect(storedColours(h)).toEqual([null, null, null, null]);
	});

	it("keeps the colour null after a reset once the save delay has passed", async () => {
		const h = await styledLinkingPage({ stored: { settings: { linker: { wordTypes: { verb: { enabled: true, color: "#ff0000" } } } } } });
		const before = savedCount(h.plugin);
		resetButton(h.row("Verbs")).click();
		await h.flush();
		await pastSaveDelay();

		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
		expect(savedCount(h.plugin)).toBe(before + 1);
		expect(storedColours(h)).toEqual([null, null, null, null]);
	});

	it("saves a user pick once after the theme colours were shown", async () => {
		const h = await styledLinkingPage();
		const before = savedCount(h.plugin);
		await pick(h.row("Nouns"), "#330000");

		expect(savedCount(h.plugin)).toBe(before + 1);
		expect(storedColours(h)).toEqual([null, "#330000", null, null]);
	});

	it("shows a stored colour in the picker and in the legend", async () => {
		const h = await styledLinkingPage({ stored: { settings: { linker: { wordTypes: { adverb: { enabled: true, color: "#00aa88" } } } } } });
		expect(picker(h.row("Adverbs")).value).toBe("#00aa88");
		expect(legendSpan(h, "adverb").style.getPropertyValue("--mnb-word-type-color")).toBe("#00aa88");
		expect(legendSpan(h, "verb").style.getPropertyValue("--mnb-word-type-color")).toBe("");
	});

	// Spec 006 PRD AC-3.4 (setting part), SDD-10.
	it("writes the picked colour as a hex value and shows it in the legend", async () => {
		const h = await styledLinkingPage();
		await pick(h.row("Adjectives"), "#c040ff");
		expect(h.plugin.settings.linker.wordTypes.adjective.color).toBe("#c040ff");
		expect(legendSpan(h, "adjective").style.getPropertyValue("--mnb-word-type-color")).toBe("#c040ff");
	});

	// The debounce still saves once per pick should a picker report every step.
	it("saves the colour once per pick, not while dragging", async () => {
		const h = await styledLinkingPage();
		const clock = fakeClock();
		const before = savedCount(h.plugin);
		drag(h.row("Nouns"), "#110000");
		await clock.settle(COLOUR_SAVE_DELAY_MS / 2);
		drag(h.row("Nouns"), "#220000", "#330000");
		await clock.settle(COLOUR_SAVE_DELAY_MS / 2);
		expect(savedCount(h.plugin)).toBe(before);
		expect(h.plugin.settings.linker.wordTypes.noun.color).toBeNull();
		await clock.settle();
		expect(savedCount(h.plugin)).toBe(before + 1);
		expect(h.plugin.settings.linker.wordTypes.noun.color).toBe("#330000");
	});

	it("keeps a reset that follows a drag: the pending colour is not saved later", async () => {
		const h = await styledLinkingPage({ stored: { settings: { linker: { wordTypes: { verb: { enabled: true, color: "#ff0000" } } } } } });
		const clock = fakeClock();
		const before = savedCount(h.plugin);
		drag(h.row("Verbs"), "#00ff00", "#0000ff");
		resetButton(h.row("Verbs")).click();
		await clock.settle(COLOUR_SAVE_DELAY_MS * 3);
		expect(savedCount(h.plugin)).toBe(before + 1);
		expect(h.plugin.settings.linker.wordTypes.verb.color).toBeNull();
		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
	});

	// Obsidian renders a row before attaching it: the theme colour is read once the row is in the document.
	it("shows the theme colour one animation frame after the rendered rows are attached, without saving it", async () => {
		const style = document.head.appendChild(document.createElement("style"));
		style.textContent = THEME_CSS;
		onTestFinished(() => style.remove());
		const h = await linkingPage();
		const before = savedCount(h.plugin);
		document.body.appendChild(h.tab.containerEl);
		onTestFinished(() => h.tab.containerEl.remove());
		h.tab.update();
		await nextFrame(h);

		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
		expect(picker(h.row("Adverbs")).value).toBe("#0891b2");
		expect(h.plugin.settings.linker.wordTypes.verb.color).toBeNull();
		expect(savedCount(h.plugin)).toBe(before);
	});

	// Obsidian 1.15 may attach the rows several frames after rendering them (live run): the read is retried each frame.
	it("shows the theme colour when the rows are attached several frames after rendering", async () => {
		themeStyle();
		const frames = manualFrames();
		const h = await linkingPage();
		const before = savedCount(h.plugin);
		frames.run(5);
		document.body.appendChild(h.tab.containerEl);
		onTestFinished(() => h.tab.containerEl.remove());
		frames.run();

		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
		expect(picker(h.row("Adverbs")).value).toBe("#0891b2");
		expect(frames.pending()).toBe(0);
		expect(h.plugin.settings.linker.wordTypes.verb.color).toBeNull();
		expect(savedCount(h.plugin)).toBe(before);
	});

	it("stops retrying the theme colour after a bounded number of frames when the rows are never attached", async () => {
		themeStyle();
		const frames = manualFrames();
		await linkingPage();
		frames.run(THEME_COLOUR_FRAMES - 1);
		expect(frames.pending()).toBeGreaterThan(0);
		frames.run();
		expect(frames.pending()).toBe(0);
	});

	it("cancels the theme colour retries of rows torn down by a re-render", async () => {
		themeStyle();
		const frames = manualFrames();
		const h = await linkingPage();
		h.tab.update();
		expect(frames.pending()).toBe(WORD_TYPE_ROWS.length);
	});

	it("stops retrying the theme colour of a type once it has a colour", async () => {
		themeStyle();
		const frames = manualFrames();
		const h = await linkingPage();
		const pendingBefore = frames.pending();
		h.plugin.settings.linker.wordTypes.noun.color = "#123456";
		frames.run();
		expect(frames.pending()).toBe(pendingBefore - 1);
		expect(picker(h.row("Nouns")).value).toBe("#123456");
	});

	// Spec 006 PRD AC-3.5, SDD-10: reset writes null; the picker and the legend show the theme colour again.
	it("resets a custom colour to the theme colour", async () => {
		const h = await styledLinkingPage({ stored: { settings: { linker: { wordTypes: { verb: { enabled: true, color: "#ff0000" } } } } } });
		resetButton(h.row("Verbs")).click();
		await h.flush();
		expect(h.plugin.settings.linker.wordTypes.verb.color).toBeNull();
		expect(savedCount(h.plugin)).toBeGreaterThan(0);
		expect(picker(h.row("Verbs")).value).toBe("#2563eb");
		expect(legendSpan(h, "verb").style.getPropertyValue("--mnb-word-type-color")).toBe("");
	});

	it("renders the section read-only for data from a newer schema", async () => {
		const h = await linkingPage({ stored: { schemaVersion: 99 } });
		for (const name of ["Word type colours", ...WORD_TYPE_ROWS.map(([n]) => n)]) expect(isDisabled(h.row(name))).toBe(true);
		await pick(h.row("Verbs"), "#123456");
		expect(h.plugin.settings.linker.wordTypes.verb.color).toBeNull();
	});
});

describe("SettingsTab flashcards", () => {
	it("follows Spaced Repetition: shows its format and disables the own tag", async () => {
		const h = await openTab({ plugins: { spacedRepetition: true } });
		const format = h.row("Flashcard format").textContent ?? "";
		expect(format).toContain("Format in use:");
		expect(format).toContain("::");
		expect(format).toContain("#flashcards");
		expect(format).toContain("(from Spaced Repetition)");
		expect(isDisabled(h.row("Flashcard tag"))).toBe(true);
		expect(isDisabled(h.row("Follow Spaced Repetition"))).toBe(false);
		expect(h.row("Spaced Repetition missing").hidden).toBe(true);
	});

	it("without Spaced Repetition: follow toggle disabled, info banner with link, default separators and tag", async () => {
		const h = await openTab();
		const follow = h.row("Follow Spaced Repetition");
		expect(isDisabled(follow)).toBe(true);
		expect(descOf(follow)).toBe("Available when Spaced Repetition is enabled.");
		expect(follow.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(descOf(h.row("Flashcard line"))).toContain("Manabi only writes the line; reviewing is done by the Spaced Repetition plugin.");

		const banner = h.row("Spaced Repetition missing");
		expect(banner.hidden).toBe(false);
		expect(banner.textContent).toContain("there is no flashcard review yet");
		expect(banner.querySelector<HTMLAnchorElement>("a")?.href).toBe(SR_PLUGIN_URL);

		const format = h.row("Flashcard format").textContent ?? "";
		expect(format).toContain("Lines are written as:");
		expect(format).toContain(":::");
		expect(format).toContain(":=:");
		expect(format).toContain("#ankikaado");
		expect(isDisabled(h.row("Flashcard tag"))).toBe(false);
		expect(h.plugin.settings.flashcards.followSr).toBe(true);
	});

	it("treats a disabled Spaced Repetition plugin as missing", async () => {
		const h = await openTab({ plugins: { spacedRepetition: { enabled: false } } });
		expect(isDisabled(h.row("Follow Spaced Repetition"))).toBe(true);
	});

	it("shows Manabi's own format after following is turned off", async () => {
		const h = await openTab({ plugins: { spacedRepetition: true } });
		clickToggle(h.row("Follow Spaced Repetition"));
		await h.flush();

		expect(h.plugin.settings.flashcards.followSr).toBe(false);
		expect(h.row("Flashcard format").textContent).toContain(":=:");
		expect(isDisabled(h.row("Flashcard tag"))).toBe(false);
	});
});

describe("SettingsTab sentence order", () => {
	it("reorders the sentence lines", async () => {
		const { reorderSettingList } = await import("../../__mocks__/obsidian");
		const h = await openTab();
		reorderSettingList(h.tab as never, "Sentence line order", 0, 4);
		await h.flush();
		expect(h.plugin.settings.sentenceOrder).toEqual(["reading", "native", "en", "romaji", "ja"]);
	});
});
