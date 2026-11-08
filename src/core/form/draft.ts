/**
 * Form draft restore (ADR-9): a draft from the FormView's view state is used
 * only if it is a v1 draft for the same spec, mode and target, with
 * well-typed values and provenance. Anything else is discarded.
 */

import type { FormDraft, FormMode, Provenance, Value } from "../types";

const PROVENANCES: readonly Provenance[] = ["empty", "auto", "user"];

export interface DraftExpectation {
	specId: string;
	mode: FormMode;
	targetPath?: string;
}

function isRecord(x: unknown): x is Record<string, unknown> {
	return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isValue(x: unknown): x is Value {
	if (Array.isArray(x)) return x.every((e) => typeof e === "string");
	return typeof x === "string" || typeof x === "number" || typeof x === "boolean";
}

function isOptionalString(x: unknown): boolean {
	return x === undefined || typeof x === "string";
}

/** Returns the draft if it is a v1 draft for this spec, mode and target; else null. */
export function parseDraft(raw: unknown, expect: DraftExpectation): FormDraft | null {
	if (!isRecord(raw) || raw.v !== 1) return null;
	if (raw.specId !== expect.specId || raw.mode !== expect.mode || raw.targetPath !== expect.targetPath) return null;
	const { context, values, source } = raw;
	if (!isRecord(context) || !isOptionalString(context.bookPath) || !isOptionalString(context.chapterPath)) return null;
	if (!isRecord(values) || !Object.values(values).every(isValue)) return null;
	if (!isRecord(source) || !Object.values(source).every((p) => PROVENANCES.includes(p as Provenance))) return null;
	return raw as unknown as FormDraft;
}
