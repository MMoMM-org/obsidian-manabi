/**
 * Live, dev build only: the CM6 syntax-node names of real Obsidian (deferred
 * T6.4 check; SDD ADR-4 trade-offs; PRD AC-10.3). Runs the dev command
 * "Dump syntax nodes of the active editor" (`manabi:dump-syntax-nodes`) on
 * the linker sample note (frontmatter, code, links, math, comments, tags,
 * embeds, HTML) in Live Preview and source mode, captures its
 * `console.debug` output and writes it to
 * test/live/output/syntax-nodes-<version>.json (gitignored). The printed
 * `[live] SYNTAX-NODES` table is what goes into docs/ai/memory/tools.md and
 * `EXCLUDED_NODE_PATTERNS`.
 *
 * Opt-in: `npm run build:dev && MANABI_LIVE_DEV=1 npx vitest run --config vitest.live.config.ts test/live/syntaxNodes.dev.test.ts`
 * (MANABI_LIVE_DEV=1 points the harness at build-dev/).
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXCLUDED_NODE_PATTERNS } from "../../src/core/linker/exclude";
import type { SyntaxNodeSample } from "../../src/services/linker-dev";
import { Driver } from "./driver";
import { dataFile, linkerSampleNote } from "./fixtures";
import { buildVault, launchObsidian, liveAvailable, liveConfig, liveDev, type LiveSession } from "./harness";
import { captureDebugSnippet } from "./page";

const COMMAND = "manabi:dump-syntax-nodes";
const SAMPLE = "Notes/Sample.md";
const OUTPUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "output");

/** Node names the sample must produce for the exclusion list to be checked at all (one per construct). */
const CONSTRUCTS = ["code", "link", "math", "comment", "hashtag", "embed", "frontmatter"] as const;

describe.skipIf(!liveAvailable || !liveDev)(`live syntax-node dump, dev build (opt-in: MANABI_LIVE_DEV=1; Obsidian ${liveConfig.label})`, () => {
	let session: LiveSession;
	let ui: Driver;
	const dumps: Record<string, SyntaxNodeSample[]> = {};

	beforeAll(async () => {
		session = await launchObsidian(await buildVault({ ...dataFile(), [SAMPLE]: linkerSampleNote() }));
		ui = new Driver(session);
	}, 120_000);

	afterAll(async () => {
		if (Object.keys(dumps).length > 0) {
			await mkdir(OUTPUT, { recursive: true });
			const file = path.join(OUTPUT, `syntax-nodes-${session.appVersion}.json`);
			await writeFile(file, `${JSON.stringify({ obsidian: session.appVersion, patterns: EXCLUDED_NODE_PATTERNS, dumps }, null, "\t")}\n`);
			console.log(`[live] syntax-node dump written to ${file}`);
		}
		await session?.close();
	});

	it.each([
		["live", "Live Preview"],
		["source", "source mode"],
	] as const)("AC-10.3: dumps the node names of the sample note in %s", async (mode, label) => {
		expect(await ui.eval<boolean>(`${JSON.stringify(COMMAND)} in app.commands.commands`), `${COMMAND} exists only in the dev build: run \`npm run build:dev\` and set MANABI_LIVE_DEV=1`).toBe(true);
		await ui.open(SAMPLE, mode);
		const calls = await ui.eval<unknown[][]>(captureDebugSnippet("[manabi] syntax nodes", `Promise.resolve(app.commands.executeCommandById(${JSON.stringify(COMMAND)}))`));
		const samples = (calls.find((args) => Array.isArray(args[1]))?.[1] ?? null) as SyntaxNodeSample[] | null;
		expect(samples, `the command logged a node list; calls: ${JSON.stringify(calls)}`).not.toBeNull();
		const nodes = samples ?? [];
		dumps[mode] = nodes;

		const rows = nodes.map((n) => `${n.excluded ? "excluded" : "linked  "} ${String(n.count).padStart(4)}  ${n.name}  ${JSON.stringify(n.text)}`);
		console.log(`[live] SYNTAX-NODES ${label} (Obsidian ${session.appVersion}), ${nodes.length} names:\n${rows.join("\n")}`);

		const names = nodes.map((n) => n.name.toLowerCase());
		const missing = CONSTRUCTS.filter((c) => !names.some((n) => n.includes(c)));
		console.debug(`[live] constructs without a matching node name in ${label}: ${missing.join(", ") || "none"}`);
		expect(nodes.length).toBeGreaterThan(0);
	});
});
