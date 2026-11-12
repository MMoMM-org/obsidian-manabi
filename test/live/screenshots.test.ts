/**
 * Live: every mockup screen and state in real Obsidian, for the side-by-side
 * review with docs/XDD/specs/001-manabi-core/mockups/index.html (SDD ADR-15;
 * plan T7.3, also the deferred T5.7 manual smoke). Each reachable state of
 * the mockup registry (`SCREENS`) is set up by its scenario
 * (test/live/screenScenarios.ts) and captured on desktop (1920 × 1200, or
 * `MANABI_LIVE_WINDOW`) and the
 * emulated phone layout (`app.emulateMobile(true)`, 390 × 844), in the light
 * and the dark theme, as
 * test/live/screenshots/<screen>-<state>-<desktop|mobile>-<light|dark>.png.
 * States that cannot be reached without contrived setup are listed as
 * skipped tests with their reason. The PNGs and manifest.json are for review
 * only and gitignored.
 *
 * Opt-in (about 60 states × 4 captures): `npm run build && MANABI_LIVE_SCREENSHOTS=1 npx vitest run --config vitest.live.config.ts test/live/screenshots.test.ts`
 */

import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, it } from "vitest";
import { CaptureWindow, ensureTheme, verifiedShot } from "./capture";
import { runScenario } from "./cleanups";
import { Driver, PHONE, emulatePhone } from "./driver";
import { buildVault, launchObsidian, liveAvailable, liveConfig, liveScreenshots, type LiveSession } from "./harness";
import { DEVICES, MOCKUP_HTML, THEMES, parseMockupScreens, parseUnreachableKey, screenshotName, stateKey, tileName, unreachableReason, type Device, type Theme } from "./mockups";
import { CAPTURE_FIT, SCENARIOS, UNREACHABLE, screenshotVaultFiles } from "./screenScenarios";
import { viewportCap } from "./viewport";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "screenshots");
/** The desktop capture viewport: the size the harness gives Obsidian's window (`MANABI_LIVE_WINDOW`, default 1920 × 1200). */
const DESKTOP = { ...liveConfig.window, deviceScaleFactor: 1, mobile: false } as const;
const SETTLE_MS = 400;
const screens = parseMockupScreens(readFileSync(MOCKUP_HTML, "utf8"));

interface Capture {
	key: string;
	device: Device;
	files: string[];
	/** Viewport height the state was captured at (grown to fit its content) and whether the cap cut it. */
	viewport: { height: number; capped: boolean } | null;
	/** Parts per theme: 1, or the number of tiles a too-long scroller was captured in (`-p2.png`, …). */
	tiles: number;
	/** Mean brightness (0–255) of each file and the attempt that passed the theme check. */
	shots: Array<{ file: string; brightness: number; attempt: number }>;
	/** Setup or capture error, and failed undo steps ("cleanup failed: …"). */
	error: string | null;
}

const METRICS: Record<Device, typeof DESKTOP | typeof PHONE> = { desktop: DESKTOP, mobile: PHONE };

type Taken = Pick<Capture, "files" | "shots" | "viewport" | "tiles">;
let themeApi = "";

/**
 * Captures one state from the window that shows it (desktop settings have
 * their own), grown to show its content in full (unless CAPTURE_FIT says
 * "none"), in tiles where even the capture limit is too short, in both
 * themes. Each image is checked to show its theme. Fills `record` as it
 * goes, so a failure still reports what was written.
 */
async function captureState(ui: Driver, device: Device, key: string, nameOf: (theme: Theme) => string, record: Taken): Promise<void> {
	const shot = await CaptureWindow.open(ui, METRICS[device], viewportCap(METRICS[device]));
	try {
		const fit = CAPTURE_FIT[key] !== "none";
		record.viewport = fit ? await shot.fit() : { height: METRICS[device].height, capped: false };
		const plan = fit ? await shot.tilePlan() : null;
		record.tiles = plan?.offsets.length ?? 1;
		if (record.viewport.capped || record.tiles > 1) console.log(`[live] ${key}/${device}: viewport ${record.viewport.height} px${record.viewport.capped ? " (capped)" : ""}, tiled into ${record.tiles} parts${plan ? ` by scrolling ${plan.el}` : ""}`);
		if (plan && plan.others.length > 0) console.log(`[live] ${key}/${device}: also overflows (not tiled): ${plan.others.join(", ")}`);
		try {
			for (const theme of THEMES) {
				for (const [i, top] of (plan?.offsets ?? [0]).entries()) {
					if (plan) await shot.scrollTo(plan.index, top);
					await shootVerified(ui, shot, theme, tileName(nameOf(theme), i + 1), record);
				}
			}
		} finally {
			if (plan) await shot.scrollTo(plan.index, 0).catch(() => undefined);
		}
	} finally {
		await shot.close();
		await ensureTheme(ui, "light").catch(() => undefined);
	}
}

/** One image that shows `theme` (retaken when it does not), written as `name`. */
async function shootVerified(ui: Driver, shot: CaptureWindow, theme: Theme, name: string, record: Taken): Promise<void> {
	const taken = await verifiedShot(theme, {
		prepare: async () => {
			themeApi = await ensureTheme(ui, theme);
			await new Promise((r) => setTimeout(r, SETTLE_MS));
			await shot.frames();
		},
		take: () => shot.screenshot(),
		retry: () => shot.frames(),
	}).catch((e: unknown) => {
		throw new Error(`${name}: ${e instanceof Error ? e.message : String(e)}`);
	});
	await writeFile(path.join(OUT, name), taken.png);
	record.files.push(name);
	record.shots.push({ file: name, brightness: Math.round(taken.brightness), attempt: taken.attempt });
}

describe.skipIf(!liveAvailable || !liveScreenshots)(`live mockup screenshots (opt-in: MANABI_LIVE_SCREENSHOTS=1; Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const captures: Capture[] = [];

	beforeAll(async () => {
		await mkdir(OUT, { recursive: true });
		session = await launchObsidian(await buildVault(screenshotVaultFiles()));
		ui = new Driver(session);
		await ui.cdp.send("Emulation.setDeviceMetricsOverride", DESKTOP);
		await ui.indexReady();
	}, 120_000);

	afterAll(async () => {
		const unreachable = Object.entries(UNREACHABLE).map(([entry, reason]) => {
			const { key, device } = parseUnreachableKey(entry);
			return { key, devices: device === null ? DEVICES : [device], reason };
		});
		await writeFile(path.join(OUT, "manifest.json"), `${JSON.stringify({ obsidian: session?.appVersion, themeApi, captures, unreachable }, null, "\t")}\n`);
		const failed = captures.filter((c) => c.error !== null);
		console.log(`[live] SCREENSHOTS ${captures.length} states captured into ${OUT}; ${failed.length} with setup or cleanup errors: ${failed.map((c) => `${c.key}/${c.device}`).join(", ") || "none"}`);
		await session?.close();
	});

	for (const device of DEVICES) {
		describe(device, () => {
			beforeAll(async () => {
				if (device === "mobile") {
					await ui.closeAll();
					await emulatePhone(ui);
					await ui.indexReady();
				}
			}, 90_000);

			for (const screen of screens) {
				for (const state of screen.states) {
					const key = stateKey(screen.id, state.id);
					const title = `${screen.name} · ${state.label} (${key}; ${state.covers.join(", ")})`;
					const reason = unreachableReason(UNREACHABLE, key, device);
					if (reason !== undefined) {
						it.skip(`${title}: unreachable — ${reason}`, () => undefined);
						continue;
					}
					it(title, async () => {
						const scenario = SCENARIOS[key];
						if (scenario === undefined) throw new Error(`No scenario for ${key}`);
						await ui.closeAll();
						await ui.mouseAway();
						const record: Taken = { files: [], shots: [], viewport: null, tiles: 1 };
						const capture = async (): Promise<string[]> => {
							await captureState(ui, device, key, (theme) => screenshotName(screen.id, state.id, device, theme), record);
							return record.files;
						};
						// Captured even after a setup error (the reviewer sees what was left); the undo stack is always drained.
						const outcome = await runScenario(() => scenario(ui), capture, ui.cleanups);
						const cleanup = outcome.cleanupErrors.length > 0 ? `cleanup failed: ${outcome.cleanupErrors.join("; ")}` : null;
						const error = [outcome.error, cleanup].filter((e) => e !== null).join(" | ");
						captures.push({ key, device, ...record, error: error === "" ? null : error });
						if (error !== "") throw new Error(error);
					}, 120_000);
				}
			}
		});
	}
});
