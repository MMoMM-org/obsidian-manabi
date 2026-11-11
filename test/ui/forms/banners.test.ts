/** Form banners: content-keyed rebuilds and one delegated click listener. */

import { afterEach, describe, expect, it } from "vitest";
import { Component } from "../../__mocks__/obsidian";
import { mountForm, type FormHarness } from "../../helpers/formHarness";
import { BannerList, rollbackBanner, type Banner } from "../../../src/ui/forms/banners";

let h: FormHarness | null = null;
afterEach(() => {
	h?.unmount();
	h = null;
});

function setup() {
	h = mountForm();
	const owner = new Component();
	owner.load();
	const list = new BannerList(h.container, owner as never);
	return { h, owner, list };
}

describe("BannerList", () => {
	it("runs the clicked button of the banner currently shown", () => {
		const { h, list } = setup();
		const ran: string[] = [];
		const banner = (tag: string): Banner => ({ tone: "warning", message: "Dup", buttons: [{ label: "Open existing", run: () => ran.push(`open-${tag}`) }, { label: "Create anyway", style: "warning", run: () => ran.push(`anyway-${tag}`) }] });
		list.render([banner("a")]);
		const first = h.getByText("Create anyway");
		list.render([banner("b")]);
		expect(h.getByText("Create anyway")).toBe(first);
		h.click(first);
		h.click(h.getByText("Open existing"));
		expect(ran).toEqual(["anyway-b", "open-b"]);
		expect(first.classList.contains("mod-warning")).toBe(true);
	});

	it("rebuilds only when the content changes and gives errors role alert", () => {
		const { h, list } = setup();
		list.render([{ tone: "info", message: "Loading" }]);
		expect(h.query(".mnb-banner")?.getAttribute("role")).toBe("status");
		list.render([{ tone: "error", message: "Failed" }]);
		expect(h.queryAll(".mnb-banner").map((b) => [b.className, b.getAttribute("role"), b.textContent])).toEqual([["mnb-banner mod-error", "alert", "Failed"]]);
		list.render([]);
		expect(h.query(".mnb-banner")).toBeNull();
	});

	it("rollback leftovers are links that open the file", () => {
		const { h, list } = setup();
		const opened: string[] = [];
		list.render([rollbackBanner("Could not create the note.", ["Kanji/食.md"], (p) => opened.push(p))]);
		expect(h.query(".mnb-banner p")?.textContent).toBe("Could not create the note. These files could not be removed:");
		const link = h.getByText("Kanji/食.md");
		const click = new MouseEvent("click", { bubbles: true, cancelable: true });
		link.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
		expect(opened).toEqual(["Kanji/食.md"]);
	});

	it("stops handling clicks once its owner unloads", () => {
		const { h, list, owner } = setup();
		const ran: string[] = [];
		list.render([{ tone: "info", message: "x", buttons: [{ label: "Go", run: () => ran.push("go") }] }]);
		owner.unload();
		h.click(h.getByText("Go"));
		expect(ran).toEqual([]);
	});
});
