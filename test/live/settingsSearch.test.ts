/**
 * Live: Obsidian's settings search finds Manabi's settings (plan T7.3,
 * research §6.3 "settings search finds Manabi"; PRD AC-17.5). The settings
 * open on their first tab (not Manabi's), so a hit proves the search reached
 * the declarative definitions. Search terms are setting names from
 * src/ui/settings/definitions.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Driver } from "./driver";
import { dataFile } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { lit, openSettingsSnippet, typeInModalSnippet } from "./page";

/** Search inputs Obsidian has used for the settings search; the first visible one is typed into. */
const SEARCH_INPUT = 'input[type="search"], .setting-search input, .vertical-tab-header input[type="text"], input[placeholder*="earch"]';

interface SearchHits {
	/** Visible setting names in the settings content. */
	names: string[];
	/** Text near the hits that names the plugin (group headings, tab labels). */
	context: string;
}

const HITS = `(() => {
	const modal = [...document.querySelectorAll(".modal-container .modal")].pop();
	if (!modal) return { names: [], context: "" };
	const visible = (el) => el.getClientRects().length > 0;
	const names = [...modal.querySelectorAll(".setting-item-name")].filter(visible).map((n) => n.textContent.trim());
	const context = [...modal.querySelectorAll(".setting-item-heading, .vertical-tab-nav-item.is-active, .setting-search-result-heading, h2, h3")].filter(visible).map((n) => n.textContent.trim()).join(" | ");
	return { names, context };
})()`;

describe.skipIf(!liveAvailable)(`live settings search (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;

	beforeAll(async () => {
		session = await launchObsidian(await buildVault(dataFile()));
		ui = new Driver(session);
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it.each([
		["romaji-to-kana", "Romaji-to-kana typing help"],
		["tag root", "Tag root"],
		["book folder pattern", "Book folder pattern"],
	])("AC-17.5: searching %j finds Manabi's %j setting", async (term, name) => {
		await ui.closeAll();
		await ui.eval(openSettingsSnippet("first"));
		await ui.untilTrue(`document.querySelector(".modal.mod-settings") !== null`, "the settings dialog");
		const typed = await ui.until(() => ui.eval<boolean>(typeInModalSnippet(SEARCH_INPUT, term)), Boolean, "a settings search input").catch(async (e: unknown) => {
			const inputs = await ui.eval<string[]>(`[...document.querySelectorAll(".modal.mod-settings input")].map((i) => i.outerHTML.slice(0, 160))`);
			throw new Error(`${e instanceof Error ? e.message : String(e)}\nInputs in the settings dialog: ${JSON.stringify(inputs)}`);
		});
		expect(typed).toBe(true);
		const hits = await ui.until(() => ui.eval<SearchHits>(HITS), (h) => h.names.includes(name), `${lit(name)} among the search results`);
		console.debug(`[live] settings search ${lit(term)}: ${hits.names.length} results; context: ${hits.context}`);
		expect(hits.names).toContain(name);
	});
});
