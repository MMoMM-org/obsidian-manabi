/**
 * Planning of `npm run vault:seed` (test/live/seedVault.ts): the screenshot
 * vault's sample notes written into the dev vault test/Manabi-Test without
 * touching what is there. Paths are NFC.
 */

/** Manabi's settings in the vault: written only when missing, even with --force (the user's settings win). */
export const PLUGIN_DATA = ".obsidian/plugins/manabi/data.json";

export type SeedAction = "write" | "overwrite" | "keep" | "skip";

export interface SeedStep {
	path: string;
	action: SeedAction;
	reason?: string;
}

export interface SeedOptions {
	force: boolean;
	dryRun: boolean;
	help: boolean;
}

export const SEED_USAGE = `Usage: npm run vault:seed -- [--force] [--dry-run]
  Writes the screenshot vault's sample notes into test/Manabi-Test.
  Existing files are kept ("kept: <path>"); the plugin's data.json is only written when missing.
  --force    overwrite existing notes (never data.json)
  --dry-run  list what would happen, write nothing`;

/** What to do with each of `files` given the vault's `existing` paths (both compared in NFC). */
export function planSeed(files: Readonly<Record<string, string>>, existing: ReadonlySet<string>, { force, exclude }: { force: boolean; exclude: readonly string[] }): SeedStep[] {
	const has = new Set([...existing].map((p) => p.normalize("NFC")));
	const excluded = new Set(exclude.map((p) => p.normalize("NFC")));
	return Object.keys(files).map((raw): SeedStep => {
		const path = raw.normalize("NFC");
		if (excluded.has(path)) return { path, action: "skip", reason: "excluded" };
		if (!has.has(path)) return { path, action: "write" };
		if (path === PLUGIN_DATA) return { path, action: "keep", reason: "your plugin settings" };
		return force ? { path, action: "overwrite" } : { path, action: "keep", reason: "exists" };
	});
}

export function seedSummary(plan: readonly SeedStep[], dryRun: boolean): string {
	const count = (a: SeedAction): number => plan.filter((p) => p.action === a).length;
	return dryRun
		? `dry run: ${count("write")} to write, ${count("overwrite")} to overwrite, ${count("keep")} kept, ${count("skip")} skipped`
		: `${count("write")} written, ${count("overwrite")} overwritten, ${count("keep")} kept, ${count("skip")} skipped`;
}

export function parseSeedArgs(argv: readonly string[]): SeedOptions {
	const options: SeedOptions = { force: false, dryRun: false, help: false };
	for (const arg of argv) {
		if (arg === "--") continue;
		else if (arg === "--force") options.force = true;
		else if (arg === "--dry-run") options.dryRun = true;
		else if (arg === "--help" || arg === "-h") options.help = true;
		else throw new Error(`Unknown option ${arg}\n${SEED_USAGE}`);
	}
	return options;
}
