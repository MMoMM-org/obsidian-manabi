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
