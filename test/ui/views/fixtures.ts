/** Book, chapter and study notes for the in-note view tests (codes as in the mockups). */

import { R, note } from "./harness";

export const BOOK = "Books/Genki Vol 1.md";
export const OTHER_BOOK = "Books/Genki Vol 10.md";
export const CH0 = "Books/GenSV1C00 - Introduction.md";
export const CH1 = "Books/GenSV1C01 - あいさつ.md";

export function book(code = "GenSV1", extra: Record<string, unknown> = {}): string {
	return note([`${R}/book`, `${R}/book/${code.toLowerCase()}`], { book_code: code, next_chapter: 2, banner_img: "genki.png", ...extra });
}

export function chapter(bookCode: string, n: number, extraTags: string[] = [], body = "Body\n"): string {
	const code = `${bookCode}C${String(n).padStart(2, "0")}`;
	const tags = [`${R}/chapter`, `${R}/book/${bookCode.toLowerCase()}`, `${R}/chapter/${code.toLowerCase()}`, ...extraTags];
	return note(tags, { book_code: bookCode, chapter_code: code, chapter_no: n }, body);
}

export function vocabIn(chapterCode: string | null, props: Record<string, unknown> = {}, type = "noun"): string {
	const tags = [`${R}/vocab/${type}`];
	if (chapterCode !== null) tags.push(`${R}/chapter/${chapterCode.toLowerCase()}`);
	return note(tags, props);
}

export function tagged(kind: string, extraTags: string[], props: Record<string, unknown> = {}): string {
	return note([`${R}/${kind}`, ...extraTags], props);
}
