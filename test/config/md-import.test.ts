/**
 * Test-runner config: `.md` imports resolve to the file's UTF-8 text, the same
 * contract esbuild's `text` loader gives the bundled templates in production
 * (SDD "Known Technical Issues": the md-as-text vitest plugin).
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import template from "../fixtures/build/japanese-template.md";

const FIXTURE = path.resolve(__dirname, "../fixtures/build/japanese-template.md");

describe("md-as-text transform", () => {
	it("imports a markdown file as its exact UTF-8 text", () => {
		expect(template).toBe(readFileSync(FIXTURE, "utf8"));
	});

	it("keeps Japanese characters literal", () => {
		expect(template).toBe("# 学び\n\n日本語のテンプレート: {{title}}\n");
	});
});
