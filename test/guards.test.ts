// @vitest-environment node
/**
 * Collected by the `dom` project; the pragma above switches this file to the
 * node environment (esbuild and ESLint need no DOM).
 *
 * Static guards (SDD ADR-13, System-Wide Patterns / Security; PRD AC-8.4,
 * AC-18.4): no unsafe HTML sinks, no network APIs, no Node built-ins, no regex
 * lookbehind, a pure `src/core`, and `app.plugins` only in the PluginShim.
 *
 * Complements the runtime network guard in `test/setup/guards.ts`. Three
 * layers: the pure scanner on inline samples, the scanner over `src/` and the
 * production bundle, and the ESLint rules that report the same patterns in
 * the editor.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import esbuild from "esbuild";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pluginBuildOptions } from "../esbuild.shared.mjs";
import { DUMP_SYNTAX_NODES_COMMAND_ID } from "../src/services/linker-dev";
import { PLUGIN_SHIM_PATH, scanBundle, scanSource, type StaticGuardRule } from "./helpers/staticGuards";

const REPO_ROOT = path.resolve(__dirname, "..");

interface ForbiddenSample {
	rule: StaticGuardRule;
	code: string;
	path?: string;
}

const NETWORK_SAMPLES: ForbiddenSample[] = [
	{ rule: "network-fetch", code: 'void fetch("https://example.invalid");' },
	{ rule: "network-fetch", code: 'void window["fetch"]("x");' },
	{ rule: "network-fetch", code: "const f = window.fetch;" },
	{ rule: "network-fetch", code: "const { fetch: f } = window;" },
	{ rule: "network-xhr", code: "const xhr = new XMLHttpRequest();" },
	{ rule: "network-websocket", code: 'const ws = new WebSocket("wss://example.invalid");' },
	{ rule: "network-eventsource", code: 'const es = new EventSource("/stream");' },
	{ rule: "network-request-url", code: 'import { requestUrl } from "obsidian";' },
	{ rule: "network-send-beacon", code: 'navigator.sendBeacon("/beacon", "x");' },
];

const HTML_SAMPLES: ForbiddenSample[] = [
	{ rule: "inner-html", code: "el.innerHTML = text;" },
	{ rule: "outer-html", code: "const html = el.outerHTML;" },
	{ rule: "insert-adjacent-html", code: 'el.insertAdjacentHTML("beforeend", text);' },
];

const PLATFORM_SAMPLES: ForbiddenSample[] = [
	{ rule: "regex-lookbehind", code: "const re = /(?<=a)b/;" },
	{ rule: "regex-lookbehind", code: 'const re = new RegExp("(?<!a)b");' },
	{ rule: "node-builtin", code: 'import { readFileSync } from "fs";' },
	{ rule: "node-builtin", code: 'import path from "node:path";' },
	{ rule: "node-builtin", code: 'import { readFile } from "fs/promises";' },
	{ rule: "node-builtin", code: 'const cp = require("child_process");' },
	{ rule: "node-builtin", code: 'const os = await import("os");' },
	{ rule: "node-builtin", code: 'import { shell } from "electron";' },
];

const BOUNDARY_SAMPLES: ForbiddenSample[] = [
	{ rule: "core-obsidian-import", code: 'import { TFile } from "obsidian";', path: "src/core/romaji.ts" },
	{ rule: "core-obsidian-import", code: 'import type { App } from "obsidian";', path: "src/core/nested/x.ts" },
	{ rule: "app-plugins", code: "const p = this.app.plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: 'const p = app?.["plugins"];', path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = (app as unknown as { plugins?: unknown }).plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = (this.app as Registry)?.plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = app!.plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = this.app!?.plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = (app!).plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: 'const p = app!["plugins"];', path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = (<Registry>app).plugins;", path: "src/services/x.ts" },
	{ rule: "app-plugins", code: "const p = (<Registry>this.app)?.plugins;", path: "src/services/x.ts" },
];

const CLEAN_SAMPLES: Array<{ name: string; code: string; path: string }> = [
	{
		name: "DOM built with createEl/setText",
		code: 'const a = el.createEl("a", { cls: "internal-link" });\na.setText(title);',
		path: "src/ui/x.ts",
	},
	{ name: "lookahead and named groups", code: "const re = /(?=a)(?<word>b)/;", path: "src/core/x.ts" },
	{ name: "obsidian import outside core", code: 'import { TFile } from "obsidian";', path: "src/services/x.ts" },
	{ name: "app.plugins in the PluginShim", code: "const p = this.app.plugins;", path: PLUGIN_SHIM_PATH },
	{
		name: "a cast of app on one line and .plugins of another value on the next",
		code: "const a = (app as Foo)\nconst b = (other as Bar).plugins",
		path: "src/services/x.ts",
	},
	{ name: "plugins of a name that only ends in app", code: "const p = (myapp as X).plugins;", path: "src/services/x.ts" },
	{ name: "words that only contain a forbidden name", code: "const prefetched = fetchedAt;", path: "src/ui/x.ts" },
	{ name: "relative imports", code: 'import { nk } from "../core/normalize";', path: "src/services/x.ts" },
];

function samplePath(sample: ForbiddenSample): string {
	return sample.path ?? "src/services/sample.ts";
}

function listSourceFiles(dir: string): string[] {
	return readdirSync(path.join(REPO_ROOT, dir), { recursive: true, encoding: "utf8" })
		.filter((file) => file.endsWith(".ts"))
		.map((file) => path.posix.join(dir, file.split(path.sep).join("/")));
}

describe("scanSource", () => {
	it.each(NETWORK_SAMPLES)("AC-8.4 flags $rule: $code", (sample) => {
		expect(scanSource(sample.code, samplePath(sample)).map((v) => v.rule)).toEqual([sample.rule]);
	});

	it.each(PLATFORM_SAMPLES)("AC-18.4 flags $rule: $code", (sample) => {
		expect(scanSource(sample.code, samplePath(sample)).map((v) => v.rule)).toEqual([sample.rule]);
	});

	it.each([...HTML_SAMPLES, ...BOUNDARY_SAMPLES])("flags $rule: $code", (sample) => {
		expect(scanSource(sample.code, samplePath(sample)).map((v) => v.rule)).toEqual([sample.rule]);
	});

	it.each(CLEAN_SAMPLES)("accepts $name", ({ code, path: file }) => {
		expect(scanSource(code, file)).toEqual([]);
	});

	it("reports path, 1-based line and the matched text", () => {
		const code = 'const ok = 1;\n\nconst ws = new WebSocket("wss://x");';
		expect(scanSource(code, "src/ui/x.ts")).toEqual([
			{ rule: "network-websocket", path: "src/ui/x.ts", line: 3, match: "WebSocket" },
		]);
	});

	it("reports every occurrence", () => {
		expect(scanSource("a.innerHTML = b.innerHTML;", "src/ui/x.ts")).toHaveLength(2);
	});
});

describe("repository source", () => {
	it("AC-8.4 AC-18.4 src/ contains no forbidden pattern", () => {
		const files = listSourceFiles("src");
		expect(files).toContain("src/main.ts");
		const violations = files.flatMap((file) => scanSource(readFileSync(path.join(REPO_ROOT, file), "utf8"), file));
		expect(violations).toEqual([]);
	});

	it("would flag the PluginShim's own app.plugins access anywhere else", () => {
		// comments stripped: the doc comment names app.plugins and would match on its own
		const shim = readFileSync(path.join(REPO_ROOT, PLUGIN_SHIM_PATH), "utf8")
			.replace(/\/\*[\s\S]*?\*\//g, "")
			.replace(/\/\/.*$/gm, "");
		const rules = scanSource(shim, "src/services/PluginShimCopy.ts").map((v) => v.rule);
		expect(rules).toContain("app-plugins");
	});
});

describe("scanBundle", () => {
	it("AC-8.4 flags network identifiers even without a call", () => {
		const rules = scanBundle('var a=window.fetch,b=XMLHttpRequest,c=t.requestUrl;').map((v) => v.rule);
		expect(rules).toEqual(["network-fetch", "network-xhr", "network-request-url"]);
	});

	it("AC-8.4 flags URLs outside the allowlist", () => {
		const violations = scanBundle('var u="https://tracker.example.invalid/collect";');
		expect(violations).toEqual([
			{ rule: "bundle-url", path: "main.js", line: 1, match: "https://tracker.example.invalid/collect" },
		]);
	});

	it("AC-18.4 flags Node built-in and electron requires left by externals", () => {
		const violations = scanBundle('var a=require("fs"),b=require("node:path"),c=require("electron"),d=require("obsidian");');
		expect(violations.map((v) => [v.rule, v.match])).toEqual([
			["node-builtin", "fs"],
			["node-builtin", "node:path"],
			["node-builtin", "electron"],
		]);
	});

	it("accepts the allowlisted documentation URL", () => {
		expect(scanBundle('var d="https://github.com/MMoMM-org/obsidian-manabi";')).toEqual([]);
	});
});

describe("production bundle", () => {
	let outDir: string;
	let bundle: string;

	beforeAll(async () => {
		outDir = mkdtempSync(path.join(tmpdir(), "manabi-guards-"));
		const outfile = path.join(outDir, "main.js");
		await esbuild.build({
			...pluginBuildOptions,
			absWorkingDir: REPO_ROOT,
			minify: true,
			sourcemap: false,
			logLevel: "silent",
			outfile,
		});
		bundle = readFileSync(outfile, "utf8");
	}, 60_000);

	afterAll(() => {
		rmSync(outDir, { recursive: true, force: true });
	});

	it("AC-8.4 main.js contains no network API identifiers or unlisted URLs", () => {
		expect(bundle.length).toBeGreaterThan(0);
		expect(scanBundle(bundle)).toEqual([]);
	});

	it("main.js does not contain the dev-only syntax-node dump", () => {
		expect(bundle).not.toContain(DUMP_SYNTAX_NODES_COMMAND_ID);
	});

	it("AC-18.4 main.js requires no Node built-in or electron module", () => {
		expect(bundle).toContain('require("obsidian")');
		expect(scanBundle(bundle).filter((v) => v.rule === "node-builtin")).toEqual([]);
	});
});

/** Only the guard rules: the remaining rules need type information. */
const GUARD_RULE = /^(no-restricted-(globals|properties|imports|syntax)|obsidianmd\/(no-nodejs-modules|regex-lookbehind))$/;

describe("ESLint guard rules", () => {
	let eslint: ESLint;

	beforeAll(() => {
		eslint = new ESLint({
			cwd: REPO_ROOT,
			overrideConfig: [tseslint.configs.disableTypeChecked],
			ruleFilter: ({ ruleId }) => GUARD_RULE.test(ruleId),
		});
	});

	async function guardErrors(code: string, file: string): Promise<string[]> {
		const [result] = await eslint.lintText(code, { filePath: path.join(REPO_ROOT, file) });
		const messages = result?.messages ?? [];
		const fatal = messages.filter((m) => m.fatal === true);
		expect(fatal).toEqual([]);
		return messages.filter((m) => m.severity === 2).map((m) => m.ruleId ?? "");
	}

	const LINT_SAMPLES: Array<{ title: string; code: string; path?: string; ruleId: string }> = [
		{ title: "AC-8.4 global fetch", code: 'void fetch("x");', ruleId: "no-restricted-globals" },
		{ title: "AC-8.4 window.fetch", code: 'void window.fetch("x");', ruleId: "no-restricted-syntax" },
		{ title: "AC-8.4 window[\"fetch\"]", code: 'void window["fetch"]("x");', ruleId: "no-restricted-syntax" },
		{ title: "AC-8.4 fetch aliased from window", code: "export const f = window.fetch;", ruleId: "no-restricted-syntax" },
		{ title: "AC-8.4 fetch destructured from window", code: "export const { fetch: f } = window;", ruleId: "no-restricted-syntax" },
		{
			title: "AC-8.4 requestUrl destructured from a namespace",
			code: 'export const { "requestUrl": r } = activeWindow as unknown as Record<string, unknown>;',
			ruleId: "no-restricted-syntax",
		},
		{ title: "AC-8.4 XMLHttpRequest", code: "export const x = new XMLHttpRequest();", ruleId: "no-restricted-globals" },
		{ title: "AC-8.4 WebSocket", code: 'export const x = new WebSocket("x");', ruleId: "no-restricted-globals" },
		{ title: "AC-8.4 EventSource", code: 'export const x = new EventSource("x");', ruleId: "no-restricted-globals" },
		{
			title: "AC-8.4 requestUrl import",
			code: 'import { requestUrl } from "obsidian";\nexport const r = requestUrl;',
			ruleId: "no-restricted-imports",
		},
		{
			title: "AC-8.4 obsidian request import",
			code: 'import { request } from "obsidian";\nexport const r = request;',
			ruleId: "no-restricted-imports",
		},
		{
			title: "AC-8.4 request on the obsidian namespace",
			code: 'import * as o from "obsidian";\nexport const r = o.request("x");',
			ruleId: "no-restricted-syntax",
		},
		{
			title: "AC-8.4 requestUrl on the obsidian namespace",
			code: 'import * as o from "obsidian";\nexport const r = o.requestUrl("x");',
			ruleId: "no-restricted-syntax",
		},
		{ title: "AC-8.4 sendBeacon", code: 'navigator.sendBeacon("x");', ruleId: "no-restricted-syntax" },
		{
			title: "innerHTML read",
			code: "export const f = (el: HTMLElement): string => el.innerHTML;",
			ruleId: "no-restricted-properties",
		},
		{
			title: "outerHTML read",
			code: "export const f = (el: HTMLElement): string => el.outerHTML;",
			ruleId: "no-restricted-properties",
		},
		{
			title: "insertAdjacentHTML",
			code: 'export const f = (el: HTMLElement): void => el.insertAdjacentHTML("beforeend", "x");',
			ruleId: "no-restricted-properties",
		},
		{ title: "AC-18.4 regex lookbehind", code: "export const re = /(?<=a)b/;", ruleId: "obsidianmd/regex-lookbehind" },
		{
			title: "AC-18.4 Node built-in import",
			code: 'import { readFileSync } from "node:fs";\nexport const r = readFileSync;',
			ruleId: "obsidianmd/no-nodejs-modules",
		},
		{
			title: "AC-18.4 electron import",
			code: 'import { shell } from "electron";\nexport const s = shell;',
			ruleId: "no-restricted-imports",
		},
		{
			title: "obsidian import under src/core",
			code: 'import type { TFile } from "obsidian";\nexport type F = TFile;',
			path: "src/core/sample.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "requestUrl import under src/core",
			code: 'import { requestUrl } from "obsidian";\nexport const r = requestUrl;',
			path: "src/core/sample.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "kinds import under src/core",
			code: 'import { x } from "../kinds/registry";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "services import under src/core",
			code: 'import { x } from "../services/x";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "ui import under src/core",
			code: 'import { x } from "../ui/x";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "adapters import under src/core",
			code: 'import { x } from "../adapters/x";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "bare kinds directory import under src/core",
			code: 'import { x } from "../kinds";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "bare services directory import under src/core",
			code: 'import { x } from "../services";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "bare ui directory import under src/core",
			code: 'import { x } from "../ui";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "bare adapters directory import under src/core",
			code: 'import { x } from "../adapters";\nexport const y = x;',
			path: "src/core/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "kinds import from a nested src/core folder",
			code: 'import { x } from "../../kinds/registry";\nexport const y = x;',
			path: "src/core/form/x.ts",
			ruleId: "no-restricted-imports",
		},
		{
			title: "app.plugins outside the PluginShim",
			code: "export const f = (p: { app: { plugins: unknown } }): unknown => p.app.plugins;",
			ruleId: "no-restricted-syntax",
		},
		{
			title: "app.plugins through a cast outside the PluginShim",
			code: "export const f = (app: object): unknown => (app as unknown as { plugins?: unknown }).plugins;",
			ruleId: "no-restricted-syntax",
		},
		{
			title: "app.plugins through a non-null assertion outside the PluginShim",
			code: "export const f = (app: { plugins?: unknown } | null): unknown => app!.plugins;",
			ruleId: "no-restricted-syntax",
		},
		{
			title: "this.app.plugins through a cast outside the PluginShim",
			code: "export class C {\n\tapp = {};\n\tf(): unknown {\n\t\treturn (this.app as { plugins?: unknown }).plugins;\n\t}\n}",
			ruleId: "no-restricted-syntax",
		},
	];

	it.each(LINT_SAMPLES)("$title is a lint error", async ({ code, path: file, ruleId }) => {
		expect(await guardErrors(code, file ?? "src/services/sample.ts")).toContain(ruleId);
	});

	it("allows app.plugins in the PluginShim", async () => {
		const code = "export const f = (p: { app: { plugins: unknown } }): unknown => p.app.plugins;";
		expect(await guardErrors(code, PLUGIN_SHIM_PATH)).toEqual([]);
	});

	it("keeps the network guard in the PluginShim", async () => {
		expect(await guardErrors('void window.fetch("x");', PLUGIN_SHIM_PATH)).toContain("no-restricted-syntax");
	});

	it("allows kinds imports outside src/core", async () => {
		const code = 'import { x } from "../kinds/registry";\nexport const y = x;';
		expect(await guardErrors(code, "src/services/x.ts")).toEqual([]);
	});

	it("allows sibling imports inside src/core", async () => {
		const code = 'import { nk } from "../text";\nexport const y = nk;';
		expect(await guardErrors(code, "src/core/form/x.ts")).toEqual([]);
	});

	it.each(["./ui-helpers", "../ui-state"])("allows the core import %s, which only starts like a layer name", async (specifier) => {
		const code = `import { x } from "${specifier}";\nexport const y = x;`;
		expect(await guardErrors(code, "src/core/x.ts")).toEqual([]);
	});

	it("allows obsidian imports outside src/core", async () => {
		const code = 'import type { TFile } from "obsidian";\nexport type F = TFile;';
		expect(await guardErrors(code, "src/services/sample.ts")).toEqual([]);
	});
}, 60_000);
