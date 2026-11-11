/**
 * Init report step of the setup modal (mockups/index.html: Dialogs → Init
 * report; PRD AC-1.5): counts, next steps, the failure state.
 */

import { afterEach, describe, expect, it } from "vitest";
import { HOME_NOTE_NAME } from "../../../src/core/init";
import { SetupModal } from "../../../src/ui/modals/SetupModal";
import { button, buttons, click, modal, modalEnv, settle, texts, title, type ModalEnv } from "./harness";

afterEach(() => {
	document.body.empty();
});

const MIXED = { "Materials/Books/Genki.md": "x", "Pillars/Grammar": "a file" };

async function applied(env: ModalEnv) {
	const opened: string[] = [];
	new SetupModal(env.app as never, {
		initializer: env.init,
		folders: () => env.data.settings.folders,
		openPath: (p) => opened.push(p),
		createFirstVocab: () => opened.push("first vocab"),
	}, { start: "preview" }).open();
	click(button(buttons().at(-1) ?? ""));
	await settle(20);
	return opened;
}

function stats(): Array<[string, string]> {
	return Array.from(modal().querySelectorAll(".mnb-init-stat"), (el) => [el.querySelector("b")?.textContent ?? "", el.querySelector("span")?.textContent ?? ""]);
}

describe("InitReport", () => {
	it("AC-1.5 report shows created / kept / conflict counts", async () => {
		const env = modalEnv(MIXED);
		const plan = env.init.plan();
		if (!plan.ok) throw new Error("plan failed");
		await applied(env);
		expect(title()).toBe("Manabi is set up");
		const { counts } = plan.plan;
		expect(stats()).toEqual([
			[String(counts.create), "created"],
			[String(counts.keep), "kept"],
			[String(counts.conflict), counts.conflict === 1 ? "conflict" : "conflicts"],
		]);
		expect(env.app.vault.contentOf("Pillars/Grammar")).toBe("a file");
		expect(env.app.vault.contentOf("Materials/Books/Genki.md")).toBe("x");
	});

	it("names each conflict with the next step", async () => {
		const env = modalEnv(MIXED);
		await applied(env);
		expect(texts(".mnb-init-next")).toContain("Conflict: “Pillars/Grammar” is a file, a folder is needed. Rename it and run “Initialize vault” again.");
	});

	it("Open home opens the home note; Create your first vocab starts the form and closes", async () => {
		const env = modalEnv();
		const opened = await applied(env);
		expect(buttons()).toEqual(["Open home", "Create your first vocab"]);
		click(button("Open home"));
		expect(opened).toEqual([HOME_NOTE_NAME]);
		expect(document.querySelector(".modal-container")).toBeNull();
		document.body.empty();
		const again = await applied(modalEnv());
		click(button("Create your first vocab"));
		expect(again).toEqual(["first vocab"]);
		expect(document.querySelector(".modal-container")).toBeNull();
	});

	it("hides Open home when the home note could not be created", async () => {
		const env = modalEnv({ "Manabi.md/inside.md": "a folder named like the home note" });
		await applied(env);
		expect(buttons()).toEqual(["Create your first vocab"]);
	});

	it("a failed write shows the partly set up state with the failures", async () => {
		const env = modalEnv();
		env.app.vault.failNext("create", new Error("disk full"));
		await applied(env);
		expect(title()).toBe("Manabi is partly set up");
		expect(texts(".mnb-init-failure").length).toBe(1);
		expect(texts(".mnb-init-failure")[0]).toContain("disk full");
		expect(modal().textContent).toContain("Run the initialize vault command again to finish.");
		expect(env.data.initState).not.toBe("done");
	});
});
