// @vitest-environment node
/**
 * The settings UI passes the obsidianmd settings and sentence-case rules as the
 * plugin's recommended config sets them (the community review runs them that way).
 * Since eslint-plugin-obsidianmd 0.6, ui/sentence-case is off there, so only the
 * settings-tab rules report; it reports again if the plugin turns it back on.
 */

import path from "node:path";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { beforeAll, describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const RULES = /^obsidianmd\/(ui\/sentence-case|settings-tab\/.+)$/;

describe("settings UI lint", () => {
	let eslint: ESLint;

	beforeAll(() => {
		eslint = new ESLint({ cwd: REPO_ROOT, overrideConfig: [tseslint.configs.disableTypeChecked], ruleFilter: ({ ruleId }) => RULES.test(ruleId) });
	});

	it("AC-17.6 uses sentence case for every settings label (lint, no warnings)", async () => {
		const results = await eslint.lintFiles(["src/ui/settings/**/*.ts", "src/ui/suggest/**/*.ts"]);
		const messages = results.flatMap((r) => r.messages.map((m) => `${path.relative(REPO_ROOT, r.filePath)}:${m.line} ${m.ruleId}: ${m.message}`));
		expect(results.length).toBeGreaterThan(5);
		expect(messages).toEqual([]);
	}, 60_000);
});
