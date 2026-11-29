/**
 * Note review with Spaced Repetition is documented for learners (spec 002 T4.2,
 * #16): the flashcards and review guide (moved from the README in spec 004
 * T2.2/T2.5) explains review tags, the toggle command and chapter decks;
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
	const guide = read("docs/flashcards-and-review.md");

	it("RV-3.1 the guide names the Toggle review tag command", () => {
		expect(guide).toContain("**Toggle review tag**");
		expect(guide).toMatch(/`sr-due`/);
	});

	it("RV-1.6 the guide explains a chapter deck via #<root>/chapter/<code> in Spaced Repetition's Tags to review", () => {
		expect(guide).toContain("`#<root>/chapter/<code>`");
		expect(guide).toContain("`#fukushuu/chapter/msa1c01`");
		expect(guide).toMatch(/chapter deck/i);
		expect(guide).toContain('"Tags to review"');
	});

	it("RV-2.2 the guide's setup steps start from the review root shown under Tags in use", () => {
		const start = guide.indexOf("### Set up the review in Spaced Repetition\n");
		const end = guide.indexOf("### What changes later\n", start);
		expect(start).toBeGreaterThan(-1);
		expect(end).toBeGreaterThan(start);
		const setup = guide.slice(start, end);

		expect(setup).toContain("Tags in use");
		expect(setup).toContain("Review tag format");
		expect(setup).toMatch(/\*\*Follow Spaced Repetition\*\*[\s\S]*first "Tags to review" entry[\s\S]*`#review`/);
		expect(setup).toMatch(/put `#fukushuu` first/);
		expect(setup).not.toMatch(/add `#fukushuu` to "Tags to review"/);
	});

	it("RV-3.4 the guide states Toggle review tag is offered only while Note review is on", () => {
		expect(guide).toMatch(/\*\*Toggle review tag\*\*[^.]*only while \*\*Note review\*\* is on/);
	});

	it("RV-1.1 the guide describes review tags on create and that Spaced Repetition lists notes after its next sync", () => {
		expect(guide).toContain("`fukushuu/vocab/noun`");
		expect(guide).toContain("`fukushuu/chapter/<code>`");
		expect(guide).toMatch(/after its next sync/);
		expect(guide).toContain("#16");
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
