/**
 * Self-test of the mock's misc surface (research §6.1): Scope, Keymap,
 * writable Platform, debounce, setIcon, and the zero-network guard (AC-8.4).
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { Keymap, Platform, Scope, debounce, requestUrl, resetPlatform, setIcon } from "../__mocks__/obsidian";
import { takeGuardViolations } from "./guards";

afterEach(() => {
	resetPlatform();
	vi.useRealTimers();
});

describe("Scope", () => {
	it("dispatches a key event to the handler with matching key and modifiers", () => {
		const scope = new Scope();
		const hits: string[] = [];
		scope.register(["Mod"], "Enter", () => {
			hits.push("mod-enter");
			return false;
		});
		scope.register([], "Escape", () => {
			hits.push("esc");
		});

		expect(scope._dispatch(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true }))).toBe(true);
		expect(scope._dispatch(new KeyboardEvent("keydown", { key: "Enter" }))).toBe(false);
		expect(scope._dispatch(new KeyboardEvent("keydown", { key: "Escape" }))).toBe(true);
		expect(hits).toEqual(["mod-enter", "esc"]);
	});

	it("unregister removes the handler and the parent scope is consulted", () => {
		const parent = new Scope();
		const child = new Scope(parent);
		const hits: string[] = [];
		parent.register(null, "a", () => {
			hits.push("parent");
		});
		const handler = child.register(null, "a", () => {
			hits.push("child");
		});

		child.unregister(handler);
		child._dispatch(new KeyboardEvent("keydown", { key: "a" }));

		expect(hits).toEqual(["parent"]);
	});
});

describe("Keymap.isModEvent", () => {
	it("maps modifier combinations to pane types (Ctrl as Mod off macOS)", () => {
		Platform.isMacOS = false;

		expect(Keymap.isModEvent(null)).toBe(false);
		expect(Keymap.isModEvent(new KeyboardEvent("keydown", { key: "a" }))).toBe(false);
		expect(Keymap.isModEvent(new KeyboardEvent("keydown", { ctrlKey: true }))).toBe("tab");
		expect(Keymap.isModEvent(new KeyboardEvent("keydown", { ctrlKey: true, altKey: true }))).toBe("split");
		expect(Keymap.isModEvent(new KeyboardEvent("keydown", { ctrlKey: true, altKey: true, shiftKey: true }))).toBe("window");
		expect(Keymap.isModEvent(new MouseEvent("auxclick", { button: 1 }))).toBe("tab");
	});

	it("uses Meta as Mod on macOS", () => {
		Platform.isMacOS = true;

		expect(Keymap.isModEvent(new KeyboardEvent("keydown", { metaKey: true }))).toBe("tab");
		expect(Keymap.isModEvent(new KeyboardEvent("keydown", { ctrlKey: true }))).toBe(false);
		expect(Keymap.isModifier(new KeyboardEvent("keydown", { metaKey: true }), "Mod")).toBe(true);
	});
});

describe("Platform", () => {
	it("is writable and resetPlatform restores desktop defaults", () => {
		Platform.isMobile = true;
		Platform.isDesktop = false;
		expect(Platform.isMobile).toBe(true);

		resetPlatform();

		expect(Platform).toMatchObject({ isMobile: false, isDesktop: true, isDesktopApp: true, isIosApp: false });
	});
});

describe("debounce", () => {
	it("runs once after the timeout, resets with resetTimer, and supports cancel and run", () => {
		vi.useFakeTimers();
		const calls: number[] = [];
		const debounced = debounce((n: number) => calls.push(n), 100, true);

		debounced(1);
		vi.advanceTimersByTime(60);
		debounced(2);
		vi.advanceTimersByTime(60);
		expect(calls).toEqual([]);
		vi.advanceTimersByTime(40);
		expect(calls).toEqual([2]);

		debounced(3);
		debounced.cancel();
		vi.advanceTimersByTime(200);
		debounced(4);
		debounced.run();
		expect(calls).toEqual([2, 4]);
	});
});

describe("setIcon", () => {
	it("marks the element with the icon id", () => {
		const el = document.createElement("span");

		setIcon(el, "languages");

		expect(el.dataset["icon"]).toBe("languages");
	});
});

describe("network guard", () => {
	it("requestUrl throws and records a violation", () => {
		expect(() => requestUrl("https://example.com")).toThrow(/network/i);

		expect(takeGuardViolations()).toEqual([expect.objectContaining({ kind: "network", detail: expect.stringContaining("example.com") })]);
	});

	it("records the call even when the caller swallows the error", () => {
		try {
			requestUrl({ url: "https://api.example.com" });
		} catch {
			// production code catching it must still fail the test
		}

		expect(takeGuardViolations()).toHaveLength(1);
	});

	it("guards global fetch", async () => {
		await expect(fetch("https://example.com")).rejects.toThrow(/network/i);

		expect(takeGuardViolations()).toEqual([expect.objectContaining({ kind: "network" })]);
	});
});
