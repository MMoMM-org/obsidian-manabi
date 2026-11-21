/**
 * Note review with Spaced Repetition is documented for learners (spec 002 T4.2,
 * #16): the README explains review tags, the toggle command and chapter decks;
 * the demo vault adaptation and the domain memory record the review tag rule.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function read(relative: string): string {
	return readFileSync(path.join(ROOT, relative), "utf8");
}

describe("note review documentation", () => {
	const readme = read("README.md");

	it("RV-3.1 the README names the Toggle review tag command", () => {
		expect(readme).toContain("**Toggle review tag**");
		expect(readme).toMatch(/`sr-due`/);
	});

	it("RV-1.6 the README explains a chapter deck via #fukushuu/chapter/<code> in Spaced Repetition's Tags to review", () => {
		expect(readme).toContain("`#fukushuu/chapter/<code>`");
		expect(readme).toMatch(/chapter deck/i);
		expect(readme).toContain('"Tags to review"');
	});

	it("RV-1.1 the README describes review tags on create and that Spaced Repetition lists notes after its next sync", () => {
		expect(readme).toContain("`fukushuu/vocab/noun`");
		expect(readme).toContain("`fukushuu/chapter/<code>`");
		expect(readme).toMatch(/after its next sync/);
		expect(readme).toContain("#16");
	});

	it("RV-4.2 scripts/README.md states tagsToReview #fukushuu for the demo", () => {
		expect(read("scripts/README.md")).toMatch(/`tagsToReview` is\s+Manabi's review tag `#fukushuu`/);
	});

	it("the domain memory records the review tag rule and #16", () => {
		const domain = read("docs/ai/memory/domain.md");
		expect(domain).toMatch(/`reviewTags`.*src\/core\/review\.ts/);
		expect(domain).toContain("`reviewRoot`");
		expect(domain).toContain("`alignReviewTags`");
		expect(domain).toContain("#16");
	});
});
