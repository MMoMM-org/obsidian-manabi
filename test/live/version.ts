/**
 * Obsidian version checks of the live harness (SDD ADR-14, plan T7.2).
 *
 * A fresh `--user-data-dir` profile runs the installer's bundled app version
 * unless an app asar (`obsidian-<x.y.z>.asar`) is placed in the profile
 * (`OBSIDIAN_ASAR`). Live results below the plugin's minAppVersion are
 * meaningless, so the launch fails instead.
 */

import path from "node:path";

const ASAR_NAME = /^obsidian-(\d+\.\d+\.\d+)\.asar$/;

export const FETCH_HINT =
	"Fetch a newer app with `node scripts/fetch-obsidian-asar.mjs <x.y.z|latest>` and pass its path as OBSIDIAN_ASAR (see docs/live-testing.md).";

/** Numeric comparison of dotted versions; missing parts count as 0. */
export function compareVersions(a: string, b: string): number {
	const pa = a.split(".").map(Number);
	const pb = b.split(".").map(Number);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

/** The version in an asar file name; Obsidian's loader only picks up `obsidian-<x.y.z>.asar`. */
export function asarVersionOf(file: string): string {
	const version = ASAR_NAME.exec(path.basename(file))?.[1];
	if (version === undefined) throw new Error(`OBSIDIAN_ASAR must be an unpacked app file named obsidian-<x.y.z>.asar, got ${file}`);
	return version;
}

export interface VersionFacts {
	/** From the user agent; "unknown" when it could not be read. */
	appVersion: string;
	minAppVersion: string;
	expectVersion: string | null;
	asarVersion: string | null;
}

/** Null when the running version is usable, else the reason. */
export function versionProblem(facts: VersionFacts): string | null {
	const { appVersion, minAppVersion, expectVersion, asarVersion } = facts;
	if (!/^\d+(\.\d+)*$/.test(appVersion)) return `Could not read the Obsidian version from the user agent (${appVersion}).`;
	if (asarVersion !== null && appVersion !== asarVersion) {
		return (
			`OBSIDIAN_ASAR is obsidian-${asarVersion}.asar but Obsidian runs ${appVersion}: the installer did not load it ` +
			"(the installer may be too old for that app version, or its bundled app is newer). Update the installer."
		);
	}
	if (expectVersion !== null && appVersion !== expectVersion) return `Expected Obsidian ${expectVersion} (OBSIDIAN_EXPECT_VERSION) but it runs ${appVersion}.`;
	if (compareVersions(appVersion, minAppVersion) < 0) {
		return `Obsidian ${appVersion} is below the plugin's minAppVersion ${minAppVersion}; live results would be meaningless. ${FETCH_HINT}`;
	}
	return null;
}
