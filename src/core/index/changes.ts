/**
 * Merges the store's `IndexChange`s of one debounce window into a single net
 * diff per note (SDD ADR-3: diffed, debounced change events). A note keeps its
 * state from the start of the window (`base`) and its latest summary (`cur`);
 * `take` diffs the two, so an edit that is undone within the window reports
 * nothing. A note deleted and re-created at the same path is two notes:
 * reported as removed plus added.
 */

import { nfc } from "../text";
import type { IndexChange, NoteSummary } from "../types";
import { diffSummaries } from "./store";

export interface ChangeAccumulator {
	add(change: IndexChange): void;
	/** The merged diff since the last `take`; starts a new window. */
	take(): IndexChange;
}

interface Entry {
	/** Before the window; undefined when the note was added in it. */
	base?: NoteSummary;
	/** Now; undefined when the note was removed. */
	cur?: NoteSummary;
}

function netChange(entries: readonly Entry[]): IndexChange {
	const change: IndexChange = { added: [], removed: [], changed: [] };
	for (const { base, cur } of entries) {
		if (base === undefined) {
			if (cur !== undefined) change.added.push(cur);
		} else if (cur === undefined) change.removed.push(base);
		else {
			const dirty = diffSummaries(base, cur);
			if (dirty.size > 0) change.changed.push({ old: base, new: cur, dirty });
		}
	}
	return change;
}

export function createChangeAccumulator(): ChangeAccumulator {
	let entries: Entry[] = [];
	/** Path key -> entry of the note now at that path. */
	let live = new Map<string, Entry>();

	function removed(s: NoteSummary): void {
		const key = nfc(s.path);
		const entry = live.get(key);
		if (entry === undefined) entries.push({ base: s });
		else {
			entry.cur = undefined;
			live.delete(key);
		}
	}

	function changed(old: NoteSummary, next: NoteSummary): void {
		const oldKey = nfc(old.path);
		let entry = live.get(oldKey);
		if (entry === undefined) {
			entry = { base: old };
			entries.push(entry);
		}
		live.delete(oldKey);
		entry.cur = next;
		live.set(nfc(next.path), entry);
	}

	function added(s: NoteSummary): void {
		const entry: Entry = { cur: s };
		entries.push(entry);
		live.set(nfc(s.path), entry);
	}

	return {
		add(change) {
			// removed first: a rename onto an occupied path frees the target
			for (const s of change.removed) removed(s);
			for (const c of change.changed) changed(c.old, c.new);
			for (const s of change.added) added(s);
		},
		take() {
			const change = netChange(entries);
			entries = [];
			live = new Map();
			return change;
		},
	};
}
