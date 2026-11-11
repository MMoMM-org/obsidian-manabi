/**
 * Yaml port (SDD Directory Map, ADR-5). The implementation is injected:
 * Obsidian's `parseYaml` / `stringifyYaml` in the plugin, the `yaml` package
 * in tests, so `src/core` stays free of `obsidian` imports.
 */

export interface Yaml {
	/** Throws on invalid YAML. */
	parse(text: string): unknown;
	stringify(value: unknown): string;
}

/** Plain scalars a YAML 1.1 reader resolves to a boolean, null or number. */
const YAML11_TYPED = new RegExp(
	[
		"y|Y|yes|Yes|YES|n|N|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF",
		"~|null|Null|NULL",
		"[-+]?0b[01_]+",
		"[-+]?0[0-7_]+",
		"[-+]?(?:0|[1-9][0-9_]*)",
		"[-+]?0x[0-9a-fA-F_]+",
		"[-+]?[1-9][0-9_]*(?::[0-5]?[0-9])+(?:\\.[0-9_]*)?",
		"[-+]?(?:[0-9][0-9_]*)?\\.[0-9_]*(?:[eE][-+]?[0-9]+)?",
		"[-+]?\\.(?:inf|Inf|INF)|\\.(?:nan|NaN|NAN)",
	]
		.map((alt) => `(?:${alt})`)
		.join("|")
		.replace(/^/, "^(?:")
		.concat(")$"),
);

/** Plain scalars a YAML 1.2 (core schema) reader already resolves to a non-string; stringifiers emit these for real values. */
const YAML12_TYPED =
	/^(?:~|null|Null|NULL|true|True|TRUE|false|False|FALSE|[-+]?[0-9]+|0o[0-7]+|0x[0-9a-fA-F]+|[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;

/** `indent`, then list dashes and/or a plain or quoted key, then the value. */
const ENTRY = /^(\s*(?:-\s+)*(?:(?:[^\s"'#:-][^:]*?|"[^"]*"|'[^']*'):\s+)?)(\S.*)$/;
const BLOCK_SCALAR = /^[|>][-+0-9]*$/;

function indentOf(line: string): number {
	return line.length - line.trimStart().length;
}

/** A plain value whose meaning differs between YAML 1.2 (string) and 1.1 (typed). */
function isAmbiguous(value: string): boolean {
	return YAML11_TYPED.test(value) && !YAML12_TYPED.test(value);
}

/**
 * Double-quotes plain scalars that are strings for YAML 1.2 but booleans,
 * nulls or numbers for YAML 1.1 (`no`, `off`, `1_000`, `1:20`). Lines inside
 * block scalars are left alone. Quoting a string never changes its meaning.
 */
export function quoteAmbiguousScalars(text: string): string {
	let blockIndent: number | null = null;
	return text
		.split("\n")
		.map((line) => {
			if (blockIndent !== null) {
				if (line.trim() === "" || indentOf(line) > blockIndent) return line;
				blockIndent = null;
			}
			const m = ENTRY.exec(line);
			if (m === null) return line;
			const [, prefix = "", value = ""] = m;
			if (BLOCK_SCALAR.test(value)) blockIndent = indentOf(line);
			return isAmbiguous(value) ? `${prefix}"${value}"` : line;
		})
		.join("\n");
}

/**
 * The port with the quoting guard after `stringify`. The guarded text must
 * parse to the same data as the unguarded one; otherwise (an unusual layout
 * the line scan misread) the stringifier's own text is kept.
 */
export function guardedYaml(yaml: Yaml): Yaml {
	return {
		parse: (text) => yaml.parse(text),
		stringify: (value) => {
			const raw = yaml.stringify(value);
			const quoted = quoteAmbiguousScalars(raw);
			if (quoted === raw) return raw;
			return JSON.stringify(yaml.parse(quoted)) === JSON.stringify(yaml.parse(raw)) ? quoted : raw;
		},
	};
}
