/** Shared text rules for settings files and notes (scripts/demo-vault/scan.ts). */

import { describe, expect, it } from "vitest";
import { textFindings } from "../../../scripts/demo-vault/scan";

describe("textFindings", () => {
	it("DB-5.1 finds an e-mail address inside note text", () => {
		expect(textFindings("Fragen an taro.yamada+demo@example.co.jp bitte.")).toEqual(["email address"]);
	});

	it("DB-5.1 finds absolute POSIX, home and Windows paths anywhere in the text", () => {
		expect(textFindings("Siehe /Users/me/vault/Notiz.md für mehr.")).toEqual(['absolute path "/Users/me/vault/Notiz.md"']);
		expect(textFindings("(/Volumes/Moon/x)")).toEqual(['absolute path "/Volumes/Moon/x"']);
		expect(textFindings("in ~/Documents/n.md")).toEqual(['absolute path "~/Documents/n.md"']);
		expect(textFindings("Datei C:\\Users\\me\\a.txt")).toEqual(['absolute path "C:\\\\Users\\\\me\\\\a.txt"']);
		expect(textFindings("Datei D:/data/a.txt")).toEqual(['absolute path "D:/data/a.txt"']);
	});

	it("DB-5.1 finds a file:// link", () => {
		expect(textFindings("[PDF](file:///tmp/buch.pdf)")).toEqual(['absolute path "file:///tmp/buch.pdf"']);
	});

	it("DB-5.1 / DB-7.3 finds token shapes in text", () => {
		expect(textFindings("key sk-abcdefghijklmnopqrstuv here")).toEqual(["looks like an sk- API key"]);
		expect(textFindings("ghp_abcdefghijklmnopqrstuvwxyz0123")).toEqual(["looks like a GitHub token"]);
		expect(textFindings("token: xoxb-1234567890-abcdef")).toEqual(["looks like a Slack token"]);
		expect(textFindings("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlX2hlcmU")).toEqual(["looks like a JWT"]);
		expect(textFindings("0123456789abcdef0123456789abcdef")).toEqual(["looks like a long hex string"]);
	});

	it("DB-5.2 allows a long hex string in a web URL's path, not in its query or fragment, nor in other token shapes", () => {
		const page = "https://www.wordhippo.com/what-is/the-meaning-of/japanese-word-afb88d85735fcd63330c5c470e34e1db387ada79.html";
		expect(textFindings(`9. [${page}](${page})`)).toEqual([]);
		expect(textFindings("https://example.com/hook?token=0123456789abcdef0123456789abcdef")).toEqual(["looks like a long hex string"]);
		expect(textFindings("https://example.com/page#0123456789abcdef0123456789abcdef")).toEqual(["looks like a long hex string"]);
		expect(textFindings("https://example.com/0123456789abcdef0123456789abcdef and 0123456789abcdef0123456789abcdef")).toEqual(["looks like a long hex string"]);
		expect(textFindings("https://example.com/ghp_abcdefghijklmnopqrstuvwxyz0123")).toEqual(["looks like a GitHub token"]);
	});

	it("DB-5.1 finds a long letter-digit run", () => {
		expect(textFindings("Code: QWxhZGRpbjpvcGVuIHNlc2FtZQ9YWJjZGVm")).toEqual(["looks like an encoded secret (32+ characters without spaces)"]);
	});

	it("DB-5.1 reports each kind of finding once, in rule order", () => {
		expect(textFindings("a@b.de, c@d.de, /Users/x and /home/y")).toEqual(['absolute path "/Users/x"', "email address"]);
	});

	it("DB-5.1 finds nothing in Japanese text with readings and romaji", () => {
		const text = "# 食べる\n\n食(た)べる — taberu — essen\n\n私は毎日ご飯を食べます。 watashi wa mainichi gohan o tabemasu.\n";
		expect(textFindings(text)).toEqual([]);
	});

	it("DB-5.1 finds nothing in https:// links to web pages", () => {
		const text = [
			"[Jisho](https://jisho.org/search/%E9%A3%9F%E3%81%B9%E3%82%8B)",
			"https://ja.wikipedia.org/wiki/漢字",
			"https://www.youtube.com/watch?v=dQw4w9WgXcQ",
			"https://github.com/mdelobelle/mdelobelle/tree/main/home/Users",
		].join("\n");
		expect(textFindings(text)).toEqual([]);
	});

	it("DB-5.1 finds nothing in long web URL paths with digits, but still finds tokens inside URLs", () => {
		const text = [
			"[App](https://apps.apple.com/de/app/kana-hiragana-and-katakana/id1454200955)",
			"[Namen](http://www.junko.de/japanisch/94-namen-auf-japanisch.html)",
			"https://github.com/st3v3nmw/obsidian-spaced-repetition/tree/1.13.0",
		].join("\n");
		expect(textFindings(text)).toEqual([]);
		expect(textFindings("https://example.org/?t=ghp_abcdefghijklmnopqrstuvwxyz0123")).toEqual(["looks like a GitHub token"]);
	});

	it("DB-5.1 finds nothing in wikilinks, tags and Manabi code blocks", () => {
		const text = [
			"Siehe [[Genki 1 - Lektion 3|Lektion 3]] und [[食べる#Beispiele]].",
			"#manabi/vocab #book/genki-1/chapter-3",
			"```manabi-vocab",
			"word: 食べる",
			"reading: たべる",
			"romaji: taberu",
			"```",
		].join("\n");
		expect(textFindings(text)).toEqual([]);
	});

	it("DB-5.1 finds nothing in empty text", () => {
		expect(textFindings("")).toEqual([]);
	});

	it("DB-5.1 finds no path in a word or URL that continues into an absolute-looking path", () => {
		expect(textFindings("a/Users/b")).toEqual([]);
		expect(textFindings("http://x/Users/y")).toEqual([]);
	});

	it("DB-5.1 still finds an absolute path that follows a web link", () => {
		expect(textFindings("https://x.com/a /Users/x")).toEqual(['absolute path "/Users/x"']);
	});

	it("DB-5.1 leaves a closing backtick out of the quoted path", () => {
		expect(textFindings("Pfad `/tmp/x` hier")).toEqual(['absolute path "/tmp/x"']);
	});

	it("DB-5.1 finds nothing in an owner/repo link text that names its own web link's path", () => {
		const row = "| [st3v3nmw/obsidian-spaced-repetition](https://github.com/st3v3nmw/obsidian-spaced-repetition/tree/1.15.4) | MIT |";
		expect(textFindings(row)).toEqual([]);
	});

	it("DB-5.1 still finds a long letter-digit run with one slash when no web link in the text has it as its path", () => {
		const finding = ["looks like an encoded secret (32+ characters without spaces)"];
		expect(textFindings("[st3v3nmw/obsidian-spaced-repetition](https://github.com/other/obsidian-spaced-repetition)")).toEqual(finding);
		expect(textFindings("Key: QWxhZGRpbjpvcGVu/IHNlc2FtZQ9YWJjZGVm")).toEqual(finding);
		expect(textFindings("QWxhZGRpbjpvcGVu/IHNlc2FtZQ9YWJjZGVm/x https://h.org/QWxhZGRpbjpvcGVu/IHNlc2FtZQ9YWJjZGVm")).toEqual(finding);
	});

	it("DB-5.1 finds a file:// link in any letter case", () => {
		expect(textFindings("[PDF](FILE:///tmp/buch.pdf)")).toEqual(['absolute path "FILE:///tmp/buch.pdf"']);
	});
});

describe("textFindings on large unbroken runs", () => {
	const SIZE = 200_000;

	it("DB-5.1 scans 200k characters of a- and finds nothing", () => {
		expect(textFindings("a-".repeat(SIZE / 2))).toEqual([]);
	});

	it("DB-5.1 scans 200k characters of a. ending in @ and finds nothing", () => {
		expect(textFindings(`${"a.".repeat(SIZE / 2)}@`)).toEqual([]);
	});

	it("DB-5.1 scans a 200k hex run and finds a long hex string", () => {
		expect(textFindings("0123456789abcdef".repeat(SIZE / 16))).toEqual(["looks like a long hex string"]);
	});

	it("DB-5.1 scans a backslash pair followed by 200k a and finds the UNC path and the hex run", () => {
		const text = `\\\\${"a".repeat(SIZE)}`;
		expect(textFindings(text)).toEqual([`absolute path ${JSON.stringify(text)}`, "looks like a long hex string"]);
	});

	it("DB-5.1 scans 200k characters of eyJ without dots and finds nothing", () => {
		expect(textFindings("eyJ".repeat(SIZE / 3))).toEqual([]);
	});
});
