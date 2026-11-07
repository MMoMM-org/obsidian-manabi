/**
 * Real event emitter with Obsidian's semantics: `on` returns an EventRef,
 * `off` removes a callback, `offref` one registration, and `trigger`
 * dispatches to a snapshot of listeners. A throwing listener does not stop
 * the others (as in Obsidian); it is recorded as a guard violation so the
 * test still fails.
 */

import { recordViolation } from "../../helpers/guards";

export type EventCallback = (...data: unknown[]) => unknown;

export interface EventRef {
	e: Events;
	name: string;
	fn: EventCallback;
	ctx?: unknown;
}

export class Events {
	private readonly _listeners = new Map<string, EventRef[]>();

	on(name: string, callback: EventCallback, ctx?: unknown): EventRef {
		const ref: EventRef = { e: this, name, fn: callback, ctx };
		const list = this._listeners.get(name) ?? [];
		list.push(ref);
		this._listeners.set(name, list);
		return ref;
	}

	off(name: string, callback: EventCallback): void {
		const list = this._listeners.get(name);
		if (!list) return;
		this._listeners.set(name, list.filter((ref) => ref.fn !== callback));
	}

	offref(ref: EventRef): void {
		const list = this._listeners.get(ref.name);
		if (!list) return;
		this._listeners.set(ref.name, list.filter((r) => r !== ref));
	}

	trigger(name: string, ...data: unknown[]): void {
		for (const ref of [...(this._listeners.get(name) ?? [])]) this.tryTrigger(ref, data);
	}

	tryTrigger(ref: EventRef, data: unknown[]): void {
		try {
			ref.fn.apply(ref.ctx, data);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			recordViolation({ kind: "listener-error", detail: `"${ref.name}" listener threw: ${message}`, error });
		}
	}

	/** Test hook: number of listeners for an event name (leak checks). */
	_listenerCount(name: string): number {
		return this._listeners.get(name)?.length ?? 0;
	}
}
