import { builtinModules } from "node:module";

/**
 * esbuild asset options shared by the plugin build (esbuild.config.mjs) and
 * the bundle smoke test (test/build/bundle.test.ts), so both bundle assets
 * exactly the same way.
 *
 * @type {Pick<import("esbuild").BuildOptions, "charset" | "loader">}
 */
export const assetBuildOptions = {
	// Without utf8, esbuild escapes every non-ASCII character as `\uXXXX`,
	// bloating bundled Japanese templates 2–3× (SDD "Implementation Gotchas").
	charset: "utf8",
	loader: {
		// Inline binary assets as base64 data URIs. The Obsidian Community
		// Plugins installer and BRAT both fetch only `main.js`, `manifest.json`,
		// and `styles.css` from a release — anything in a sibling `assets/`
		// folder is silently dropped. Inlining the hanko (and any other build-
		// time PNG) keeps it reachable on every install path.
		".png": "dataurl",
		// Bundled note templates are imported as plain strings.
		".md": "text",
	},
};

/**
 * Build-flag defines. `__MANABI_DEV__` is true only in the dev watch build
 * (`npm run dev`), so dev-only code behind `if (__MANABI_DEV__)` is dropped
 * from the production bundle (dead-code elimination).
 *
 * @param {boolean} dev
 * @returns {Record<string, string>}
 */
export function devDefine(dev) {
	return { __MANABI_DEV__: String(dev) };
}

/**
 * Plugin bundle options shared by the build (esbuild.config.mjs) and the
 * static-guard bundle scan (test/guards.test.ts), so the scan inspects exactly
 * what ships. Mode-specific options (minify, sourcemap, outfile, plugins) stay
 * with the caller.
 *
 * @type {import("esbuild").BuildOptions}
 */
export const pluginBuildOptions = {
	entryPoints: ["src/main.ts"],
	bundle: true,
	external: [
		"obsidian",
		"electron",
		"@codemirror/autocomplete",
		"@codemirror/collab",
		"@codemirror/commands",
		"@codemirror/language",
		"@codemirror/lint",
		"@codemirror/search",
		"@codemirror/state",
		"@codemirror/view",
		"@lezer/common",
		"@lezer/highlight",
		"@lezer/lr",
		...builtinModules,
		...builtinModules.map((m) => `node:${m}`),
	],
	format: "cjs",
	target: "es2018",
	treeShaking: true,
	// Production by default; the dev build overrides it (esbuild.config.mjs).
	define: devDefine(false),
	...assetBuildOptions,
};

/**
 * The manifest deployed into the dev vault (test/Manabi-Test): the production
 * manifest with only the version stamped (`<version>-dev.<YYYYMMDD-HHMM>`,
 * UTC), so Obsidian sees each build as new. Everything else stays, in
 * particular `isDesktopOnly: false` and `minAppVersion`, so Obsidian Sync
 * carries a plugin iOS loads.
 */
export function stampDevManifest(manifest, date = new Date()) {
	const stamp = date.toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
	return { ...manifest, version: `${manifest.version}-dev.${stamp}` };
}
