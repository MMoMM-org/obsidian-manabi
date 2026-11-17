/**
 * The approved mockup registry (`SCREENS` in
 * docs/XDD/specs/001-manabi-core/mockups/index.html, ADR-15) read as data,
 * and the file names of the live screenshots taken for a side-by-side review
 * with it (plan T7.3). Parsing the HTML keeps the list in step with the
 * mockup: a new screen or state there makes the coverage test fail until
 * the screenshot run handles it or lists it as unreachable.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const MOCKUP_HTML = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/XDD/specs/001-manabi-core/mockups/index.html");

export interface MockupState {
	id: string;
	label: string;
	/** Acceptance criteria (and ADRs) the state covers, as listed in the mockup. */
	covers: string[];
}

export interface MockupScreen {
	group: string;
	id: string;
	name: string;
	states: MockupState[];
}

const REGISTRY = /const SCREENS = \[([\s\S]*?)\n\s*\];/;
const SCREEN = /\{ g: "([^"]+)", id: "([^"]+)", name: "([^"]+)"/g;
const STATE = /\["([^"]+)", "([^"]+)", \[([^\]]*)\]\]/g;
const QUOTED = /"([^"]+)"/g;

/** The screens and states of the mockup registry, in registry order. */
export function parseMockupScreens(html: string): MockupScreen[] {
	const block = REGISTRY.exec(html)?.[1];
	if (block === undefined) throw new Error("No `const SCREENS = [ … ];` registry in the mockup HTML");
	const starts = [...block.matchAll(SCREEN)];
	return starts.map((m, i) => {
		const body = block.slice((m.index ?? 0) + m[0].length, starts[i + 1]?.index ?? block.length);
		const statesPart = /states: \[([\s\S]*?)\]\],?\s*(?:notes:|\})/.exec(body)?.[0] ?? "";
		const states = [...statesPart.matchAll(STATE)].map((s) => ({
			id: s[1] ?? "",
			label: s[2] ?? "",
			covers: [...(s[3] ?? "").matchAll(QUOTED)].map((q) => q[1] ?? ""),
		}));
		if (states.length === 0) throw new Error(`Mockup screen ${m[2] ?? "?"} has no states`);
		return { group: m[1] ?? "", id: m[2] ?? "", name: m[3] ?? "", states };
	});
}

export async function readMockupScreens(file = MOCKUP_HTML): Promise<MockupScreen[]> {
	return parseMockupScreens(await readFile(file, "utf8"));
}

/** `screen:state`, the key of one mockup state. */
export function stateKey(screen: string, state: string): string {
	return `${screen}:${state}`;
}

export function allStateKeys(screens: readonly MockupScreen[]): string[] {
	return screens.flatMap((s) => s.states.map((st) => stateKey(s.id, st.id)));
}

export type Device = "desktop" | "mobile";
export type Theme = "light" | "dark";

export const DEVICES: readonly Device[] = ["desktop", "mobile"];
export const THEMES: readonly Theme[] = ["light", "dark"];

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The file of tile `part` (1-based) of a capture: the capture's own name for part 1, then `<name>-p2.png`, `-p3`, …. */
export function tileName(name: string, part: number): string {
	if (!Number.isInteger(part) || part < 1) throw new Error(`Not a tile number: ${part}`);
	return part === 1 ? name : name.replace(/\.png$/, `-p${part}.png`);
}

/** `<screen>-<state>-<desktop|mobile>-<light|dark>.png`, ids as in the mockup registry. */
export function screenshotName(screen: string, state: string, device: Device, theme: Theme): string {
	for (const id of [screen, state]) if (!ID.test(id)) throw new Error(`Not a mockup id: ${JSON.stringify(id)}`);
	return `${screen}-${state}-${device}-${theme}.png`;
}

/**
 * A key of the unreachable table: `screen:state` for every device, or
 * `screen:state@device` for one device only (e.g. no hover on a phone).
 */
export function parseUnreachableKey(entry: string): { key: string; device: Device | null } {
	const at = entry.lastIndexOf("@");
	if (at < 0) return { key: entry, device: null };
	const device = entry.slice(at + 1);
	if (!(DEVICES as readonly string[]).includes(device)) throw new Error(`Unknown device "${device}" in unreachable key ${entry}`);
	return { key: entry.slice(0, at), device: device as Device };
}

/** Why `key` is skipped on `device`: its device-scoped entry first, then the plain one; undefined when it is captured. */
export function unreachableReason(table: Readonly<Record<string, string>>, key: string, device: Device): string | undefined {
	return table[`${key}@${device}`] ?? table[key];
}
