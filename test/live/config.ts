/**
 * Live harness configuration from the environment (SDD ADR-14, plan T7.2).
 * See docs/live-testing.md for the variables.
 */

import path from "node:path";

export const DEFAULT_OBSIDIAN_BIN = "/Applications/Obsidian.app/Contents/MacOS/Obsidian";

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
}

type Env = Record<string, string | undefined>;

const nonEmpty = (value: string | undefined): string | null => (value === undefined || value === "" ? null : value);

export function resolveLiveConfig(env: Env, exists: (file: string) => boolean, repoRoot: string): LiveConfig {
	const bin = nonEmpty(env["OBSIDIAN_BIN"]) ?? DEFAULT_OBSIDIAN_BIN;
	const expectVersion = nonEmpty(env["OBSIDIAN_EXPECT_VERSION"]);
	const asarPath = nonEmpty(env["OBSIDIAN_ASAR"]);
	return {
		bin,
		available: env["MANABI_LIVE"] !== "0" && exists(bin),
		expectVersion,
		label: nonEmpty(env["OBSIDIAN_VERSION_LABEL"]) ?? expectVersion ?? (asarPath ? `asar ${path.basename(asarPath)}` : "default"),
		pluginDir: nonEmpty(env["MANABI_PLUGIN_DIR"]) ?? path.join(repoRoot, "build"),
		livePerf: env["MANABI_LIVE_PERF"] === "1",
		asarPath,
	};
}
