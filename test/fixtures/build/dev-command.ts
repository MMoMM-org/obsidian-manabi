/** Wires the dev-only syntax-node dump the way `main.ts` does (T7.1). */
import type { Plugin } from "obsidian";
import { registerSyntaxNodeDump } from "../../../src/services/linker-dev";

export default function wire(plugin: Plugin): void {
	if (__MANABI_DEV__) registerSyntaxNodeDump(plugin);
}
