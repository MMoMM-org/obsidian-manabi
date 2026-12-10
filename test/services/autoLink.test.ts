/**
 * The automatic-link DOM (spec 005, T3.1): one target draws today's native
 * `a.internal-link`; several targets draw the ambiguous anchor and, with
 * numbered targets on, the `[1|2]` numbers after it.
 */

import { describe, expect, it } from "vitest";
import type { TypedTarget, WordType, WordTypeDisplay } from "../../src/core/linker/wordType";
import type { VocabType } from "../../src/core/types";
import { AMBIGUOUS_CLASS, AUTO_LINK_CLASS, createAutoLink, targetsOf } from "../../src/services/autoLink";
import type { LinkerDisplay } from "../../src/services/Linker";

function wordTypes(overrides: Partial<Record<WordType, { enabled?: boolean; color?: string | null }>> = {}, enabled = true): WordTypeDisplay {
	const style = (type: WordType) => ({ enabled: true, color: null, ...overrides[type] });
	return { enabled, verb: style("verb"), noun: style("noun"), adjective: style("adjective"), adverb: style("adverb") };
}

const PLAIN: LinkerDisplay = { numberedTargets: false, wordTypes: wordTypes() };
const NUMBERED: LinkerDisplay = { numberedTargets: true, wordTypes: wordTypes() };

const SAN: readonly TypedTarget[] = [
	{ path: "Vocab/さん.md", kind: "vocab", wordType: null },
	{ path: "Kanji/山.md", kind: "kanji", wordType: null },
];

const ONE: readonly TypedTarget[] = [{ path: "Vocab/友達.md", kind: "vocab", wordType: null }];

function vocab(wordType: VocabType | null, name = "語"): TypedTarget {
	return { path: `Vocab/${name}.md`, kind: "vocab", wordType };
}

const KANJI: TypedTarget = { path: "Kanji/山.md", kind: "kanji", wordType: null };

function onlyElementChildren(el: Element): Element[] {
	return Array.from(el.querySelectorAll("*"));
}

describe("createAutoLink", () => {
	it("draws one target as today's native internal link", () => {
		const el = createAutoLink("友達", ONE, NUMBERED);
		expect(el.tagName).toBe("A");
		expect(Array.from(el.classList)).toEqual(["internal-link", AUTO_LINK_CLASS]);
		expect(el.getAttribute("href")).toBe("Vocab/友達");
		expect(el.getAttribute("data-href")).toBe("Vocab/友達");
		expect(el.textContent).toBe("友達");
		expect(el.hasAttribute("role")).toBe(false);
		expect(el.hasAttribute("aria-label")).toBe(false);
		expect(el.children).toHaveLength(0);
		expect(targetsOf(el)).toBeNull();
	});

	// SDD AC-2.1 (marker) and AC-2.8 (accessible name), spec 005.
	it("draws several targets as a focusable ambiguous anchor named after its target count", () => {
		const el = createAutoLink("さん", SAN, PLAIN);
		expect(el.tagName).toBe("A");
		expect(el.classList.contains(AUTO_LINK_CLASS)).toBe(true);
		expect(el.classList.contains(AMBIGUOUS_CLASS)).toBe(true);
		expect(el.classList.contains("internal-link")).toBe(false);
		expect(el.getAttribute("role")).toBe("link");
		expect(el.getAttribute("tabindex")).toBe("0");
		expect(el.getAttribute("aria-label")).toBe("さん, 2 targets");
		expect(el.getAttribute("data-href")).toBe("Vocab/さん");
		expect(el.hasAttribute("href")).toBe(false);
		expect(el.textContent).toBe("さん");
	});

	it("remembers the ranked targets of an ambiguous anchor", () => {
		const el = createAutoLink("さん", SAN, PLAIN);
		expect(targetsOf(el)).toEqual(SAN);
	});

	// SDD AC-6.1 and AC-6.2, spec 005.
	it("draws numbered targets after an ambiguous anchor as native links in ranking order", () => {
		const wrapper = createAutoLink("さん", SAN, NUMBERED);
		expect(wrapper.tagName).toBe("SPAN");
		const anchor = wrapper.querySelector(`a.${AMBIGUOUS_CLASS}`);
		expect(anchor).not.toBeNull();
		expect(targetsOf(anchor as Element)).toEqual(SAN);

		const numbers = wrapper.querySelector("span.mnb-target-numbers");
		expect(numbers).not.toBeNull();
		expect(anchor?.nextElementSibling).toBe(numbers);
		expect(numbers?.textContent).toBe("[1|2]");
		expect(numbers?.getAttribute("aria-hidden")).toBe("true");

		const links = Array.from(numbers?.querySelectorAll("a") ?? []);
		expect(links.map((a) => a.textContent)).toEqual(["1", "2"]);
		expect(links.map((a) => a.getAttribute("data-href"))).toEqual(["Vocab/さん", "Kanji/山"]);
		expect(links.map((a) => a.getAttribute("href"))).toEqual(["Vocab/さん", "Kanji/山"]);
		for (const a of links) {
			expect(a.classList.contains("internal-link")).toBe(true);
			expect(a.closest("[aria-hidden='true']")).toBe(numbers);
			expect(a.getAttribute("tabindex")).toBe("-1");
			expect(targetsOf(a)).toBeNull();
		}
	});

	it("draws no numbers for a single target even when numbered targets are on", () => {
		const el = createAutoLink("友達", ONE, NUMBERED);
		expect(el.querySelector(".mnb-target-numbers")).toBeNull();
	});

	it("builds text-only DOM from untrusted link text", () => {
		const text = '<img src=x onerror="alert(1)">';
		const wrapper = createAutoLink(text, SAN, NUMBERED);
		expect(wrapper.querySelector("img")).toBeNull();
		expect(wrapper.querySelector(`a.${AMBIGUOUS_CLASS}`)?.textContent).toBe(text);
		expect(onlyElementChildren(wrapper).map((e) => e.tagName)).toEqual(["A", "SPAN", "A", "A"]);
	});

	it("rejects a link without targets", () => {
		expect(() => createAutoLink("さん", [], PLAIN)).toThrow(RangeError);
	});
});

// Spec 006 SDD-1, SDD-2, SDD-6, SDD-14, SDD-15; PRD AC-1.1–1.3, 2.1–2.3, 5.1, 5.2.
describe("createAutoLink word types", () => {
	it("marks a single vocab verb and describes its type without an aria-label", () => {
		const el = createAutoLink("食べます", [vocab("verb", "食べる")], PLAIN);
		expect(el.getAttribute("data-mnb-word-type")).toBe("verb");
		expect(el.hasAttribute("aria-label")).toBe(false);
		expect(el.getAttribute("aria-description")).toBe("verb");
		expect(el.classList.contains("internal-link")).toBe(true);
	});

	it("colours ambiguous targets that agree, ignoring kanji, and keeps the double underline class", () => {
		const el = createAutoLink("さん", [vocab("noun", "さん"), vocab("noun", "さん2"), KANJI], PLAIN);
		expect(el.getAttribute("data-mnb-word-type")).toBe("noun");
		expect(el.getAttribute("aria-label")).toBe("さん, 3 targets");
		expect(el.getAttribute("aria-description")).toBe("noun");
		expect(el.classList.contains(AMBIGUOUS_CLASS)).toBe(true);
	});

	it("leaves disagreeing targets uncoloured but keeps the double underline class", () => {
		const el = createAutoLink("上", [vocab("noun", "上"), vocab("adverb", "上2")], PLAIN);
		expect(el.hasAttribute("data-mnb-word-type")).toBe(false);
		expect(el.classList.contains(AMBIGUOUS_CLASS)).toBe(true);
		expect(el.getAttribute("aria-label")).toBe("上, 2 targets");
		expect(el.hasAttribute("aria-description")).toBe(false);
	});

	it("leaves a kanji-only link uncoloured and undescribed", () => {
		const el = createAutoLink("日", [{ path: "Kanji/日.md", kind: "kanji", wordType: null }], PLAIN);
		expect(el.hasAttribute("data-mnb-word-type")).toBe(false);
		expect(el.hasAttribute("aria-label")).toBe(false);
		expect(el.hasAttribute("aria-description")).toBe(false);
	});

	it.each<VocabType | null>(["other", null])("leaves vocab with word type %s uncoloured and undescribed", (type) => {
		const el = createAutoLink("ある", [vocab(type)], PLAIN);
		expect(el.hasAttribute("data-mnb-word-type")).toBe(false);
		expect(el.hasAttribute("aria-label")).toBe(false);
		expect(el.hasAttribute("aria-description")).toBe(false);
	});

	it("writes a custom colour as a CSS custom property", () => {
		const display = { numberedTargets: false, wordTypes: wordTypes({ noun: { color: "#aa3300" } }) };
		const el = createAutoLink("本", [vocab("noun", "本")], display);
		expect(el.style.getPropertyValue("--mnb-word-type-color")).toBe("#aa3300");
	});

	it("writes the custom colour onto an ambiguous anchor inside the numbered wrapper", () => {
		const display = { numberedTargets: true, wordTypes: wordTypes({ noun: { color: "#aa3300" } }) };
		const wrapper = createAutoLink("さん", [vocab("noun", "さん"), KANJI], display);
		const anchor = wrapper.querySelector<HTMLElement>(`a.${AMBIGUOUS_CLASS}`);
		expect(anchor?.getAttribute("data-mnb-word-type")).toBe("noun");
		expect(anchor?.style.getPropertyValue("--mnb-word-type-color")).toBe("#aa3300");
		expect(wrapper.hasAttribute("data-mnb-word-type")).toBe(false);
	});

	it("sets no custom property for the theme colour", () => {
		const el = createAutoLink("本", [vocab("noun", "本")], PLAIN);
		expect(el.style.getPropertyValue("--mnb-word-type-color")).toBe("");
	});

	it.each([
		["the main toggle is off", wordTypes({ verb: { color: "#aa3300" } }, false)],
		["the type is off", wordTypes({ verb: { enabled: false, color: "#aa3300" } })],
	])("draws no colour but still describes the type when %s", (_, types) => {
		const el = createAutoLink("見る", [vocab("verb", "見る")], { numberedTargets: false, wordTypes: types });
		expect(el.hasAttribute("data-mnb-word-type")).toBe(false);
		expect(el.style.getPropertyValue("--mnb-word-type-color")).toBe("");
		expect(el.hasAttribute("aria-label")).toBe(false);
		expect(el.getAttribute("aria-description")).toBe("verb");
	});

	it("lets a switched-off type still break agreement", () => {
		const display = { numberedTargets: false, wordTypes: wordTypes({ verb: { enabled: false } }) };
		const el = createAutoLink("見る", [vocab("verb", "見る"), vocab("noun", "見る2")], display);
		expect(el.hasAttribute("data-mnb-word-type")).toBe(false);
		expect(el.getAttribute("aria-label")).toBe("見る, 2 targets");
		expect(el.hasAttribute("aria-description")).toBe(false);
	});

	it("adds no title attribute anywhere", () => {
		const single = createAutoLink("食べます", [vocab("verb")], NUMBERED);
		const wrapper = createAutoLink("さん", [vocab("noun", "さん"), KANJI], NUMBERED);
		for (const el of [single, wrapper, ...onlyElementChildren(wrapper)]) expect(el.hasAttribute("title")).toBe(false);
	});

	it("keeps the numbered targets wrapper unchanged for a coloured link", () => {
		const wrapper = createAutoLink("さん", [vocab("noun", "さん"), KANJI], NUMBERED);
		expect(wrapper.tagName).toBe("SPAN");
		expect(onlyElementChildren(wrapper).map((e) => e.tagName)).toEqual(["A", "SPAN", "A", "A"]);
		const numbers = wrapper.querySelector("span.mnb-target-numbers");
		expect(numbers?.textContent).toBe("[1|2]");
		for (const a of Array.from(numbers?.querySelectorAll("a") ?? [])) expect(a.hasAttribute("data-mnb-word-type")).toBe(false);
	});

	it("remembers the typed targets of an ambiguous anchor", () => {
		const targets = [vocab("noun", "さん"), vocab("verb", "さん2"), KANJI];
		expect(targetsOf(createAutoLink("さん", targets, PLAIN))).toEqual(targets);
	});
});

describe("targetsOf", () => {
	it("returns null for elements that are not ambiguous anchors", () => {
		expect(targetsOf(createEl("a"))).toBeNull();
	});
});
