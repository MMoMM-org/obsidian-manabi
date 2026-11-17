/** Template status decision table (SDD Complex Logic, ADR-8; PRD AC-16.2–16.4). */

import { describe, expect, it } from "vitest";
import { decideTemplateStatus, type StatusInput, type StatusDecision } from "../../../src/core/template/status";

const B = "bundled";
const W = "written";
const C = "edited";

function entry(writtenHash: string, skippedHashes: string[] = []): StatusInput["entry"] {
	return { writtenHash, skippedHashes };
}

describe("decideTemplateStatus", () => {
	it.each<[string, StatusInput, StatusDecision]>([
		["missing: no file", { bundledHash: B, currentHash: null, entry: entry(W) }, { status: "missing", newerAvailable: false, adoptHash: null }],
		["missing without an entry", { bundledHash: B, currentHash: null, entry: undefined }, { status: "missing", newerAvailable: false, adoptHash: null }],
		["default: C == W and H_B == W", { bundledHash: B, currentHash: B, entry: entry(B) }, { status: "default", newerAvailable: false, adoptHash: null }],
		["update: C == W and H_B != W (AC-16.2)", { bundledHash: B, currentHash: W, entry: entry(W) }, { status: "update", newerAvailable: true, adoptHash: null }],
		["default, adopt W := C: C != W and C == H_B", { bundledHash: B, currentHash: B, entry: entry(W) }, { status: "default", newerAvailable: false, adoptHash: B }],
		["modified, newer: C != W, C != H_B, H_B != W (AC-16.3)", { bundledHash: B, currentHash: C, entry: entry(W) }, { status: "modified", newerAvailable: true, adoptHash: null }],
		["modified, not newer: H_B == W", { bundledHash: B, currentHash: C, entry: entry(B) }, { status: "modified", newerAvailable: false, adoptHash: null }],
		["modified, skipped: H_B in S (AC-16.4)", { bundledHash: B, currentHash: C, entry: entry(W, ["old", B]) }, { status: "modified", newerAvailable: false, adoptHash: null }],
		["modified, other hash skipped", { bundledHash: B, currentHash: C, entry: entry(W, ["old"]) }, { status: "modified", newerAvailable: true, adoptHash: null }],
		["update, skipped: no offer (AC-16.4)", { bundledHash: B, currentHash: W, entry: entry(W, [B]) }, { status: "update", newerAvailable: false, adoptHash: null }],
		["no manifest entry: modified, never overwritten", { bundledHash: B, currentHash: C, entry: undefined }, { status: "modified", newerAvailable: true, adoptHash: null }],
		["no manifest entry but equal to bundled: adopt", { bundledHash: B, currentHash: B, entry: undefined }, { status: "default", newerAvailable: false, adoptHash: B }],
	])("%s", (_, input, expected) => {
		expect(decideTemplateStatus(input)).toEqual(expected);
	});
});
