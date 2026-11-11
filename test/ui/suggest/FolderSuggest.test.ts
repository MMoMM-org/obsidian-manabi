/** Folder suggester and folder picker against the fake vault (NFC lookup, AC-18.5). */

import { describe, expect, it } from "vitest";
import { FolderPickModal } from "../../../src/ui/suggest/FolderPickModal";
import { FolderSuggest, vaultFolders } from "../../../src/ui/suggest/FolderSuggest";
import { makeApp } from "../../helpers/makeApp";

const FILES = { "Japanese/語彙/a.md": "x", "Notes/b.md": "y" };

function mount(files: Record<string, string> = FILES) {
	const app = makeApp({ files });
	const input = document.createElement("input");
	document.body.appendChild(input);
	const picked: string[] = [];
	const suggest = new FolderSuggest(app as never, input, (path) => picked.push(path));
	const type = async (value: string): Promise<void> => {
		input.value = value;
		input.dispatchEvent(new Event("input"));
		await (suggest as unknown as { _settled(): Promise<void> })._settled();
	};
	return { app, input, suggest, picked, type, rendered: () => (suggest as unknown as { _rendered(): string[] })._rendered() };
}

describe("FolderSuggest", () => {
	it("suggests existing folders containing the typed text, any Latin case, without the vault root", async () => {
		const m = mount();
		await m.type("jap");
		expect(m.rendered()).toEqual(["Japanese", "Japanese/語彙"]);
	});

	it("finds a folder stored in NFD by its NFC name and returns NFC", async () => {
		const m = mount({ [`${"語彙".normalize("NFD")}/a.md`]: "x" });
		await m.type("語彙");
		expect(m.rendered()).toEqual(["語彙"]);

		await (m.suggest as unknown as { _choose(i: number): Promise<void> })._choose(0);

		expect(m.input.value).toBe("語彙");
		expect(m.picked).toEqual(["語彙"]);
	});

	it("suggests nothing for a new path", async () => {
		const m = mount();
		await m.type("Brand new");
		expect(m.rendered()).toEqual([]);
	});

	it("lists the vault folders in path order", () => {
		const app = makeApp({ files: FILES });
		expect(vaultFolders(app as never).map((f) => f.path)).toEqual(["Japanese", "Japanese/語彙", "Notes"]);
	});
});

describe("FolderPickModal", () => {
	it("returns the chosen folder in NFC", async () => {
		const app = makeApp({ files: { [`${"練習".normalize("NFD")}/a.md`]: "x" } });
		const picked: string[] = [];
		const modal = new FolderPickModal(app as never, (path) => picked.push(path));
		modal.open();

		await (modal as unknown as { _choose(i: number): Promise<void> })._choose(0);

		expect(picked).toEqual(["練習"]);
	});
});
