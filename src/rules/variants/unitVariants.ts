/**
 * S6 unit presentation mixing (Batch 20 / R:B2.8).
 *
 * Scans `<number><gap><unit>` through the closed lexicon in `unitLexicon.ts`.
 * Per unit it tracks symbol vs spelled-out, spacing (a non-breaking space counts
 * as spaced), symbol case and spelled-out variants; metric/imperial mixing is
 * reported only when `variants.units.systemMix` is true and as
 * `possible_inconsistency`. Ranges read the unit after the second number and
 * compound units are skipped with the limit recorded in the coverage matrix.
 */
import type { Finding } from "../../core/domain/Finding";
import {
  resolveVariants,
  type ResolvedUnitsVariants,
} from "../../core/domain/StyleProfileVariants";
import type { VariantFamilyAdapter } from "./adapter";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import {
  collectVariantTally,
  scannersForFamily,
  type VariantGroupTally,
  type VariantTally,
} from "./tally";
import type { ProfilePatch, VariantOccurrence, VariantRuleContext, VariantScanner } from "./types";
import {
  casePattern,
  isPluralSurface,
  matchSourceCase,
  MEASUREMENT_SPAN,
  UNIT_SCANNER,
  UNIT_SURFACES,
} from "./unitLexicon";

const RULE_ID = "language/variantUnits";
const CATEGORY = "language.variant.units";
const INTERNAL_PROFILE_PATH = "variants.units.internalConsistency";
const SYSTEM_PROFILE_PATH = "variants.units.systemMix";
const INTERNAL_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";

function applyCase(surface: string, target: string): string | null {
  if (target === "lower") return surface.toLowerCase();
  if (target === "upper") return surface.toUpperCase();
  if (target !== "mixed") return null;
  const lower = surface.toLowerCase();
  const candidate = `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
  return casePattern(candidate) === "mixed" ? candidate : null;
}

function renderPresentation(occurrence: VariantOccurrence, targetFormId: string) {
  const parsed = MEASUREMENT_SPAN.exec(occurrence.text);
  if (parsed === null) return { manual: "The measurement could not be read." };
  const number = parsed[1] ?? "";
  const gap = parsed[2] ?? "";
  const unitText = parsed[3] ?? "";
  const found = UNIT_SURFACES.get(unitText.toLowerCase());
  if (found === undefined) return { manual: "The unit is not in the closed unit lexicon." };
  if (targetFormId === "symbol") {
    return { text: `${number}${gap}${found.definition.symbol}`, exact: true as const };
  }
  if (targetFormId === "named") {
    const value = Number(number.replace(",", "."));
    if (value !== 1) return { manual: "Plural unit names are not rendered automatically." };
    return { text: `${number}${gap}${found.definition.named}`, exact: true as const };
  }
  return { manual: "That unit form cannot be rendered from this measurement." };
}

function renderSpacing(occurrence: VariantOccurrence, targetFormId: string) {
  const parsed = MEASUREMENT_SPAN.exec(occurrence.text);
  if (parsed === null) return { manual: "The measurement could not be read." };
  const number = parsed[1] ?? "";
  const unitText = parsed[3] ?? "";
  if (targetFormId === "spaced") return { text: `${number} ${unitText}`, exact: true as const };
  if (targetFormId === "unspaced") return { text: `${number}${unitText}`, exact: true as const };
  return { manual: "That spacing form cannot be rendered from this measurement." };
}

function renderUnitCase(occurrence: VariantOccurrence, targetFormId: string) {
  const parsed = MEASUREMENT_SPAN.exec(occurrence.text);
  if (parsed === null) return { manual: "The measurement could not be read." };
  const rendered = applyCase(parsed[3] ?? "", targetFormId);
  if (rendered === null)
    return { manual: "That case pattern cannot be rendered from this symbol." };
  return { text: `${parsed[1] ?? ""}${parsed[2] ?? ""}${rendered}`, exact: true as const };
}

function renderSpelling(occurrence: VariantOccurrence, targetFormId: string) {
  const found = UNIT_SURFACES.get(occurrence.text.toLowerCase());
  if (found === undefined) return { manual: "The unit spelling was not recognised." };
  if (found.surface.spellingForm === targetFormId) {
    return { text: occurrence.text, exact: true as const };
  }
  if (!found.definition.spellings.includes(targetFormId)) {
    return { manual: "That spelling is not in the closed unit lexicon." };
  }
  const plural = isPluralSurface(occurrence.text);
  const replacement = matchSourceCase(occurrence.text, `${targetFormId}${plural ? "s" : ""}`);
  return { text: replacement, exact: true as const };
}

function render(occurrence: VariantOccurrence, targetFormId: string) {
  if (occurrence.groupKey === "units:system") {
    return { manual: "Converting between unit systems changes the figure." };
  }
  if (occurrence.groupKey.endsWith(":spacing")) return renderSpacing(occurrence, targetFormId);
  if (occurrence.groupKey.endsWith(":case")) return renderUnitCase(occurrence, targetFormId);
  if (occurrence.groupKey.endsWith(":spelling")) return renderSpelling(occurrence, targetFormId);
  return renderPresentation(occurrence, targetFormId);
}

const FORM_LABELS: Readonly<Record<string, string>> = {
  symbol: "Unit symbol",
  named: "Unit name",
  spaced: "Spaced",
  unspaced: "Unspaced",
  lower: "lower case",
  upper: "UPPER CASE",
  mixed: "Mixed case",
  metric: "Metric",
  imperial: "Imperial",
};

function groupLabel(groupKey: string): string {
  if (groupKey === "units:system") return "Unit system";
  const unit = groupKey.split(":")[1] ?? "units";
  if (groupKey.endsWith(":spacing")) return `Unit spacing (${unit})`;
  if (groupKey.endsWith(":case")) return `Unit symbol case (${unit})`;
  if (groupKey.endsWith(":spelling")) return `Unit spelling (${unit})`;
  return `Unit form (${unit})`;
}

function unitProfilePatch(formId: string, groupKey?: string): ProfilePatch | null {
  if (groupKey === undefined || !groupKey.endsWith(":spacing")) return null;
  if (formId === "spaced") {
    return { path: ["language", "units", "valueSpacing"], value: "space" };
  }
  if (formId === "unspaced") {
    return { path: ["language", "units", "valueSpacing"], value: "tight" };
  }
  return null;
}

/** The registered units family adapter. */
export const UNIT_VARIANTS_ADAPTER: VariantFamilyAdapter = {
  family: "units",
  scanner: UNIT_SCANNER,
  profileExpectation: () => ({ mode: "silent" }),
  render,
  exactRender: false,
  formLabel: (formId) => FORM_LABELS[formId] ?? formId,
  groupLabel,
  profilePatch: unitProfilePatch,
};

function expectedFor(occurrence: VariantOccurrence, dominant: string): string | undefined {
  const rendered = render(occurrence, dominant);
  return "exact" in rendered ? rendered.text : undefined;
}

function internalGroupMessage(group: VariantGroupTally, dominant: string): string {
  if (group.groupKey.endsWith(":spacing")) {
    return `Use the document's dominant unit spacing (“${dominant}”) for this measurement.`;
  }
  if (group.groupKey.endsWith(":case")) {
    return `Write this unit symbol in the document's dominant case (“${dominant}”).`;
  }
  if (group.groupKey.endsWith(":spelling")) {
    return `Use the document's dominant spelling for this unit (“${dominant}”).`;
  }
  return `Use the document's dominant form for this unit (“${dominant}”).`;
}

function internalFindings(tally: VariantTally, settings: ResolvedUnitsVariants): Finding[] {
  if (!settings.internalConsistency) return [];
  const findings: Finding[] = [];
  tally.groups.forEach((group) => {
    if (group.family !== "units" || group.groupKey === "units:system" || group.forms.length < 2) {
      return;
    }
    const minority = minorityOccurrences(group);
    if (minority.dominant === null) return;
    const dominant = minority.dominant;
    minority.occurrences.forEach((occurrence) => {
      const expected = expectedFor(occurrence, dominant);
      findings.push(
        makeVariantFinding(occurrence, {
          ruleId: RULE_ID,
          category: CATEGORY,
          profilePath: INTERNAL_PROFILE_PATH,
          classification: "internal_inconsistency",
          message: internalGroupMessage(group, dominant),
          ...(expected === undefined ? {} : { expected }),
          correctionReason: INTERNAL_REASON,
        }),
      );
    });
  });
  return findings;
}

function systemFindings(tally: VariantTally, settings: ResolvedUnitsVariants): Finding[] {
  if (!settings.systemMix) return [];
  const group = tally.groups.find((candidate) => candidate.groupKey === "units:system");
  if (group === undefined || group.forms.length < 2) return [];
  const minority = minorityOccurrences(group);
  const targets = minority.dominant === null ? group.occurrences : minority.occurrences;
  return targets.map((occurrence) =>
    makeVariantFinding(occurrence, {
      ruleId: RULE_ID,
      category: CATEGORY,
      profilePath: SYSTEM_PROFILE_PATH,
      classification: "possible_inconsistency",
      message: "This document mixes metric and imperial units; check which system is intended.",
      correctionReason: "Converting between unit systems changes the figure.",
    }),
  );
}

/** Run the units variant rule over one rule context. */
export function findUnitVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const settings = resolveVariants(ruleContext.policy.profile).units;
  if (!settings.internalConsistency && !settings.systemMix) return [];
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "units"));
  return [...internalFindings(tally, settings), ...systemFindings(tally, settings)].sort(
    (left, right) => left.range.start - right.range.start,
  );
}
