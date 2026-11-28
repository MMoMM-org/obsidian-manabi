/** Licence notices of the shipped themes and plugins (scripts/demo-vault/notices.ts). */

import { describe, expect, it } from "vitest";
import { NEVER_SHIP, PLUGINS, THEMES, VENDORED_PLUGINS } from "../../../scripts/demo-vault/config";
import { LICENSES, noticesText } from "../../../scripts/demo-vault/notices";

describe("LICENSES", () => {
	it("has an entry with a redistributable licence for every allowlisted theme and plugin", () => {
		for (const id of [...THEMES, ...PLUGINS, ...VENDORED_PLUGINS]) expect(["MIT", "MIT-0", "GPL-3.0"]).toContain(LICENSES[id]?.license);
	});

	it("DB-6.1 keeps an entry only for an allowlisted component, none for a never-ship plugin", () => {
		expect(Object.keys(LICENSES).sort()).toEqual([...THEMES, ...PLUGINS, ...VENDORED_PLUGINS].sort());
		for (const id of NEVER_SHIP) expect(LICENSES[id], id).toBeUndefined();
	});
});

describe("noticesText", () => {
	it("lists each component with version, repository at its tag, licence and copyright, then the full licence text", () => {
		const text = noticesText([
			{ kind: "plugin", id: "homepage", name: "Homepage", version: "4.2.2" },
			{ kind: "theme", id: "Catppuccin", name: "Catppuccin", version: "0.4.42" },
		]);
		expect(text).toContain(
			"| Homepage | plugin | 4.2.2 | [mirnovov/obsidian-homepage](https://github.com/mirnovov/obsidian-homepage/tree/4.2.2) | MIT | Copyright (c) 2020-present Obsidian, novov |",
		);
		expect(text).toContain("| Catppuccin | theme | 0.4.42 | [catppuccin/obsidian](https://github.com/catppuccin/obsidian) | MIT | Copyright (c) 2021 Catppuccin |");
		expect(text).toContain("## Homepage 4.2.2");
		expect(text).toContain("Permission is hereby granted, free of charge");
	});

	it("credits the author's vault icon and logo when they ship, with no licence beyond permission", () => {
		expect(noticesText([], ["Vault_Japanese_Icon"], "Media/Vault Logo.jpg")).toContain(
			"The vault icon embedded in `Vault_Japanese_Icon.css` and the vault logo `Media/Vault Logo.jpg` are the author's own work: © the author, included with permission.",
		);
		expect(noticesText([], [], "Media/Vault Logo.jpg")).toContain("The vault logo `Media/Vault Logo.jpg` is the author's own work");
		expect(noticesText([], ["MetaBind"])).not.toContain("the author's own work");
	});

	it("says Notebook Navigator comes from its release and links its source at the tag", () => {
		const text = noticesText([{ kind: "plugin", id: "notebook-navigator", name: "Notebook Navigator", version: "3.5.1" }]);
		expect(text).toContain("(Notebook Navigator from its release)");
		expect(text).toContain("[johansan/notebook-navigator](https://github.com/johansan/notebook-navigator/tree/3.5.1) | GPL-3.0 | Copyright (c) 2025 Johan Sanneblad |");
		expect(text).toContain("GNU GENERAL PUBLIC LICENSE");
	});

	it("refuses a component without a licence entry", () => {
		expect(() => noticesText([{ kind: "plugin", id: "translate", name: "Translate", version: "1" }])).toThrow(/no licence entry/);
	});
});
