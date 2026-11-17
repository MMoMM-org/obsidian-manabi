/** Licence notices of the shipped themes and plugins (scripts/demo-vault/notices.ts). */

import { describe, expect, it } from "vitest";
import { PLUGINS, THEMES } from "../../../scripts/demo-vault/config";
import { LICENSES, noticesText } from "../../../scripts/demo-vault/notices";

describe("LICENSES", () => {
	it("has an entry with a redistributable licence for every allowlisted theme and plugin", () => {
		for (const id of [...THEMES, ...PLUGINS]) expect(["MIT", "MIT-0", "GPL-3.0"]).toContain(LICENSES[id]?.license);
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

	it("credits the author's logo images when a vault-image snippet ships, with no licence beyond permission", () => {
		const line = "The vault icon and logo images embedded in `Vault_Japanese_Icon.css` and `Vault_Japanese_Logo.css` are the author's own work: © the author, included with permission.";
		expect(noticesText([], ["Vault_Japanese_Logo"])).toContain(line);
		expect(noticesText([], ["supercharged-links-gen"])).not.toContain("the author's own work");
	});

	it("refuses a component without a licence entry", () => {
		expect(() => noticesText([{ kind: "plugin", id: "translate", name: "Translate", version: "1" }])).toThrow(/no licence entry/);
	});
});
