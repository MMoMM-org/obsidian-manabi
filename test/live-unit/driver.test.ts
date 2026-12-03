/**
 * CDP input parameters of the live driver (spec 005 T5.1): left, middle and
 * right clicks as Chromium's `Input.dispatchMouseEvent` expects them.
 */

import { describe, expect, it } from "vitest";
import { MOD, TAB, mouseEventParams } from "../live/driver";

describe("mouseEventParams", () => {
	it("moves without a button and presses the left button by default", () => {
		expect(mouseEventParams("mouseMoved", 10, 20)).toEqual({ type: "mouseMoved", x: 10, y: 20, modifiers: 0, button: "none", buttons: 0, clickCount: 0 });
		expect(mouseEventParams("mousePressed", 10, 20, MOD)).toEqual({ type: "mousePressed", x: 10, y: 20, modifiers: MOD, button: "left", buttons: 1, clickCount: 1 });
		expect(mouseEventParams("mouseReleased", 10, 20)).toMatchObject({ button: "left", buttons: 0, clickCount: 1 });
	});

	it("sets the pressed-buttons mask of a right (2) and middle (4) press, as Chromium reports them", () => {
		expect(mouseEventParams("mousePressed", 1, 2, 0, "right")).toMatchObject({ button: "right", buttons: 2, clickCount: 1 });
		expect(mouseEventParams("mousePressed", 1, 2, 0, "middle")).toMatchObject({ button: "middle", buttons: 4, clickCount: 1 });
		expect(mouseEventParams("mouseReleased", 1, 2, 0, "right")).toMatchObject({ button: "right", buttons: 0 });
	});

	it("keeps a move buttonless whatever button is named", () => {
		expect(mouseEventParams("mouseMoved", 1, 2, 0, "right")).toMatchObject({ button: "none", buttons: 0, clickCount: 0 });
	});
});

describe("TAB", () => {
	it("is the Tab key as CDP sends it", () => {
		expect(TAB).toEqual({ key: "Tab", code: "Tab", keyCode: 9 });
	});
});
