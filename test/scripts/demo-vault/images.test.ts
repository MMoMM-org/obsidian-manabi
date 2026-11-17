/** Images of the demo-vault build (scripts/demo-vault/images.ts). */

import { describe, expect, it } from "vitest";
import { ImageIndex, deniedReason, inExcludedFolder, isShippableImage } from "../../../scripts/demo-vault/images";

const MEDIA = "Materials/Media";
const PATHS = [
	`${MEDIA}/Images/flag.png`,
	`${MEDIA}/Images/chart.svg`,
	`${MEDIA}/バナー - ばなー (Banners)/Genki.jpg`,
	`${MEDIA}/Covers/book.jpg`,
	`${MEDIA}/book.pdf`,
	"Notes/flag.png",
	"Notes/sub/pic.webp",
];

describe("isShippableImage", () => {
	it("accepts jpg, jpeg, png, gif, webp and svg outside banner and cover folders", () => {
		for (const ext of ["jpg", "JPEG", "png", "gif", "webp", "svg"]) expect(isShippableImage(`A/b.${ext}`)).toBe(true);
		expect(isShippableImage("A/b.pdf")).toBe(false);
		expect(isShippableImage("A/b.bmp")).toBe(false);
		expect(isShippableImage(`${MEDIA}/バナー - ばなー (Banners)/x.jpg`)).toBe(false);
		expect(isShippableImage("Covers/x.png")).toBe(false);
		expect(isShippableImage("Books/表紙/x.png")).toBe(false);
	});

	it("excludes a banner folder written in decomposed Unicode (NFD)", () => {
		const nfd = "Media/バナー - ばなー (Banners)/x.jpg".normalize("NFD");
		expect(nfd).not.toBe("Media/バナー - ばなー (Banners)/x.jpg");
		expect(isShippableImage(nfd)).toBe(false);
		expect(new ImageIndex([nfd]).resolve("x.jpg", "Notes/a.md", "wiki")).toBeNull();
	});

	it("looks only at folders, not at the file name", () => {
		expect(inExcludedFolder("Images/banner-kanji.jpg")).toBe(false);
		expect(inExcludedFolder("Banner/kanji.jpg")).toBe(true);
	});
});

describe("deniedReason", () => {
	it("denies RomajiEquivalents.jpg by file name, in any folder, case and Unicode form, with a reason", () => {
		expect(deniedReason("Notes/RomajiEquivalents.jpg")).toMatch(/Apple/);
		expect(deniedReason("x/romajiequivalents.JPG")).toMatch(/copyright/);
		expect(deniedReason("Notes/flag.png")).toBeNull();
		expect(isShippableImage("Media/Images/RomajiEquivalents.jpg")).toBe(false);
		expect(new ImageIndex(["Media/Images/RomajiEquivalents.jpg"]).resolve("RomajiEquivalents.jpg", "Notes/a.md", "wiki")).toBeNull();
	});
});

describe("ImageIndex", () => {
	it("finds an image whose path is in decomposed Unicode by its composed name", () => {
		const nfd = "Media/画像 - がぞう (Images)/ガイド.png".normalize("NFD");
		expect(new ImageIndex([nfd]).resolve("ガイド.png", "Notes/a.md", "wiki")).toBe(nfd);
	});

	it("never resolves a target that escapes the vault", () => {
		const index = new ImageIndex(["Notes/flag.png", "flag.png"]);
		expect(index.resolve("../../../../flag.png", "Notes/a.md", "markdown")).toBeNull();
		expect(index.resolve("../../x.png", "Notes/a.md", "markdown")).toBeNull();
		expect(index.resolve("/../flag.png", "Notes/a.md", "markdown")).toBeNull();
		expect(index.resolve("../../../../etc/flag.png", "Notes/a.md", "wiki")).toBeNull();
		expect(index.used()).toEqual([]);
	});

	it("finds a wiki embed by name, preferring the note's folder, and by vault path", () => {
		const index = new ImageIndex(PATHS);
		expect(index.resolve("flag.png", "Notes/a.md", "wiki")).toBe("Notes/flag.png");
		expect(index.resolve("flag.png", "Other/a.md", "wiki")).toBe(`${MEDIA}/Images/flag.png`);
		expect(index.resolve(`${MEDIA}/Images/chart.svg`, "Notes/a.md", "wiki")).toBe(`${MEDIA}/Images/chart.svg`);
	});

	it("finds a Markdown embed relative to the note, else by vault path", () => {
		const index = new ImageIndex(PATHS);
		expect(index.resolve("sub/pic.webp", "Notes/a.md", "markdown")).toBe("Notes/sub/pic.webp");
		expect(index.resolve("../Notes/flag.png", "Other/a.md", "markdown")).toBe("Notes/flag.png");
		expect(index.resolve(`/${MEDIA}/Images/chart.svg`, "Notes/a.md", "markdown")).toBe(`${MEDIA}/Images/chart.svg`);
	});

	it("never finds a banner, a cover, a PDF or a missing image", () => {
		const index = new ImageIndex(PATHS);
		expect(index.resolve("Genki.jpg", "Notes/a.md", "wiki")).toBeNull();
		expect(index.resolve("book.jpg", "Notes/a.md", "wiki")).toBeNull();
		expect(index.resolve("book.pdf", "Notes/a.md", "wiki")).toBeNull();
		expect(index.resolve("RomajiEquivalents.jpg", "Notes/a.md", "wiki")).toBeNull();
	});

	it("lists the embedded images once, sorted", () => {
		const index = new ImageIndex(PATHS);
		index.resolve("flag.png", "Notes/a.md", "wiki");
		index.resolve("chart.svg", "Notes/a.md", "wiki");
		index.resolve("flag.png", "Notes/b.md", "wiki");
		expect(index.used()).toEqual([`${MEDIA}/Images/chart.svg`, "Notes/flag.png"]);
	});
});
