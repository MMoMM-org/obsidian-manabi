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
