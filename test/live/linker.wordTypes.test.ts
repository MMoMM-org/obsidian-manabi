/**
 * Live: word type colours in real Obsidian (spec 006 T5.1; SDD-1, SDD-3,
 * SDD-4, SDD-5, SDD-13, SDD-15, SDD-17; PRD Features 1, 2, 4, 5 and 6).
 * Spec ids stay out of the titles: the traceability gate maps `AC-N.k`
 * titles to spec 001.
 *
 * Fixture (`wordTypeFixture`): a sample note with one linked word per line
 * (verb in its dictionary and conjugated form, noun, adjective, adverb, a
 * vocab note of type "other", a kanji-only word, two nouns sharing かみ, the
 * noun and kanji 本, the verb and noun sharing かえる) and a German/romaji
 * line, plus its `manabi-plain` twin. Most tests show the note side by side:
 * Live Preview on the left, Reading view on the right, so one change is seen
 * in both views at once.
 *
 * ADR-6: Obsidian shows a tooltip for an aria-label on Mod-hover in Live
 * Preview (host live run, Obsidian 1.15.0), so the word type is the link's
 * aria-description and a single-target link has no aria-label. When hovering
 * a coloured link still shows an Obsidian tooltip, the hover test fails and
 * says so; the fallback is decided then, the feature is not changed here.
 *
 * Diagnostics, never asserted, are printed as `[live] WORD-TYPES …` lines:
 * computed colours per type, hover colours, how long a recolour took.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WORD_TYPES, type WordType } from "../../src/core/linker/wordType";
import { cssColourToHex } from "../../src/ui/settings/cssColour";
import { parseNote, tagsOf } from "./disk";
import { Driver, MOD } from "./driver";
import { DATA_JSON, PLAIN_CSS_CLASS, WORD_TYPE_LINES, WORD_TYPE_LINKS, dataFile, wordTypeFixture, type WordTypeLine } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import {
	SETTINGS_ROOT,
	clickSettingRowSnippet,
	colourPickerSnippet,
	hoverPopoversSnippet,
	installLinkProbeSnippet,
	linkEventsSnippet,
	lit,
	pickColourSnippet,
	resetTargetsSnippet,
	setCursorSnippet,
	settingShownSnippet,
	tooltipsSnippet,
	wordTypeLinksSnippet,
	type ColourPickerSeen,
	type LinkEvents,
	type PopoverSeen,
	type SettingRowClick,
	type SettingShown,
	type WordTypeLinkSeen,
	type WordTypeLinksSeen,
} from "./page";
import { sleep } from "./wait";

const F = wordTypeFixture();
const COMMAND = "manabi:toggle-word-type-colours";
const VIEWS = ["Live Preview", "Reading view"] as const;
type View = (typeof VIEWS)[number];

/** Panes are marked on their `.workspace-leaf` element, so a selector finds a view whether or not it is active. */
const PANE: Record<View, string> = { "Live Preview": "live", "Reading view": "reading" };
const ROOT: Record<View, string> = {
	"Live Preview": `[data-mnb-pane="live"] .markdown-source-view.is-live-preview`,
	"Reading view": `[data-mnb-pane="reading"] .markdown-preview-view`,
};

const marker = (line: WordTypeLine): string => WORD_TYPE_LINES[line].split(" ")[0] ?? "";
const LINKED = Object.keys(WORD_TYPE_LINKS) as Array<keyof typeof WORD_TYPE_LINKS>;
/** The single-target links of the four colourable types, by line. */
const SINGLE_TYPED = ["verb", "noun", "adjective", "adverb"] as const;
const hex = (css: string): string | null => cssColourToHex(css);
const inLinkColour = (l: WordTypeLinkSeen): boolean => hex(l.color) !== null && hex(l.color) === hex(l.linkColor);
const byMarker = (seen: WordTypeLinksSeen, line: WordTypeLine): WordTypeLinkSeen | undefined => seen.links.find((l) => l.marker === marker(line));
const show = (value: unknown): string => JSON.stringify(value);

/** The editor line of the heading in a note's text (the cursor goes there, so no linked line holds it). */
const headingLine = (text: string): number => text.split("\n").indexOf("# Word types");

type StoredWordTypes = { enabled: boolean } & Record<WordType, { enabled: boolean; color: string | null }>;

describe.skipIf(!liveAvailable)(`live word type colours (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const diagnostics: Array<Record<string, unknown>> = [];
	const note = (what: string, data: Record<string, unknown>) => diagnostics.push({ what, ...data });

	const links = (view: View) => ui.eval<WordTypeLinksSeen>(wordTypeLinksSnippet(ROOT[view]));
	const allDrawn = (seen: WordTypeLinksSeen): boolean => LINKED.every((line) => byMarker(seen, line) !== undefined);
	/** Waits until every expected link is drawn in `view` and `accept` holds. */
	const untilLinks = (view: View, accept: (seen: WordTypeLinksSeen) => boolean, what: string, timeoutMs?: number) =>
		ui.until(() => links(view), (seen) => allDrawn(seen) && accept(seen), `${what} (${view})`, timeoutMs);

	const stored = async (): Promise<StoredWordTypes> => {
		const data = JSON.parse(await ui.readDisk(DATA_JSON)) as { settings: { linker: { wordTypes: StoredWordTypes } } };
		return data.settings.linker.wordTypes;
	};

	/** One leaf with the note's Live Preview, nothing else open: forms, dialogs, settings, popovers and other leaves closed, pane marks removed. */
	const resetLayout = async (): Promise<void> => {
		await ui.mouseAway();
		await ui.eval(resetTargetsSnippet());
		await ui.closeAll();
		await ui.eval(`(() => {
			document.querySelectorAll("[data-mnb-pane]").forEach((el) => el.removeAttribute("data-mnb-pane"));
			app.workspace.getLeavesOfType("markdown").slice(1).forEach((leaf) => leaf.detach());
			return true;
		})()`);
	};

	/**
	 * `path` in Live Preview (left, cursor on the heading) and in Reading view
	 * (right, a split of the left leaf, opened inactive), once every expected
	 * link is drawn in both.
	 */
	const openSideBySide = async (path: string, text: string): Promise<void> => {
		await resetLayout();
		await ui.open(path, "live");
		await ui.eval(`(() => {
			const leaf = window.__mnbOpenedLeaf;
			(leaf.view.containerEl.closest(".workspace-leaf") || leaf.view.containerEl).setAttribute("data-mnb-pane", ${lit(PANE["Live Preview"])});
			window.__mnbPanes = { live: leaf };
			return true;
		})()`);
		await ui.eval(setCursorSnippet(headingLine(text)));
		await ui.eval(`(async () => {
			const leaf = app.workspace.createLeafBySplit(window.__mnbPanes.live, "vertical");
			await leaf.openFile(app.vault.getFileByPath(${lit(path)}), { active: false, state: { mode: "preview" } });
			(leaf.view.containerEl.closest(".workspace-leaf") || leaf.view.containerEl).setAttribute("data-mnb-pane", ${lit(PANE["Reading view"])});
			window.__mnbPanes.reading = leaf;
			return true;
		})()`);
		await ui.untilTrue(`window.__mnbPanes.reading.view.getMode?.() === "preview"`, "the right pane in Reading view");
		for (const view of VIEWS) await untilLinks(view, () => true, `every linked word of ${path} drawn`);
	};

	/** The pane views have not been replaced (no reopen, no reload). */
	const sameViews = () => ui.eval<boolean>(`window.__mnbPanes.live.view === window.__mnbKept.live && window.__mnbPanes.reading.view === window.__mnbKept.reading`);
	const keepViews = () => ui.eval(`(() => { window.__mnbKept = { live: window.__mnbPanes.live.view, reading: window.__mnbPanes.reading.view }; return true; })()`);

	/** Sets or removes `manabi-plain` in the note's cssclasses through Obsidian's frontmatter API. */
	const setPlain = (path: string, on: boolean) =>
		ui.eval(`(async () => {
			await app.fileManager.processFrontMatter(app.vault.getFileByPath(${lit(path)}), (fm) => {
				if (${lit(on)}) fm.cssclasses = [${lit(PLAIN_CSS_CLASS)}];
				else delete fm.cssclasses;
			});
			return true;
		})()`);

	/** Manabi's Linking page in the settings, once the colour picker of verbs is shown. */
	const openLinkingPage = async (): Promise<void> => {
		await ui.openSettings("manabi");
		await ui.eval(`(() => { const row = [...(${SETTINGS_ROOT}).querySelectorAll(".setting-item")].find((r) => r.querySelector(".setting-item-name")?.textContent === "Linking"); row?.click(); return !!row; })()`);
		await ui.until(() => ui.eval<SettingShown>(settingShownSnippet("Verbs")), (s) => s.row, `the Linking page with its row "Verbs"`);
	};

	const picker = (label: string, type: string) => ui.eval<ColourPickerSeen | null>(colourPickerSnippet(label, type));
	/** The picker shows the hex of its legend span's computed (theme) colour. */
	const onThemeColour = (p: ColourPickerSeen | null): boolean => p !== null && hex(p.legendColor) !== null && p.value === hex(p.legendColor);

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile(), ...F.files }));
		ui = new Driver(session);
		await ui.indexReady();
		await ui.eval(installLinkProbeSnippet());
	}, 120_000);

	afterAll(async () => {
		for (const d of diagnostics) console.log(`[live] WORD-TYPES ${JSON.stringify(d)}`);
		await session?.close();
	});

	it("verb, noun, adjective and adverb links carry their word type in both views; other, kanji-only and German text stay plain", async () => {
		await openSideBySide(F.sample, F.sampleText);
		for (const view of VIEWS) {
			const seen = await links(view);
			const where = `${view}; seen ${show(seen.links.map((l) => `${l.marker}:${l.text}:${String(l.wordType)}`))}`;
			for (const line of LINKED) {
				const want = WORD_TYPE_LINKS[line];
				const link = byMarker(seen, line);
				expect(link && { text: link.text, wordType: link.wordType, label: link.label, description: link.description, ambiguous: link.ambiguous }, `${line}: ${where}`).toEqual(want);
				expect(link?.hasTitle, `${line}: no title attribute (no native tooltip); ${where}`).toBe(false);
				expect(link?.customColor, `${line}: no custom colour by default`).toBe("");
				if (link === undefined) continue;
				// SDD-3: the underline keeps its shape (dotted, double when ambiguous) and takes the link's own colour, coloured or not.
				expect(link.borderBottomStyle, `${line} (${link.text}) underline shape; ${show(link)}`).toBe(link.ambiguous ? "double" : "dotted");
				expect(hex(link.color), `${line} (${link.text}) colour parses; ${show(link)}`).not.toBeNull();
				expect(hex(link.borderBottomColor), `${line} (${link.text}) underline in the text colour; ${show(link)}`).toBe(hex(link.color));
				if (want.wordType === null) expect(inLinkColour(link), `${line} (${link.text}) keeps the link colour; ${show(link)}`).toBe(true);
				else expect(inLinkColour(link), `${line} (${link.text}) is coloured, not the link colour; ${show(link)}`).toBe(false);
			}
			expect(seen.links.filter((l) => l.marker === marker("german")), `${view}: nothing linked in German or romaji`).toEqual([]);
			expect(seen.links.filter((l) => l.marker === "Word"), `${view}: nothing linked in the heading`).toEqual([]);
			expect(seen.strays, `${view}: no word type attribute outside automatic links`).toEqual([]);
			// The conjugated form takes the colour of its vocab note; the four types differ from each other.
			const colours = SINGLE_TYPED.map((line) => hex(byMarker(seen, line)?.color ?? ""));
			expect(hex(byMarker(seen, "verbDict")?.color ?? ""), `${view}: 食べる and 食べます in one colour`).toBe(colours[0]);
			expect(new Set(colours).size, `${view}: four distinct colours ${show(colours)}`).toBe(4);
			note("colours", { view, link: hex(seen.links[0]?.linkColor ?? ""), ...Object.fromEntries(SINGLE_TYPED.map((line, i) => [line, colours[i]])) });
		}
	});

	it("hovering a coloured single-target link shows the page preview and no Obsidian tooltip", async () => {
		await openSideBySide(F.sample, F.sampleText);
		for (const view of VIEWS) {
			const selector = `${ROOT[view]} a.mnb-auto-link[data-mnb-word-type="verb"]:not(.mnb-ambiguous)`;
			const deviation = (tips: string[], how: string) =>
				`ADR-6 deviation (spec 006): Obsidian shows a tooltip ${show(tips)} on hovering a coloured link ${how} in ${view}. ` +
				"Do not change the feature here: stop and decide the fallback for the word type's accessible description (e.g. visually hidden text) with the user.";
			// Without the modifier: no preview, and no tooltip either.
			await ui.mouseAway();
			await ui.eval(resetTargetsSnippet());
			const rest = (await links(view)).links.find((l) => l.wordType === "verb" && !l.ambiguous);
			await ui.hover(selector);
			await sleep(1_500);
			const plainTips = await ui.eval<string[]>(tooltipsSnippet());
			const hovered = (await links(view)).links.find((l) => l.wordType === "verb" && !l.ambiguous);
			note("hover colour", { view, rest: rest && hex(rest.color), hover: hovered && hex(hovered.color), link: rest && hex(rest.linkColor), linkHover: rest && hex(rest.linkHoverColor) });
			// SDD-4: on hover a shade of its own colour (mixed with the text colour), not the theme's link hover colour.
			expect(rest && hovered, `${view}: the verb link at rest and hovered`).toBeTruthy();
			if (rest !== undefined && hovered !== undefined) {
				const where = `${view}; rest ${show(rest)}; hovered ${show(hovered)}`;
				expect(hex(hovered.color), `hover colour parses; ${where}`).not.toBeNull();
				expect(hex(hovered.color), `hover colour differs from the rest colour; ${where}`).not.toBe(hex(rest.color));
				expect(hex(hovered.color), `hover colour is not --link-color-hover; ${where}`).not.toBe(hex(rest.linkHoverColor));
				expect(hex(hovered.borderBottomColor), `the underline follows the hover colour; ${where}`).toBe(hex(hovered.color));
			}
			expect(plainTips, deviation(plainTips, "without the modifier")).toEqual([]);
			// With the modifier: exactly one native page preview, still no tooltip.
			await ui.mouseAway();
			await ui.eval(resetTargetsSnippet());
			await ui.eval(linkEventsSnippet());
			await ui.hover(selector, MOD);
			const shown = await ui.until(() => ui.eval<PopoverSeen[]>(hoverPopoversSnippet()), (p) => (p[0]?.text ?? "") !== "", `the page preview of 食べます (${view})`, 5_000);
			note("hover preview", { view, text: shown[0]?.text.slice(0, 120) });
			await sleep(1_000);
			const modTips = await ui.eval<string[]>(tooltipsSnippet());
			expect(modTips, deviation(modTips, "with the modifier")).toEqual([]);
			const events = await ui.eval<LinkEvents>(linkEventsSnippet());
			expect(Object.values(events.hover).reduce((a, b) => a + b, 0), `${view}: one native hover-link; ${show(events)}`).toBe(1);
		}
		await ui.mouseAway();
		await ui.eval(resetTargetsSnippet());
	});

	it("changing a vocab note's word type in the form recolours the open note without reload", async () => {
		const path = F.vocab.noun;
		const original = await ui.readDisk(path);
		await openSideBySide(F.sample, F.sampleText);
		await keepViews();
		try {
			// The vocab note in a third pane, so the form opens there and both sample panes stay visible.
			await ui.eval(`(async () => {
				const leaf = app.workspace.createLeafBySplit(window.__mnbPanes.reading, "vertical");
				await leaf.openFile(app.vault.getFileByPath(${lit(path)}), { active: true, state: { mode: "source", source: false } });
				app.workspace.setActiveLeaf(leaf, { focus: true });
				return true;
			})()`);
			await ui.until(() => ui.activeFile(), (p) => p === path, `${path} active`);
			await ui.command("manabi:edit-vocab");
			await ui.untilForm((f) => f.heading.startsWith("Edit vocab") && "type" in f.fields, "the Edit vocab form");
			for (const view of VIEWS) expect(byMarker(await links(view), "noun")?.wordType, `${view}: 学校 a noun before`).toBe("noun");
			await ui.setField("type", "adverb");
			await ui.click("form", "Save");
			await ui.until(async () => tagsOf(parseNote(await ui.readDisk(path))), (tags) => tags.includes("manabi/vocab/adverb"), `${path} saved as an adverb`);
			const saved = Date.now();
			const took: Record<string, number> = {};
			// Live Preview redraws on the new snapshot; Reading view re-renders after its 400 ms debounce,
			// so 2 s catches a recolour that only comes with a later, unrelated re-render.
			const recolourMs: Record<View, number> = { "Live Preview": 3_000, "Reading view": 2_000 };
			for (const view of VIEWS) {
				const seen = await untilLinks(view, (s) => byMarker(s, "noun")?.wordType === "adverb", "学校 recoloured as an adverb", recolourMs[view]);
				took[view] = Date.now() - saved;
				expect(byMarker(seen, "noun")?.description, view).toBe("adverb");
			}
			note("recolour after a type change", { took });
			expect(await sameViews(), "the sample's views were neither reopened nor reloaded").toBe(true);
		} finally {
			// Restore while the sample panes are open and confirm the noun colour there, so the next test never sees a stale adverb.
			await ui.vaultPut(path, original);
			if (await ui.eval<boolean>(`document.querySelector(${lit(ROOT["Live Preview"])}) !== null`)) {
				await untilLinks("Live Preview", (s) => byMarker(s, "noun")?.wordType === "noun", "学校 a noun again");
			}
			await resetLayout();
		}
	});

	it("manabi-plain in cssclasses shows the links in the link colour in both views, and adding or removing it updates the open note", async () => {
		// The twin note with the class: links, attributes and underlines stay; only the colour is the link colour (CSS only).
		await openSideBySide(F.plain, F.files[F.plain] ?? "");
		for (const view of VIEWS) {
			const seen = await links(view);
			for (const line of LINKED) {
				const link = byMarker(seen, line);
				expect(link?.wordType, `${view}: ${line} keeps its attribute`).toBe(WORD_TYPE_LINKS[line].wordType);
				expect(link?.plain, `${view}: ${line} under .${PLAIN_CSS_CLASS}; ${show(link)}`).toBe(true);
				expect(link && inLinkColour(link), `${view}: ${line} in the link colour; ${show(link)}`).toBe(true);
			}
		}
		// The sample note: adding the class turns the colours off in the open views, removing it brings them back.
		await openSideBySide(F.sample, F.sampleText);
		await keepViews();
		const typed = (s: WordTypeLinksSeen) => s.links.filter((l) => l.wordType !== null);
		try {
			await setPlain(F.sample, true);
			for (const view of VIEWS) await untilLinks(view, (s) => typed(s).every((l) => l.plain && inLinkColour(l)), `every coloured word in the link colour after adding ${PLAIN_CSS_CLASS}`, 5_000);
			await setPlain(F.sample, false);
			for (const view of VIEWS) await untilLinks(view, (s) => typed(s).length > 0 && typed(s).every((l) => !l.plain && !inLinkColour(l)), `the colours back after removing ${PLAIN_CSS_CLASS}`, 5_000);
			expect(await sameViews(), "the sample's views were neither reopened nor reloaded").toBe(true);
		} finally {
			await ui.vaultPut(F.sample, F.sampleText);
		}
	});

	it("the toggle command turns the colours off and on in open views and saves the switch", async () => {
		await openSideBySide(F.sample, F.sampleText);
		await keepViews();
		const uncoloured = (s: WordTypeLinksSeen) => s.links.every((l) => l.wordType === null && inLinkColour(l));
		const coloured = (s: WordTypeLinksSeen) => SINGLE_TYPED.every((line) => byMarker(s, line)?.wordType === WORD_TYPE_LINKS[line].wordType);
		try {
			await ui.command(COMMAND);
			for (const view of VIEWS) {
				const seen = await untilLinks(view, uncoloured, "no word type colours after the command");
				// The accessible description keeps the word type with colours off (ADR-6).
				expect(byMarker(seen, "verb")?.description, view).toBe(WORD_TYPE_LINKS.verb.description);
			}
			await ui.until(stored, (w) => w.enabled === false, "the switch saved as off in data.json");
			await ui.command(COMMAND);
			for (const view of VIEWS) await untilLinks(view, coloured, "the colours back after the second command");
			await ui.until(stored, (w) => w.enabled === true, "the switch saved as on in data.json");
			expect(await sameViews(), "the views were neither reopened nor reloaded").toBe(true);
		} finally {
			// withPlugin awaits p.saveSettings(), so data.json and the open views agree even after a mid-way failure.
			await ui.withPlugin(`p.settings.linker.wordTypes.enabled = true`);
		}
	});

	describe("settings", () => {
		it("the colour picker of a type without a colour opens on its theme colour, not black", async () => {
			await resetLayout();
			try {
				await openLinkingPage();
				for (const type of WORD_TYPES) {
					const label = `${type.charAt(0).toUpperCase()}${type.slice(1)}s colour`;
					await ui.until(() => picker(label, type), (p) => p !== null, `the picker "${label}"`);
					// The theme colour is read once Obsidian has attached the row, which may take a few frames: wait for it to settle.
					await ui.until(() => picker(label, type), onThemeColour, `the picker "${label}" on its theme colour`, 3_000).catch(() => undefined);
					const seen = await picker(label, type);
					const theme = hex(seen?.legendColor ?? "");
					note("picker", { type, value: seen?.value, legend: seen?.legendColor, theme });
					expect(theme, `${type}: the legend's computed colour reads as hex; ${show(seen)}`).not.toBeNull();
					expect(seen?.value, `${type}: the picker shows the theme colour (the colour probe must be in the document when it is read); ${show(seen)}`).toBe(theme);
					expect(seen?.value, `${type}: not black`).not.toBe("#000000");
					expect(seen?.disabled, `${type}: enabled`).toBe(false);
				}
				// Obsidian's ColorComponent.setValue fires onChange (observed live, 1.15.0): wait past the 400 ms save delay.
				await sleep(600);
				const wordTypes = await stored();
				for (const type of WORD_TYPES) expect(wordTypes[type].color, `${type}: showing the theme colour saved no colour`).toBeNull();
			} finally {
				await ui.closeSettings();
			}
		});

		it("dragging the colour picker saves the colour once, and reset restores the theme colour", async () => {
			const label = "Verbs colour";
			const drag = ["#203040", "#304050", "#405060", "#506070", "#607080"];
			const final = drag[drag.length - 1];
			await resetLayout();
			try {
				await openLinkingPage();
				const before = await ui.until(() => picker(label, "verb"), (p) => p !== null, `the picker "${label}"`);
				// Records the verb colour of every save of the plugin's data from now on; the wrapper stays until afterAll closes Obsidian.
				await ui.eval(`(() => {
					const p = app.plugins.plugins.manabi;
					if (!p.__mnbSaves) {
						const save = p.saveData.bind(p);
						p.saveData = (data) => { p.__mnbSaves.push(data?.settings?.linker?.wordTypes?.verb?.color ?? null); return save(data); };
					}
					p.__mnbSaves = [];
					return true;
				})()`);
				const saves = async (): Promise<Array<string | null>> => ui.eval<Array<string | null>>(`app.plugins.plugins.manabi.__mnbSaves.slice()`);
				// Obsidian's ColorComponent calls onChange on `change` and on setValue, never on `input`: `input` alone saves nothing,
				// and the theme colour shown before (setValue) is not saved either.
				const probe = "#102030";
				expect(await ui.eval<boolean>(pickColourSnippet(label, probe, ["input"])), `picked ${probe} (input)`).toBe(true);
				await sleep(600);
				const afterInput = await saves();
				expect(await ui.eval<boolean>(pickColourSnippet(label, probe, ["change"])), `picked ${probe} (change)`).toBe(true);
				await sleep(600);
				const afterChange = await saves();
				note("picker events", { afterInput, afterChange });
				expect(afterInput, `input events alone save nothing; saves ${show(afterInput)}`).toEqual([]);
				expect(afterChange, `change saves the picked colour once; saves ${show(afterChange)}`).toEqual([probe]);
				await ui.eval(`(() => { app.plugins.plugins.manabi.__mnbSaves = []; return true; })()`);
				// A drag as the native picker reports it: `input` on every step, `change` on the last.
				for (const [i, value] of drag.entries()) {
					const events = i === drag.length - 1 ? (["input", "change"] as const) : (["input"] as const);
					expect(await ui.eval<boolean>(pickColourSnippet(label, value, events)), `picked ${value}`).toBe(true);
					await sleep(60);
				}
				// The save waits for 400 ms without a change.
				await sleep(1_200);
				const drags = await saves();
				note("drag saves", { saves: drags });
				expect(drags.filter((c) => c !== null), `one save, with the last colour; saves ${show(drags)}`).toEqual([final]);
				expect(await ui.eval<string | null>(`app.plugins.plugins.manabi.settings.linker.wordTypes.verb.color`)).toBe(final);
				await ui.until(stored, (w) => w.verb.color === final, "the colour in data.json");
				// Reset (the row's extra button): null again, the picker back on the theme colour.
				const reset = await ui.eval<SettingRowClick>(clickSettingRowSnippet("Verbs"));
				expect(reset.clicked, `the reset button of the Verbs row; ${show(reset)}`).toBe(true);
				await ui.until(stored, (w) => w.verb.color === null, "the colour reset to null in data.json");
				// Showing the theme colour again after reset must not save it once the 400 ms save delay has passed.
				await sleep(600);
				expect((await stored()).verb.color, "the colour stays null after reset").toBeNull();
				const after = await ui.until(() => picker(label, "verb"), (p) => p?.value === before?.value, "the picker back on the theme colour", 3_000);
				expect(after?.value).toBe(hex(after?.legendColor ?? ""));
			} finally {
				await ui.eval(`(() => { const p = app.plugins.plugins.manabi; if (p.__mnbSaves) p.__mnbSaves = []; return true; })()`).catch(() => undefined);
				await ui.withPlugin(`p.settings.linker.wordTypes.verb.color = null`);
				await ui.closeSettings();
			}
		});
	});

	it("the sample note is never changed by the links", async () => {
		await ui.until(() => ui.readDisk(F.sample), (t) => t === F.sampleText, "the sample note unchanged on disk");
	});
});
