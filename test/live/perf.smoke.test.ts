/**
 * Live perf smoke (SDD Quality Requirements / Performance; plan T7.4): on a
 * 5k-note vault in real Obsidian, no main-thread frame over 50 ms while the
 * index builds, a long note is opened, scrolled and typed into in Live Preview,
 * the side panel opens and a burst of 500 note changes is published. Long
 * frames are read in the renderer with a `long-animation-frame` observer
 * (`longtask` where unsupported; both only report entries ≥ 50 ms). A miss is
 * an indicator only (`expectBudget`), like every other perf budget.
 *
 * Skipped until the live harness of T7.2 exists and can launch Obsidian here.
 * T7.2's `test/live/harness.ts` must export (see `LiveHarness` below):
 * Opt-in: also needs `MANABI_LIVE_PERF=1` (harness `livePerf`), so a plain
 * `npm run test:live` never starts a perf run unannounced.
 * - `livePerf`: true only with `MANABI_LIVE_PERF=1`.
 * - `liveAvailable`: false where no Obsidian binary / CDP is available (CI,
 *   container); live tests skip on it.
 * - `buildVault(files)`: writes a temporary vault with these files (vault-relative
 *   paths as given), installs the built plugin enabled; returns the vault path.
 * - `launchObsidian(vaultPath)`: starts Obsidian with `--remote-debugging-port`
 *   on that vault and resolves once the workspace layout is ready.
 * - session `cdp.evaluate(expression)`: CDP `Runtime.evaluate` in the main
 *   window with `awaitPromise` and `returnByValue`; rejects on an exception.
 * - session `close()`: quits Obsidian and removes the temporary vault.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectBudget } from "../perf/budget";
import { generateVaultFiles } from "../helpers/makeVault";

interface LiveSession {
	cdp: { evaluate<T>(expression: string): Promise<T> };
	close(): Promise<void>;
}

interface LiveHarness {
	liveAvailable: boolean;
	livePerf: boolean;
	buildVault(files: Record<string, string>): Promise<string>;
	launchObsidian(vaultPath: string): Promise<LiveSession>;
}

/** One phase's long frames, as the renderer script reports them. */
interface PhaseFrames {
	phase: string;
	count: number;
	maxMs: number;
}

interface SmokeResult {
	entryType: string;
	indexed: number;
	panelOpen: boolean;
	phases: PhaseFrames[];
}

const NOTES = 5_000;
const BURST = 500;
const MAX_FRAME_MS = 50;
const LONG_NOTE = "Perf/Long note.md";
const LONG_NOTE_LINES = 2_000;

// A variable specifier: the module does not exist before T7.2, and a missing one must skip, not fail.
const HARNESS_MODULE = "./harness";
const harness = (await import(/* @vite-ignore */ HARNESS_MODULE).catch(() => null)) as LiveHarness | null;
const liveAvailable = harness?.liveAvailable === true;
const livePerf = harness?.livePerf === true;

/** The generated vault plus one long note whose lines are made of the vault's titles, so the linker finds links. */
function smokeVault(): Record<string, string> {
	const files = generateVaultFiles({ notes: NOTES, seed: 21 });
	const titles = files.map((f) => f.path.split("/").pop()?.replace(/\.md$/, "") ?? "");
	const lines = Array.from({ length: LONG_NOTE_LINES }, (_, i) => `${titles[i % titles.length]}を見て${titles[(i * 7) % titles.length]}と話す。`);
	return { ...Object.fromEntries(files.map((f) => [f.path, f.content])), [LONG_NOTE]: `# Long note\n\n${lines.join("\n")}\n` };
}

/**
 * Runs in the renderer: observes long frames per phase while it reloads the
 * plugin (index build on 5k notes), opens, scrolls and types into the long
 * note in Live Preview, opens the side panel and writes a 500-note burst.
 */
const SMOKE_SCRIPT = `(async () => {
	const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
	const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
	const types = PerformanceObserver.supportedEntryTypes;
	const entryType = types.includes("long-animation-frame") ? "long-animation-frame" : "longtask";
	const frames = [];
	let phase = "";
	const observer = new PerformanceObserver((list) => {
		for (const e of list.getEntries()) frames.push({ phase, ms: e.duration });
	});
	observer.observe({ type: entryType });
	const phases = [];
	const run = async (name, fn) => {
		phase = name;
		phases.push(name);
		await fn();
		await sleep(600);
	};
	try {
		await run("index build", async () => {
			await app.plugins.disablePlugin("manabi");
			await app.plugins.enablePlugin("manabi");
			await app.plugins.plugins.manabi.services.index.whenReady();
		});
		const long = app.vault.getFileByPath(${JSON.stringify(LONG_NOTE)});
		const leaf = app.workspace.getLeaf(true);
		await run("open long note", async () => {
			await leaf.openFile(long, { state: { mode: "source", source: false } });
		});
		await run("scroll", async () => {
			const scroller = leaf.view.containerEl.querySelector(".cm-scroller");
			for (let y = 0; y < scroller.scrollHeight; y += scroller.clientHeight / 2) {
				scroller.scrollTop = y;
				await frame();
			}
		});
		await run("type", async () => {
			const editor = leaf.view.editor;
			editor.setCursor({ line: Math.floor(editor.lineCount() / 2), ch: 0 });
			for (const ch of "日本語を勉強します。") {
				editor.replaceSelection(ch);
				await frame();
			}
		});
		await run("side panel", async () => {
			app.commands.executeCommandById("manabi:open-side-panel");
			await sleep(200);
		});
		await run("burst", async () => {
			const notes = app.vault.getMarkdownFiles().filter((f) => f.path !== ${JSON.stringify(LONG_NOTE)}).slice(0, ${BURST});
			for (const [i, f] of notes.entries()) await app.vault.process(f, (text) => text + "\\nedit " + i + "\\n");
		});
	} finally {
		observer.disconnect();
	}
	const index = app.plugins.plugins.manabi.services.index;
	const indexed = ["vocab", "kanji", "grammar"].reduce((sum, kind) => sum + index.byKind(kind).length, 0);
	const panelOpen = app.workspace.getLeavesOfType("manabi-side-panel").length > 0;
	return {
		entryType,
		indexed,
		panelOpen,
		phases: phases.map((p) => {
			const own = frames.filter((f) => f.phase === p);
			return { phase: p, count: own.length, maxMs: own.reduce((m, f) => Math.max(m, f.ms), 0) };
		}),
	};
})()`;

describe.skipIf(!liveAvailable || !livePerf)("live perf smoke on 5k notes (opt-in: MANABI_LIVE_PERF=1)", () => {
	let session: LiveSession;

	beforeAll(async () => {
		if (harness === null) throw new Error("live harness missing");
		session = await harness.launchObsidian(await harness.buildVault(smokeVault()));
	}, 120_000);

	afterAll(async () => {
		await session?.close();
	});

	it("has no main-thread frame over 50 ms through index build, Live Preview, side panel and a 500-change burst", async () => {
		const result = await session.cdp.evaluate<SmokeResult>(SMOKE_SCRIPT);

		expect(result.indexed).toBe(NOTES);
		expect(result.panelOpen).toBe(true);
		expect(result.phases.map((p) => p.phase)).toEqual(["index build", "open long note", "scroll", "type", "side panel", "burst"]);
		for (const p of result.phases) {
			console.debug(`live frames (${result.entryType}) ${p.phase}: ${p.count} long, max ${p.maxMs.toFixed(1)} ms`);
			expectBudget(`live longest frame: ${p.phase}`, p.maxMs, MAX_FRAME_MS);
		}
	}, 180_000);
});
