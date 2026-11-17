/**
 * Dotted setting keys (SDD ADR-10): `romaji.style` names one leaf of
 * `Settings`. Only own keys of the default shape are followed, so unknown and
 * prototype keys read as undefined and are never written. A written value is
 * checked with the same rules `migrate` applies to stored data.
 */

import { defaultData, readStoredSettings, type Settings } from "../../core/settings";
import { nfc } from "../../core/text";

type Leaves<T, P extends string = ""> = {
	[K in keyof T & string]: T[K] extends readonly unknown[] ? `${P}${K}` : T[K] extends object ? Leaves<T[K], `${P}${K}.`> : `${P}${K}`;
}[keyof T & string];

/** Every leaf of `Settings` as a dotted key. */
export type SettingKey = Leaves<Settings>;

const SHAPE: Readonly<Settings> = defaultData().settings;

type Parent = { record: Record<string, unknown>; leaf: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when `key` names a leaf of the default shape. */
function isLeafKey(key: string): boolean {
	let node: unknown = SHAPE;
	for (const segment of key.split(".")) {
		if (!isRecord(node) || !Object.prototype.hasOwnProperty.call(node, segment)) return false;
		node = node[segment];
	}
	return !isRecord(node);
}

function parentOf(settings: Settings, key: string): Parent | null {
	if (!isLeafKey(key)) return null;
	const segments = key.split(".");
	const leaf = segments.pop() ?? "";
	let node: unknown = settings;
	for (const segment of segments) node = isRecord(node) ? node[segment] : undefined;
	return isRecord(node) ? { record: node, leaf } : null;
}

/** The value of a leaf, undefined for anything that is not one. */
export function readSetting(settings: Settings, key: string): unknown {
	const parent = parentOf(settings, key);
	return parent === null ? undefined : parent.record[parent.leaf];
}

/** Writes one leaf in place when the value passes the stored-data rules; false otherwise. */
export function writeSetting(settings: Settings, key: string, value: unknown): boolean {
	const candidate = structuredClone(settings);
	const target = parentOf(candidate, key);
	if (target === null) return false;
	target.record[target.leaf] = value;
	const checked = readSetting(readStoredSettings(candidate), key);
	if (!sameValue(checked, value)) return false;
	const live = parentOf(settings, key);
	if (live === null) return false;
	live.record[live.leaf] = Array.isArray(checked) ? [...(checked as unknown[])] : checked;
	return true;
}

/** Equal after NFC (folder names are stored in NFC). */
function sameValue(a: unknown, b: unknown): boolean {
	const norm = (v: unknown): unknown => (typeof v === "string" ? nfc(v) : v);
	if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => norm(x) === norm(b[i]));
	return norm(a) === norm(b);
}
