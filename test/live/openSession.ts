/**
 * `npm run live:open` (scripts/live-open.ts): a throw-away Obsidian for
 * inspecting the plugin by hand, launched exactly like the live tests (temp
 * profile, trusted vault, the built plugin, version check, window size).
 * It stays open until Obsidian is quit or Ctrl-C; then the profile and,
 * unless `--keep`, the vault are removed (on Ctrl-C by the harness's
 * emergency cleanup, which also stops Obsidian).
 */

import { buildVault, launchObsidian, liveConfig } from "./harness";
import { OPEN_USAGE, parseOpenArgs } from "./openArgs";
import { screenshotVaultFiles } from "./screenScenarios";
import { createTempVault } from "./vault";

export async function openForInspection(argv: readonly string[]): Promise<void> {
	const options = parseOpenArgs(argv);
	if (options.help) {
		console.log(OPEN_USAGE);
		return;
	}
	if (!liveConfig.available) throw new Error(`Obsidian not found at ${liveConfig.bin}; set OBSIDIAN_BIN.`);
	const files = options.empty ? {} : screenshotVaultFiles();
	// A kept vault is not owned by the harness, so neither close() nor the emergency cleanup removes it.
	const vault = options.keep ? await createTempVault(files, { pluginDir: liveConfig.pluginDir }) : await buildVault(files);
	const session = await launchObsidian(vault);
	console.log(`[live:open] Obsidian ${session.appVersion} with ${options.empty ? "an empty vault" : "the screenshot vault"}`);
	console.log(`[live:open] vault: ${session.vaultPath}${options.keep ? " (kept afterwards)" : " (removed afterwards)"}`);
	console.log(`[live:open] Obsidian log: ${session.logFile}`);
	console.log("[live:open] Ctrl-C to quit and clean up (or quit Obsidian).");
	await session.exited;
	console.log("[live:open] Obsidian quit; cleaning up.");
	await session.close();
	if (options.keep) console.log(`[live:open] vault kept: ${session.vaultPath}`);
}
