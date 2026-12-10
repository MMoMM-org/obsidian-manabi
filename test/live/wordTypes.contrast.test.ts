/**
 * Live: contrast of the default word type colours (spec 006 T5.2; SDD
 * Quality Requirements, ADR-3, SDD-3, SDD-9; PRD AC-1.5, AC-3.2). Spec ids
 * stay out of the titles: the traceability gate maps `AC-N.k` titles to
 * spec 001.
 *
 * Reads the computed colour of every coloured automatic link and the
 * computed backgrounds behind it (contrast.ts resolves the translucent tint
 * of a callout over the note), in the sample note (`wordTypeFixture`) and in
 * its callout note, in Live Preview and Reading view, in Obsidian's default
 * light and dark theme, and asserts the WCAG ratio ≥ 4.5:1. Then emulates a
 * theme without `--color-blue/orange/purple/cyan` and expects the link
 * colour mixed 50 % with the text colour
 * (`color-mix(in srgb, var(--link-color) 50%, var(--text-normal))`).
 *
 * Every measurement is printed as a `[live] WORD-TYPES-CONTRAST …` line,
 * passing or not.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureTheme } from "./capture";
import { MIN_TEXT_CONTRAST, colourDistance, contrastRatio, effectiveBackground, hexOf, mixSrgb, parseCssColour } from "./contrast";
import { Driver, type NoteMode } from "./driver";
import { WORD_TYPE_CALLOUT_LINES, WORD_TYPE_LINKS, dataFile, wordTypeFixture } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { THEMES, type Theme } from "./mockups";
import { resetTargetsSnippet, setCursorSnippet, themeColoursRemovedSnippet, wordTypeLinksSnippet, type WordTypeLinkSeen, type WordTypeLinksSeen } from "./page";

const F = wordTypeFixture();
/** The theme's link colour mixed 50 % with the text colour (styles.css, a type without its theme variable). */
const FALLBACK_LINK_SHARE = 0.5;
/** Channel rounding of computed `color-mix()` results. */
const MIX_TOLERANCE = 2;

const VIEWS = ["Live Preview", "Reading view"] as const;
type View = (typeof VIEWS)[number];
const MODE: Record<View, NoteMode> = { "Live Preview": "live", "Reading view": "preview" };
const ROOT: Record<View, string> = {
	"Live Preview": ".workspace-leaf.mod-active .markdown-source-view.is-live-preview",
	"Reading view": ".workspace-leaf.mod-active .markdown-preview-view",
};

interface Place {
	name: "note" | "callout";
	path: string;
	heading: string;
	/** Coloured links the note shows with default settings. */
	typed: number;
}

const typedIn = (lines: readonly (keyof typeof WORD_TYPE_LINKS)[]): number => lines.filter((line) => WORD_TYPE_LINKS[line].wordType !== null).length;
const PLACES: readonly Place[] = [
	{ name: "note", path: F.sample, heading: "# Word types", typed: typedIn(Object.keys(WORD_TYPE_LINKS) as Array<keyof typeof WORD_TYPE_LINKS>) },
	{ name: "callout", path: F.callout, heading: "# Word types in a callout", typed: typedIn(WORD_TYPE_CALLOUT_LINES) },
];

interface Measured {
	theme: Theme;
	place: Place["name"];
	view: View;
	text: string;
	wordType: string | null;
	color: string;
	background: string;
	ratio: number;
	inCallout: boolean;
	customColor: string;
}

const coloured = (seen: WordTypeLinksSeen): WordTypeLinkSeen[] => seen.links.filter((l) => l.wordType !== null);
/** JSON for logs and messages; ratios are rounded here only, the pass/fail comparison uses the exact value. */
const show = (value: unknown): string => JSON.stringify(value, (key, v: unknown) => (key === "ratio" && typeof v === "number" ? Math.round(v * 100) / 100 : v));

function parsed(css: string, what: string) {
	const colour = parseCssColour(css);
	if (colour === null) throw new Error(`Unreadable ${what} ${show(css)}`);
	return colour;
}

describe.skipIf(!liveAvailable)(`live word type colour contrast (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const rows: Array<Record<string, unknown>> = [];

	const links = (view: View) => ui.eval<WordTypeLinksSeen>(wordTypeLinksSnippet(ROOT[view]));

	/** `place` alone in one leaf in `view` (Live Preview: cursor on the heading), pointer away, once all its coloured links are drawn. */
	const display = async (place: Place, view: View): Promise<WordTypeLinksSeen> => {
		await ui.mouseAway();
		await ui.eval(resetTargetsSnippet());
		await ui.closeAll();
		await ui.open(place.path, MODE[view]);
		if (view === "Live Preview") {
			await ui.eval(setCursorSnippet((F.files[place.path] ?? "").split("\n").indexOf(place.heading)));
		}
		return ui.until(() => links(view), (seen) => coloured(seen).length === place.typed, `${place.typed} coloured links in the ${place.name} (${view})`);
	};

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile(), ...F.files }));
		ui = new Driver(session);
		await ui.indexReady();
	}, 120_000);

	afterAll(async () => {
		for (const row of rows) console.log(`[live] WORD-TYPES-CONTRAST ${show(row)}`);
		await ui?.eval(themeColoursRemovedSnippet(false)).catch(() => undefined);
		await session?.close();
	});

	for (const theme of THEMES) {
		it(`default word type colours reach 4.5:1 on the note and the callout background, ${theme} theme`, async () => {
			await ensureTheme(ui, theme);
			const measured: Measured[] = [];
			for (const place of PLACES) {
				for (const view of VIEWS) {
					const seen = await display(place, view);
					for (const link of coloured(seen)) {
						const background = effectiveBackground(link.backgrounds);
						const ratio = contrastRatio(parsed(link.color, `colour of ${link.text}`), background);
						measured.push({ theme, place: place.name, view, text: link.text, wordType: link.wordType, color: hexOf(parsed(link.color, "colour")), background: hexOf(background), ratio, inCallout: link.inCallout, customColor: link.customColor });
					}
				}
			}
			rows.push(...measured.map((m) => ({ ...m })));
			expect(measured.filter((m) => m.customColor !== ""), "default colours only (no custom colour)").toEqual([]);
			expect(measured.filter((m) => m.inCallout !== (m.place === "callout")), "callout links sit in the callout, note links do not").toEqual([]);
			for (const place of PLACES) for (const view of VIEWS) expect(measured.filter((m) => m.place === place.name && m.view === view).length, `${place.name} / ${view}`).toBe(place.typed);
			const low = measured.filter((m) => m.ratio < MIN_TEXT_CONTRAST);
			expect(low, `links under ${MIN_TEXT_CONTRAST}:1 (colour on background): ${show(low)}`).toEqual([]);
		});
	}

	for (const theme of THEMES) {
		it(`a theme without the colour variables shows every word type in the link colour mixed 50 % with the text colour, ${theme} theme`, async () => {
			await ensureTheme(ui, theme);
			try {
				const probe = await ui.eval<string>(themeColoursRemovedSnippet(true));
				expect(probe, "var(--color-blue, rgb(1, 2, 3)) takes its fallback once the variables are removed").toBe("rgb(1, 2, 3)");
				const note = PLACES[0] as Place;
				for (const view of VIEWS) {
					await display(note, view);
					const off = (l: WordTypeLinkSeen): number => colourDistance(parsed(l.color, "colour"), mixSrgb(parsed(l.linkColor, "link colour"), parsed(l.textColor, "text colour"), FALLBACK_LINK_SHARE));
					const seen = await ui.until(() => links(view), (s) => coloured(s).every((l) => off(l) <= MIX_TOLERANCE), `every coloured link in the mixed link colour (${view})`, 3_000).catch(async (e: unknown) => {
						const last = coloured(await links(view)).map((l) => ({ text: l.text, color: l.color, link: l.linkColor, textColor: l.textColor, off: off(l) }));
						throw new Error(`${e instanceof Error ? e.message : String(e)}; links ${show(last)}`);
					});
					const first = coloured(seen)[0];
					const want = first && hexOf(mixSrgb(parsed(first.linkColor, "link colour"), parsed(first.textColor, "text colour"), FALLBACK_LINK_SHARE));
					rows.push({ theme, what: "fallback", view, want, link: first && hexOf(parsed(first.linkColor, "link colour")), colours: coloured(seen).map((l) => `${l.text}:${hexOf(parsed(l.color, "colour"))}`) });
					expect(coloured(seen).length, view).toBe(note.typed);
					expect(new Set(coloured(seen).map((l) => hexOf(parsed(l.color, "colour")))).size, `${view}: one colour for every type`).toBe(1);
				}
			} finally {
				await ui.eval(themeColoursRemovedSnippet(false));
			}
		});
	}
});
