import { describe, expect, it } from "vitest";
import { ownWindow } from "../../src/ui/dom";
import { installDocAndWin } from "../__mocks__/obsidian/dom";

describe("ownWindow", () => {
	it("is the main window for a node of the main window", () => {
		const el = document.createElement("div");
		expect(ownWindow(el)).toBe(window);
		expect(el instanceof ownWindow(el).HTMLElement).toBe(true);
	});

	it("is the popout window for a node of a popout, so its constructors match the node", () => {
		const frame = document.body.appendChild(document.createElement("iframe"));
		const popout = frame.contentWindow!;
		installDocAndWin(popout);
		const el = popout.document.createElement("input");
		expect(el instanceof HTMLElement).toBe(false);
		expect(ownWindow(el)).toBe(popout);
		expect(el instanceof ownWindow(el).HTMLInputElement).toBe(true);
		frame.remove();
	});
});
