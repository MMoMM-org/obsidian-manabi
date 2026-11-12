/**
 * Scenario undo stack (plan T7.3): undo steps registered during a scenario
 * run in reverse order even when the scenario throws half-way, failures are
 * reported, and the capture still happens.
 */

import { describe, expect, it } from "vitest";
import { CleanupStack, runScenario } from "../live/cleanups";

/** A stand-in for the Driver: a patch flag, a fake screenshot and the cleanup stack. */
function fakeDriver() {
	const state = { writesFailing: false, pluginStub: false, captured: 0 };
	const cleanups = new CleanupStack();
	return {
		state,
		cleanups,
		onCleanup: (fn: () => Promise<void> | void) => cleanups.add(fn),
		capture: async () => {
			state.captured++;
			return [`shot-${state.captured}.png`];
		},
	};
}

describe("CleanupStack", () => {
	it("runs the undo steps newest first and empties itself", async () => {
		const stack = new CleanupStack();
		const order: string[] = [];
		stack.add(() => void order.push("first"));
		stack.add(async () => void order.push("second"));
		expect(stack.size).toBe(2);
		expect(await stack.drain()).toEqual([]);
		expect(order).toEqual(["second", "first"]);
		expect(stack.size).toBe(0);
		expect(await stack.drain()).toEqual([]);
	});

	it("keeps going after a failing undo and reports it", async () => {
		const stack = new CleanupStack();
		const order: string[] = [];
		stack.add(() => void order.push("first"));
		stack.add(() => {
			throw new Error("restore failed");
		});
		stack.add(() => void order.push("third"));
		expect(await stack.drain()).toEqual(["restore failed"]);
		expect(order).toEqual(["third", "first"]);
	});
});

describe("runScenario", () => {
	it("undoes a patch when the scenario throws after installing it, and still captures", async () => {
		const ui = fakeDriver();
		const outcome = await runScenario(
			async () => {
				ui.state.writesFailing = true;
				ui.onCleanup(() => void (ui.state.writesFailing = false));
				ui.state.pluginStub = true;
				ui.onCleanup(() => void (ui.state.pluginStub = false));
				throw new Error("modal never opened");
			},
			ui.capture,
			ui.cleanups,
		);
		expect(outcome).toEqual({ error: "modal never opened", cleanupErrors: [], files: ["shot-1.png"] });
		expect(ui.state).toEqual({ writesFailing: false, pluginStub: false, captured: 1 });
	});

	it("reports failed undo steps and capture errors without throwing", async () => {
		const ui = fakeDriver();
		const outcome = await runScenario(
			async () => {
				ui.onCleanup(() => Promise.reject(new Error("vault.create not restored")));
			},
			() => Promise.reject(new Error("screenshot timed out")),
			ui.cleanups,
		);
		expect(outcome).toEqual({ error: "capture failed: screenshot timed out", cleanupErrors: ["vault.create not restored"], files: [] });
	});

	it("succeeds with the files when nothing fails", async () => {
		const ui = fakeDriver();
		expect(await runScenario(async () => undefined, ui.capture, ui.cleanups)).toEqual({ error: null, cleanupErrors: [], files: ["shot-1.png"] });
	});
});
