/**
 * Self-test of the mock's `Component` lifecycle (research §6.1): unload must
 * release every listener, interval and child so leak tests are meaningful
 * (SDD "Unload/reload leaves 0 listeners").
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { App, Component, Events, Plugin } from "../__mocks__/obsidian";

class Probe extends Component {
	log: string[] = [];
	constructor(private readonly label: string, private readonly sink?: string[]) {
		super();
	}
	onload(): void {
		(this.sink ?? this.log).push(`${this.label}:load`);
	}
	onunload(): void {
		(this.sink ?? this.log).push(`${this.label}:unload`);
	}
}

afterEach(() => {
	vi.useRealTimers();
});

describe("Component", () => {
	it("load calls onload once and then loads children", () => {
		const sink: string[] = [];
		const parent = new Probe("parent", sink);
		parent.addChild(new Probe("child", sink));

		parent.load();
		parent.load();

		expect(sink).toEqual(["parent:load", "child:load"]);
	});

	it("addChild on a loaded parent loads the child immediately", () => {
		const parent = new Probe("parent");
		parent.load();
		const child = new Probe("child");

		const returned = parent.addChild(child);

		expect(returned).toBe(child);
		expect(child.log).toEqual(["child:load"]);
	});

	it("unload unloads children, runs register callbacks and onunload, once", () => {
		const sink: string[] = [];
		const parent = new Probe("parent", sink);
		parent.addChild(new Probe("child", sink));
		parent.register(() => sink.push("callback"));
		parent.load();

		parent.unload();
		parent.unload();

		expect(sink).toEqual(["parent:load", "child:load", "child:unload", "callback", "parent:unload"]);
	});

	it("removeChild unloads the removed child", () => {
		const parent = new Probe("parent");
		const child = new Probe("child");
		parent.addChild(child);
		parent.load();

		parent.removeChild(child);

		expect(child.log).toEqual(["child:load", "child:unload"]);
	});

	it("registerEvent detaches the listener on unload", () => {
		const events = new Events();
		const component = new Component();
		component.load();
		let calls = 0;
		component.registerEvent(events.on("tick", () => calls++));

		events.trigger("tick");
		component.unload();
		events.trigger("tick");

		expect(calls).toBe(1);
	});

	it("registerDomEvent removes the DOM listener on unload", () => {
		const el = document.createElement("button");
		const component = new Component();
		component.load();
		let clicks = 0;
		component.registerDomEvent(el, "click", () => clicks++);

		el.click();
		component.unload();
		el.click();

		expect(clicks).toBe(1);
	});

	it("registerInterval clears the interval on unload", () => {
		vi.useFakeTimers();
		const component = new Component();
		component.load();
		let ticks = 0;
		component.registerInterval(window.setInterval(() => ticks++, 100));

		vi.advanceTimersByTime(250);
		component.unload();
		vi.advanceTimersByTime(500);

		expect(ticks).toBe(2);
	});

	it("_runCleanup releases registrations even when the component was never loaded", () => {
		const events = new Events();
		const component = new Component();
		let calls = 0;
		component.registerEvent(events.on("tick", () => calls++));

		component._runCleanup();
		events.trigger("tick");

		expect(calls).toBe(0);
	});
});

describe("Plugin cleanup", () => {
	it("_runCleanup runs register callbacks without onload having been called", () => {
		const plugin = new Plugin(new App());
		const cleaned: string[] = [];
		plugin.register(() => cleaned.push("a"));
		plugin.register(() => cleaned.push("b"));

		plugin._runCleanup();

		expect(cleaned).toEqual(["a", "b"]);
	});
});
