/**
 * Template status decision table (SDD Complex Logic, ADR-8). Doubt means
 * modified: a template is only replaced in place when its canonical hash is
 * provably the one Manabi wrote.
 */

import type { TemplateManifest } from "../settings";
import type { TemplateId, TemplateStatusKind } from "../types";

export interface StatusInput {
	/** H_B: hash of the bundled default. */
	bundledHash: string;
	/** C: hash of the vault file, `null` when there is no file. */
	currentHash: string | null;
	/** W and S from the manifest; `undefined` when the entry is lost. */
	entry: TemplateManifest["entries"][TemplateId] | undefined;
}

export interface StatusDecision {
	status: TemplateStatusKind;
	/** Offer the bundled default (update dialog, notice); false once its hash was skipped. */
	newerAvailable: boolean;
	/** Set W := C: the file already equals the bundled default. */
	adoptHash: string | null;
}

export function decideTemplateStatus({ bundledHash, currentHash, entry }: StatusInput): StatusDecision {
	if (currentHash === null) return { status: "missing", newerAvailable: false, adoptHash: null };
	const written = entry?.writtenHash;
	const notSkipped = !(entry?.skippedHashes ?? []).includes(bundledHash);
	if (currentHash === written) {
		if (bundledHash === written) return { status: "default", newerAvailable: false, adoptHash: null };
		return { status: "update", newerAvailable: notSkipped, adoptHash: null };
	}
	if (currentHash === bundledHash) return { status: "default", newerAvailable: false, adoptHash: currentHash };
	return { status: "modified", newerAvailable: bundledHash !== written && notSkipped, adoptHash: null };
}
