import { globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";
import tseslint from "typescript-eslint";

/*
 * Static guards (SDD ADR-13, System-Wide Patterns / Security; PRD AC-8.4,
 * AC-18.4). `test/guards.test.ts` lints samples against these rules and scans
 * `src/` and the production bundle with a text scanner as a second layer.
 */
const SOURCE_FILES = ["src/**/*.ts"];
const CORE_FILES = ["src/core/**/*.ts"];
const PLUGIN_SHIM = "src/adapters/PluginShim.ts";

const NO_NETWORK = "Manabi contacts no hosts (ADR-13, PRIVACY.md). A network feature needs an ADR first.";
const NO_HTML_SINK = "Build DOM with createEl/setText (SDD Security); HTML strings are forbidden.";

/** Severity raised to error; keeps the obsidianmd entries (app, fetch, localStorage). */
const restrictedGlobals = [
	"error",
	{ name: "app", message: "Avoid using the global app object. Instead use the reference provided by your plugin instance." },
	{ name: "fetch", message: NO_NETWORK },
	{ name: "localStorage", message: "Prefer `App#saveLocalStorage` / `App#loadLocalStorage` functions to write / read localStorage data that's unique to a vault." },
	{ name: "XMLHttpRequest", message: NO_NETWORK },
	{ name: "WebSocket", message: NO_NETWORK },
	{ name: "EventSource", message: NO_NETWORK },
];

const restrictedHtmlProperties = [
	"error",
	{ property: "innerHTML", message: NO_HTML_SINK },
	{ property: "outerHTML", message: NO_HTML_SINK },
	{ property: "insertAdjacentHTML", message: NO_HTML_SINK },
];

const ELECTRON_IMPORT = { name: "electron", message: "Desktop-only: Manabi runs on mobile too (AC-18.4)." };

const sourceImports = [
	"error",
	{ paths: [{ name: "obsidian", importNames: ["requestUrl", "request"], message: NO_NETWORK }, ELECTRON_IMPORT] },
];

/** `src/core` is pure (no Obsidian, no DOM): ADR-14 tests it in a node env. */
const coreImports = [
	"error",
	{
		paths: [
			{ name: "obsidian", message: "src/core is pure: pass data in, keep Obsidian in services/adapters." },
			ELECTRON_IMPORT,
		],
		patterns: [
			{ group: ["obsidian/*"], message: "src/core is pure: no Obsidian imports." },
			{
				group: [
					"**/kinds",
					"**/kinds/**",
					"**/services",
					"**/services/**",
					"**/ui",
					"**/ui/**",
					"**/adapters",
					"**/adapters/**",
				],
				message: "src/core is the innermost layer: kinds, services, ui and adapters depend on it, never the reverse.",
			},
		],
	},
];

/** `request` is Obsidian's; it is reached as `o.request` through `import * as o from "obsidian"`. */
const NETWORK_NAME = "/^(fetch|XMLHttpRequest|WebSocket|EventSource|requestUrl|request|sendBeacon)$/";

/** Network APIs reached as properties: window.fetch, window["fetch"], o.requestUrl, o.request, navigator.sendBeacon. */
const NETWORK_MEMBER = {
	selector: `MemberExpression:matches([property.name=${NETWORK_NAME}], [property.value=${NETWORK_NAME}])`,
	message: NO_NETWORK,
};

/** Network APIs destructured from an object: `const { fetch } = window`. */
const NETWORK_DESTRUCTURE = {
	selector: `ObjectPattern > Property:matches([key.name=${NETWORK_NAME}], [key.value=${NETWORK_NAME}])`,
	message: NO_NETWORK,
};

/**
 * Wrapper depths around `app` / `this.app` before `.plugins`: 0 = direct,
 * 1 = one cast or non-null (`(app as X)`, `app!`, `<X>app`), 2 = two nested
 * (`(app as unknown as X)`). Covers at most two nested wrappers.
 */
const APP_CAST_DEPTHS = [0, 1, 2];
const APP_OBJECT = APP_CAST_DEPTHS.flatMap((depth) => {
	const object = `object${".expression".repeat(depth)}`;
	return [`[${object}.name='app']`, `[${object}.property.name='app']`];
});

const APP_PLUGINS = {
	selector: `MemberExpression:matches([property.name='plugins'], [property.value='plugins']):matches(${APP_OBJECT.join(", ")})`,
	message: `Only ${PLUGIN_SHIM} touches app.plugins (ADR-13).`,
};

export default tseslint.config(
	{
		languageOptions: {
			globals: {
				...globals.browser,
				// Build flag replaced by esbuild `define` (src/types/build.d.ts).
				__MANABI_DEV__: "readonly",
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ["eslint.config.mts", "manifest.json"],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: [".json"],
			},
		},
	},
	...tseslint.configs.recommendedTypeChecked,
	...obsidianmd.configs.recommended,
	{
		files: SOURCE_FILES,
		rules: {
			"no-restricted-globals": restrictedGlobals,
			"no-restricted-properties": restrictedHtmlProperties,
			"no-restricted-imports": sourceImports,
			"no-restricted-syntax": ["error", NETWORK_MEMBER, NETWORK_DESTRUCTURE, APP_PLUGINS],
			"obsidianmd/no-nodejs-modules": "error",
		},
	},
	{
		files: CORE_FILES,
		rules: {
			"no-restricted-imports": coreImports,
		},
	},
	{
		files: [PLUGIN_SHIM],
		rules: {
			"no-restricted-syntax": ["error", NETWORK_MEMBER, NETWORK_DESTRUCTURE],
		},
	},
	globalIgnores([
		"node_modules",
		"dist",
		"build",
		"esbuild.config.mjs",
		"version-bump.mjs",
		"versions.json",
		"vitest.config.ts",
		"vitest.live.config.ts",
		"main.js",
		"test/__mocks__/**",
		"test/**/*.test.ts",
		"test/**/helpers.ts",
		"test/fixtures/**",
		"test/*/.obsidian/**",
		"claude-docker-home/**",
	]),
);
