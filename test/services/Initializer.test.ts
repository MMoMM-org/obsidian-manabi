/**
 * Initializer against the behavioural fake vault (T4.7): first-run decision
 * with `dismissed` persisted, folder names saved before the preview, the
 * planInit preview, apply (only missing items, manifest hashes of what was
 * written, counts) and the idempotent re-run. `writeLog` counts vault writes.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { Notice, type App } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import { HOME_NOTE_NAME } from "../../src/core/init";
import { defaultData, DEFAULT_FOLDERS, type FolderRole, type ManabiData } from "../../src/core/settings";
import { hashTemplate } from "../../src/core/template/hash";
import type { Yaml } from "../../src/core/yaml";
import { createRegistry } from "../../src/kinds/registry";
import { FolderRoles } from "../../src/services/FolderRoles";
import { Initializer } from "../../src/services/Initializer";
import { TEMPLATE_IDS } from "../../src/services/TemplateCatalogue";
import { TemplateStore } from "../../src/services/TemplateStore";

const FOLDERS: Record<FolderRole, string> = {
	vocab: "Pillars/Vocab",
	kanji: "Pillars/Kanji",
	grammar: "Pillars/Grammar",
	collections: "Pillars/Collections",
	notes: "Personal/Notes",
	books: "Materials/Books",
	exercises: "Materials/Exercises",
	templates: "Support/Templates",
	home: "",
};
const TEMPLATES = FOLDERS.templates;
const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };

interface Setup {
	app: App;
	init: Initializer;
	store: TemplateStore;
	data: ManabiData;
	saves: () => number;
	/** Makes every later `save()` reject. */
	failSaves: () => void;
}

function setup(files: Record<string, string> = {}, edit: (d: ManabiData) => void = () => undefined): Setup {
	const app = makeApp({ files });
	const data = defaultData();
	data.settings.folders = { ...FOLDERS };
	edit(data);
	let saveCount = 0;
	let saveFails = false;
	const save = async () => {
		if (saveFails) throw new Error("data.json is read-only");
		saveCount++;
	};
	const folders = new FolderRoles(app as never, () => data.settings);
	const store = new TemplateStore({
		app: app as never,
		folders,
		kinds: createRegistry({}),
		settings: () => data.settings,
		manifest: () => data.templates,
		save,
		pluginVersion: "1.0.0",
		yaml: yamlPort,
	});
	const init = new Initializer({ app: app as never, folders, templates: store, data: () => data, save });
	return { app, init, store, data, saves: () => saveCount, failSaves: () => (saveFails = true) };
}

const writes = (app: App) => app.vault.writeLog.length;
const notices = (): string[] => Notice._instances.map((n) => n.message);
const tpl = (id: string) => `${TEMPLATES}/${id}.md`;

function planned(init: Initializer) {
	const result = init.plan();
	if (!result.ok) throw new Error(result.error.message);
	return result.plan;
}

describe("Initializer.checkFirstRun", () => {
	it("AC-1.1 opens the setup modal once in a vault without markdown files", async () => {
		const { init } = setup();
		let opened = 0;
		init.onSetup = () => opened++;
		await expect(init.checkFirstRun()).resolves.toBe("setup-modal");
		expect(opened).toBe(1);
		expect(notices()).toEqual([]);
	});

	it("AC-1.2 shows one notice offering initialisation and no modal when notes exist", async () => {
		const { init } = setup({ "Diary/today.md": "hello" });
		let opened = 0;
		let started = 0;
		init.onSetup = () => opened++;
		init.onInitialize = () => started++;
		await expect(init.checkFirstRun()).resolves.toBe("notice");
		expect(opened).toBe(0);
		expect(notices()).toEqual(["Manabi can set up folders and templates in this vault. Initialize vault"]);
		const button = Notice._instances[0]?.messageEl.querySelector("button");
		expect(button?.textContent).toBe("Initialize vault");
		button?.click();
		expect(started).toBe(1);
	});

	it("AC-1.3 persists initState dismissed the moment the modal or notice is shown, so it never shows again", async () => {
		for (const files of [{}, { "a.md": "x" }] as Array<Record<string, string>>) {
			const { init, data, saves } = setup(files);
			let shownWith: string | null = null;
			init.onSetup = () => (shownWith = data.initState);
			await init.checkFirstRun();
			expect(data.initState).toBe("dismissed");
			expect(saves()).toBe(1);
			if (Object.keys(files).length === 0) expect(shownWith).toBe("dismissed");
			await expect(init.checkFirstRun()).resolves.toBe("none");
			expect(saves()).toBe(1);
		}
	});

	it("shows nothing and saves nothing once dismissed or done", async () => {
		for (const state of ["dismissed", "done"] as const) {
			const { init, saves } = setup({}, (d) => (d.initState = state));
			let opened = 0;
			init.onSetup = () => opened++;
			await expect(init.checkFirstRun()).resolves.toBe("none");
			expect(opened + saves() + notices().length).toBe(0);
		}
	});

	it("restores initState and shows nothing when saving the dismissal fails, like markDone", async () => {
		for (const files of [{}, { "a.md": "x" }] as Array<Record<string, string>>) {
			const { init, data, failSaves } = setup(files);
			let opened = 0;
			init.onSetup = () => opened++;
			failSaves();
			await expect(init.checkFirstRun()).rejects.toThrow("data.json is read-only");
			expect(data.initState).toBe("never");
			expect(opened + notices().length).toBe(0);
		}
	});

	it("AC-1.7 performs no vault write on the first-run check", async () => {
		for (const files of [{}, { "a.md": "x" }] as Array<Record<string, string>>) {
			const { app, init } = setup(files);
			await init.checkFirstRun();
			expect(writes(app)).toBe(0);
		}
	});
});

describe("Initializer.saveFolderNames", () => {
	it("saves the chosen folder names before the preview, which then uses them", async () => {
		const { init, data, saves } = setup();
		const names = { ...DEFAULT_FOLDERS, vocab: "Words", templates: "Tpl" };
		await expect(init.saveFolderNames(names)).resolves.toEqual({ ok: true });
		expect(saves()).toBe(1);
		expect(data.settings.folders.vocab).toBe("Words");
		expect(data.settings.folders.templates).toBe("Tpl");
		expect(data.settings).not.toHaveProperty("templateFolder");
		const paths = planned(init).items.map((i) => i.target.path);
		expect(paths).toEqual(expect.arrayContaining(["Words", "Tpl", "Tpl/vocab.md"]));
	});

	it("reports every invalid folder name at once and saves nothing", async () => {
		const { init, data, saves } = setup();
		const r = await init.saveFolderNames({ ...FOLDERS, vocab: "a:b", kanji: "x/../y", notes: "Notes " });
		expect(r.ok).toBe(false);
		if (r.ok) return;
		expect(Object.keys(r.errors).sort()).toEqual(["kanji", "notes", "vocab"]);
		expect(r.errors.vocab?.code).toBe("path-invalid");
		expect(saves()).toBe(0);
		expect(data.settings.folders).toEqual(FOLDERS);
	});

	it("keeps the previous folder names when the save fails, so the preview still uses them", async () => {
		const { init, data, failSaves } = setup();
		failSaves();
		await expect(init.saveFolderNames({ ...FOLDERS, vocab: "Words", templates: "Tpl" })).rejects.toThrow("data.json is read-only");
		expect(data.settings.folders).toEqual(FOLDERS);
		const paths = planned(init).items.map((i) => i.target.path);
		expect(paths).toEqual(expect.arrayContaining([FOLDERS.vocab, FOLDERS.templates, tpl("vocab")]));
		expect(paths).not.toContain("Words");
		expect(paths).not.toContain("Tpl/vocab.md");
	});
});

describe("Initializer.plan", () => {
	it("AC-1.4 lists what will be created, kept and in conflict before anything is written", () => {
		const { app, init } = setup({ [tpl("vocab")]: "mine", "Pillars/Grammar": "a file" });
		const plan = planned(init);
		const by = (action: string) => plan.items.filter((i) => i.action === action).map((i) => i.target.path);
		expect(by("keep")).toEqual(["Pillars", "Support", "Support/Templates", tpl("vocab")]);
		expect(by("conflict")).toEqual(["Pillars/Grammar"]);
		expect(by("create")).toEqual(expect.arrayContaining(["Pillars/Vocab", tpl("kanji"), tpl("home"), HOME_NOTE_NAME]));
		expect(plan.counts).toEqual({ create: by("create").length, keep: 4, conflict: 1 });
		expect(writes(app)).toBe(0);
	});

	it("finds existing folders and templates stored in NFD", () => {
		const { init } = setup({ [`テンプレート/vocab.md`.normalize("NFD")]: "mine" }, (d) => {
			d.settings.folders.templates = "テンプレート";
		});
		const items = planned(init).items;
		expect(items.find((i) => i.target.path === "テンプレート/vocab.md")?.action).toBe("keep");
		expect(items.find((i) => i.target.path === "テンプレート")?.action).toBe("keep");
	});

	it("treats a folder whose name differs only in case as a conflict", () => {
		const { init } = setup({ "pillars/x.md": "x" });
		const items = planned(init).items.filter((i) => i.target.path.startsWith("Pillars"));
		expect(items.map((i) => i.action)).toEqual(["conflict", "conflict", "conflict", "conflict", "conflict"]);
	});

	it("treats a file whose name differs only in case as a conflict", () => {
		const { init } = setup({ "manabi.md": "x" });
		expect(planned(init).items.at(-1)).toMatchObject({ action: "conflict", target: { path: HOME_NOTE_NAME } });
	});

	it("rejects a hand-edited invalid folder setting", () => {
		const { init } = setup({}, (d) => (d.settings.folders.books = "../Books"));
		expect(init.plan()).toMatchObject({ ok: false, role: "books", error: { code: "path-invalid" } });
	});
});

describe("Initializer.apply", () => {
	it("AC-1.5 creates only missing items, changes no existing file and reports the counts", async () => {
		const { app, init } = setup({ [tpl("vocab")]: "mine", "Pillars/Grammar": "a file" });
		const plan = planned(init);
		const report = await init.apply(plan);
		expect(report).toMatchObject({ created: plan.counts.create, kept: 4, failed: [], nothingToDo: false });
		expect(report.conflicts.map((c) => c.target.path)).toEqual(["Pillars/Grammar"]);
		expect(app.vault.contentOf(tpl("vocab"))).toBe("mine");
		expect(app.vault.contentOf("Pillars/Grammar")).toBe("a file");
		const touched = app.vault.writeLog.map((w) => w.path);
		expect(touched).not.toContain(tpl("vocab"));
		expect(touched).not.toContain("Pillars/Grammar");
		expect(touched.filter((p) => p.endsWith(".md"))).toHaveLength(TEMPLATE_IDS.length);
		expect(app.vault.writeLog.every((w) => w.op === "create" || w.op === "createFolder")).toBe(true);
	});

	it("writes the bundled templates and records the hash of exactly what it wrote", async () => {
		const { app, init, store, data } = setup({ [tpl("vocab")]: "mine" });
		await init.apply(planned(init));
		for (const id of TEMPLATE_IDS.filter((t) => t !== "vocab")) {
			const written = app.vault.contentOf(tpl(id));
			expect(written).toBe(store.bundledText(id));
			expect(data.templates.entries[id]?.writtenHash).toBe(await hashTemplate(written ?? ""));
		}
		expect(data.templates.entries.vocab).toBeUndefined();
	});

	it("writes the home note from the home template without its help header", async () => {
		const { app, init } = setup();
		await init.apply(planned(init));
		const home = app.vault.contentOf(HOME_NOTE_NAME) ?? "";
		expect(home).toContain("```manabi-home");
		expect(home).toContain("manabi-home\n");
		expect(home).not.toContain("manabi:help");
	});

	it("honours a customised home template that already exists", async () => {
		const { app, init } = setup({ [tpl("home")]: "---\ncssclasses: [mine]\n---\nMy home\n" });
		await init.apply(planned(init));
		expect(app.vault.contentOf(HOME_NOTE_NAME)).toContain("My home");
	});

	it("reports a broken home template as a failure and writes no home note", async () => {
		const { app, init, data } = setup({ [tpl("home")]: "---\ntags: [unclosed\n---\nBody\n" });
		const report = await init.apply(planned(init));
		expect(report.failed.map((f) => [f.item?.target.path, f.error.code])).toEqual([[HOME_NOTE_NAME, "template-yaml"]]);
		expect(app.vault.contentOf(HOME_NOTE_NAME)).toBeUndefined();
		expect(data.initState).toBe("never");
	});

	it("renders the home note from a customised home template in a non-default NFD template folder", async () => {
		const folder = "サポート/テンプレート";
		const { app, init } = setup({ [`${folder}/home.md`.normalize("NFD")]: "---\ncssclasses: [mine]\n---\nMy NFD home\n" }, (d) => {
			d.settings.folders.templates = `${folder}/`.normalize("NFD");
		});
		const report = await init.apply(planned(init));
		expect(report.failed).toEqual([]);
		expect(app.vault.contentOf(HOME_NOTE_NAME)).toContain("My NFD home");
		expect(notices()).toEqual([]);
	});

	it("writes the home note into a home folder stored in NFD", async () => {
		const { app, init } = setup({ ["ガイド/x.md".normalize("NFD")]: "x" }, (d) => (d.settings.folders.home = "ガイド"));
		const report = await init.apply(planned(init));
		expect(report.failed).toEqual([]);
		expect(app.vault.contentOf(`${"ガイド".normalize("NFD")}/${HOME_NOTE_NAME}`)).toContain("manabi-home");
	});

	it("turns a folder that appeared with a different case after the preview into a conflict, children included", async () => {
		const { app, init } = setup();
		const plan = planned(init);
		app.vault.seed({ "pillars/x.md": "x" });
		const report = await init.apply(plan);
		const pillars = report.conflicts.filter((c) => c.target.path.startsWith("Pillars"));
		expect(pillars.map((c) => c.target.path)).toEqual(["Pillars", "Pillars/Vocab", "Pillars/Kanji", "Pillars/Grammar", "Pillars/Collections"]);
		expect(pillars[0]?.reason).toBe("“pillars” already exists with a different case.");
		expect(app.vault.writeLog.some((w) => w.path.startsWith("Pillars"))).toBe(false);
	});

	it("uses the preview's wording for conflicts found at apply time", async () => {
		const { app, init } = setup();
		const plan = planned(init);
		app.vault.seed({ "Support/Templates/vocab.md/x.md": "x" });
		const report = await init.apply(plan);
		const preview = planned(init).items.find((i) => i.target.path === tpl("vocab"));
		expect(report.conflicts.find((c) => c.target.path === tpl("vocab"))?.reason).toBe(preview?.reason);
	});

	it("reports a failed save at the end and leaves initState unchanged", async () => {
		const { init, data, failSaves } = setup({}, (d) => (d.initState = "dismissed"));
		await init.apply(planned(init));
		data.initState = "dismissed";
		failSaves();
		const report = await init.apply(planned(init));
		expect(report.failed).toEqual([{ item: null, error: expect.objectContaining({ code: "write-failed" }) }]);
		expect(data.initState).toBe("dismissed");
	});

	it("puts the home note into the home folder", async () => {
		const { app, init } = setup({}, (d) => (d.settings.folders.home = "Start"));
		await init.apply(planned(init));
		expect(app.vault.contentOf(`Start/${HOME_NOTE_NAME}`)).toContain("manabi-home");
	});

	it("sets initState done and saves when it created something without failures", async () => {
		const { init, data, saves } = setup({}, (d) => (d.initState = "dismissed"));
		await init.apply(planned(init));
		expect(data.initState).toBe("done");
		expect(saves()).toBeGreaterThan(0);
	});

	it("never overwrites an item that appeared after the preview and counts it as kept", async () => {
		const { app, init } = setup();
		const plan = planned(init);
		app.vault.seed({ [HOME_NOTE_NAME]: "raced" });
		const report = await init.apply(plan);
		expect(app.vault.contentOf(HOME_NOTE_NAME)).toBe("raced");
		expect(report.created).toBe(plan.counts.create - 1);
		expect(report.kept).toBe(1);
	});

	it("reports a failed write, keeps what it created and leaves initState so a re-run completes", async () => {
		const { app, init, data } = setup();
		const plan = planned(init);
		app.vault.failNext("create", new Error("disk full"), { skip: 2 });
		const report = await init.apply(plan);
		expect(report.failed).toHaveLength(1);
		expect(report.failed[0]?.error).toMatchObject({ code: "write-failed" });
		expect(report.created).toBe(plan.counts.create - 1);
		expect(data.initState).toBe("never");
		const missing = report.failed[0]?.item?.target.path ?? "";
		expect(app.vault.contentOf(missing)).toBeUndefined();
		const rerun = await init.apply(planned(init));
		expect(rerun).toMatchObject({ created: 1, failed: [] });
		expect(data.initState).toBe("done");
	});

	it("AC-1.6 reports nothing to do on a fully initialised vault and writes nothing", async () => {
		const { app, init } = setup();
		await init.apply(planned(init));
		const before = writes(app);
		const plan = planned(init);
		expect(plan.empty).toBe(true);
		const report = await init.apply(plan);
		expect(report).toMatchObject({ created: 0, nothingToDo: true, conflicts: [], failed: [] });
		expect(writes(app)).toBe(before);
	});

	it("reports nothing to do but still lists the conflicts when nothing can be created", async () => {
		const files: Record<string, string> = { [HOME_NOTE_NAME]: "home", Blocked: "a file" };
		for (const id of TEMPLATE_IDS) files[tpl(id)] = "mine";
		const { app, init } = setup(files, (d) => {
			for (const role of Object.keys(FOLDERS) as FolderRole[]) if (role !== "home") d.settings.folders[role] = TEMPLATES;
			d.settings.folders.vocab = "Blocked";
		});
		const report = await init.apply(planned(init));
		expect(report).toMatchObject({ created: 0, nothingToDo: true });
		expect(report.conflicts.map((c) => c.target.path)).toEqual(["Blocked"]);
		expect(writes(app)).toBe(0);
	});
});

describe("Initializer.apply initState", () => {
	it("is done after a run without failures on a vault where everything already exists", async () => {
		const { init, data } = setup();
		await init.apply(planned(init));
		data.initState = "dismissed";
		const report = await init.apply(planned(init));
		expect(report).toMatchObject({ created: 0, failed: [] });
		expect(data.initState).toBe("done");
	});

	it("is done when every planned create turned out to exist at apply time", async () => {
		const { init, data } = setup();
		const stale = planned(init);
		await init.apply(planned(init));
		data.initState = "dismissed";
		const report = await init.apply(stale);
		expect(report).toMatchObject({ created: 0, kept: stale.counts.create, nothingToDo: false, failed: [] });
		expect(data.initState).toBe("done");
	});

	it("is done when only conflicts remain", async () => {
		const files: Record<string, string> = { [HOME_NOTE_NAME]: "home", Blocked: "a file" };
		for (const id of TEMPLATE_IDS) files[tpl(id)] = "mine";
		const { init, data, saves } = setup(files, (d) => {
			for (const role of Object.keys(FOLDERS) as FolderRole[]) if (role !== "home") d.settings.folders[role] = TEMPLATES;
			d.settings.folders.vocab = "Blocked";
			d.initState = "dismissed";
		});
		const report = await init.apply(planned(init));
		expect(report.conflicts).toHaveLength(1);
		expect(data.initState).toBe("done");
		expect(saves()).toBe(1);
	});
});
