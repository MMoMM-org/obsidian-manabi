/** Options of `npm run live:open` (docs/live-testing.md, "Inspect by hand"). */

export interface OpenOptions {
	/** `--empty`: an empty vault (Manabi's first-run dialog) instead of the screenshot vault. */
	empty: boolean;
	/** `--demo`: a copy of the committed demo vault `manabi-demo/` (`npm run demo:open`). */
	demo: boolean;
	/** `--keep`: leave the temp vault on disk afterwards (the profile is always removed). */
	keep: boolean;
	help: boolean;
}

export const OPEN_USAGE = `Usage: npm run live:open -- [--empty | --demo] [--keep]
  Opens a throw-away Obsidian (temp profile) with the built plugin on the screenshot vault.
  --empty  an empty vault instead (Manabi's first-run dialog)
  --demo   a copy of the demo vault manabi-demo/ instead (npm run demo:open)
  --keep   keep the temp vault afterwards and print its path
Run npm run build first. Ctrl-C or quitting Obsidian ends it and cleans up.`;

export function parseOpenArgs(argv: readonly string[]): OpenOptions {
	const options: OpenOptions = { empty: false, demo: false, keep: false, help: false };
	for (const arg of argv) {
		if (arg === "--") continue;
		else if (arg === "--empty") options.empty = true;
		else if (arg === "--demo") options.demo = true;
		else if (arg === "--keep") options.keep = true;
		else if (arg === "--help" || arg === "-h") options.help = true;
		else throw new Error(`Unknown option ${arg}\n${OPEN_USAGE}`);
	}
	if (options.empty && options.demo) throw new Error(`--empty and --demo exclude each other\n${OPEN_USAGE}`);
	return options;
}
