/**
 * `npm run vault:seed` (scripts/seed-test-vault.ts): writes the screenshot
 * vault's sample notes (`screenshotVaultFiles()`) into the dev vault
 * test/Manabi-Test for device tests (T7.5). Existing files are kept unless
 * `--force`; Manabi's data.json only when missing; the generated 500 KB
 * note is left out. Paths are written in NFC.
 */

import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listVault } from "./disk";
import { LARGE_NOTE, screenshotVaultFiles } from "./screenScenarios";
import { SEED_USAGE, parseSeedArgs, planSeed, seedSummary } from "./seedPlan";

export const DEV_VAULT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../Manabi-Test");

/** Every file path in the vault, NFC; `.obsidian/` paths (listVault skips that folder) checked one by one. */
async function existingPaths(vault: string, wanted: readonly string[]): Promise<Set<string>> {
	const listed = (await listVault(vault)).filter((e) => e.type === "file").map((e) => e.path.normalize("NFC"));
	const config = wanted.filter((p) => p.startsWith(".obsidian/") && existsSync(path.join(vault, ...p.split("/"))));
	return new Set([...listed, ...config]);
}

export async function seedDevVault(argv: readonly string[], vault = DEV_VAULT): Promise<void> {
	const options = parseSeedArgs(argv);
	if (options.help) {
		console.log(SEED_USAGE);
		return;
	}
	if (!existsSync(path.join(vault, ".obsidian"))) throw new Error(`No vault at ${vault} (missing .obsidian/)`);
	const files = screenshotVaultFiles();
	const plan = planSeed(files, await existingPaths(vault, Object.keys(files)), { force: options.force, exclude: [LARGE_NOTE] });
	const byNfc = new Map(Object.entries(files).map(([p, text]) => [p.normalize("NFC"), text]));
	for (const step of plan) {
		const verb = { write: "write", overwrite: "overwrite", keep: "kept", skip: "skip" }[step.action];
		console.log(`${options.dryRun && step.action !== "keep" && step.action !== "skip" ? `would ${verb}` : verb}: ${step.path}${step.reason ? ` (${step.reason})` : ""}`);
		if (options.dryRun || (step.action !== "write" && step.action !== "overwrite")) continue;
		const target = path.join(vault, ...step.path.split("/"));
		await mkdir(path.dirname(target), { recursive: true });
		await writeFile(target, byNfc.get(step.path) ?? "", "utf8");
	}
	console.log(`[vault:seed] ${vault}: ${seedSummary(plan, options.dryRun)}`);
}
