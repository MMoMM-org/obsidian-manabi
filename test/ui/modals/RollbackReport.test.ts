/**
 * Rollback report (mockups/index.html: Dialogs → Rollback report; SDD Error
 * Handling "Path blocked by a file / write throws"): leftovers of a partial
 * rollback with Open links, and the form wiring.
 */

import { afterEach, describe, expect, it } from "vitest";
import { formEnv, settle as settleForm } from "../../helpers/formView";
import { makeApp } from "../../helpers/makeApp";
import { RollbackReport } from "../../../src/ui/modals/RollbackReport";
import { button, buttons, click, modal, texts, title } from "./harness";

afterEach(() => {
	document.body.empty();
});

function open(leftovers: string[]) {
	const opened: string[] = [];
	new RollbackReport(makeApp() as never, { message: "The note could not be created, and some items could not be removed.", leftovers, open: (p) => opened.push(p) }).open();
	return opened;
}

describe("RollbackReport", () => {
	it("lists every leftover with an Open link", () => {
		const opened = open(["Kanji/食.md", "Kanji"]);
		expect(title()).toBe("Note not created");
		expect(modal().textContent).toContain("The note could not be created, and some items could not be removed.");
		expect(texts(".mnb-rollback-row .mnb-init-chip")).toEqual(["left", "left"]);
		const links = Array.from(modal().querySelectorAll<HTMLAnchorElement>(".mnb-rollback-row a"));
		expect(links.map((a) => a.textContent)).toEqual(["Kanji/食.md", "Kanji"]);
		const evt = new MouseEvent("click", { bubbles: true, cancelable: true });
		links[1]?.dispatchEvent(evt);
		expect(evt.defaultPrevented).toBe(true);
		expect(opened).toEqual(["Kanji"]);
	});

	it("offers Open <file> only for exactly one leftover", () => {
		open(["Kanji/食.md", "Kanji"]);
		expect(buttons()).toEqual(["Back to form"]);
		document.body.empty();
		const opened = open(["Kanji/食.md"]);
		expect(buttons()).toEqual(["Open 食.md", "Back to form"]);
		click(button("Open 食.md"));
		expect(opened).toEqual(["Kanji/食.md"]);
		expect(document.querySelector(".modal-container")).toBeNull();
	});

	it("Back to form closes", () => {
		open(["Kanji/食.md"]);
		expect(button("Back to form").classList.contains("mod-cta")).toBe(true);
		click(button("Back to form"));
		expect(document.querySelector(".modal-container")).toBeNull();
	});
});

describe("RollbackReport from the form", () => {
	it("a partial rollback opens the report; the form stays open with its input and a one-line error", async () => {
		const env = await formEnv();
		const view = await env.open({ mode: "create", kind: "vocab", context: null });
		if (!view) throw new Error("no form");
		const h = env.h(view);
		h.type(h.getByLabel("Word") as HTMLInputElement, "食べる");
		h.type(h.getByLabel("Reading") as HTMLInputElement, "たべる");
		await settleForm();
		h.click(h.getByLabel("Create kanji note 食"));
		env.app.vault.failNext("create", new Error("disk full"), { skip: 1 });
		env.app.vault.failNext("trash", new Error("trash locked"));
		const create = h.queryAll<HTMLButtonElement>(".mnb-form-actions button").find((b) => b.textContent?.startsWith("Create"));
		if (!create) throw new Error("no Create");
		h.click(create);
		await settleForm(10);
		expect(title()).toBe("Note not created");
		expect(texts(".mnb-rollback-row a")).toContain("Kanji/食.md");
		expect(env.forms()).toEqual([view]);
		expect((h.getByLabel("Word") as HTMLInputElement).value).toBe("食べる");
		const banner = h.query(".mnb-banner.mod-error");
		expect(banner?.textContent).toContain("some items could not be removed");
		expect(banner?.querySelector("a")).toBeNull();
	});
});
