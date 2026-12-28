/**
 * Variant kit types (Batch 18 / R:B2.1).
 *
 * Pure contracts only: a family name, the scanner/emit shape, occurrence and
 * expectation shapes, and the optional adapter patch descriptor. No Office,
 * AI, analysis or UI import — `src/rules/**` is deterministic.
 */
import { z } from "zod";
import { VARIANT_FAMILIES, type VariantFamily } from "../../shared/utils/variantKey";
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../../core/domain/GovernanceProfile";
import type { StyleProfileVariants } from "../../core/domain/StyleProfileVariants";

export type { VariantFamily };
export { VARIANT_FAMILIES };

/** Runtime family enum; the closed list is owned by `shared/utils/variantKey`. */
export const VariantFamilySchema = z.enum(VARIANT_FAMILIES);

/** Why an occurrence is excluded from dominance and never becomes a finding. */
export const VARIANT_EXEMPTION_REASONS = [
  "protected",
  "configuredException",
  "quoted",
  "url",
  "email",
  "code",
  "properName",
] as const;
export type ExemptionReason = (typeof VARIANT_EXEMPTION_REASONS)[number];

/** Group-level statuses from R §5.1.1 / D5. */
export const VARIANT_GROUP_STATUSES = [
  "consistent",
  "mixed",
  "profile_conflict",
  "no_dominant",
] as const;
export type VariantGroupStatus = (typeof VARIANT_GROUP_STATUSES)[number];

export const VariantGroupStatusSchema = z.enum(VARIANT_GROUP_STATUSES);

/** Explicit profile expectation: silence is a mode, never inferred from null. */
export const VariantProfileExpectationSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("silent") }),
  z.object({ mode: z.literal("single"), formId: z.string().trim().min(1) }),
  z.object({
    mode: z.literal("one_of"),
    formIds: z.array(z.string().trim().min(1)).min(1),
  }),
]);
export type VariantProfileExpectation = z.infer<typeof VariantProfileExpectationSchema>;

/** A form a family can report (id plus human-facing label). */
export interface VariantForm {
  readonly formId: string;
  readonly label: string;
}

/** Per-hit exemption overrides for contexts such as a quoted term definition. */
export interface VariantScannerHitOptions {
  /** The hit is itself inside a quotation (a definition) and still counts. */
  readonly skipQuotedExemption?: boolean;
  /** The hit is itself a URL/DOI form this family compares (Batch 29). */
  readonly skipUrlExemption?: boolean;
}

/**
 * One scanner hit before mapping into document offsets.
 *
 * Node-local offsets are relative to `node.text`; the tally owns mapping and
 * validation, so scanner caches never hold document offsets.
 */
export interface VariantScannerHit {
  readonly groupKey: string;
  readonly formId: string;
  readonly start: number;
  readonly end: number;
  readonly options?: VariantScannerHitOptions | undefined;
}

/** A scanner emits node-local offsets for one family. */
export interface VariantScanner {
  readonly family: VariantFamily;
  scan(
    text: string,
    emit: (
      groupKey: string,
      formId: string,
      start: number,
      end: number,
      options?: VariantScannerHitOptions,
    ) => void,
  ): void;
  /**
   * Optional one-pass document scanner for families whose occurrences depend on
   * document context (definitions, heading level, sentence position). When
   * present the tally calls it once instead of `scan` per node.
   */
  scanDocument?(
    ruleContext: VariantTallyContext,
    emit: (
      nodeIndex: number,
      groupKey: string,
      formId: string,
      start: number,
      end: number,
      options?: VariantScannerHitOptions,
    ) => void,
  ): void;
}

/** One mapped occurrence; document offsets are absolute in the review view. */
export interface VariantOccurrence {
  readonly nodeId: string;
  readonly nodeStart: number;
  readonly nodeEnd: number;
  readonly documentStart: number;
  readonly documentEnd: number;
  readonly text: string;
  readonly formId: string;
  readonly groupKey: string;
  readonly family: VariantFamily;
  readonly exempt?: ExemptionReason | undefined;
  /**
   * The node character immediately before the occurrence, when one exists.
   * Scanners never have to widen the emit signature for it and the tally
   * derives it from the node text; adapters use it for quote orientation.
   */
  readonly prevChar?: string | undefined;
  /** In a caption or between quotation marks: reported on but never changed. */
  readonly readOnly?: boolean | undefined;
}

/** Runtime shape of a reported occurrence; additive on the deterministic report. */
export const VariantOccurrenceSchema = z
  .object({
    nodeId: z.string().trim().min(1),
    nodeStart: z.number().int().nonnegative(),
    nodeEnd: z.number().int().nonnegative(),
    documentStart: z.number().int().nonnegative(),
    documentEnd: z.number().int().nonnegative(),
    text: z.string(),
    formId: z.string().trim().min(1),
    groupKey: z.string().trim().min(1),
    family: VariantFamilySchema,
    exempt: z.enum(VARIANT_EXEMPTION_REASONS).optional(),
    prevChar: z.string().optional(),
    readOnly: z.boolean().optional(),
  })
  .strict();

/** The minimal rule-context shape the tally needs (structurally compatible). */
export interface VariantTallyContext {
  /** Whose quotations are protected; without it, all of them are. */
  readonly policy?: VariantRulePolicyView | undefined;
  readonly context: {
    readonly identity: {
      readonly fullText: string;
      readonly analysisText: string;
      readonly analysisStart: number;
    };
    /** Present when the host supplied paragraph styles (heading levels). */
    readonly formatting?:
      | {
          readonly paragraphs: readonly {
            readonly nodeId?: string | undefined;
            readonly styleName?: string | undefined;
          }[];
        }
      | undefined;
  };
  readonly examinedNodes: readonly DocumentNode[];
}

/** The minimal resolved-policy view a variant rule body or adapter reads. */
export interface VariantRulePolicyView {
  readonly governance?: GovernanceProfile | undefined;
  /**
   * True only for the transient document-only policy (Batch 13 / D5). When set,
   * family expectation adapters return `{ mode: "silent" }` instead of reading
   * schema defaults off the synthetic profile as explicit preferences.
   */
  readonly profileFree?: boolean | undefined;
  /** The resolved language section, when the policy carries one. */
  readonly language?:
    | {
        readonly numbers?:
          | {
              readonly rangeStyle?: "enDash" | "hyphen" | "to" | "asWritten" | undefined;
            }
          | undefined;
      }
    | undefined;
  readonly profile: {
    readonly unset?: readonly string[] | undefined;
    readonly variants?: StyleProfileVariants | undefined;
    readonly language?:
      | {
          readonly locale?: string | undefined;
          readonly capitalisation?:
            | {
                readonly properNouns?: readonly string[] | undefined;
                readonly prohibitedCapitalised?: readonly string[] | undefined;
                readonly headingCase?: "sentence" | "title" | "upper" | undefined;
              }
            | undefined;
          readonly abbreviations?:
            | {
                readonly approved?: Readonly<Record<string, string>> | undefined;
                readonly preferredExpanded?: Readonly<Record<string, string>> | undefined;
                readonly requireFirstUseExpansion?: boolean | undefined;
                readonly prohibitedVariants?: readonly string[] | undefined;
                readonly punctuation?: "dotted" | "undotted" | undefined;
              }
            | undefined;
        }
      | undefined;
  };
  readonly typography: {
    readonly doubleQuotes: "curly" | "straight";
    readonly apostrophes: "curly" | "straight";
    readonly ellipsis: "ellipsis" | "three-dots" | "spaced-dots";
  };
}

/** The minimal rule-context shape a variant rule body reads (structurally compatible). */
export interface VariantRuleContext extends VariantTallyContext {
  readonly policy: VariantRulePolicyView;
}

/** A deterministic profile patch proposed by `update_profile` (Batch 26). */
export interface ProfilePatch {
  readonly path: readonly string[];
  readonly value: unknown;
  /** Put the value in the list at `path`, and keep what is there. */
  readonly add?: true;
}
export type VariantProfilePatch = ProfilePatch;
