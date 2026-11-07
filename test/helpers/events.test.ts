/**
 * Self-test of the mock's `Events` emitter (research §6.1): services subscribe
 * through it, so its dispatch and removal semantics must match Obsidian's.
 */

import { describe, expect, it } from "vitest";
import { Events } from "../__mocks__/obsidian";
import { takeGuardViolations } from "./guards";

describe("Events", () => {
	it("dispatches trigger arguments to every listener of that name, bound to ctx", () => {
		const events = new Events();
		const ctx = { label: "ctx" };
		const seen: unknown[] = [];
		events.on("modify", function (this: unknown, ...args: unknown[]) {
			seen.push([this, ...args]);
		}, ctx);
		events.on("modify", (...args: unknown[]) => seen.push(args));

		events.trigger("modify", "a", 1);

		expect(seen).toEqual([[ctx, "a", 1], ["a", 1]]);
	});

	it("does not dispatch to listeners of other names", () => {
		const events = new Events();
		let calls = 0;
		events.on("create", () => calls++);

		events.trigger("delete");

		expect(calls).toBe(0);
	});

	it("off removes every registration of that callback for the name only", () => {
		const events = new Events();
		const calls: string[] = [];
		const cb = (name: unknown) => calls.push(String(name));
		events.on("a", cb);
		events.on("a", cb);
		events.on("b", cb);

		events.off("a", cb);
		events.trigger("a", "a");
		events.trigger("b", "b");

		expect(calls).toEqual(["b"]);
	});

	it("offref removes only the referenced registration", () => {
		const events = new Events();
		const calls: string[] = [];
		const cb = () => calls.push("x");
		const first = events.on("a", cb);
		events.on("a", cb);

		events.offref(first);
		events.trigger("a");

		expect(calls).toEqual(["x"]);
	});

	it("dispatches to the listeners registered when trigger started", () => {
		const events = new Events();
		const calls: string[] = [];
		events.on("a", () => {
			calls.push("first");
			events.on("a", () => calls.push("late"));
		});

		events.trigger("a");

		expect(calls).toEqual(["first"]);
	});

	it("a throwing listener does not stop later listeners and is reported as a guard violation", () => {
		const events = new Events();
		const calls: string[] = [];
		events.on("a", () => {
			throw new Error("boom");
		});
		events.on("a", () => calls.push("second"));

		events.trigger("a");

		expect(calls).toEqual(["second"]);
		const violations = takeGuardViolations();
		expect(violations).toHaveLength(1);
		expect(violations[0]).toMatchObject({ kind: "listener-error" });
		expect(violations[0]?.detail).toContain("boom");
	});
});
