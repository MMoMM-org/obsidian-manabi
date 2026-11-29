/**
 * The demo vault docs follow the build (spec 003 T3.2): the developer docs
 * (`docs/development.md`, moved from the README in spec 004 UD-6.1) and
 * `scripts/README.md` list exactly the plugins the demo ships, and
 * `scripts/README.md` describes the copy build, not the old conversion.
 * The shipped plugins come from the build's allowlist (config.ts) and their
 * display names from the plugins' manifests in the committed demo vault.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NEVER_SHIP, PLUGINS, VENDORED_PLUGINS } from "../../scripts/demo-vault/config";

const ROOT = path.resolve(__dirname, "../..");

function read(relative: string): string {
	return readFileSync(path.join(ROOT, relative), "utf8");
}

/** Plugin id → display name from its manifest in `manabi-demo/`. */
function shippedPlugins(): Map<string, string> {
	const names = new Map<string, string>();
	for (const id of [...PLUGINS, ...VENDORED_PLUGINS]) {
		const manifest = JSON.parse(read(`manabi-demo/.obsidian/plugins/${id}/manifest.json`)) as { name: string };
		names.set(id, manifest.name);
	}
	return names;
}

/** The text from `heading` up to the next heading of the same or a higher level. */
function section(doc: string, heading: string): string {
	const start = doc.indexOf(`${heading}\n`);
	if (start === -1) throw new Error(`no section ${heading}`);
	const level = /^#+/.exec(heading)?.[0].length ?? 1;
	const next = new RegExp(`^#{1,${level}} `, "m").exec(doc.slice(start + heading.length));
	return doc.slice(start, next === null ? undefined : start + heading.length + next.index);
}

const sorted = (values: Iterable<string>): string[] => [...values].sort();

describe("demo vault documentation", () => {
	const development = read("docs/development.md");
	const scripts = read("scripts/README.md");
	const demo = section(development, "## Demo vault");

	it("finds the shipped plugins and their names", () => {
		expect(shippedPlugins().get("notebook-navigator")).toBe("Notebook Navigator");
		expect(shippedPlugins().size).toBe(PLUGINS.length + VENDORED_PLUGINS.length);
	});

	it("DB-6.3 the developer docs' demo section lists exactly the shipped plugins", () => {
		const list = /community plugins \(([^;)]+)[;)]/.exec(demo)?.[1] ?? "";
		const listed = list.split(",").map((name) => name.trim());

		expect(sorted(listed)).toEqual(sorted(shippedPlugins().values()));
		for (const dropped of ["Iconic", "Supercharged Links"]) expect(demo).not.toContain(dropped);
	});

	it("DB-6.3 scripts/README.md lists exactly the shipped plugins, by name and id", () => {
		const sentence = /^Shipped plugins \(besides Manabi\): (.+)$/m.exec(scripts)?.[1] ?? "";
		const listed = new Map([...sentence.matchAll(/([^,:]+?) \(`([^`]+)`\)/g)].map((m) => [m[2] ?? "", (m[1] ?? "").trim()]));

		expect(sorted(listed.keys())).toEqual(sorted(shippedPlugins().keys()));
		for (const [id, name] of shippedPlugins()) expect(listed.get(id)).toBe(name);
	});

	it("DB-6.3 scripts/README.md names every never-ship plugin id", () => {
		const missing = NEVER_SHIP.filter((id) => !scripts.includes(`\`${id}\``));

		expect(missing).toEqual([]);
	});

	it("DB-7.1 scripts/README.md describes the copy build, not the old format or its mapping", () => {
		expect(scripts).toContain("`manabi/demo`");
		expect(scripts).not.toMatch(/^#+ (The old format|Mapping|Reuse by the migration)/m);
		for (const gone of ["legacy.ts", "convert.ts", "kinko/demo", "convertNote", "keepFileLinks"]) expect(scripts).not.toContain(gone);
	});

	it("DB-7.1 scripts/README.md explains how to read a refused build", () => {
		const refusal = section(scripts, "#### When the build refuses");

		expect(refusal).toContain("The demo vault has problems:");
		for (const finding of ["is not part of Manabi's", "is not one Manabi writes", "does not recognise the note as any kind", "neither a selected note nor one the repo provides"]) {
			expect(refusal).toContain(finding);
		}
	});
});
