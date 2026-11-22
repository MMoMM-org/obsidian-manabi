/**
 * Live: Obsidian's settings search finds Manabi's settings (plan T7.3,
 * research §6.3 "settings search finds Manabi"; PRD AC-17.5). The settings
 * open on their first tab (not Manabi's); the test types the term, chooses
 * the hit in the result list and expects the Manabi tab with that row, so a
 * pass proves the search reached the declarative definitions. Search terms
 * are setting names from src/ui/settings/definitions.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Driver } from "./driver";
import { dataFile } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import {
	SETTINGS_ROOT,
	activateSearchResultSnippet,
	lit,
	searchKeySnippet,
	settingShownSnippet,
	settingsSearchProbeSnippet,
	typeInModalSnippet,
	type SearchKeyResult,
	type SearchResultClick,
	type SettingShown,
} from "./page";

/** Search inputs Obsidian has used for the settings search; the first visible one is typed into. */
const SEARCH_INPUT = 'input[type="search"], .setting-search input, .vertical-tab-header input[type="text"], input[placeholder*="earch"]';

describe.skipIf(!liveAvailable)(`live settings search (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault(dataFile()));
		ui = new Driver(session);
	}, 120_000);

	afterEach(async () => {
		await ui?.closeSettings();
	});

	const isShown = (name: string, timeoutMs = 1_500): Promise<boolean> =>
		ui.until(() => ui.eval<SettingShown>(settingShownSnippet(name)), (v) => v.row, `the ${lit(name)} row`, timeoutMs).then(
			() => true,
			() => false,
		);

	/**
	 * Chooses the hit until the setting shows: `click()` (already done by the
	 * lookup), pointer and mouse events in the hit's window, a CDP mouse click
	 * when the hit is in the main window, then the keyboard (ArrowDown until
	 * the hit is selected, at most 10 times, then Enter). Returns the path
	 * that worked; fails with all paths tried.
	 */
	const chooseHit = async (name: string, hit: SearchResultClick): Promise<string> => {
		if (await isShown(name)) return "click()";
		await ui.eval(activateSearchResultSnippet(name, "pointer"));
		if (await isShown(name)) return "pointer events";
		if (hit.mainDocument && hit.center !== null) {
			const { x, y } = hit.center;
			await ui.mouse("mouseMoved", x, y);
			await ui.mouse("mousePressed", x, y);
			await ui.mouse("mouseReleased", x, y);
			if (await isShown(name)) return "CDP mouse";
		}
		const keys: string[] = [];
		for (let i = 0; i < 10; i++) {
			const step = await ui.eval<SearchKeyResult>(searchKeySnippet("ArrowDown"));
			keys.push(String(step.selected));
			if (step.selected === name) break;
		}
		await ui.eval(searchKeySnippet("Enter"));
		if (await isShown(name, 3_000)) return `keyboard (${keys.length}× ArrowDown, Enter)`;
		throw new Error(`No path showed ${lit(name)}: click(), pointer events${hit.mainDocument ? ", CDP mouse" : " (CDP mouse skipped: the hit is in another window)"}, keyboard (selected after each ArrowDown: ${keys.join(", ")}); window ${JSON.stringify(await ui.diagnose())}`);
	};

	afterAll(async () => {
		await session?.close();
	});

	it.each([
		["romaji-to-kana", "Romaji-to-kana typing help"],
		["tag root", "Tag root"],
		["book folder pattern", "Book folder pattern"],
		["note review", "Note review"],
		["review", "Note review"],
	])("AC-17.5 RV-2.6: searching %j finds Manabi's %j setting", async (term, name) => {
		await ui.closeAll();
		await ui.openSettings("first");
		const typed = await ui.until(() => ui.eval<boolean>(typeInModalSnippet(SEARCH_INPUT, term, "settings")), Boolean, "a settings search input").catch(async (e: unknown) => {
			const inputs = await ui.eval<string[]>(`[...((${SETTINGS_ROOT}) || document).querySelectorAll("input")].map((i) => i.outerHTML.slice(0, 160))`);
			throw new Error(`${e instanceof Error ? e.message : String(e)}\nInputs in the settings dialog: ${JSON.stringify(inputs)}`);
		});
		expect(typed).toBe(true);
		console.log(`[live] settings search ${lit(term)} typed; probe: ${JSON.stringify(await ui.eval(settingsSearchProbeSnippet()))}`);

		// 1.15.0 lists the hits and shows a setting only once a hit is chosen (user check of host run 3).
		const hit = await ui.until(() => ui.eval<SearchResultClick>(activateSearchResultSnippet(name, "click")), (r) => r.clicked, `${lit(name)} among the search results`).catch(async (e: unknown) => {
			throw new Error(`${e instanceof Error ? e.message : String(e)}\nSearch probe: ${JSON.stringify(await ui.eval(settingsSearchProbeSnippet()))}`);
		});
		const path = await chooseHit(name, hit);
		console.log(`[live] settings search ${lit(term)}: chose ${hit.seen.join(" | ")} by ${path}`);
		const shown = await ui.eval<SettingShown>(settingShownSnippet(name));
		expect(shown.row, `the ${lit(name)} row shown after choosing the hit (${path})`).toBe(true);
		expect(shown.tab, "the Manabi tab is the active one").toContain("Manabi");
	});
});
