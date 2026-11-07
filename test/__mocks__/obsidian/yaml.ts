/**
 * YAML and frontmatter helpers backed by the `yaml` dev dependency.
 *
 * Caveat (SDD Implementation Gotchas): Obsidian's own `stringifyYaml` quoting
 * of YAML-1.1 words and numeric strings is unverified; this fake uses the
 * `yaml` package defaults, so pin exact output in live tests, not here.
 */

import { parse, stringify } from "yaml";

export function parseYaml(text: string): unknown {
	return parse(text);
}

export function stringifyYaml(value: unknown): string {
	return stringify(value);
}

export interface FrontmatterBlock {
	/** YAML text between the fences (without trailing newline). */
	yaml: string;
	/** Offset just past the closing `---`. */
	endOffset: number;
	/** Line index of the closing `---`. */
	endLine: number;
	/** Everything after the closing fence's line break. */
	body: string;
}

/** Splits a leading `---` … `---` block; null when the note has none. */
export function splitFrontmatter(text: string): FrontmatterBlock | null {
	if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return null;
	const lines = text.split("\n");
	let offset = (lines[0]?.length ?? 0) + 1;
	for (let i = 1; i < lines.length; i++) {
		const line = (lines[i] ?? "").replace(/\r$/, "");
		if (line === "---") {
			const endOffset = offset + 3;
			const rest = text.slice(offset + (lines[i] ?? "").length);
			return {
				yaml: text.slice((lines[0]?.length ?? 0) + 1, Math.max(offset - 1, (lines[0]?.length ?? 0) + 1)),
				endOffset,
				endLine: i,
				body: rest.startsWith("\n") ? rest.slice(1) : rest,
			};
		}
		offset += (lines[i] ?? "").length + 1;
	}
	return null;
}
