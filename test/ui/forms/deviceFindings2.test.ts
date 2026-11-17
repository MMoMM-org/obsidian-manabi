/**
 * Findings of the second T7.5 device test (macOS, Obsidian 1.15.0),
 * reproduced in the fake with the test/Manabi-Test settings and the user's
 * 食べる note.
 */

import { afterEach, describe, expect, it } from "vitest";
import { formEnv, settle, type FormEnv } from "../../helpers/formView";

afterEach(() => {
	document.body.empty();
});

const PATH = "Vocab/食べる.md";

function note(props: string, card: string): string {
	return `---
tags:
  - manabi/vocab/verb
  - linker-include
  - ankikaado
aliases:
  - たべる
created: 2026-11-13
reading: たべる
romaji: taberu
${props}---
\`\`\`manabi-vocab
\`\`\`

## Flashcard
${card}
`;
}

const GERMAN = { languages: { english: true, native: "de", preferNativeDescription: true }, flashcards: { enabled: true, direction: "both", tag: "ankikaado", followSr: true } } as const;
const ENGLISH = { languages: { english: true, native: "de", preferNativeDescription: false } } as const;

async function editAndSave(env: FormEnv, label: string, value: string): Promise<void> {
	const view = (await env.open({ mode: "edit", path: PATH }))!;
	await settle();
	const h = env.h(view);
	const input = h.getByLabel(label) as HTMLInputElement;
	input.value = "";
	h.type(input, value);
	await settle();
	expect((h.getByLabel("Description") as HTMLInputElement).value, "the description shows the change live").toBe(EXPECTED_DESCRIPTION.get(env) ?? (h.getByLabel("Description") as HTMLInputElement).value);
	const save = h.queryAll<HTMLButtonElement>(".mnb-form-actions button").find((b) => b.textContent?.startsWith("Save"));
	save?.click();
	await settle(8);
}

const EXPECTED_DESCRIPTION = new WeakMap<FormEnv, string>();

describe("T7.5 finding 2-1: the description and card follow a corrected meaning in Edit vocab", () => {
	it("AC-11.7 the German meaning Essen → Essen (Speisen zu sich nehmen) updates the derived description and the card line", async () => {
		const env = await formEnv({ settings: GERMAN, files: { [PATH]: note("meaning_native: Essen\ndescription: Essen\n", "食べる:=:Essen") } });
		EXPECTED_DESCRIPTION.set(env, "Essen (Speisen zu sich nehmen)");
		await editAndSave(env, "German", "Essen (Speisen zu sich nehmen)");
		const text = env.app.vault.contentOf(PATH) ?? "";
		expect(text).toContain("meaning_native: Essen (Speisen zu sich nehmen)");
		expect(text).toContain("description: Essen (Speisen zu sich nehmen)");
		expect(text).toContain("## Flashcard\n食べる:=:Essen (Speisen zu sich nehmen)\n");
	});

	it("AC-11.7 keeps a description written by hand when the meaning changes; the card stays", async () => {
		const env = await formEnv({ settings: GERMAN, files: { [PATH]: note("meaning_native: Essen\ndescription: etwas essen\n", "食べる:=:etwas essen") } });
		EXPECTED_DESCRIPTION.set(env, "etwas essen");
		await editAndSave(env, "German", "Speisen");
		const text = env.app.vault.contentOf(PATH) ?? "";
		expect(text).toContain("meaning_native: Speisen");
		expect(text).toContain("description: etwas essen");
		expect(text).toContain("食べる:=:etwas essen");
	});

	it("AC-11.7 with English preferred, the English meaning drives the description and the card", async () => {
		const env = await formEnv({ settings: ENGLISH, files: { [PATH]: note("meaning_en: to eat\nmeaning_native: Essen\ndescription: to eat\n", "食べる:=:to eat") } });
		EXPECTED_DESCRIPTION.set(env, "to eat (a meal)");
		await editAndSave(env, "English", "to eat (a meal)");
		const text = env.app.vault.contentOf(PATH) ?? "";
		expect(text).toContain("description: to eat (a meal)");
		expect(text).toContain("食べる:=:to eat (a meal)");
	});
});
