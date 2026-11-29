/**
 * What goes into `manabi-demo.zip` on the release page: the demo vault's
 * tracked files under one vault folder, with Manabi from the release build
 * installed next to the demo's `data.json`, so the ZIP opens as a vault as is.
 */

/** The vault's folder in the ZIP; Obsidian shows it as the vault name, as in the docs' screenshots. */
export const DEMO_ZIP_FOLDER = "Manabi demo";

/** Manabi's release files, taken from the build. */
export const PLUGIN_FILES = ["main.js", "manifest.json", "styles.css"] as const;

const DEMO_DIR = "manabi-demo/";
const PLUGIN_DIR = ".obsidian/plugins/manabi/";
/** The repository's ignore file for the demo; a vault does not need it. */
const SKIPPED = new Set([".gitignore"]);

export interface ZipEntry {
	/** Repository-relative source path. */
	from: string;
	/** Path inside the ZIP. */
	to: string;
}

/** `tracked` are repository-relative paths (`git ls-files`); `buildDir` holds the release build. */
export function demoZipEntries(tracked: readonly string[], buildDir: string): ZipEntry[] {
	const plugin = new Set<string>(PLUGIN_FILES.map((file) => `${PLUGIN_DIR}${file}`));
	const entries: ZipEntry[] = [];
	for (const from of tracked) {
		if (!from.startsWith(DEMO_DIR)) continue;
		const rel = from.slice(DEMO_DIR.length);
		if (SKIPPED.has(rel) || plugin.has(rel)) continue;
		entries.push({ from, to: `${DEMO_ZIP_FOLDER}/${rel}` });
	}
	for (const file of PLUGIN_FILES) entries.push({ from: `${buildDir}/${file}`, to: `${DEMO_ZIP_FOLDER}/${PLUGIN_DIR}${file}` });
	return entries;
}
