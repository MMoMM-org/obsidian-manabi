/**
 * Live harness configuration from the environment (SDD ADR-14, plan T7.2).
 * See docs/live-testing.md for the variables.
 */

import path from "node:path";

export const DEFAULT_OBSIDIAN_BIN = "/Applications/Obsidian.app/Contents/MacOS/Obsidian";

export interface WindowSize {
	width: number;
	height: number;
}

/** Obsidian's desktop window in the live runs (CSS px at ratio 1): the user's main screen. */
export const DEFAULT_WINDOW: WindowSize = { width: 1920, height: 1200 };

const WINDOW_LIMITS = { min: { width: 640, height: 480 }, max: 16_000 } as const;

/** `WIDTHxHEIGHT` (x, X or ×; spaces allowed) as a window size; throws naming `MANABI_LIVE_WINDOW` otherwise. */
export function parseWindowSize(value: string): WindowSize {
	const m = /^\s*(\d+)\s*[xX×]\s*(\d+)\s*$/.exec(value);
	if (m === null) throw new Error(`MANABI_LIVE_WINDOW must be WIDTHxHEIGHT in CSS px, e.g. 1920x1200; got ${JSON.stringify(value)}`);
	const size = { width: Number(m[1]), height: Number(m[2]) };
	const { min, max } = WINDOW_LIMITS;
	if (size.width < min.width || size.height < min.height || size.width > max || size.height > max) throw new Error(`MANABI_LIVE_WINDOW must be between ${min.width}x${min.height} and ${max}x${max}; got ${value.trim()}`);
	return size;
}

export interface LiveConfig {
	/** Obsidian executable (`OBSIDIAN_BIN`). */
	bin: string;
	/** False where the binary is missing or `MANABI_LIVE=0`: live tests skip. */
	available: boolean;
	/** `OBSIDIAN_EXPECT_VERSION`: launch fails when Obsidian reports another version. */
	expectVersion: string | null;
	/** Shown in logs: `OBSIDIAN_VERSION_LABEL`, else the expected version, else "default". */
	label: string;
	/** Folder holding the built main.js, manifest.json, styles.css (`MANABI_PLUGIN_DIR`, default `build/`). */
	pluginDir: string;
	/** `MANABI_LIVE_PERF=1`: the live perf smoke runs. Off by default — perf runs only on the user's explicit go. */
	livePerf: boolean;
	/** `OBSIDIAN_ASAR`: app asar copied into the temp profile so the installer runs that version. */
	asarPath: string | null;
	/** `MANABI_LIVE_DEV=1`: the dev-build checks run (syntax-node dump); the plugin defaults to `build-dev/` (`npm run build:dev`). */
	liveDev: boolean;
	/** `MANABI_LIVE_SCREENSHOTS=1`: the mockup screenshot run (ADR-15) captures into test/live/screenshots/. */
	liveScreenshots: boolean;
	/** `MANABI_LIVE_WINDOW=WIDTHxHEIGHT`: the Obsidian window and the desktop capture viewport (default {@link DEFAULT_WINDOW}). */
	window: WindowSize;
}

type Env = Record<string, string | undefined>;

const nonEmpty = (value: string | undefined): string | null => (value === undefined || value === "" ? null : value);

const windowFrom = (value: string | null): WindowSize => (value === null ? DEFAULT_WINDOW : parseWindowSize(value));

export function resolveLiveConfig(env: Env, exists: (file: string) => boolean, repoRoot: string): LiveConfig {
	const bin = nonEmpty(env["OBSIDIAN_BIN"]) ?? DEFAULT_OBSIDIAN_BIN;
	const expectVersion = nonEmpty(env["OBSIDIAN_EXPECT_VERSION"]);
	const asarPath = nonEmpty(env["OBSIDIAN_ASAR"]);
	const liveDev = env["MANABI_LIVE_DEV"] === "1";
	return {
		bin,
		available: env["MANABI_LIVE"] !== "0" && exists(bin),
		expectVersion,
		label: nonEmpty(env["OBSIDIAN_VERSION_LABEL"]) ?? expectVersion ?? (asarPath ? `asar ${path.basename(asarPath)}` : "default"),
		pluginDir: nonEmpty(env["MANABI_PLUGIN_DIR"]) ?? path.join(repoRoot, liveDev ? "build-dev" : "build"),
		livePerf: env["MANABI_LIVE_PERF"] === "1",
		asarPath,
		liveDev,
		liveScreenshots: env["MANABI_LIVE_SCREENSHOTS"] === "1",
		window: windowFrom(nonEmpty(env["MANABI_LIVE_WINDOW"])),
	};
}
