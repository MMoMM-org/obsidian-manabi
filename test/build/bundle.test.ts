// @vitest-environment node
/**
 * Bundle smoke test — bundled markdown templates must keep their Japanese
 * text as literal UTF-8 (SDD "Implementation Gotchas": without
 * `charset: "utf8"` esbuild emits `\u` escapes, 2–3× the size).
 *
 * Builds a tiny fixture entry with the SAME asset options the production
 * config uses (imported, not duplicated), so the assertion is independent of
 * whatever `src/` contains.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import esbuild from "esbuild";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assetBuildOptions, devDefine, pluginBuildOptions } from "../../esbuild.shared.mjs";
import { DUMP_SYNTAX_NODES_COMMAND_ID } from "../../src/services/linker-dev";

const FIXTURE_DIR = path.resolve(__dirname, "../fixtures/build");
const JAPANESE_LITERAL = "日本語のテンプレート";

describe("bundled assets", () => {
	let outDir: string;

	beforeEach(() => {
		outDir = mkdtempSync(path.join(tmpdir(), "manabi-bundle-"));
	});

	afterEach(() => {
		rmSync(outDir, { recursive: true, force: true });
	});

	it("keeps Japanese text as literal UTF-8 when bundling a fixture with the production asset options", async () => {
		const outfile = path.join(outDir, "main.js");

		await esbuild.build({
			...assetBuildOptions,
			entryPoints: [path.join(FIXTURE_DIR, "entry.ts")],
			bundle: true,
			format: "cjs",
			logLevel: "silent",
			outfile,
		});

		const bundle = readFileSync(outfile, "utf8");
		expect(bundle).toContain(JAPANESE_LITERAL);
		expect(bundle).not.toMatch(/\\u[0-9a-fA-F]{4}/);
	});

	async function bundleDevCommand(define: Record<string, string> | undefined): Promise<string> {
		const outfile = path.join(outDir, "dev-command.js");
		await esbuild.build({
			...pluginBuildOptions,
			...(define ? { define } : {}),
			entryPoints: [path.join(FIXTURE_DIR, "dev-command.ts")],
			minify: true,
			logLevel: "silent",
			outfile,
		});
		return readFileSync(outfile, "utf8");
	}

	it("AC-10.3 drops the dev-only syntax-node dump from a production bundle", async () => {
		expect(await bundleDevCommand(undefined)).not.toContain(DUMP_SYNTAX_NODES_COMMAND_ID);
	});

	it("keeps the syntax-node dump in a dev bundle", async () => {
		expect(await bundleDevCommand(devDefine(true))).toContain(DUMP_SYNTAX_NODES_COMMAND_ID);
	});
});
