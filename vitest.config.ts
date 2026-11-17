import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import { defineConfig, type TestProjectInlineConfiguration } from "vitest/config";

/**
 * Mirrors esbuild's `".md": "text"` loader: `import tpl from "./x.md"` yields
 * the file's UTF-8 text (SDD "Known Technical Issues").
 */
function mdAsText(): Plugin {
	return {
		name: "md-as-text",
		enforce: "pre",
		async load(id) {
			const file = id.split("?")[0] ?? id;
			if (!file.endsWith(".md")) return null;
			const text = await readFile(file, "utf8");
			return { code: `export default ${JSON.stringify(text)};`, map: null };
		},
	};
}

/** test/live-unit: the live harness's own logic; test/scripts: dev scripts. Node env (no Obsidian needed). */
const PURE_TESTS = ["test/core/**/*.test.ts", "test/kinds/**/*.test.ts", "test/live-unit/**/*.test.ts", "test/scripts/**/*.test.ts"];
const PERF_TESTS = ["test/perf/**/*.test.ts"];
/** Zero-network guard + guard-violation check for every project (AC-8.4). */
const GUARD_SETUP = ["test/setup/guards.ts"];
/** Obsidian DOM helpers and mock-state reset for jsdom projects. */
const DOM_SETUP = [...GUARD_SETUP, "test/setup/dom.ts"];

/** Pure core and kinds: node env, so an accidental DOM dependency fails (ADR-14). */
const pureProject: TestProjectInlineConfiguration = {
	extends: true,
	test: { name: "pure", environment: "node", include: PURE_TESTS, setupFiles: GUARD_SETUP },
};

/** Everything else (services, adapters, ui, settings, build, config): jsdom. */
const domProject: TestProjectInlineConfiguration = {
	extends: true,
	test: {
		name: "dom",
		environment: "jsdom",
		setupFiles: DOM_SETUP,
		include: ["test/**/*.test.ts"],
		exclude: [...PURE_TESTS, ...PERF_TESTS],
	},
};

/** Performance budgets: only via `npm run test:perf` (`--mode perf`). */
const perfProject: TestProjectInlineConfiguration = {
	extends: true,
	test: { name: "perf", environment: "jsdom", include: PERF_TESTS, setupFiles: DOM_SETUP },
};

export default defineConfig(({ mode }) => ({
	plugins: [mdAsText()],
	// Tests run the dev build's code paths; each test can still pass `dev` explicitly.
	define: { __MANABI_DEV__: "true" },
	resolve: {
		alias: {
			obsidian: path.resolve(__dirname, "test/__mocks__/obsidian.ts"),
		},
	},
	test: {
		globals: true,
		exclude: ["**/node_modules/**", "test/live/**"],
		projects: mode === "perf" ? [perfProject] : [pureProject, domProject],
		coverage: {
			provider: "v8",
			include: ["src/**/*.ts"],
			exclude: ["src/**/*.d.ts", "src/main.ts"],
			// SDD "Quality Requirements / Test gates". Globs matching no file yet are inert.
			thresholds: {
				"src/core/**": { lines: 95, branches: 90 },
				"src/kinds/**": { lines: 90, branches: 85 },
				"src/services/**": { lines: 80, branches: 70 },
				"src/adapters/**": { lines: 80, branches: 70 },
				"src/ui/**": { lines: 60 },
			},
		},
	},
}));
