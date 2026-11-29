/**
 * The docs screenshot run (spec 004, `npm run docs:screenshots`,
 * scripts/docs-screenshots.ts): every shot of the registry
 * (test/live/docScenes.ts) in one Obsidian session on a copy of the demo
 * vault. Per shot: the window reset, the scene, a capture of the window that
 * shows it at 1200 × 800 @1x (a clipped shot may set a taller window) in
 * the light theme with the clean state (no caret, tooltip or notice; no
 * status bar in a clipped shot), its region measured, the image checked to be
 * light, then written next to its target and renamed over it. A failed shot
 * never touches `docs/images/<name>.png`; its whole window and window state
 * go to `<report>/failed/` (ADR-9). The loop is behind a stage
 * (`ShotStage`), so it is unit-tested without Obsidian
 * (test/live-unit/docShots.test.ts); `driverStage` is the live one.
 */

import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CaptureWindow, ensureTheme, verifiedShot } from "./capture";
import type { ScreenshotClip } from "./cdp";
import { runScenario, type CleanupStack } from "./cleanups";
import { describeRegion, type DocShot, type Region } from "./docScenes";
import type { Driver } from "./driver";
import { cleanStateSnippet, lit, regionRectSnippet, undoCleanStateSnippet } from "./page";
import { decodePng } from "./png";

/** The viewport of every shot (ADR-2): README shots are all of it, the others a clip. */
export const DOC_WINDOW = { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false } as const;

/** The note the Homepage plugin opens at start; the window is reset to it before each shot. */
const HOME_NOTE = "Manabi.md";
/** Settle time after the clean state and between the reset and the scene. */
const SETTLE_MS = 400;
/** Wait for the start-up plugins (Homepage, Notebook Navigator) after the index is ready. */
const STARTUP_MS = 30_000;

export type ShotStatus = "taken" | "failed" | "skipped";

export interface ShotResult {
	name: string;
	file: string;
	status: ShotStatus;
	reason?: string;
	bytes?: number;
	width?: number;
	height?: number;
	brightness?: number;
	cleanupErrors: string[];
}

/** The result of a run: what report.json holds, the summary line and the exit signal. */
export class DocRun {
	constructor(
		readonly obsidian: string,
		readonly window: { width: number; height: number },
		readonly shots: readonly ShotResult[],
	) {}

	/** "taken n · failed m: <names>" (plus "· skipped k" with --only). */
	summary(): string {
		const count = (status: ShotStatus) => this.shots.filter((s) => s.status === status);
		const failed = count("failed").map((s) => s.name);
		const skipped = count("skipped").length;
		return `taken ${count("taken").length} · failed ${failed.length}${failed.length > 0 ? `: ${failed.join(", ")}` : ""}${skipped > 0 ? ` · skipped ${skipped}` : ""}`;
	}

	failed(): boolean {
		return this.shots.some((s) => s.status === "failed");
	}

	toJSON(): { obsidian: string; window: { width: number; height: number }; shots: readonly ShotResult[] } {
		return { obsidian: this.obsidian, window: this.window, shots: this.shots };
	}
}

// ── Arguments ─────────────────────────────────────────────────────────

/** `--only a,b` / `--only=a,b`: the shots to take (null: all). Unknown names or arguments throw, listing the valid names. */
export function parseShotArgs(argv: readonly string[], names: readonly string[]): { only: string[] | null } {
	let only: string[] | null = null;
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] ?? "";
		const inline = arg.startsWith("--only=") ? arg.slice("--only=".length) : null;
		if (arg !== "--only" && inline === null) throw new Error(`Unknown argument "${arg}". Usage: npm run docs:screenshots [-- --only <name>[,<name>…]]`);
		const value = inline ?? argv[++i] ?? "";
		const list = value.split(",").map((n) => n.trim()).filter((n) => n !== "");
		if (list.length === 0) throw new Error(`--only needs shot names, e.g. --only ${names[0] ?? "<name>"}`);
		for (const name of list) if (!names.includes(name)) throw new Error(`Unknown shot "${name}". Valid names: ${names.join(", ")}`);
		only = [...new Set([...(only ?? []), ...list])];
	}
	return { only };
}

// ── The loop ──────────────────────────────────────────────────────────

/** How a shot's frame is opened: the window height, and whether the clean state hides the status bar (clipped shots). */
export interface FrameOptions {
	height: number;
	hideStatusBar: boolean;
}

/** A README ("window") shot shows the whole app at 1200 × 800, status bar included; a clipped one may be taller and hides it. */
function frameOptions(shot: DocShot): FrameOptions {
	if (shot.region === "window") return { height: DOC_WINDOW.height, hideStatusBar: false };
	return { height: shot.height ?? DOC_WINDOW.height, hideStatusBar: true };
}

/** One capture of the window that shows a shot's state (theme and clean state applied). */
export interface ShotFrame {
	/** The region's rectangle in that window, null when it is absent or has no size. */
	rect(region: Exclude<Region, "window">): Promise<ScreenshotClip | null>;
	/** PNG of that window, clipped when `clip` is given. */
	shoot(clip?: ScreenshotClip): Promise<Buffer>;
	/** Before each attempt: the mouse moved away, the theme checked again and a painted frame. */
	settle(): Promise<void>;
	/** The clean state undone, the window back to 1200 × 800. */
	close(): Promise<void>;
}

/** What the loop needs from Obsidian (`driverStage` for the live run). */
export interface ShotStage {
	/** Passed to each scene. */
	ui: Driver;
	/** The scenes' undo steps, drained after each shot. */
	cleanups: CleanupStack;
	/** Dialogs, forms and settings closed, the tabs and sidebars as at start, the mouse moved away. */
	reset(): Promise<void>;
	openFrame(options: FrameOptions): Promise<ShotFrame>;
	/** The window state for a failed shot's diagnosis. */
	diagnose(): Promise<unknown>;
}

export interface DocShotsOutput {
	/** Where taken shots go: docs/images. */
	images: string;
	/** Where report.json and failed/ go: test/live/output/docs-shots. */
	report: string;
	obsidian: string;
	/** Per-shot progress lines. */
	log: (line: string) => void;
	/** Names to take; the others are reported as skipped. */
	only?: readonly string[] | undefined;
}

const firstLine = (text: string): string => text.split("\n", 1)[0] ?? text;
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Throws when the region is missing or does not lie inside the window of `height` (a cut-off picture is a wrong one). */
function checkClip(region: Exclude<Region, "window">, clip: ScreenshotClip | null, height: number): ScreenshotClip {
	if (clip === null) throw new Error(`region not found: ${describeRegion(region)}`);
	const inside = clip.x >= 0 && clip.y >= 0 && clip.x + clip.width <= DOC_WINDOW.width && clip.y + clip.height <= height;
	if (!inside) throw new Error(`region ${describeRegion(region)} is ${clip.width} × ${clip.height} at ${clip.x}, ${clip.y}: outside the ${DOC_WINDOW.width} × ${height} window`);
	return clip;
}

/** Writes `data` next to `target` and renames it over it, so a half-written file never replaces a good one; on failure the temp file is removed. */
async function writeAtomic(target: string, data: Buffer): Promise<void> {
	const temp = path.join(path.dirname(target), `.${path.basename(target)}.tmp`);
	try {
		await writeFile(temp, data);
		await rename(temp, target);
	} catch (e) {
		await rm(temp, { force: true });
		throw e;
	}
}

/** "name: taken", plus the count and first line of failed undo steps, which leave state behind. */
function takenLine(result: ShotResult): string {
	const errors = result.cleanupErrors;
	if (errors.length === 0) return `${result.name}: taken`;
	return `${result.name}: taken — ${errors.length} cleanup error${errors.length === 1 ? "" : "s"}: ${firstLine(errors[0] ?? "")}`;
}

/**
 * Takes `shots` in order (only those in `out.only` when given), one after
 * the other whatever failed before; writes report.json after each shot.
 */
export async function runDocShots(stage: ShotStage, shots: readonly DocShot[], out: DocShotsOutput): Promise<DocRun> {
	const failedDir = path.join(out.report, "failed");
	await mkdir(out.images, { recursive: true });
	await mkdir(failedDir, { recursive: true });
	const results: ShotResult[] = shots.map((s) => ({ name: s.name, file: `${s.name}.png`, status: "skipped", cleanupErrors: [] }));
	const run = new DocRun(out.obsidian, { width: DOC_WINDOW.width, height: DOC_WINDOW.height }, results);
	for (const [i, shot] of shots.entries()) {
		if (out.only !== undefined && !out.only.includes(shot.name)) continue;
		const result = await takeShot(stage, shot, out.images, failedDir);
		results[i] = result;
		out.log(result.status === "taken" ? takenLine(result) : `${shot.name}: failed — ${firstLine(result.reason ?? "")}`);
		await writeFile(path.join(out.report, "report.json"), `${JSON.stringify(run, null, "\t")}\n`);
	}
	await writeFile(path.join(out.report, "report.json"), `${JSON.stringify(run, null, "\t")}\n`);
	return run;
}

async function takeShot(stage: ShotStage, shot: DocShot, images: string, failedDir: string): Promise<ShotResult> {
	const failedPng = path.join(failedDir, `${shot.name}.png`);
	const failedJson = path.join(failedDir, `${shot.name}.json`);
	await rm(failedPng, { force: true });
	await rm(failedJson, { force: true });
	const result: ShotResult = { name: shot.name, file: `${shot.name}.png`, status: "taken", cleanupErrors: [] };
	let sceneError: string | null = null;
	/** The window state when the shot failed, taken before the undo steps change it. */
	let diagnosis: unknown = null;

	const scene = async (): Promise<void> => {
		try {
			await stage.reset();
			await shot.scene(stage.ui);
		} catch (e) {
			sceneError = message(e);
			throw e;
		}
	};
	const capture = async (): Promise<string[]> => {
		let frame: ShotFrame | null = null;
		try {
			const options = frameOptions(shot);
			frame = await stage.openFrame(options);
			if (sceneError !== null) throw new Error(sceneError);
			const open = frame;
			const clip = shot.region === "window" ? undefined : checkClip(shot.region, await open.rect(shot.region), options.height);
			const taken = await verifiedShot("light", { prepare: () => open.settle(), take: () => open.shoot(clip), retry: () => Promise.resolve() });
			const { width, height } = decodePng(taken.png);
			await writeAtomic(path.join(images, result.file), taken.png);
			Object.assign(result, { bytes: taken.png.length, width, height, brightness: Math.round(taken.brightness) });
			return [result.file];
		} catch (e) {
			const whole = frame === null ? null : await frame.shoot().catch(() => null);
			if (whole !== null) await writeFile(failedPng, whole).catch(() => undefined);
			diagnosis = await stage.diagnose().catch((x: unknown) => `(no window state: ${message(x)})`);
			throw e;
		} finally {
			await frame?.close().catch(() => undefined);
		}
	};

	const outcome = await runScenario(scene, capture, stage.cleanups);
	result.cleanupErrors = outcome.cleanupErrors;
	if (outcome.error === null) return result;
	const reason = sceneError ?? outcome.error.replace(/^capture failed: /, "");
	await writeFile(failedJson, `${JSON.stringify({ name: shot.name, reason, region: describeRegion(shot.region), cleanupErrors: outcome.cleanupErrors, window: diagnosis }, null, "\t")}\n`);
	return { name: shot.name, file: result.file, status: "failed", reason, cleanupErrors: outcome.cleanupErrors };
}

// ── Obsidian ──────────────────────────────────────────────────────────

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Page helpers: `__mnbRoots()` the main-area leaves, `__mnbFileOf(leaf)` its
 * note (a deferred background tab has it only in its view state),
 * `__mnbDescribe(leaves)` "type:file" per leaf for error messages.
 */
const LEAF_HELPERS = `const __mnbRoots = () => { const r = []; app.workspace.iterateRootLeaves((l) => r.push(l)); return r; };
	const __mnbFileOf = (l) => l.view?.file?.path ?? l.getViewState()?.state?.file ?? null;
	const __mnbDescribe = (leaves) => leaves.map((l) => { const s = l.getViewState() || {}; return (s.type ?? "?") + ":" + (s.state?.file ?? "-"); }).join(", ") || "(none)";`;

/** True once a markdown leaf holds the home note, loaded or deferred (Homepage has done its start-up open). */
export function homeNoteOpenSnippet(): string {
	return `(() => { ${LEAF_HELPERS}
		return app.workspace.getLeavesOfType("markdown").some((l) => __mnbFileOf(l) === ${lit(HOME_NOTE)});
	})()`;
}

/** The main-area leaves as "type:file, …", for the errors of the start layout. */
export function rootLeavesSnippet(): string {
	return `(() => { ${LEAF_HELPERS}
		return __mnbDescribe(__mnbRoots());
	})()`;
}

/**
 * Makes the start layout whatever tabs were open: the first main-area leaf
 * kept (the others detached), the home note opened in it as a normal open
 * does (Obsidian's default mode), active and loaded. Returns an error text
 * or null; the kept leaf is left in `window.__mnbDocKeep`.
 */
export function startLayoutSnippet(): string {
	return `(async () => { ${LEAF_HELPERS}
		const ws = app.workspace;
		const roots = __mnbRoots();
		const keep = roots[0] ?? ws.getLeaf(false);
		for (const l of roots) if (l !== keep) l.detach();
		const file = app.vault.getFileByPath(${lit(HOME_NOTE)});
		if (!file) return ${lit(`${HOME_NOTE} is not in the vault`)};
		await keep.openFile(file, { active: true });
		ws.setActiveLeaf(keep, { focus: false });
		if (keep.isDeferred) await keep.loadIfDeferred();
		window.__mnbDocKeep = keep;
		return null;
	})()`;
}

/** True once the kept leaf shows the home note. */
export function keepShowsHomeSnippet(): string {
	return `window.__mnbDocKeep?.view?.file?.path === ${lit(HOME_NOTE)}`;
}

/** Records the start layout (leaf ids, the kept leaf's view state, the sidebars) as `window.__mnbDocBaseline`; error text or null. */
export function recordBaselineSnippet(): string {
	return `(() => { ${LEAF_HELPERS}
		const ws = app.workspace;
		const keep = window.__mnbDocKeep;
		delete window.__mnbDocKeep;
		if (!keep || !__mnbRoots().includes(keep)) return "the kept leaf left the main area";
		const ids = [];
		ws.iterateAllLeaves((l) => ids.push(l.id));
		window.__mnbDocBaseline = { ids, home: keep.getViewState(), left: ws.leftSplit.collapsed, right: ws.rightSplit.collapsed };
		return null;
	})()`;
}

/**
 * After launch on the demo copy: the viewport at 1200 × 800, the index, the
 * Homepage note and Notebook Navigator in, start-up popups closed (the
 * release notes tab, dialogs), then the start layout set (one main-area tab
 * with the home note, not found among the tabs: which one is loaded depends
 * on the start) and recorded as what `resetWindowSnippet` returns to. Each
 * failure names the main-area leaves.
 */
export async function prepareDocWindow(ui: Driver): Promise<void> {
	const fail = async (why: string): Promise<Error> => {
		const leaves = await ui.eval<string>(rootLeavesSnippet()).catch((e: unknown) => `(unreadable: ${message(e)})`);
		return new Error(`Cannot record the start layout: ${why}\nMain-area leaves: ${leaves}`);
	};
	const step = async <T>(what: string, run: () => Promise<T>): Promise<T> => {
		try {
			return await run();
		} catch (e) {
			throw await fail(`${what}: ${message(e)}`);
		}
	};
	await ui.cdp.send("Emulation.setDeviceMetricsOverride", { ...DOC_WINDOW });
	await ui.indexReady();
	await step("no Homepage note", () => ui.untilTrue(homeNoteOpenSnippet(), `the Homepage note (${HOME_NOTE})`, STARTUP_MS));
	await ui.untilTrue(`app.plugins.plugins["notebook-navigator"] != null && app.workspace.getLeavesOfType("notebook-navigator").length > 0`, "Notebook Navigator", STARTUP_MS);
	await pause(1_000);
	await ui.eval(`(() => { for (const l of app.workspace.getLeavesOfType("release-notes")) l.detach(); return true; })()`);
	await ui.closeAll();
	const error = await step("opening the home note", () => ui.eval<string | null>(startLayoutSnippet()));
	if (error !== null) throw await fail(error);
	await step("the kept tab does not show the home note", () => ui.untilTrue(keepShowsHomeSnippet(), `the kept tab showing ${HOME_NOTE}`));
	const recorded = await ui.eval<string | null>(recordBaselineSnippet());
	if (recorded !== null) throw await fail(recorded);
}

/**
 * Back to the start layout of `prepareDocWindow`: leaves opened since
 * (side panel, extra tabs) detached, one main-area tab showing the home
 * note as at start, the sidebars collapsed or open as they were.
 */
export function resetWindowSnippet(): string {
	return `(async () => {
		const ws = app.workspace;
		const base = window.__mnbDocBaseline;
		if (!base) throw new Error("prepareDocWindow did not run");
		const extra = [];
		ws.iterateAllLeaves((l) => { if (!base.ids.includes(l.id)) extra.push(l); });
		const roots = [];
		ws.iterateRootLeaves((l) => roots.push(l));
		const keep = roots.find((l) => base.ids.includes(l.id)) || roots[0] || ws.getLeaf(false);
		for (const l of [...extra, ...roots]) if (l !== keep) l.detach();
		await keep.setViewState(base.home);
		ws.setActiveLeaf(keep, { focus: false });
		if (keep.isDeferred) await keep.loadIfDeferred();
		for (const [split, collapsed] of [[ws.leftSplit, base.left], [ws.rightSplit, base.right]]) {
			if (collapsed && !split.collapsed) split.collapse();
			if (!collapsed && split.collapsed) split.expand();
		}
		return true;
	})()`;
}

/** The live stage: the Driver for scenes, `CaptureWindow` for the frames. */
export function driverStage(ui: Driver): ShotStage {
	return {
		ui,
		cleanups: ui.cleanups,
		reset: async () => {
			await ui.closeAll();
			await ui.eval(resetWindowSnippet());
			await ui.mouseAway();
			await pause(SETTLE_MS);
		},
		diagnose: () => ui.diagnose(),
		openFrame: async ({ height, hideStatusBar }) => {
			const frame = await CaptureWindow.open(ui, DOC_WINDOW, DOC_WINDOW.height);
			// The mouse again: a real pointer over the window during a scene leaves a hover highlight (settings-folders, second run).
			const settle = async () => {
				await ui.mouseAway();
				await ensureTheme(ui, "light");
				await frame.frames();
			};
			try {
				if (height !== DOC_WINDOW.height) await frame.setHeight(height);
				await ensureTheme(ui, "light");
				await ui.eval(cleanStateSnippet({ hideStatusBar }));
				await pause(SETTLE_MS);
				await frame.frames();
			} catch (e) {
				await ui.eval(undoCleanStateSnippet()).catch(() => undefined);
				await frame.close();
				throw e;
			}
			return {
				rect: (region) => ui.eval<ScreenshotClip | null>(regionRectSnippet("selector" in region ? region.selector : region)),
				shoot: (clip) => frame.shoot(clip),
				settle,
				close: async () => {
					await ui.eval(undoCleanStateSnippet()).catch(() => undefined);
					await frame.close();
				},
			};
		},
	};
}
