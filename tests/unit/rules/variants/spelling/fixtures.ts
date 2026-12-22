import {
  createEmptyProfile,
  StyleProfileSchema,
} from "../../../../../src/core/domain/StyleProfile";
import type { SpellingFamily } from "../../../../../src/core/domain/StyleProfileVariants";
import { SPELLING_SCANNER } from "../../../../../src/rules/variants";
import { findSpellingVariantIssues } from "../../../../../src/rules/variants/spelling/findSpellingVariants";
import { makeNode, makeRuleContext } from "../fixtures";

export interface NodeSpec {
  readonly text: string;
  readonly includedInGovernance?: boolean;
}

export interface SpellingOptions {
  readonly internalConsistency?: boolean;
  readonly enforceLocale?: boolean;
  readonly exceptions?: string[];
  readonly preferred?: Partial<Record<SpellingFamily, "a" | "b">>;
}

export interface RunOptions {
  readonly spelling?: SpellingOptions;
  readonly language?: Record<string, unknown>;
}

export function profileFor(options: RunOptions = {}) {
  const base = createEmptyProfile("Spelling variants");
  return StyleProfileSchema.parse({
    ...base,
    ...(options.language === undefined
      ? {}
      : { language: { ...base.language, ...options.language } }),
    ...(options.spelling === undefined ? {} : { variants: { spelling: options.spelling } }),
  });
}

export function buildRuleContext(specs: readonly NodeSpec[] | string, options: RunOptions = {}) {
  const list: readonly NodeSpec[] = typeof specs === "string" ? [{ text: specs }] : specs;
  let offset = 0;
  const nodes = list.map((spec, index) => {
    const node = makeNode(spec.text, offset, {
      nodeId: `spelling-${index}`,
      ...(spec.includedInGovernance === undefined
        ? {}
        : { includedInGovernance: spec.includedInGovernance }),
    });
    offset += spec.text.length + 1;
    return node;
  });
  const fullText = list.map((spec) => spec.text).join("\n");
  return makeRuleContext({ nodes, fullText, profile: profileFor(options) });
}

export function run(specs: readonly NodeSpec[] | string, options: RunOptions = {}) {
  return findSpellingVariantIssues(buildRuleContext(specs, options), [SPELLING_SCANNER]);
}
