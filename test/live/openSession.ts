/**
 * `npm run live:open` (scripts/live-open.ts): a throw-away Obsidian for
 * inspecting the plugin by hand (with `--demo`, `npm run demo:open`: on a
 * copy of the demo vault), launched exactly like the live tests (temp
 * profile, trusted vault, the built plugin, version check, window size).
 * It stays open until Obsidian is quit or Ctrl-C; then the profile and,
 * unless `--keep`, the vault are removed (on Ctrl-C by the harness's
 * emergency cleanup, which also stops Obsidian).
 */

import { DEMO_VAULT_DIR, buildVault, copyVault, launchObsidian, liveConfig } from "./harness";
import { OPEN_USAGE, parseOpenArgs } from "./openArgs";
import { screenshotVaultFiles } from "./screenScenarios";
import { copyTempVault, createTempVault } from "./vault";

export async function openForInspection(argv: readonly string[]): Promise<void> {
	const options = parseOpenArgs(argv);
	if (options.help) {
		console.log(OPEN_USAGE);
		return;
	}
	if (!liveConfig.available) throw new Error(`Obsidian not found at ${liveConfig.bin}; set OBSIDIAN_BIN.`);
	// A kept vault is not owned by the harness, so neither close() nor the emergency cleanup removes it.
	const vault = options.demo ? await demoVault(options.keep) : await fixtureVault(options.empty ? {} : screenshotVaultFiles(), options.keep);
	const session = await launchObsidian(vault);
	const label = options.demo ? `a copy of ${DEMO_VAULT_DIR}` : options.empty ? "an empty vault" : "the screenshot vault";
	console.log(`[live:open] Obsidian ${session.appVersion} with ${label}`);
	console.log(`[live:open] vault: ${session.vaultPath}${options.keep ? " (kept afterwards)" : " (removed afterwards)"}`);
	console.log(`[live:open] Obsidian log: ${session.logFile}`);
	console.log("[live:open] Ctrl-C to quit and clean up (or quit Obsidian).");
	await session.exited;
	console.log("[live:open] Obsidian quit; cleaning up.");
	await session.close();
	if (options.keep) console.log(`[live:open] vault kept: ${session.vaultPath}`);
}

function fixtureVault(files: Record<string, string>, keep: boolean): Promise<string> {
	return keep ? createTempVault(files, { pluginDir: liveConfig.pluginDir }) : buildVault(files);
}

/** A copy, so Obsidian and the plugins never write into the committed demo vault. */
function demoVault(keep: boolean): Promise<string> {
	return keep ? copyTempVault(DEMO_VAULT_DIR, { pluginDir: liveConfig.pluginDir }) : copyVault(DEMO_VAULT_DIR);
}
