/**
 * The demo-vault build has one path, the copy (spec 003 ADR-1): the old
 * conversion's modules and the options only the one-off migration used are
 * gone. The type checks run under `npm run typecheck`.
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { CleanContext } from "../../../scripts/demo-vault/cleanup";
import type { AdaptContext, DemoFacts } from "../../../scripts/demo-vault/config";

const DEMO_VAULT_DIR = path.resolve(__dirname, "../../../scripts/demo-vault");

/** `true` when `T` has the key `K`. */
type HasKey<T, K extends string> = K extends keyof T ? true : false;

describe("one build path", () => {
	it.each(["legacy.ts", "convert.ts"])("DB-7.1 scripts/demo-vault/ has no %s", (file) => {
		expect(existsSync(path.join(DEMO_VAULT_DIR, file))).toBe(false);
	});

	it("DB-7.1 the clean-up and the settings adaptation have no migration-only options", () => {
		const removed: readonly false[] = [
			false satisfies HasKey<CleanContext, "keepFileLinks">,
			false satisfies HasKey<CleanContext, "keepUnresolvedLinks">,
			false satisfies HasKey<CleanContext, "props">,
			false satisfies HasKey<AdaptContext, "keepReviewState">,
		];
		expect(removed).not.toContain(true);
	});

	it("DB-7.1 DemoFacts.reviewTag is always set, as the build sets it (null without a review root)", () => {
		const reviewTag: DemoFacts["reviewTag"] = null;
		const required: HasKey<DemoFacts, "reviewTag"> = true;
		false satisfies undefined extends DemoFacts["reviewTag"] ? true : false;
		expect({ reviewTag, required }).toEqual({ reviewTag: null, required: true });
	});
});
