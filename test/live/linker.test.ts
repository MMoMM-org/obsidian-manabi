/**
 * Live: automatic links in real Obsidian (plan T7.3, research §6.3 "linker in
 * Live Preview and Reading view, not in code/links/properties/cursor line;
 * hover preview and click"; deferred T6.5 check; PRD AC-10.1, AC-10.3,
 * AC-10.4). The sample note holds the word in every construct the linker
 * must skip (fixtures `linkerSampleNote`).
 *
 * Native link events (linker-cm6 `fallbackEvents` off by default since the
 * 1.15.0 run of 2026-11-12): each hover must trigger exactly one `hover-link`,
 * from Obsidian's own delegation (never source "manabi"), and each click
 * exactly one `openLinkText`. Every hover and click also prints a
 * `[live] LINK-EVENTS` line with what was seen.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Driver, MOD } from "./driver";
import { LINKED_LINES, LINKER_LINES, SAMPLE_WORD, UNLINKED_LINES, dataFile, linkerSampleNote, vocabNote, type LinkerLine } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, type LiveSession } from "./harness";
import { autoLinksSnippet, editorLinesSnippet, installLinkProbeSnippet, linkEventsSnippet, lit, type AutoLinkSeen, type LinkEvents } from "./page";

const SAMPLE = "Notes/Sample.md";
const [TARGET_PATH, TARGET_TEXT] = vocabNote({ title: SAMPLE_WORD, reading: "がくせい", meaning: "student" });
const TARGET_LINK = TARGET_PATH.replace(/\.md$/, "");
const LIVE_ROOT = ".workspace-leaf.mod-active .markdown-source-view.is-live-preview";
const READING_ROOT = ".workspace-leaf.mod-active .markdown-preview-view";
const POPOVER = ".popover.hover-popover";

const marker = (line: LinkerLine): string => LINKER_LINES[line].split(" ")[0] ?? "";
const MARKERS = new Set(Object.keys(LINKER_LINES).map((l) => marker(l as LinkerLine)));
const SAMPLE_LINES = linkerSampleNote().split("\n");
const lineOf = (text: string): number => SAMPLE_LINES.indexOf(text);

/** What one hover or click triggered, printed as LINK-EVENTS. */
interface PathReport {
	view: "live-preview" | "reading";
	action: "hover" | "click";
	events: LinkEvents;
	outcome: string;
}

describe.skipIf(!liveAvailable)(`live automatic links (Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const reports: PathReport[] = [];

	const links = (root: string) => ui.eval<AutoLinkSeen[]>(autoLinksSnippet(root));
	const describeLinks = (seen: AutoLinkSeen[]) => JSON.stringify(seen.map((l) => `${l.marker}:${l.text}${l.inside ? ` in ${l.inside}` : ""}`));

	const setCursor = async (line: number): Promise<void> => {
		await ui.eval(`(() => { const v = app.workspace.activeLeaf.view; v.editor.focus(); v.editor.setCursor({ line: ${lit(line)}, ch: 0 }); return true; })()`);
	};

	const expectExclusions = (seen: AutoLinkSeen[], where: string) => {
		const strays = seen.filter((l) => l.inside !== "" || (MARKERS.has(l.marker) && UNLINKED_LINES.some((u) => marker(u) === l.marker)));
		expect(strays, `${where}: automatic links inside code, links, math, comments, tags, embeds or properties`).toEqual([]);
		for (const l of seen) expect(l.href, `${where}: link target of ${l.marker}`).toBe(TARGET_LINK);
		const html = seen.filter((l) => l.marker === marker("html"));
		console.debug(`[live] ${where}: html line has ${html.length} automatic link(s) (reported, not asserted)`);
	};

	const hoverAndReport = async (view: PathReport["view"], selector: string): Promise<{ shown: boolean; events: LinkEvents }> => {
		await ui.mouseAway();
		await ui.eval(linkEventsSnippet());
		await ui.hover(selector, MOD);
		const shown = await ui.until(() => ui.eval<boolean>(`document.querySelector(${lit(POPOVER)}) !== null`), Boolean, "a hover preview", 4_000).catch(() => false);
		const events = await ui.eval<LinkEvents>(linkEventsSnippet());
		reports.push({ view, action: "hover", events, outcome: shown ? "preview shown" : "no preview" });
		await ui.mouseAway();
		await ui.eval(`(() => { document.querySelectorAll(${lit(POPOVER)}).forEach((p) => p.remove()); return true; })()`);
		return { shown, events };
	};

	/** One preview, from exactly one native `hover-link` (no "manabi" source: the fallback is off). */
	const expectNativeHover = (result: { shown: boolean; events: LinkEvents }) => {
		const report = JSON.stringify(reports.at(-1));
		expect(result.shown, `preview shown; ${report}`).toBe(true);
		const total = Object.values(result.events.hover).reduce((a, b) => a + b, 0);
		expect(total, `exactly one hover-link; ${report}`).toBe(1);
		expect(result.events.hover["manabi"], `no fallback hover-link; ${report}`).toBeUndefined();
	};

	const clickAndReport = async (view: PathReport["view"], selector: string): Promise<{ active: string | null; leaves: number; opens: number }> => {
		await ui.eval(linkEventsSnippet());
		await ui.clickAt(selector);
		const active = await ui.until(() => ui.activeFile(), (p) => p === TARGET_PATH, `${TARGET_PATH} to open`, 5_000).catch(async () => ui.activeFile());
		await new Promise((r) => setTimeout(r, 500));
		const leaves = await ui.eval<number>(`app.workspace.getLeavesOfType("markdown").filter((l) => l.view.file?.path === ${lit(TARGET_PATH)}).length`);
		const events = await ui.eval<LinkEvents>(linkEventsSnippet());
		reports.push({ view, action: "click", events, outcome: `active ${String(active)}, ${leaves} leaf/leaves on the target` });
		return { active, leaves, opens: events.opens.length };
	};

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile(), [TARGET_PATH]: TARGET_TEXT, [SAMPLE]: linkerSampleNote() }));
		ui = new Driver(session);
		await ui.indexReady();
		await ui.eval(installLinkProbeSnippet());
	}, 120_000);

	afterAll(async () => {
		for (const r of reports) console.log(`[live] LINK-EVENTS ${JSON.stringify(r)}`);
		await session?.close();
	});

	describe("Live Preview", () => {
		it("AC-10.1 AC-10.3: links the word in plain text, not in code, links, math, comments, tags, embeds or properties", async () => {
			await ui.open(SAMPLE, "live");
			await setCursor(lineOf("# Linker sample"));
			const seen = await ui.until(() => links(LIVE_ROOT), (s) => s.some((l) => l.marker === marker("plain")), "an automatic link on the PLAIN line").catch(async (e: unknown) => {
				throw new Error(`${e instanceof Error ? e.message : String(e)}\nEditor lines: ${JSON.stringify(await ui.eval(editorLinesSnippet()))}`);
			});
			for (const line of LINKED_LINES) expect(seen.map((l) => l.marker), `${line} linked; seen ${describeLinks(seen)}`).toContain(marker(line));
			expectExclusions(seen, "Live Preview");
			expect(await ui.eval<number>(`document.querySelectorAll(${lit(`${LIVE_ROOT} .metadata-container a.mnb-auto-link`)}).length`), "no automatic link in properties").toBe(0);
		});

		it("AC-10.3: the line holding the cursor shows no automatic link; it comes back when the cursor leaves", async () => {
			await setCursor(lineOf(LINKER_LINES.cursor));
			const onLine = await ui.until(() => links(LIVE_ROOT), (s) => !s.some((l) => l.marker === marker("cursor")), "the cursor line without links");
			expect(onLine.map((l) => l.marker)).toContain(marker("plain"));
			await setCursor(lineOf("# Linker sample"));
			await ui.until(() => links(LIVE_ROOT), (s) => s.some((l) => l.marker === marker("cursor")), "the link back on the CURSOR line");
		});

		it("AC-10.1: the note file is never changed by the links", async () => {
			expect(await ui.readDisk(SAMPLE)).toBe(linkerSampleNote());
		});

		it("AC-10.4: hovering with the modifier shows the page preview through one native hover-link", async () => {
			expectNativeHover(await hoverAndReport("live-preview", `${LIVE_ROOT} .cm-content a.mnb-auto-link`));
		});

		it("AC-10.4: clicking opens the target note once, like a normal link", async () => {
			const result = await clickAndReport("live-preview", `${LIVE_ROOT} .cm-content a.mnb-auto-link`);
			expect(result, JSON.stringify(reports.at(-1))).toEqual({ active: TARGET_PATH, leaves: 1, opens: 1 });
		});
	});

	describe("Reading view", () => {
		it("AC-10.1 AC-10.3: links the word in rendered text, not in code, links, math, tags, embeds or properties", async () => {
			await ui.open(SAMPLE, "preview");
			const seen = await ui.until(() => links(READING_ROOT), (s) => s.some((l) => l.marker === marker("plain")), "an automatic link in the PLAIN paragraph");
			for (const line of LINKED_LINES) expect(seen.map((l) => l.marker), `${line} linked; seen ${describeLinks(seen)}`).toContain(marker(line));
			expectExclusions(seen, "Reading view");
		});

		it("AC-10.4: hovering with the modifier shows the page preview through one native hover-link", async () => {
			expectNativeHover(await hoverAndReport("reading", `${READING_ROOT} a.mnb-auto-link`));
		});

		it("AC-10.4: clicking opens the target note once", async () => {
			const result = await clickAndReport("reading", `${READING_ROOT} a.mnb-auto-link`);
			expect(result, JSON.stringify(reports.at(-1))).toEqual({ active: TARGET_PATH, leaves: 1, opens: 1 });
			expect(await ui.readDisk(SAMPLE)).toBe(linkerSampleNote());
		});
	});
});
