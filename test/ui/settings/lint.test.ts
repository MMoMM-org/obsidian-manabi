// @vitest-environment node
/**
 * The settings UI passes the obsidianmd settings and sentence-case rules with
 * their default options (the community review runs them that way).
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

	it("flags a label that is not in sentence case, so the rule is active", async () => {
		const code = 'export function f(el: HTMLElement): void { el.createEl("p", { text: "Open Settings Now" }); }\n';
		const [result] = await eslint.lintText(code, { filePath: path.join(REPO_ROOT, "src/ui/settings/sample.ts") });
		expect(result?.messages.map((m) => m.ruleId)).toContain("obsidianmd/ui/sentence-case");
	}, 60_000);
});
