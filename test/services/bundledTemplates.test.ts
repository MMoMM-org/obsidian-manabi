/**
 * Bundled default templates and the placeholder catalogue (T4.4): every kind
 * placeholder is catalogued, each template's help header lists exactly its
 * placeholders, defaults render without unknown placeholders, kanji readings
 * precede the first heading and only the intended line looks like an SR card.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { makeApp } from "../helpers/makeApp";
import { buildHelpHeader, HELP_MARKER } from "../../src/core/template/header";
import { defaultData, type Settings } from "../../src/core/settings";
import type { TemplateId, Value } from "../../src/core/types";
import type { Yaml } from "../../src/core/yaml";
import { bookKind } from "../../src/kinds/book";
import { chapterKind } from "../../src/kinds/chapter";
import { collectionKind } from "../../src/kinds/collection";
import { exerciseKind } from "../../src/kinds/exercise";
import { grammarKind } from "../../src/kinds/grammar";
import { kanjiKind } from "../../src/kinds/kanji";
import { noteKind } from "../../src/kinds/note";
import { createRegistry, type KindFactory } from "../../src/kinds/registry";
import { vocabKind } from "../../src/kinds/vocab";
import { FolderRoles } from "../../src/services/FolderRoles";
import {
	AUTO_KEYS,
	CARD_LINE_PLACEHOLDER,
	PLACEHOLDERS,
	TEMPLATE_IDS,
	defaultTemplateText,
	placeholdersFor,
	sampleValues,
} from "../../src/services/TemplateCatalogue";
import { TemplateStore } from "../../src/services/TemplateStore";

const FACTORIES: Record<Exclude<TemplateId, "home">, KindFactory> = {
	vocab: vocabKind,
	kanji: kanjiKind,
	grammar: grammarKind,
	collection: collectionKind,
	note: noteKind,
	book: bookKind,
	chapter: chapterKind,
	exercise: exerciseKind,
};
const KIND_IDS = Object.keys(FACTORIES) as Array<Exclude<TemplateId, "home">>;
const registry = createRegistry(FACTORIES);
const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };

/** Every option that shows a field switched on. */
function fullSettings(): Settings {
	const s = defaultData().settings;
	s.languages = { english: true, native: "de", preferNativeDescription: false };
	return s;
}

function makeStore(settings: Settings = fullSettings()): TemplateStore {
	const app = makeApp();
	const data = defaultData();
	data.settings = settings;
	return new TemplateStore({
		app: app as never,
		folders: new FolderRoles(app as never, () => settings),
		kinds: registry,
		settings: () => settings,
		manifest: () => data.templates,
		save: async () => undefined,
		pluginVersion: "1.0.0",
		yaml: yamlPort,
	});
}

/** Lines Spaced Repetition (default settings) would read as a card or cloze. */
const SR_SEPARATORS = ["::", ";;", ":=:", ":::", ";;;"];
function cardLike(text: string): string[] {
	return text.split("\n").filter((line) => {
		const t = line.trim();
		if (t === "?" || t === "??") return true;
		if (/==[^=]+==/.test(t)) return true;
		return SR_SEPARATORS.some((sep) => t.includes(sep));
	});
}

async function renderDefault(id: TemplateId, values: Record<string, Value>): Promise<{ text: string; warnings: string[] }> {
	const kind = id === "home" ? null : registry.get(id, fullSettings());
	return makeStore().render(id, kind, values, "manabi", { useDefault: true });
}

describe("placeholder catalogue", () => {
	it.each(KIND_IDS)("AC-21.1 lists every placeholder of the %s kind's fields", (id) => {
		const names = new Set(placeholdersFor(id).map((p) => p.name));
		for (const settings of [defaultData().settings, fullSettings()]) {
			for (const field of FACTORIES[id](settings).fields) {
				if (field.out?.placeholder !== undefined) expect(names, field.id).toContain(field.out.placeholder);
			}
		}
	});

	it("AC-21.1 lists the computed and caller-supplied placeholders", () => {
		expect(placeholdersFor("kanji").map((p) => p.name)).toEqual(expect.arrayContaining(["reading_rows", CARD_LINE_PLACEHOLDER]));
		expect(placeholdersFor("vocab").map((p) => p.name)).toContain(CARD_LINE_PLACEHOLDER);
		expect(placeholdersFor("chapter").map((p) => p.name)).toEqual(expect.arrayContaining(["chapter_code", "book"]));
		expect(placeholdersFor("book").map((p) => p.name)).toContain("book_name");
		expect(placeholdersFor("home")).toEqual([]);
	});

	it("gives every placeholder a description, an example and a unique name", () => {
		expect(new Set(PLACEHOLDERS.map((p) => p.name)).size).toBe(PLACEHOLDERS.length);
		for (const p of PLACEHOLDERS) {
			expect(p.description, p.name).not.toBe("");
			expect(p.example, p.name).not.toBe("");
			expect(p.kinds.length, p.name).toBeGreaterThan(0);
		}
	});

	it.each(KIND_IDS)("lists every property the %s kind writes among the automatic keys", (id) => {
		const keys = AUTO_KEYS[id];
		const covered = (prop: string) => keys.includes(prop) || keys.some((k) => k.endsWith("*") && prop.startsWith(k.slice(0, -1)));
		expect(keys).toContain("tags");
		for (const field of FACTORIES[id](fullSettings()).fields) {
			if (field.out?.property !== undefined) expect(covered(field.out.property), field.out.property).toBe(true);
		}
	});

	it("has sample values only for catalogued placeholders", () => {
		for (const id of TEMPLATE_IDS) {
			const names = placeholdersFor(id).map((p) => p.name);
			expect(Object.keys(sampleValues(id)).every((k) => names.includes(k)), id).toBe(true);
		}
	});
});

describe("bundled templates", () => {
	it.each([...TEMPLATE_IDS])("%s renders exactly one blank line between the closing --- and the body, with and without sample values", async (id) => {
		for (const values of [sampleValues(id), {}]) {
			const { text } = await renderDefault(id, values);
			const body = text.replace(/^---\n[\s\S]*?\n---\n/, "");
			expect(body.startsWith("\n"), JSON.stringify(text.slice(0, 120))).toBe(true);
			expect(body.startsWith("\n\n"), JSON.stringify(text.slice(0, 120))).toBe(false);
		}
	});

	it.each([...TEMPLATE_IDS])("%s has a blank line between every heading and the block or callout next to it", async (id) => {
		const { text } = await renderDefault(id, sampleValues(id));
		const lines = text.replace(/^---\n[\s\S]*?\n---\n/, "").split("\n");
		const block = (l: string | undefined) => l !== undefined && (l.startsWith("```") || l.startsWith(">") || l.startsWith("|"));
		lines.forEach((line, i) => {
			if (!line.startsWith("#")) return;
			expect(block(lines[i - 1]), `${id}: before ${line}`).toBe(false);
			expect(block(lines[i + 1]), `${id}: after ${line}`).toBe(false);
		});
	});

	it.each([...TEMPLATE_IDS])("AC-15.2 %s starts with the generated help header", (id) => {
		const text = makeStore().bundledText(id);
		expect(text.startsWith(buildHelpHeader(id, PLACEHOLDERS, AUTO_KEYS[id]))).toBe(true);
		expect(text.split(HELP_MARKER)).toHaveLength(2);
	});

	it.each([...TEMPLATE_IDS])("%s: the pure default text is the store's bundled text", (id) => {
		const body = makeStore().bundledText(id).slice(buildHelpHeader(id, PLACEHOLDERS, AUTO_KEYS[id]).length);
		expect(defaultTemplateText(id, body)).toBe(makeStore().bundledText(id));
	});

	it("keeps the bundled text independent of settings, so the hash is stable", () => {
		const other = defaultData().settings;
		other.languages = { english: false, native: "", preferNativeDescription: true };
		for (const id of TEMPLATE_IDS) expect(makeStore(other).bundledText(id)).toBe(makeStore().bundledText(id));
	});

	it.each([...TEMPLATE_IDS])("%s renders without unknown placeholders or leftover braces", async (id) => {
		const { text, warnings } = await renderDefault(id, sampleValues(id));
		expect(warnings).toEqual([]);
		expect(text).not.toMatch(/\{\{/);
		expect(text).not.toContain(HELP_MARKER);
	});

	it.each(KIND_IDS)("%s produces frontmatter with its kind tag", async (id) => {
		const { text } = await renderDefault(id, sampleValues(id));
		const fm = YAML.parse(/^---\n([\s\S]*?)---\n/.exec(text)?.[1] ?? "") as Record<string, unknown>;
		expect(fm["tags"]).toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`^manabi/${id}`))]));
	});

	it("uses manabi code blocks in place of Dataview and buttons", () => {
		const store = makeStore();
		const all = TEMPLATE_IDS.map((id) => store.bundledText(id)).join("\n");
		for (const block of ["manabi-vocab", "manabi-forms", "manabi-chapters", "manabi-chapter-notes", "manabi-collection", "manabi-actions", "manabi-home"]) {
			expect(all).toContain("```" + block);
		}
		expect(all).not.toMatch(/dataview|BUTTON\[|<%/);
	});

	it("AC-13.5 the book note lists its collections under a Collections heading after the chapters", async () => {
		const { text } = await renderDefault("book", sampleValues("book"));
		const chapters = text.indexOf("## Chapters\n\n```manabi-chapters\n```");
		const collections = text.indexOf("## Collections\n\n```manabi-collection\n```");
		expect(chapters).toBeGreaterThan(0);
		expect(collections).toBeGreaterThan(chapters);
	});

	it("AC-4.2 the kanji note shows the readings before the first heading", async () => {
		const { text } = await renderDefault("kanji", { ...sampleValues("kanji"), reading_rows: "| ショク | 食事 | meal |\n| た.べる | 食べる | to eat |" });
		const body = text.replace(/^---\n[\s\S]*?---\n/, "");
		const firstHeading = body.search(/^#{1,6} /m);
		expect(firstHeading).toBeGreaterThan(0);
		expect(body.indexOf("| ショク | 食事 | meal |")).toBeGreaterThanOrEqual(0);
		expect(body.indexOf("| ショク | 食事 | meal |")).toBeLessThan(firstHeading);
		expect(body.indexOf("| た.べる | 食べる | to eat |")).toBeLessThan(firstHeading);
	});

	it.each([...TEMPLATE_IDS])("AC-9.3 %s contains only the intended flashcard line", async (id) => {
		const card = "食べる:=:to eat";
		const withCard = await renderDefault(id, { ...sampleValues(id), [CARD_LINE_PLACEHOLDER]: card });
		const expected = placeholdersFor(id).some((p) => p.name === CARD_LINE_PLACEHOLDER) ? [card] : [];
		expect(cardLike(withCard.text)).toEqual(expected);
		const without = await renderDefault(id, { ...sampleValues(id), [CARD_LINE_PLACEHOLDER]: "" });
		expect(cardLike(without.text)).toEqual([]);
		expect(cardLike(makeStore().bundledText(id))).toEqual([]);
	});
});
