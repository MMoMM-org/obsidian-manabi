/** Change counts of the demo-vault build, printed after a run. Dev-only. */

export type Change =
	| "dataview-block"
	| "dataview-inline-replaced"
	| "dataview-inline-removed"
	| "meta-bind"
	| "boilerplate-callout"
	| "empty-callout"
	| "pdf-link"
	| "image"
	| "image-copied"
	| "support-note-excluded"
	| "attachment"
	| "local-file-link"
	| "link-to-text"
	| "link-kept"
	| "file-link-kept"
	| "banner-kept"
	| "embed-removed"
	| "tag-converted"
	| "tag-removed"
	| "empty-section"
	| "property-dropped"
	| "card-line-kept"
	| "card-line-generated"
	| "review-tagged"
	| "review-data-removed"
	| "property-removed"
	| "stale-tag-removed";

/** Counts per change and per detail (property names, tags), in a stable order. */
export class Counter {
	private readonly counts = new Map<string, number>();

	add(change: Change, n = 1, detail?: string): void {
		const key = detail === undefined ? change : `${change}: ${detail}`;
		this.counts.set(key, (this.counts.get(key) ?? 0) + n);
	}

	get(change: Change): number {
		let total = 0;
		for (const [key, n] of this.counts) if (key === change || key.startsWith(`${change}: `)) total += n;
		return total;
	}

	/** `key n` lines, sorted by key. */
	lines(): string[] {
		return [...this.counts.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, n]) => `${k} ${n}`);
	}
}
