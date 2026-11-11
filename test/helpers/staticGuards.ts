/**
 * Static source and bundle guards (SDD ADR-13, System-Wide Patterns /
 * Security; PRD AC-8.4, AC-18.4).
 *
 * Text scanners, deliberately stricter than ESLint: they also see comments,
 * strings and code ESLint does not lint. `test/guards.test.ts` runs them over
 * `src/` and the production bundle; `eslint.config.mts` reports the same
 * patterns while editing.
 */

import { builtinModules } from "node:module";

export type StaticGuardRule =
	| "inner-html"
	| "outer-html"
	| "insert-adjacent-html"
	| "network-fetch"
	| "network-xhr"
	| "network-websocket"
	| "network-eventsource"
	| "network-request-url"
	| "network-send-beacon"
	| "regex-lookbehind"
	| "node-builtin"
	| "core-obsidian-import"
	| "app-plugins"
	| "bundle-url";

export interface StaticGuardViolation {
	rule: StaticGuardRule;
	path: string;
	line: number;
	match: string;
}

interface PatternGuard {
	rule: StaticGuardRule;
	pattern: RegExp;
	appliesTo?: (path: string) => boolean;
}

/** The only file allowed to touch `app.plugins` (ADR-13). */
export const PLUGIN_SHIM_PATH = "src/adapters/PluginShim.ts";

/** URLs the bundle may contain: documentation links only (no host is ever contacted). */
export const BUNDLE_URL_ALLOWLIST: readonly string[] = ["https://github.com/MMoMM-org/obsidian-manabi"];

/** Desktop-only runtime modules that break mobile like Node built-ins (AC-18.4). */
const DESKTOP_ONLY_MODULES = ["electron"];

/** Bare identifiers, so aliases, `window["fetch"]` and destructuring count too. */
const NETWORK_GUARDS: PatternGuard[] = [
	{ rule: "network-fetch", pattern: /\bfetch\b/g },
	{ rule: "network-xhr", pattern: /\bXMLHttpRequest\b/g },
	{ rule: "network-websocket", pattern: /\bWebSocket\b/g },
	{ rule: "network-eventsource", pattern: /\bEventSource\b/g },
	{ rule: "network-request-url", pattern: /\brequestUrl\b/g },
	{ rule: "network-send-beacon", pattern: /\bsendBeacon\b/g },
];

const SOURCE_GUARDS: PatternGuard[] = [
	{ rule: "inner-html", pattern: /\binnerHTML\b/g },
	{ rule: "outer-html", pattern: /\bouterHTML\b/g },
	{ rule: "insert-adjacent-html", pattern: /\binsertAdjacentHTML\b/g },
	...NETWORK_GUARDS,
	{ rule: "regex-lookbehind", pattern: /\(\?<[=!]/g },
	{
		rule: "app-plugins",
		// direct, bracketed, or through a cast: `(app as unknown as X).plugins`
		pattern:
			/\bapp\s*(?:\?\.|\.)\s*plugins\b|\bapp\s*(?:\?\.)?\[\s*["'`]plugins["'`]\s*\]|\bapp\s+(?:as|satisfies)\b[^;]*?\)\s*(?:\?\.|\.)\s*plugins\b/g,
		appliesTo: (path) => path !== PLUGIN_SHIM_PATH,
	},
];

const MODULE_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const URL_PATTERN = /https?:\/\/[^\s"'`<>()\\]+/g;

function lineAt(text: string, index: number): number {
	let line = 1;
	for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++;
	return line;
}

function isNodeBuiltin(specifier: string): boolean {
	return (
		specifier.startsWith("node:") ||
		builtinModules.includes(specifier) ||
		DESKTOP_ONLY_MODULES.includes(specifier)
	);
}

function isObsidianModule(specifier: string): boolean {
	return specifier === "obsidian" || specifier.startsWith("obsidian/");
}

function scanPatterns(text: string, path: string, guards: PatternGuard[]): StaticGuardViolation[] {
	return guards
		.filter((guard) => guard.appliesTo?.(path) ?? true)
		.flatMap((guard) =>
			[...text.matchAll(guard.pattern)].map((m) => ({
				rule: guard.rule,
				path,
				line: lineAt(text, m.index),
				match: m[0],
			})),
		);
}

/** Externals stay as `require("…")` in the bundle, so module specifiers are scanned there too. */
function scanImports(text: string, path: string): StaticGuardViolation[] {
	const inCore = path.startsWith("src/core/");
	const violations: StaticGuardViolation[] = [];
	for (const m of text.matchAll(MODULE_SPECIFIER)) {
		const specifier = m[1] ?? "";
		const rule: StaticGuardRule | null = isNodeBuiltin(specifier)
			? "node-builtin"
			: inCore && isObsidianModule(specifier)
				? "core-obsidian-import"
				: null;
		if (rule !== null) violations.push({ rule, path, line: lineAt(text, m.index), match: specifier });
	}
	return violations;
}

function byPosition(a: StaticGuardViolation, b: StaticGuardViolation): number {
	return a.line - b.line;
}

/** Violations in one source file; `path` is repo-relative with `/` separators. */
export function scanSource(text: string, path: string): StaticGuardViolation[] {
	return [...scanPatterns(text, path, SOURCE_GUARDS), ...scanImports(text, path)].sort(byPosition);
}

/**
 * Violations in a built bundle: network identifiers (minified code keeps
 * property names), Node built-in / electron requires, and URLs outside the
 * allowlist.
 */
export function scanBundle(text: string, path = "main.js"): StaticGuardViolation[] {
	const urls = [...text.matchAll(URL_PATTERN)]
		.filter((m) => !BUNDLE_URL_ALLOWLIST.includes(m[0]))
		.map((m) => ({ rule: "bundle-url" as const, path, line: lineAt(text, m.index), match: m[0] }));
	return [...scanPatterns(text, path, NETWORK_GUARDS), ...scanImports(text, path), ...urls].sort(byPosition);
}
