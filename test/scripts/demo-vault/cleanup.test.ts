/** Body clean-up of the demo-vault build (scripts/demo-vault/cleanup.ts), on synthetic snippets. */

import { describe, expect, it } from "vitest";
import { cleanBody, type CleanContext } from "../../../scripts/demo-vault/cleanup";
import { ImageIndex } from "../../../scripts/demo-vault/images";
import { Counter } from "../../../scripts/demo-vault/report";

function context(over: Partial<CleanContext> = {}): CleanContext {
	return {
		resolves: (target) => ["Kept Note", "Other"].includes(target),
		mapTag: (tag) => (tag === "stale/set" ? { removed: "stale-tag-removed" } : tag.startsWith("gone/") ? null : "keep"),
		image: () => null,
		counts: new Counter(),
		...over,
	};
}

describe("cleanBody", () => {
	it("DB-3.2 leaves fenced code untouched", () => {
		const text = "```md\n[[Gone]] ![[Gone]] [[book.pdf]] #gone/x\n```\n";
		expect(cleanBody(text, context())).toBe(text);
	});

	it("keeps a callout with a title and no body", () => {
		const ctx = context();
		const text = "> [!warning] Be careful with this\n\n> [!note] Blank body\n>\n\n> [!tip]\n";
		expect(cleanBody(text, ctx)).toBe(text);
		expect(ctx.counts.get("empty-callout")).toBe(0);
	});

	it("DB-3.3 removes a callout whose body the clean-up emptied, also between kept callouts with the same title", () => {
		const ctx = context();
		const text = "> [!info] Same\n> kept\n\n> [!info] Same\n> Workbook: [[book.pdf]]\n> ![[Gone]]\n\n> [!info] Same\n";
		expect(cleanBody(text, ctx)).toBe("> [!info] Same\n> kept\n\n> [!info] Same\n");
		expect(ctx.counts.get("empty-callout")).toBe(1);
	});

	it("DB-3.3 removes a callout the clean-up emptied also when its title changed", () => {
		const ctx = context();
		expect(cleanBody("> [!vocab] D [[Gone]]\n> [[book.pdf]]\n\nend\n", ctx)).toBe("end\n");
		expect(ctx.counts.get("empty-callout")).toBe(1);
	});

	it("DB-3.6 removes a callout whose only body was SR comments and dropped tags", () => {
		const ctx = context();
		expect(cleanBody("a\n\n> [!note] Review\n> <!--SR:!2026-11-20,3,250-->\n> #gone/x\n\nb\n", ctx)).toBe("a\n\nb\n");
		expect(ctx.counts.get("empty-callout")).toBe(1);
	});

	it("keeps links between demo notes and turns other links into their visible text", () => {
		const ctx = context();
		const out = cleanBody("[[Kept Note]] [[Other|o]] [[Gone]] [[Gone|shown]] [[Gone#Part]] [[#Local]] | [[Gone\\|cell]] |\n", ctx);
		expect(out).toBe("[[Kept Note]] [[Other|o]] Gone shown Gone [[#Local]] | cell |\n");
		expect(ctx.counts.get("link-to-text")).toBe(4);
	});

	it("keeps embeds of demo notes and removes the others", () => {
		const ctx = context();
		expect(cleanBody("![[Kept Note#^abc123]]\n![[Gone#Part]]\n", ctx)).toBe("![[Kept Note#^abc123]]\n");
		expect(ctx.counts.get("embed-removed")).toBe(1);
	});

	it("removes PDF links and image embeds, and a label line they leave behind", () => {
		const ctx = context();
		const out = cleanBody("Grammar: [[book.pdf]]\n[[book.pdf]] from the site\n- the workbook [[book.pdf]].\n![[cover.jpg]]\n![alt](img/a.png)\nkept\n", ctx);
		expect(out).toBe("from the site\n- the workbook.\nkept\n");
		expect(ctx.counts.get("pdf-link")).toBe(3);
		expect(ctx.counts.get("image")).toBe(2);
	});

	it("keeps the embeds of and links to images the vault copies, a Markdown one with its vault path, and removes the others", () => {
		const copied: Record<string, string> = { "flag.png": "Media/flag.png", "../Media/chart.svg": "Media/chart.svg" };
		const ctx = context({ image: (target) => copied[target] ?? null });
		const out = cleanBody("![[flag.png]] and ![[flag.png|48]]\n![Chart](../Media/chart.svg)\n![[gone.png]]\n[[gone.png]] gone\n", ctx);
		expect(out).toBe("![[flag.png]] and ![[flag.png|48]]\n![Chart](<Media/chart.svg>)\ngone\n");
		expect(ctx.counts.get("image-copied")).toBe(3);
		expect(ctx.counts.get("image")).toBe(2);
	});

	it("keeps a wiki or Markdown link to an image the vault copies, as a link", () => {
		const copied: Record<string, string> = { "RomajiEquivalents.jpg": "Notes/RomajiEquivalents.jpg", "img/a.png": "Notes/img/a.png" };
		const ctx = context({ image: (target) => copied[target] ?? null });
		const out = cleanBody("See [[RomajiEquivalents.jpg]] and [the chart](img/a.png).\n", ctx);
		expect(out).toBe("See [[RomajiEquivalents.jpg]] and [the chart](<Notes/img/a.png>).\n");
		expect(ctx.counts.get("image-copied")).toBe(2);
	});

	it("removes image embeds and links whose target escapes the vault, also percent-encoded", () => {
		const index = new ImageIndex(["Notes/x.png", "Elsewhere/y.png"]);
		const ctx = context({ image: (target, style) => index.resolve(target, "Notes/a.md", style) });
		const out = cleanBody("![a](../../../../x.png) ![b](%2e%2e/%2e%2e/x.png) ![c](/../Notes/x.png) ![[../../x.png]] [d](../../y.png)\nkept ![ok](x.png)\n", ctx);
		expect(out).toBe("kept ![ok](<Notes/x.png>)\n");
		expect(ctx.counts.get("image")).toBe(5);
		expect(index.used()).toEqual(["Notes/x.png"]);
	});

	it("leaves a file: link to an image as its text", () => {
		const ctx = context({ image: () => "Media/x.jpg" });
		expect(cleanBody("[RomajiEquivalents](file:///%2FUsers%2Fx%2FRomajiEquivalents.jpg)\n", ctx)).toBe("RomajiEquivalents\n");
		expect(ctx.counts.get("image-copied")).toBe(0);
	});

	it("turns links to local files into their text and keeps web links", () => {
		const ctx = context();
		const out = cleanBody("[Chart](file:///Users/x/chart.jpg) and [Site](https://example.org/a.pdf)\n", ctx);
		expect(out).toBe("Chart and [Site](https://example.org/a.pdf)\n");
		expect(ctx.counts.get("local-file-link")).toBe(1);
	});

	it("DB-3.5 keeps the inline tags mapTag keeps and drops the others, counted as tag-removed or the given change", () => {
		const ctx = context();
		expect(cleanBody("x #manabi/vocab #stale/set\n#gone/x \na #gone/x b\n", ctx)).toBe("x #manabi/vocab\na b\n");
		expect(ctx.counts.get("tag-removed")).toBe(2);
		expect(ctx.counts.get("stale-tag-removed")).toBe(1);
	});

	it("keeps going on a link with a malformed percent escape", () => {
		const ctx = context();
		expect(cleanBody("[x](100%bad.md) [[Gone]]\n", ctx)).toBe("x Gone\n");
		expect(ctx.counts.get("link-to-text")).toBe(2);
	});

	it("leaves links inside inline code alone", () => {
		const ctx = context();
		expect(cleanBody("`[[Unknown]]` and ``[x](y.md)`` but [[Gone]]\n", ctx)).toBe("`[[Unknown]]` and ``[x](y.md)`` but Gone\n");
		expect(ctx.counts.get("link-to-text")).toBe(1);
	});

	it("folds runs of blank lines outside fences into one", () => {
		expect(cleanBody("a\n\n\n\nb\n```\n\n\n```\n", context())).toBe("a\n\nb\n```\n\n\n```\n");
	});
});

describe("cleanBody SR comments", () => {
	it("DB-3.6 removes an SR comment at the end of a card line and keeps the line", () => {
		const ctx = context();
		expect(cleanBody("いく:=:weg gehen <!--SR:!2026-11-20,3,250-->\n", ctx)).toBe("いく:=:weg gehen\n");
		expect(ctx.counts.get("review-data-removed")).toBe(1);
	});

	it("DB-3.6 removes several SR comments on one line and counts each", () => {
		const ctx = context();
		expect(cleanBody("a:=:b <!--SR:!2026-11-20,3,250--> c:=:d <!--SR:!2026-11-21,4,270-->\n", ctx)).toBe("a:=:b c:=:d\n");
		expect(ctx.counts.get("review-data-removed")).toBe(2);
	});

	it("DB-3.6 removes a multi-card SR comment", () => {
		const ctx = context();
		expect(cleanBody("いく:::weg gehen <!--SR:!2026-11-20,3,250!2026-11-22,5,230-->\n", ctx)).toBe("いく:::weg gehen\n");
		expect(ctx.counts.get("review-data-removed")).toBe(1);
	});

	it("DB-3.6 removes an SR comment on its own line, also inside a callout", () => {
		const ctx = context();
		const text = "front\n?\nback\n<!--SR:!2026-11-20,3,250-->\n\n> [!vocab] V\n> a:=:b\n> <!--SR:!2026-11-20,3,250-->\n";
		expect(cleanBody(text, ctx)).toBe("front\n?\nback\n\n> [!vocab] V\n> a:=:b\n");
		expect(ctx.counts.get("review-data-removed")).toBe(2);
	});

	it("DB-3.6 leaves SR comments inside fenced code untouched", () => {
		const ctx = context();
		const text = "```md\na:=:b <!--SR:!2026-11-20,3,250-->\n```\n";
		expect(cleanBody(text, ctx)).toBe(text);
		expect(ctx.counts.get("review-data-removed")).toBe(0);
	});

	it("DB-3.6 keeps other HTML comments", () => {
		const ctx = context();
		expect(cleanBody("a <!-- note -->\n", ctx)).toBe("a <!-- note -->\n");
		expect(ctx.counts.get("review-data-removed")).toBe(0);
	});
});
