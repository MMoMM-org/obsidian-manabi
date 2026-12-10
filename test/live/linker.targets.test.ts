/**
 * Live: ambiguous automatic links in real Obsidian (spec 005 T5.1, #46).
 * Covers SDD AC-2.10 (Reading view behaves like Live Preview: marker,
 * strip, click, menu, numbers) and the end-to-end flows of the PRD's primary
 * and secondary user journeys, plus the live-only checks of the phase 3
 * drift check that CDP can observe. Spec ids stay out of the titles: the
 * traceability gate maps `AC-N.k` titles to spec 001.
 *
 * Fixture (`sharedTermFixture`): さん is owned by the vocab note さん
 * (title), the grammar note 〜さん and the kanji 山 (aliases); the diary
 * note uses it in 田中さんは先生です。 and 山 once on its own. A second
 * shared word, ねこ (`wrappingTermFixture`), has an owner with a very long
 * title for the strip that does not fit on one line.
 *
 * Diagnostics, never asserted (timing or Electron-specific), are printed as
 * `[live] TARGETS …` lines: hover colour, strip and popover z-index, strip
 * hide delay, strip placement (also for a wrapped word and in a scrolled
 * note), menu position, the focus after choosing a menu item, Tab order,
 * what Shift+F10 / the Menu key do, and whether a CDP composition was seen.
 * What stays manual is listed in docs/live-testing.md.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LINK_KIND_IDS } from "../../src/core/linker/trie";
import { Driver, ENTER, ESCAPE, MOD, TAB, type MouseButton } from "./driver";
import { REORDERED_KINDS, SHARED_TERM_LINES, dataFile, longSharedTermNote, sharedTermFixture, wrappingTermFixture } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import {
	activeElementSnippet,
	ambiguousLinksSnippet,
	autoLinksSnippet,
	boxOfSnippet,
	centerInScrollerSnippet,
	closeLeavesOnSnippet,
	commandAvailabilitySnippet,
	coordsAtSnippet,
	cursorLineOnSnippet,
	dispatchScrollSnippet,
	editorComposingSnippet,
	editorHasFocusSnippet,
	executeCommandSnippet,
	focusSnippet,
	hoverPopoversSnippet,
	hoverSourceSnippet,
	insertAtLineSnippet,
	installLinkProbeSnippet,
	leavesOnSnippet,
	linkEventsSnippet,
	linkStyleSnippet,
	lit,
	menuSnippet,
	clearNoticesSnippet,
	keymapTopSnippet,
	keysSeenSnippet,
	recordKeysSnippet,
	type KeymapTop,
	type KeySeen,
	refocusEditorSnippet,
	resetTargetsSnippet,
	restoreLineSnippet,
	scrollToLineSnippet,
	setCursorSnippet,
	stripEntriesLayoutSnippet,
	targetStripSnippet,
	undoInsertAtLineSnippet,
	unwrapWordSnippet,
	wordLayoutSnippet,
	wrapWordSnippet,
	type AmbiguousLinkSeen,
	type AutoLinkSeen,
	type Box,
	type CommandAvailability,
	type FocusSeen,
	type LinkEvents,
	type LinkStyle,
	type MenuSeen,
	type PopoverSeen,
	type StripEntryLayout,
	type StripEntrySeen,
	type TargetStripSeen,
	type WordLayout,
} from "./page";
import { stripPlacement } from "./placement";
import { sleep } from "./wait";

const SHARED = sharedTermFixture();
const LONG = longSharedTermNote();
const WRAP = wrappingTermFixture();
const TERM = "さん";
const DIARY_TEXT = SHARED.files[SHARED.diary] ?? "";
const SHARED_LINE = SHARED.diaryLines.indexOf(SHARED_TERM_LINES.shared);
const NONE_LINE = SHARED.diaryLines.indexOf(SHARED_TERM_LINES.none);
/** さん starts after 田中 on its line. */
const TERM_FROM = SHARED_TERM_LINES.shared.indexOf(TERM);

const LIVE_ROOT = ".workspace-leaf.mod-active .markdown-source-view.is-live-preview";
const READING_ROOT = ".workspace-leaf.mod-active .markdown-preview-view";
const ENTRY = ".mnb-target-strip .mnb-target-entry";
const MENU_ITEM = ".menu .menu-item";
const SHIFT = 8;

type View = "Live Preview" | "Reading view";
const ROOT: Record<View, string> = { "Live Preview": LIVE_ROOT, "Reading view": READING_ROOT };
const anchorIn = (view: View) => `${ROOT[view]} a.mnb-auto-link.mnb-ambiguous`;

// The vocab note is tagged noun (vocabNote default): spec 006 SDD-7 adds its word type to strip and menu.
const KINDS: Record<string, string> = { [SHARED.vocab]: "vocab · noun", [SHARED.kanji]: "kanji", ...(SHARED.grammar === null ? {} : { [SHARED.grammar]: "grammar" }) };
const linkText = (path: string) => path.replace(/\.md$/, "");
const titleOf = (path: string) => linkText(path.slice(path.lastIndexOf("/") + 1));
const stripOf = (paths: readonly string[]): StripEntrySeen[] => paths.map((p, i) => ({ number: String(i + 1), title: titleOf(p), kind: KINDS[p] ?? "?", href: linkText(p) }));
const menuOf = (paths: readonly string[]): string[] => paths.map((p, i) => `${i + 1} ${titleOf(p)} · ${KINDS[p] ?? "?"}`);
const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const hoverTotal = (e: LinkEvents) => Object.values(e.hover).reduce((a, b) => a + b, 0);

describe.skipIf(!liveAvailable)(`live ambiguous link targets (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const diagnostics: Array<Record<string, unknown>> = [];
	const note = (what: string, data: Record<string, unknown>) => diagnostics.push({ what, ...data });

	const strip = () => ui.eval<TargetStripSeen>(targetStripSnippet());
	const popovers = () => ui.eval<PopoverSeen[]>(hoverPopoversSnippet());
	const menu = () => ui.eval<MenuSeen | null>(menuSnippet());
	const focused = () => ui.eval<FocusSeen>(activeElementSnippet());
	const events = () => ui.eval<LinkEvents>(linkEventsSnippet());
	const ambiguous = (view: View) => ui.eval<AmbiguousLinkSeen[]>(ambiguousLinksSnippet(ROOT[view]));

	const boxOf = async (selector: string, index = 0): Promise<Box> => {
		const box = await ui.eval<Box | null>(boxOfSnippet(selector, index));
		if (box === null) throw new Error(`No visible ${selector} (#${index})`);
		return box;
	};

	/** A click where `box` is, without scrolling first (strip entries and menu items are fixed). */
	const clickBox = async (box: Box, modifiers = 0, button: MouseButton = "left"): Promise<void> => {
		const { x, y } = center(box);
		await ui.moveTo({ x, y }, modifiers);
		await ui.mouse("mousePressed", x, y, modifiers, button);
		await ui.mouse("mouseReleased", x, y, modifiers, button);
	};

	const setCursor = async (line: number, ch = 0): Promise<void> => {
		await ui.eval(setCursorSnippet(line, ch));
	};

	/** No strip, popover or menu left from the step before; the pointer in the corner. */
	const reset = async (): Promise<void> => {
		await ui.mouseAway();
		if ((await menu()) !== null) await ui.cdp.pressKey(ESCAPE);
		await ui.eval(resetTargetsSnippet());
	};

	/** The diary in `view` (Live Preview: the cursor on the heading line), once さん is drawn there. */
	const openDiary = async (view: View): Promise<void> => {
		await reset();
		await ui.open(SHARED.diary, view === "Live Preview" ? "live" : "preview");
		if (view === "Live Preview") await setCursor(0);
		await ui.until(() => ambiguous(view), (links) => links.length > 0, `the double-underlined ${TERM} in ${view}`);
		await ui.eval(linkEventsSnippet());
	};

	/** Hovers さん without a modifier and waits for its strip. */
	const showStrip = async (view: View): Promise<TargetStripSeen> => {
		await ui.hover(anchorIn(view));
		return ui.until(strip, (s) => s.shown, `the target strip of ${TERM} in ${view}`);
	};

	/**
	 * Hovers strip entry `index` (0-based) straight from where the pointer is
	 * and waits for its page preview with its content: the popover is in the
	 * document before the note is rendered into it (its text is "" then).
	 */
	const previewEntry = async (index: number): Promise<PopoverSeen> => {
		await ui.moveTo(center(await boxOf(ENTRY, index)));
		const [shown] = await ui.until(popovers, (p) => (p[0]?.text ?? "") !== "", `the page preview of strip entry ${index + 1} with its content`, 5_000);
		if (shown === undefined) throw new Error("no popover");
		return shown;
	};

	/**
	 * Escape on the open target menu, which must close. When it stays, the
	 * keydowns that reached the window, the keymap's top scope before and
	 * after (an open menu's scope binds Escape) and a second Escape are
	 * reported: a menu that closes on the second Escape was stacked on
	 * another or not yet listening, one that stays never got the key.
	 */
	const escapeMenu = async (where: string): Promise<void> => {
		const keymapBefore = await ui.eval<KeymapTop | null>(keymapTopSnippet());
		await ui.eval(recordKeysSnippet());
		await ui.cdp.pressKey(ESCAPE);
		try {
			await ui.until(menu, (m) => m === null, `the menu to close on Escape (${where})`, 3_000);
		} catch (e) {
			const keys = await ui.eval<KeySeen[]>(keysSeenSnippet());
			note("escape missed", { where, keymapBefore, keymapAfter: await ui.eval<KeymapTop | null>(keymapTopSnippet()), keys, menu: await menu(), focused: await focused() });
			await ui.cdp.pressKey(ESCAPE);
			const second = await ui.until(menu, (m) => m === null, "the menu to close on a second Escape", 1_000).then(() => true, () => false);
			note("escape missed: second Escape", { where, closed: second });
			throw e;
		}
		await ui.eval(keysSeenSnippet());
	};

	const leavesOn = (path: string) => ui.eval<number>(leavesOnSnippet(path));
	const closeLeavesOn = (path: string) => ui.eval(closeLeavesOnSnippet(path));
	const editorHasFocus = () => ui.eval<boolean>(editorHasFocusSnippet());
	const untilActive = (path: string) => ui.until(() => ui.activeFile(), (p) => p === path, `${path} to open`, 5_000);

	/** Changes Manabi's settings through the plugin (as the settings tab does) and waits for a rebuild it starts. */
	const changeSettings = async (body: string): Promise<void> => {
		await ui.withPlugin(body);
		await ui.untilTrue(`app.plugins.plugins.manabi.services.linker.rebuilding === false`, "the linker to finish rebuilding");
		// Reading views re-render on a trailing 400 ms timer (READING_RERENDER_DELAY_MS).
		await sleep(800);
	};

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile(), ...SHARED.files, [LONG.path]: LONG.text, ...WRAP.files }));
		ui = new Driver(session);
		await ui.indexReady();
		await ui.eval(installLinkProbeSnippet());
		// The test vault turns native menus off (vault.ts LIVE_APP_CONFIG): an OS menu is invisible to CDP.
		note("menus", { nativeMenus: await ui.eval<unknown>(`app.vault.getConfig("nativeMenus") ?? null`) });
	}, 120_000);

	afterAll(async () => {
		for (const d of diagnostics) console.log(`[live] TARGETS ${JSON.stringify(d)}`);
		await session?.close();
	});

	it("Page preview lists Manabi link targets as a hover source that previews without the modifier", async () => {
		expect(await ui.eval(hoverSourceSnippet("manabi-targets"))).toEqual({ display: "Manabi link targets", defaultMod: false });
	});

	for (const view of ["Live Preview", "Reading view"] as const) {
		describe(view, () => {
			it(`shared term shows a double underline in ${view}`, async () => {
				await openDiary(view);
				const links = await ambiguous(view);
				expect(links, JSON.stringify(links)).toEqual([
					{ text: TERM, href: linkText(SHARED.ranked[0] ?? ""), label: `${TERM}, ${SHARED.ranked.length} targets`, role: "link", tabindex: "0", hasHref: false, internal: false, numbers: null, numberHrefs: [] },
				]);
				const style = await ui.eval<LinkStyle | null>(linkStyleSnippet(anchorIn(view)));
				expect(style, JSON.stringify(style)).toMatchObject({ borderBottomStyle: "double", borderBottomWidth: "3px", textDecorationLine: "none" });
				// Spec 005: the border is currentcolor, so the underline takes the text colour with or without a word type colour
				// (the colour itself is covered by linker.wordTypes.test.ts).
				expect(style?.borderBottomColor, `underline in the text colour; ${JSON.stringify(style)}`).toBe(style?.color);
				// A word with one target keeps the dotted native link.
				const single = (await ui.eval<AutoLinkSeen[]>(autoLinksSnippet(ROOT[view]))).filter((l) => l.text === "山");
				expect(single.map((l) => l.href)).toEqual([linkText(SHARED.kanji)]);
				const singleStyle = await ui.eval<LinkStyle | null>(linkStyleSnippet(`${ROOT[view]} a.internal-link.mnb-auto-link`));
				expect(singleStyle?.borderBottomStyle).toBe("dotted");
				await ui.hover(anchorIn(view));
				note("hover colour", { view, rest: style?.color, hover: (await ui.eval<LinkStyle | null>(linkStyleSnippet(anchorIn(view))))?.color });
				await reset();
			});

			it(`hover on the shared word shows the strip and no page preview in ${view}`, async () => {
				await openDiary(view);
				const shown = await showStrip(view);
				expect(shown.entries).toEqual(stripOf(SHARED.ranked));
				// Above or below (the diary's word sits near the top of the view); the strict "above" check is the scrolled-note test's.
				const layout = await ui.eval<WordLayout | null>(wordLayoutSnippet(anchorIn(view)));
				if (shown.rect === null || layout === null) throw new Error(`No strip or word box: ${JSON.stringify({ shown, layout })}`);
				const placed = stripPlacement(shown.rect, layout.lines, layout.viewport);
				expect(placed.side, `strip attached to the word; strip ${JSON.stringify(shown.rect)}, word ${JSON.stringify(layout.lines)}`).not.toBe("detached");
				await sleep(1_500);
				expect(await popovers(), "no page preview of the word itself").toEqual([]);
				// With the modifier held, the word still gets no preview of its own (no href, no internal-link).
				await ui.mouseAway();
				await ui.hover(anchorIn(view), MOD);
				await sleep(1_500);
				expect(await popovers(), "no page preview of the word with the modifier").toEqual([]);
				const seen = await events();
				expect(hoverTotal(seen), `no hover-link from the word; ${JSON.stringify(seen)}`).toBe(0);
				await reset();
			});

			it(`hover on entry 2 opens the preview of that note without Mod in ${view}`, async () => {
				await openDiary(view);
				await showStrip(view);
				const shown = await previewEntry(1);
				expect(shown.text, `preview of ${SHARED.ranked[1] ?? "?"}`).toContain(titleOf(SHARED.ranked[1] ?? ""));
				const seen = await events();
				expect(Object.keys(seen.hover), JSON.stringify(seen)).toEqual(["manabi-targets"]);
				const z = (await strip()).zIndex;
				note("z-index", { view, strip: z, popover: shown.zIndex });
				await reset();
			});

			it(`preview stays open while the pointer moves into it in ${view}`, async () => {
				await openDiary(view);
				await showStrip(view);
				await previewEntry(1);
				// The preview may still move while its content loads; measure it settled.
				await sleep(500);
				const [before] = await popovers();
				if (before === undefined) throw new Error("The preview of entry 2 closed before the pointer moved into it");
				await ui.moveTo(center(before.rect));
				await sleep(800);
				const [after] = await popovers();
				expect(after, "the preview stays while the pointer is on it").toBeDefined();
				expect((await strip()).shown, "the strip stays while the pointer is on its preview").toBe(true);
				expect(after && (after.rect.x > 20 || after.rect.y > 20), `not moved to the top-left corner: ${JSON.stringify(after?.rect)}`).toBe(true);
				expect(Math.abs((after?.rect.x ?? 0) - before.rect.x) + Math.abs((after?.rect.y ?? 0) - before.rect.y), "the preview did not move").toBeLessThan(4);
				// Leaving word, strip and preview: the strip hides after its 300 ms grace.
				const left = Date.now();
				await ui.mouseAway();
				const early = (await strip()).shown;
				await ui.until(strip, (s) => !s.shown, "the strip to hide after the pointer left", 2_000);
				note("strip hide", { view, shownRightAfterLeaving: early, hiddenAfterMs: Date.now() - left });
				await reset();
			});

			it(`click on a strip entry opens that note in ${view}`, async () => {
				await openDiary(view);
				await showStrip(view);
				const last = SHARED.ranked.length - 1;
				await clickBox(await boxOf(ENTRY, last));
				const target = SHARED.ranked[last] ?? "";
				expect(await untilActive(target)).toBe(target);
				const seen = await events();
				expect(seen.opens.map((o) => o.linktext), JSON.stringify(seen)).toEqual([linkText(target)]);
				expect((await strip()).shown).toBe(false);
			});

			it(`click on the shared word opens the primary target in ${view}`, async () => {
				await openDiary(view);
				await ui.clickAt(anchorIn(view));
				const primary = SHARED.ranked[0] ?? "";
				expect(await untilActive(primary)).toBe(primary);
				await sleep(500);
				const seen = await events();
				expect(seen.opens.map((o) => o.linktext), JSON.stringify(seen)).toEqual([linkText(primary)]);
				expect(await leavesOn(primary)).toBe(1);
			});

			it(`Mod-click and middle click on the shared word open the primary in a new tab in ${view}`, async () => {
				const primary = SHARED.ranked[0] ?? "";
				for (const [how, modifiers, button] of [["Mod-click", MOD, "left"], ["middle click", 0, "middle"]] as const) {
					await closeLeavesOn(primary);
					await openDiary(view);
					await ui.clickAt(anchorIn(view), modifiers, 0, button);
					await ui.until(() => leavesOn(primary), (n) => n === 1, `${how}: ${primary} in a new tab`, 5_000).catch(async (e: unknown) => {
						// What the click reached: the opens Manabi saw, where the cursor went, whether the word is still drawn.
						const cursorLine = view === "Live Preview" ? await ui.eval<number | null>(cursorLineOnSnippet(SHARED.diary)) : null;
						note("new tab missed", { view, how, events: await events(), cursorLine, anchors: (await ambiguous(view)).length });
						throw e;
					});
					expect(await leavesOn(SHARED.diary), `${how}: the diary stays open`).toBe(1);
					const seen = await events();
					expect(seen.opens.map((o) => o.linktext), `${how}: ${JSON.stringify(seen)}`).toEqual([linkText(primary)]);
					if (view === "Live Preview") {
						const line = await ui.eval<number | null>(cursorLineOnSnippet(SHARED.diary));
						expect(line, `${how}: the diary's leaf is still there`).not.toBeNull();
						expect(line, `${how}: the cursor stays off the line of ${TERM}`).not.toBe(SHARED_LINE);
					}
				}
				await closeLeavesOn(primary);
			});

			it(`right-click on the shared word shows the menu in ${view}`, async () => {
				await openDiary(view);
				await ui.clickAt(anchorIn(view), 0, 0, "right");
				const shown = await ui.until(menu, (m) => m !== null, "a menu after the right-click");
				expect(shown?.items, "the target menu, not the editor's menu").toEqual(menuOf(SHARED.ranked));
				note("menu position", { view, menu: shown?.rect, word: await boxOf(anchorIn(view)) });
				// SDD AC-5.3 (spec 005): one menu, which Escape closes.
				await sleep(100);
				expect((await menu())?.count, "one menu after one right-click").toBe(1);
				await escapeMenu(`right-click, ${view}`);
				if (view === "Live Preview") {
					expect(await editorHasFocus(), "focus back in the editor").toBe(true);
				} else {
					expect((await focused()).label, "focus back on the word").toBe(`${TERM}, ${SHARED.ranked.length} targets`);
				}
				// Choosing an item opens it; where the focus ends up is reported (the restoreFocus race of the drift check).
				await ui.clickAt(anchorIn(view), 0, 0, "right");
				await ui.until(menu, (m) => m !== null, "the menu again");
				await clickBox(await boxOf(MENU_ITEM, 1));
				const second = SHARED.ranked[1] ?? "";
				expect(await untilActive(second)).toBe(second);
				await sleep(500);
				note("focus after menu item", {
					view,
					focused: await focused(),
					inActiveLeaf: await ui.eval<boolean>(`app.workspace.activeLeaf.view.containerEl.contains(activeDocument.activeElement)`),
				});
			});
		});
	}

	describe("command", () => {
		it("command shows the menu", async () => {
			const at = async (ch: number, mode: "live" | "source") => {
				await reset();
				await ui.open(SHARED.diary, mode);
				await setCursor(SHARED_LINE, ch);
				await ui.command("manabi:show-link-targets");
				const shown = await ui.until(menu, (m) => m !== null, `the target menu (${mode}, ch ${ch})`);
				expect(shown?.items, `${mode}, ch ${ch}`).toEqual(menuOf(SHARED.ranked));
				const word = await ui.eval<{ left: number; bottom: number } | null>(coordsAtSnippet(SHARED_LINE, TERM_FROM));
				note("command menu position", { mode, ch, menu: shown?.rect, term: word });
				await escapeMenu(`command, ${mode}, ch ${ch}`);
				expect(await editorHasFocus(), `${mode}: focus back in the editor`).toBe(true);
			};
			// Inside the term, at its start and right after it; Live Preview and source mode.
			await at(TERM_FROM + 1, "live");
			await at(TERM_FROM, "live");
			await at(TERM_FROM + TERM.length, "live");
			await at(TERM_FROM + 1, "source");
		});

		it("command without an automatic link at the cursor shows a notice", async () => {
			await reset();
			await ui.open(SHARED.diary, "live");
			await setCursor(NONE_LINE, 2);
			await ui.command("manabi:show-link-targets");
			await ui.until(() => ui.notices(), (n) => n.includes("No automatic link at the cursor."), "the no-link notice");
			expect(await menu()).toBeNull();
		});

		it("command is unavailable in Reading view and where automatic links are off", async () => {
			/**
			 * Asked as the palette asks (the editor check with checking=true).
			 * Running it must show nothing: executeCommandById returns true on
			 * 1.15 whenever the command ran without throwing, so its return is
			 * only reported. The notice of the test before stays on screen for
			 * seconds: cleared first, or it would pass for a new one.
			 */
			const unavailable = async (where: string): Promise<void> => {
				await ui.eval(clearNoticesSnippet());
				const seen = await ui.eval<CommandAvailability>(commandAvailabilitySnippet("manabi:show-link-targets"));
				const executed = await ui.eval<boolean>(executeCommandSnippet("manabi:show-link-targets"));
				note("command availability", { where, ...seen, executed });
				expect(seen.editorCheck, `${where}: ${JSON.stringify({ ...seen, executed })}`).not.toBe(true);
				await sleep(300);
				expect(await menu(), `${where}: no menu`).toBeNull();
				expect(await ui.notices(), `${where}: no notice`).not.toContain("No automatic link at the cursor.");
			};
			await reset();
			await ui.open(SHARED.diary, "preview");
			await unavailable("Reading view");
			await ui.open(SHARED.diary, "live");
			await setCursor(SHARED_LINE, TERM_FROM + 1);
			try {
				await changeSettings(`p.settings.linker.enabled = false`);
				await unavailable("links off");
			} finally {
				await changeSettings(`p.settings.linker.enabled = null`);
			}
		});
	});

	it("vocab note shows an own-note fallback link", async () => {
		const own = { text: TERM, href: linkText(SHARED.ownNote[0] ?? ""), label: `${TERM}, ${SHARED.ownNote.length} targets` };
		for (const view of ["Reading view", "Live Preview"] as const) {
			await reset();
			await ui.open(SHARED.vocab, view === "Live Preview" ? "live" : "preview");
			if (view === "Live Preview") await setCursor(0);
			const links = await ui.until(() => ambiguous(view), (l) => l.length > 0, `${TERM} linked in its own note (${view})`);
			expect(links.map((l) => ({ text: l.text, href: l.href, label: l.label })), view).toEqual([own]);
			expect((await showStrip(view)).entries, `${view}: the note itself is no target`).toEqual(stripOf(SHARED.ownNote));
		}
		await reset();
	});

	it("numbered targets on renders [1|2|3] with native preview", async () => {
		const numbers = `[${SHARED.ranked.map((_, i) => i + 1).join("|")}]`;
		const builds = await ui.eval<number>(`app.plugins.plugins.manabi.services.linker.rebuildCount`);
		try {
			await ui.withPlugin(`p.settings.linker.numberedTargets = true`);
			for (const view of ["Live Preview", "Reading view"] as const) {
				await openDiary(view);
				const [link] = await ui.until(() => ambiguous(view), (l) => l[0]?.numbers === numbers, `${numbers} after ${TERM} in ${view}`);
				expect(link?.numberHrefs, view).toEqual(SHARED.ranked.map(linkText));
				// Each number is a native link: Obsidian previews it with the modifier and opens it.
				await ui.hover(`${ROOT[view]} .mnb-target-numbers a.internal-link`, MOD, 1);
				const [shown] = await ui.until(popovers, (p) => (p[0]?.text ?? "") !== "", `the native preview of number 2 with its content (${view})`, 5_000);
				expect(shown?.text, view).toContain(titleOf(SHARED.ranked[1] ?? ""));
				const seen = await events();
				expect(seen.hover["manabi-targets"], `${view}: native hover-link, not the strip's; ${JSON.stringify(seen)}`).toBeUndefined();
				expect(hoverTotal(seen), `${view}: one hover-link; ${JSON.stringify(seen)}`).toBe(1);
				await reset();
				await ui.clickAt(`${ROOT[view]} .mnb-target-numbers a.internal-link`, 0, 2);
				const third = SHARED.ranked[2] ?? "";
				expect(await untilActive(third), view).toBe(third);
			}
			expect(await ui.eval<number>(`app.plugins.plugins.manabi.services.linker.rebuildCount`), "numbers toggle without a rebuild").toBe(builds);
		} finally {
			await ui.withPlugin(`p.settings.linker.numberedTargets = false`);
		}
		await openDiary("Live Preview");
		await ui.until(() => ambiguous("Live Preview"), (l) => l[0]?.numbers === null, "the numbers gone again without a rebuild");
		expect(await ui.eval<number>(`app.plugins.plugins.manabi.services.linker.rebuildCount`)).toBe(builds);
	});

	it("changing target order re-ranks without restart", async () => {
		const builds = await ui.eval<number>(`app.plugins.plugins.manabi.services.linker.rebuildCount`);
		try {
			await changeSettings(`p.settings.linker.kindOrder = ${lit(REORDERED_KINDS)}`);
			expect(await ui.eval<number>(`app.plugins.plugins.manabi.services.linker.rebuildCount`), "rebuilt once, no plugin reload").toBe(builds + 1);
			for (const view of ["Live Preview", "Reading view"] as const) {
				await openDiary(view);
				expect((await showStrip(view)).entries, view).toEqual(stripOf(SHARED.reordered));
				await reset();
			}
		} finally {
			await changeSettings(`p.settings.linker.kindOrder = ${lit(LINK_KIND_IDS)}`);
		}
		await openDiary("Reading view");
		expect((await showStrip("Reading view")).entries, "the default order back").toEqual(stripOf(SHARED.ranked));
		await reset();
	});

	it("strip hides on Escape, scroll, a linker change and an edit", async () => {
		const hidesOn = async (view: View, what: string, act: () => Promise<unknown>) => {
			await openDiary(view);
			await showStrip(view);
			await act();
			await ui.until(strip, (s) => !s.shown, `the strip to hide on ${what} (${view})`, 2_000);
		};
		await hidesOn("Reading view", "Escape", () => ui.cdp.pressKey(ESCAPE));
		await hidesOn("Reading view", "scroll", () => ui.eval(dispatchScrollSnippet(READING_ROOT)));
		await hidesOn("Reading view", "a linker change", () => ui.eval(`app.plugins.plugins.manabi.services.linker.reconfigure().then(() => true)`));
		await hidesOn("Live Preview", "Escape", () => ui.cdp.pressKey(ESCAPE));
		const last = SHARED.diaryLines.length - 1;
		try {
			await hidesOn("Live Preview", "an edit", () => ui.eval(insertAtLineSnippet(last, "x")));
		} finally {
			await ui.eval(undoInsertAtLineSnippet(last, "x"));
		}
		await reset();
	});

	// SDD AC-2.2 (above the word, below it without room, inside the window) and the drift check's placement items.
	describe("strip placement", () => {
		const layoutOf = (view: View) => ui.eval<WordLayout | null>(wordLayoutSnippet(anchorIn(view)));

		it("strip of a wrapped shared word stays in the window next to one of its line boxes", async () => {
			await openDiary("Reading view");
			try {
				const wrapped = await ui.eval<{ lines: number; width: string; computed: { width: string; wordBreak: string } } | null>(wrapWordSnippet(anchorIn("Reading view")));
				const layout = await ui.until(() => layoutOf("Reading view"), (l) => (l?.lines.length ?? 0) >= 2, `${TERM} wrapped onto two lines (${JSON.stringify(wrapped)})`, 2_000);
				const [firstLine] = layout?.lines ?? [];
				if (layout === null || firstLine === undefined) throw new Error(`${TERM} has no line boxes`);
				// Onto a line box, not the word's bounding box: its centre can lie on the text around the wrapped word.
				const { x, y } = center(firstLine);
				await ui.moveTo({ x: x - 30, y });
				await ui.moveTo({ x, y });
				const shown = await ui.until(strip, (s) => s.shown, `the target strip of the wrapped ${TERM}`);
				if (shown.rect === null) throw new Error("The strip has no box");
				const placed = stripPlacement(shown.rect, layout.lines, layout.viewport);
				note("strip placement", { case: "wrapped word", view: "Reading view", placed, strip: shown.rect, lines: layout.lines, viewport: layout.viewport });
				const seen = `strip ${JSON.stringify(shown.rect)}, lines ${JSON.stringify(layout.lines)}`;
				expect(placed.side, `attached to the first or last line box; ${seen}`).not.toBe("detached");
				expect(placed.inViewport, `inside the window ${JSON.stringify(layout.viewport)}; ${seen}`).toBe(true);
			} finally {
				await ui.eval(unwrapWordSnippet());
				await reset();
			}
		});

		for (const view of ["Live Preview", "Reading view"] as const) {
			it(`strip sits right above the shared word in a scrolled note in ${view}`, async () => {
				await reset();
				await ui.open(LONG.path, view === "Live Preview" ? "live" : "preview");
				if (view === "Live Preview") await setCursor(0);
				// Both views render lazily: bring the word's line into the rendered range, then the word to the middle.
				await ui.eval(scrollToLineSnippet(LONG.sharedLine));
				await ui.until(() => ambiguous(view), (l) => l.length > 0, `${TERM} rendered in the long note (${view})`);
				const scrolled = await ui.eval<{ scrollTop: number | null } | null>(centerInScrollerSnippet(anchorIn(view)));
				expect(scrolled?.scrollTop ?? 0, `the note is scrolled; ${JSON.stringify(scrolled)}`).toBeGreaterThan(100);
				// The strip hides on scroll: let the scrolling settle before the hover.
				await sleep(300);
				const shown = await showStrip(view);
				const layout = await layoutOf(view);
				if (shown.rect === null || layout === null) throw new Error(`No strip or word box: ${JSON.stringify({ shown, layout })}`);
				const placed = stripPlacement(shown.rect, layout.lines, layout.viewport);
				note("strip placement", { case: "scrolled note", view, scrollTop: scrolled?.scrollTop, placed, strip: shown.rect, lines: layout.lines, viewport: layout.viewport });
				const seen = `strip ${JSON.stringify(shown.rect)}, word ${JSON.stringify(layout.lines)}`;
				expect(placed.side, `above the word's current box; ${seen}`).toBe("above");
				expect(placed.inViewport, `inside the window ${JSON.stringify(layout.viewport)}; ${seen}`).toBe(true);
				await reset();
			});
		}
	});

	// SDD AC-2.9 (spec 005). The strip's own max-width (styles.css .mnb-target-strip) is the constraint: nothing is forced.
	for (const view of ["Live Preview", "Reading view"] as const) {
		it(`a strip that does not fit on one line wraps and shortens long titles in ${view}`, async () => {
			await reset();
			await ui.open(WRAP.diary, view === "Live Preview" ? "live" : "preview");
			if (view === "Live Preview") await setCursor(0);
			await ui.until(() => ambiguous(view), (l) => l.some((a) => a.text === WRAP.term), `the double-underlined ${WRAP.term} in ${view}`);
			await showStrip(view);
			const layout = await ui.eval<StripEntryLayout[]>(stripEntriesLayoutSnippet());
			const seen = JSON.stringify(layout);
			expect(layout.map((e) => e.href), `every target listed; ${seen}`).toEqual(WRAP.ranked.map(linkText));
			expect(new Set(layout.map((e) => e.top)).size, `entries on two rows or more; ${seen}`).toBeGreaterThanOrEqual(2);
			const long = layout.find((e) => e.href === linkText(WRAP.longTitle));
			expect(long, `the long title shortened with an ellipsis; ${seen}`).toMatchObject({ textOverflow: "ellipsis", whiteSpace: "nowrap", overflows: true });
			note("strip wrap", { view, layout, strip: (await strip()).rect });
			await reset();
		});
	}

	/**
	 * SDD: no strip while an IME composes (pointer enter and long press check
	 * the editor's composition). Live Preview draws no automatic link while
	 * CodeMirror composes (buildDecorations), so the pointer goes to where
	 * the word was drawn before the composition started.
	 */
	it("no strip appears while Japanese text is composed", async () => {
		await openDiary("Live Preview");
		await setCursor(NONE_LINE, SHARED_TERM_LINES.none.length);
		const word = await boxOf(anchorIn("Live Preview"));
		const composing = () => ui.eval<boolean>(editorComposingSnippet());
		/**
		 * CDP's insertText("") commits a composition in Chromium, but nothing
		 * guarantees it: each next way out runs only while CodeMirror still
		 * composes. Resolves to the way that ended it, null when none did.
		 */
		const endComposition = async (): Promise<string | null> => {
			const ways: Array<[string, () => Promise<unknown>]> = [
				["insertText", () => ui.cdp.insertText("")],
				["imeSetComposition + insertText", async () => {
					await ui.cdp.imeSetComposition("");
					await ui.cdp.insertText("");
				}],
				["blur and refocus", () => ui.eval(refocusEditorSnippet())],
			];
			for (const [way, run] of ways) {
				await run();
				if (await ui.until(composing, (c) => !c, `the composition to end (${way})`, 1_000).then(() => true, () => false)) return way;
			}
			return null;
		};
		let composed = false;
		try {
			await ui.cdp.imeSetComposition("たべ");
			composed = await ui.until(composing, (c) => c, "a composition in the editor", 1_000).then(() => true, () => false);
			if (composed) {
				const { x, y } = center(word);
				await ui.moveTo({ x: x - 30, y });
				await ui.moveTo({ x, y });
				await sleep(800);
				const during = await strip();
				note("ime", { composed, stripShownWhileComposing: during.shown, anchorsWhileComposing: (await ambiguous("Live Preview")).length });
				expect(during.shown, "no strip while composing").toBe(false);
			} else {
				note("ime", { composed, reason: "CodeMirror saw no composition from Input.imeSetComposition: check by hand (docs/live-testing.md)" });
			}
		} finally {
			const endedBy = await endComposition();
			note("ime end", { composed, endedBy });
			// A composition left open would swallow the restore and every later keystroke: fail here, by name.
			await ui.until(composing, (c) => !c, "the IME composition to end after cleanup (insertText, imeSetComposition + insertText, blur and refocus)", 2_000);
			const restored = await ui.eval<boolean>(restoreLineSnippet(NONE_LINE, SHARED_TERM_LINES.none));
			expect(restored, "the composed text is gone again").toBe(true);
		}
		if (composed) {
			// Control: once the composition has ended, the same hover shows the strip.
			await ui.mouseAway();
			expect((await showStrip("Live Preview")).shown, "the strip after the composition").toBe(true);
		}
		await reset();
	});

	it("Reading view: Tab focuses the shared word and Enter opens the primary", async () => {
		await openDiary("Reading view");
		// A click on plain text before the word sets the sequential focus starting point there.
		await ui.clickAt(`${READING_ROOT} p`, 0, 0);
		const trail: FocusSeen[] = [];
		for (let i = 0; i < 3; i++) {
			await ui.cdp.pressKey(TAB);
			const now = await focused();
			trail.push(now);
			if (now.label === `${TERM}, ${SHARED.ranked.length} targets`) break;
		}
		note("tab order", { trail });
		expect(trail.at(-1)?.label, `Tab reaches ${TERM}; trail ${JSON.stringify(trail)}`).toBe(`${TERM}, ${SHARED.ranked.length} targets`);
		await ui.eval(linkEventsSnippet());
		await ui.cdp.pressKey(ENTER);
		const primary = SHARED.ranked[0] ?? "";
		expect(await untilActive(primary)).toBe(primary);
		expect((await events()).opens.map((o) => o.linktext)).toEqual([linkText(primary)]);
	});

	/**
	 * Chromium opens a keyboard context menu only on a rawKeyDown, and never
	 * for Shift+F10 on macOS (WebFrameWidgetImpl::HandleKeyEvent): there the
	 * Shift+F10 line shows no menu by design and stays a manual check on
	 * Windows/Linux (test/manual/results.md).
	 */
	it("Reading view: Shift+F10 and the Menu key on the focused word (reported, not asserted)", async () => {
		for (const [name, key] of [
			["Shift+F10", { key: "F10", code: "F10", keyCode: 121, modifiers: SHIFT, raw: true }],
			["Menu key", { key: "ContextMenu", code: "ContextMenu", keyCode: 93, raw: true }],
		] as const) {
			await openDiary("Reading view");
			await ui.eval(focusSnippet(anchorIn("Reading view")));
			await ui.cdp.pressKey(key);
			const shown = await ui.until(menu, (m) => m !== null, `a menu on ${name}`, 1_500).catch(() => null);
			note("keyboard menu", { key: name, platform: process.platform, items: shown?.items ?? null, menu: shown?.rect ?? null, word: await boxOf(anchorIn("Reading view")) });
			if (shown !== null) await escapeMenu(`keyboard, ${name}`).catch(() => undefined);
		}
		await reset();
	});

	it("the diary note is never changed by the links", async () => {
		await ui.until(() => ui.readDisk(SHARED.diary), (t) => t === DIARY_TEXT, "the diary unchanged on disk");
	});
});
