/**
 * SettingsTab: the Reviews group (spec 002 SDD "User Interface & UX", mockup v4.2 "Settings",
 * states general / nosr / reviews / reviews-collide), rendered with the real plugin and a fake
 * Spaced Repetition plugin. One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it } from "vitest";
import { clickToggle, descOf, groupRow, isDisabled, openTab, typeInto, type Harness } from "./harness";

const KIND_ROWS = ["Vocab", "Kanji", "Grammar", "Personal notes"] as const;
const SR_WITH_REVIEW = { plugins: { spacedRepetition: { tagsToReview: ["#review"] } } };

function reviewRow(h: Harness, name: string): HTMLElement {
	return groupRow(h.tab.containerEl, "Reviews", name);
}

function helpText(h: Harness): string {
	return reviewRow(h, "Review tag format").textContent ?? "";
}

function headings(h: Harness): string[] {
	return Array.from(h.tab.containerEl.querySelectorAll(".setting-group-heading")).map((el) => el.textContent ?? "");
}

describe("SettingsTab reviews", () => {
	it("RV-2.1 places the Reviews group right after Flashcards, with the mockup wording", async () => {
		const h = await openTab(SR_WITH_REVIEW);
		const order = headings(h);
		expect(order[order.indexOf("Flashcards") + 1]).toBe("Reviews");
		expect(descOf(reviewRow(h, "Note review"))).toBe("Add a review tag to new notes so Spaced Repetition's note review lists them.");
		for (const name of KIND_ROWS) {
			const row = reviewRow(h, name);
			expect(descOf(row)).toBe("Gets review tags when created.");
			expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
		}
	});

	it("RV-2.1 disables the kind toggles while note review is off and enables them again", async () => {
		const h = await openTab();
		clickToggle(reviewRow(h, "Note review"));
		await h.flush();
		expect(h.plugin.settings.reviews.enabled).toBe(false);
		for (const name of KIND_ROWS) expect(isDisabled(reviewRow(h, name))).toBe(true);

		clickToggle(reviewRow(h, "Note review"));
		await h.flush();
		for (const name of KIND_ROWS) expect(isDisabled(reviewRow(h, name))).toBe(false);
	});

	it("RV-2.1 turns one kind off", async () => {
		const h = await openTab();
		clickToggle(reviewRow(h, "Personal notes"));
		await h.flush();
		expect(h.plugin.settings.reviews.kinds.note).toBe(false);
		expect(h.plugin.settings.reviews.kinds.vocab).toBe(true);
	});

	it("RV-2.2 while Spaced Repetition is followed: its root, the tag field disabled", async () => {
		const h = await openTab(SR_WITH_REVIEW);
		const help = helpText(h);
		expect(help).toBe(
			"Tags in use: #review/<type> and #review/chapter/<code> (from Spaced Repetition). Spaced Repetition lists new notes after its next sync.",
		);
		const tag = reviewRow(h, "Review tag");
		expect(isDisabled(tag)).toBe(true);
		expect(descOf(tag)).toBe("Used only while Spaced Repetition is not followed.");
	});

	it("RV-2.3 follow off: Manabi's root, the tag field enabled", async () => {
		const h = await openTab(SR_WITH_REVIEW);
		clickToggle(groupRow(h.tab.containerEl, "Flashcards", "Follow Spaced Repetition"));
		await h.flush();
		expect(helpText(h)).toBe(
			"Tags in use: #fukushuu/<type> and #fukushuu/chapter/<code> (from Manabi's settings). Spaced Repetition lists new notes after its next sync.",
		);
		const tag = reviewRow(h, "Review tag");
		expect(isDisabled(tag)).toBe(false);
		expect(descOf(tag)).toBe("Root tag for new review tags.");
	});

	it("RV-2.3 Spaced Repetition missing: Manabi's root", async () => {
		const h = await openTab();
		expect(helpText(h)).toContain("#fukushuu/<type>");
		expect(helpText(h)).toContain("(from Manabi's settings)");
		expect(isDisabled(reviewRow(h, "Review tag"))).toBe(false);
		expect(descOf(reviewRow(h, "Review tag"))).toBe("Root tag for new review tags.");
	});

	it("RV-2.3 Spaced Repetition without a Tags to review entry: Manabi's root and why", async () => {
		const h = await openTab({ plugins: { spacedRepetition: true } });
		expect(helpText(h)).toBe(
			"Tags in use: #fukushuu/<type> and #fukushuu/chapter/<code> (from Manabi's settings). Spaced Repetition has no “Tags to review” entry, so Manabi's review tag is used. Spaced Repetition lists new notes after its next sync.",
		);
		expect(isDisabled(reviewRow(h, "Review tag"))).toBe(false);
	});

	it("RV-2.3 Spaced Repetition's review tag is the tag root: Manabi's root and the collision reason", async () => {
		const h = await openTab({ plugins: { spacedRepetition: { tagsToReview: ["#manabi"] } } });
		expect(helpText(h)).toBe(
			"Tags in use: #fukushuu/<type> and #fukushuu/chapter/<code> (from Manabi's settings). Spaced Repetition's first “Tags to review” entry #manabi is Manabi's tag root, so Manabi's review tag is used. Spaced Repetition lists new notes after its next sync.",
		);
		expect(isDisabled(reviewRow(h, "Review tag"))).toBe(false);
		expect(descOf(reviewRow(h, "Review tag"))).toBe("Root tag for new review tags.");
	});

	it("RV-2.3 Spaced Repetition's review tag under the tag root: the collision reason says so", async () => {
		const h = await openTab({ plugins: { spacedRepetition: { tagsToReview: ["#manabi/review"] } } });
		expect(helpText(h)).toContain("Spaced Repetition's first “Tags to review” entry #manabi/review is under Manabi's tag root, so Manabi's review tag is used.");
		expect(isDisabled(reviewRow(h, "Review tag"))).toBe(false);
		expect(descOf(reviewRow(h, "Review tag"))).toBe("Root tag for new review tags.");
	});

	it("RV-2.3 no valid review root: the help line says why and asks for another review tag", async () => {
		const h = await openTab({ stored: { settings: { tagRoot: "fukushuu" } } });
		expect(helpText(h)).toBe(
			"No review tags are added: the review tag is not valid with the tag root #fukushuu. Choose another review tag.",
		);
	});

	it("RV-2.3 the help line follows a newly saved review tag", async () => {
		const h = await openTab();
		typeInto(reviewRow(h, "Review tag"), "kioku");
		await h.flush();
		expect(h.plugin.settings.reviews.tag).toBe("kioku");
		expect(helpText(h)).toContain("#kioku/<type>");
	});

	it("RV-2.3 the help line follows a newly saved tag root", async () => {
		const h = await openTab();
		const tagRoot = groupRow(h.tab.containerEl, "Notes", "Tag root");
		typeInto(tagRoot, "fukushuu");
		await h.flush();
		expect(h.plugin.settings.tagRoot).toBe("fukushuu");
		expect(helpText(h)).toBe(
			"No review tags are added: the review tag is not valid with the tag root #fukushuu. Choose another review tag.",
		);

		typeInto(groupRow(h.tab.containerEl, "Notes", "Tag root"), "manabi");
		await h.flush();
		expect(h.plugin.settings.tagRoot).toBe("manabi");
		expect(helpText(h)).toContain("Tags in use: #fukushuu/<type>");
	});

	it("RV-2.2 the review tag field follows a tag root that collides with Spaced Repetition's entry", async () => {
		const h = await openTab(SR_WITH_REVIEW);
		typeInto(groupRow(h.tab.containerEl, "Notes", "Tag root"), "review");
		await h.flush();
		expect(h.plugin.settings.tagRoot).toBe("review");
		expect(isDisabled(reviewRow(h, "Review tag"))).toBe(false);
		expect(descOf(reviewRow(h, "Review tag"))).toBe("Root tag for new review tags.");

		typeInto(groupRow(h.tab.containerEl, "Notes", "Tag root"), "manabi");
		await h.flush();
		expect(h.plugin.settings.tagRoot).toBe("manabi");
		expect(isDisabled(reviewRow(h, "Review tag"))).toBe(true);
		expect(descOf(reviewRow(h, "Review tag"))).toBe("Used only while Spaced Repetition is not followed.");
	});

	it.each([
		["", "Enter a review tag."],
		["a b", "The review tag must not contain spaces."],
		["#review", "Leave out the #."],
		["/review", "The review tag must not start or end with / or contain //."],
		["review/", "The review tag must not start or end with / or contain //."],
		["manabi/x", "The review tag must not be the tag root or lie under it."],
	])("RV-2.4 rejects the review tag %j with a message and keeps the previous value", async (value, message) => {
		const h = await openTab();
		typeInto(reviewRow(h, "Review tag"), value);
		await h.flush();
		expect(h.plugin.settings.reviews.tag).toBe("fukushuu");
		expect(reviewRow(h, "Review tag").dataset["error"]).toBe(message);
	});

	it("RV-2.2 the Follow Spaced Repetition description mentions the review tag", async () => {
		const h = await openTab(SR_WITH_REVIEW);
		expect(descOf(groupRow(h.tab.containerEl, "Flashcards", "Follow Spaced Repetition"))).toBe(
			"Use the separators, the first flashcard tag and the first “Tags to review” entry set in Spaced Repetition.",
		);
	});

	it("RV-2.1 read-only data disables the whole group", async () => {
		const h = await openTab({ stored: { schemaVersion: 2, settings: {}, extra: {} } });
		for (const name of ["Note review", ...KIND_ROWS, "Review tag"]) expect(isDisabled(reviewRow(h, name))).toBe(true);
	});
});
