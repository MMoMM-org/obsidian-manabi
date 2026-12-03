/**
 * The automatic-link DOM (spec 005, T3.1): one target draws today's native
 * `a.internal-link`; several targets draw the ambiguous anchor and, with
 * numbered targets on, the `[1|2]` numbers after it.
 */

import { describe, expect, it } from "vitest";
import type { LinkTarget } from "../../src/core/linker/trie";
import { AMBIGUOUS_CLASS, AUTO_LINK_CLASS, createAutoLink, targetsOf } from "../../src/services/autoLink";
import type { LinkerDisplay } from "../../src/services/Linker";

const PLAIN: LinkerDisplay = { numberedTargets: false };
const NUMBERED: LinkerDisplay = { numberedTargets: true };

const SAN: readonly LinkTarget[] = [
	{ path: "Vocab/さん.md", kind: "vocab" },
	{ path: "Kanji/山.md", kind: "kanji" },
];

const ONE: readonly LinkTarget[] = [{ path: "Vocab/友達.md", kind: "vocab" }];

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

describe("targetsOf", () => {
	it("returns null for elements that are not ambiguous anchors", () => {
		expect(targetsOf(createEl("a"))).toBeNull();
	});
});
