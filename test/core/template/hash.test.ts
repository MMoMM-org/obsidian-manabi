/** Canonical template hash (SDD ADR-8). */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalTemplate, hashTemplate, sha256Hex, syncHash } from "../../../src/core/template/hash";

const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);

/** FIPS 180-2 / NIST known answers. */
const KNOWN: Array<[string, string]> = [
	["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
	["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
	[
		"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
		"248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
	],
	[
		"abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu",
		"cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1",
	],
	["a".repeat(55), "9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318"],
	["a".repeat(56), "b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a"],
	["a".repeat(64), "ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb"],
	["日本語", "77710aedc74ecfa33685e33a6c7df5cc83004da1bdcef7fb280f5c2b2e97e0a5"],
];

describe("sha256Hex (pure fallback)", () => {
	it.each(KNOWN)("hashes %j", (input, digest) => {
		expect(sha256Hex(utf8(input))).toBe(digest);
	});

	it("hashes a million a", () => {
		expect(sha256Hex(utf8("a".repeat(1_000_000)))).toBe(
			"cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0",
		);
	});
});

describe("hashTemplate", () => {
	it.each(KNOWN)("uses crypto.subtle for %j", async (input, digest) => {
		expect(await hashTemplate(input, globalThis.crypto.subtle)).toBe(digest);
	});

	it.each(KNOWN)("falls back to the pure hash for %j", async (input, digest) => {
		expect(await hashTemplate(input, undefined)).toBe(digest);
	});

	it("uses the platform crypto by default", async () => {
		expect(await hashTemplate("abc")).toBe(KNOWN[1]?.[1]);
	});

	it("agrees with crypto.subtle on arbitrary text", async () => {
		await fc.assert(
			fc.asyncProperty(fc.string({ unit: "binary" }), async (text) => {
				return (await hashTemplate(text, undefined)) === (await hashTemplate(text, globalThis.crypto.subtle));
			}),
			{ numRuns: 100 },
		);
	});
});

describe("canonicalTemplate (ADR-8)", () => {
	it.each<[string, string, string]>([
		["CRLF", "a\r\nb\r\n", "a\nb"],
		["a leading BOM", "\ufeffa\n", "a"],
		["one trailing newline", "a\n", "a"],
		["NFD", "は\u309a\n", "ぱ"],
		["nothing to change", "a", "a"],
		["an empty text", "", ""],
	])("ignores %s", (_, input, expected) => {
		expect(canonicalTemplate(input)).toBe(expected);
	});

	it.each<[string, string, string]>([
		["a second trailing newline", "a\n\n", "a\n"],
		["trailing spaces", "a  \n", "a  "],
		["a BOM after the start", "a\ufeff", "a\ufeff"],
		["a lone CR", "a\rb", "a\rb"],
	])("keeps %s", (_, input, expected) => {
		expect(canonicalTemplate(input)).toBe(expected);
	});

	it("hashes equivalent texts alike and different texts apart", async () => {
		const h = (s: string) => hashTemplate(s, undefined);
		expect(await h("\ufeffは\u309a\r\n")).toBe(await h("ぱ"));
		expect(await h("a \n")).not.toBe(await h("a\n"));
		expect(await h("a\n\n")).not.toBe(await h("a\n"));
	});
});

describe("syncHash", () => {
	it.each(["", "a\r\nb\n", "﻿食べる\n\n", "x".repeat(200)])("equals hashTemplate, for use inside vault.process (%#)", async (text) => {
		expect(syncHash(text)).toBe(await hashTemplate(text));
		expect(syncHash(text)).toBe(await hashTemplate(text, undefined));
	});
});
