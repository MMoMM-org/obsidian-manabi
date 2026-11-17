/**
 * Component lifecycle with Obsidian's ordering: `load` runs onload then loads
 * children; `unload` unloads children, runs register callbacks, then onunload.
 */

import type { EventRef } from "./events";

export class Component {
	private _loaded = false;
	private _children: Component[] = [];
	private _cleanups: Array<() => unknown> = [];

	load(): void {
		if (this._loaded) return;
		this._loaded = true;
		this.onload();
		for (const child of [...this._children]) child.load();
	}

	onload(): void {}

	unload(): void {
		if (!this._loaded) return;
		this._teardown(false);
	}

	onunload(): void {}

	addChild<T extends Component>(component: T): T {
		this._children.push(component);
		if (this._loaded) component.load();
		return component;
	}

	removeChild<T extends Component>(component: T): T {
		const index = this._children.indexOf(component);
		if (index >= 0) {
			this._children.splice(index, 1);
			component.unload();
		}
		return component;
	}

	register(cb: () => unknown): void {
		this._cleanups.push(cb);
	}

	registerEvent(eventRef: EventRef): void {
		this.register(() => eventRef.e.offref(eventRef));
	}

	registerDomEvent(
		el: Window | Document | HTMLElement,
		type: string,
		callback: (ev: Event) => unknown,
		options?: boolean | AddEventListenerOptions,
	): void {
		el.addEventListener(type, callback, options);
		this.register(() => el.removeEventListener(type, callback, options));
	}

	registerInterval(id: number): number {
		this.register(() => window.clearInterval(id));
		return id;
	}

	/**
	 * Test hook: run the unload sequence even if `load()` was never called
	 * (tests usually call `onload()` directly). Registrations run once; a
	 * second call only repeats `onunload`.
	 */
	_runCleanup(): void {
		this._teardown(true);
	}

	private _teardown(force: boolean): void {
		this._loaded = false;
		const children = this._children;
		this._children = [];
		for (const child of children) {
			if (force) child._runCleanup();
			else child.unload();
		}
		const cleanups = this._cleanups;
		this._cleanups = [];
		for (const cleanup of cleanups) cleanup();
		this.onunload();
	}
}
