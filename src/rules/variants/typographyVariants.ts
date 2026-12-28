/**
 * S4 punctuation and typography mixing plus S4b serial comma (Batch 22).
 *
 * Policy-owned groups (double quotes, apostrophes, ellipsis) surface only as
 * group summaries; the profile policy rule owns their occurrence findings
 * (R §5.1.4 rule 2). The remaining typography groups have no owning profile
 * field and report internal mixing. Serial comma is report-only: `unspecified`
 * yields possible inconsistencies when both forms occur at least twice; an
 * explicit `serial`/`nonSerial` preference yields policy violations, with no
 * planner entry or automatic correction.
 */
import { isUnset, type UnsettableSetting } from "../../core/domain/unsetSettings";
import type { Finding } from "../../core/domain/Finding";
import {
  resolveVariants,
  type SerialCommaPreference,
} from "../../core/domain/StyleProfileVariants";
import type { VariantFamilyAdapter } from "./adapter";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import { variantSafeBatchKey } from "./groupSummary";
import {
  collectVariantTally,
  scannersForFamily,
  type VariantGroupTally,
  type VariantTally,
} from "./tally";
import type {
  ProfilePatch,
  VariantOccurrence,
  VariantProfileExpectation,
  VariantRuleContext,
  VariantRulePolicyView,
  VariantScanner,
} from "./types";
import { SERIAL_COMMA_GROUP } from "./serialComma";
import {
  APOSTROPHES,
  CURLY_APOSTROPHE,
  CURLY_DOUBLE_CLOSE,
  CURLY_DOUBLE_OPEN,
  DASH_ROLE,
  DOUBLE_QUOTES,
  ELLIPSIS,
  ELLIPSIS_CHAR,
  EM_DASH,
  EM_DASH_SPACING,
  EN_DASH,
  OUTER_QUOTES,
  STRAIGHT_APOSTROPHE,
  STRAIGHT_DOUBLE,
  TYPOGRAPHY_SCANNER,
} from "./typographyScanner";

const RULE_ID = "language/variantTypography";
const CATEGORY = "language.variant.typography";
const PROFILE_PATH = "typography.doubleQuotes";
/** Quote, apostrophe, ellipsis, dash and dash-spacing renders are lossless token swaps. */
function typographyGroupExact(groupKey: string): boolean {
  return groupKey !== OUTER_QUOTES && groupKey !== SERIAL_COMMA_GROUP;
}
const SERIAL_RULE_ID = "language/variantSerialComma";
const SERIAL_CATEGORY = "language.variant.punctuation.serialComma";
const SERIAL_PROFILE_PATH = "variants.punctuation.serialComma";
const INTERNAL_REASON =
  "The document's dominant form is a suggestion for review, not a correction this check applies.";
const SERIAL_REASON =
  "Whether a series takes a serial comma is the author's decision; this check reports the pattern only.";
const SERIAL_POLICY_REASON =
  "Serial comma changes are not applied automatically; edit the series in Word.";

type RenderResult = { text: string; exact: true } | { manual: string };

function renderDoubleQuote(occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (targetFormId === "straight") return { text: STRAIGHT_DOUBLE, exact: true };
  if (targetFormId !== "curly") return { manual: "That quote form cannot be rendered." };
  if (occurrence.formId === "curly") return { text: occurrence.text, exact: true };
  const before = occurrence.prevChar ?? "";
  const closing = /[\p{L}\p{N}.,;:!?)”’"']/u.test(before);
  return { text: closing ? CURLY_DOUBLE_CLOSE : CURLY_DOUBLE_OPEN, exact: true };
}

function renderApostrophe(_occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (targetFormId === "straight") return { text: STRAIGHT_APOSTROPHE, exact: true };
  if (targetFormId === "curly") return { text: CURLY_APOSTROPHE, exact: true };
  return { manual: "That apostrophe form cannot be rendered." };
}

const ELLIPSIS_TEXT: Readonly<Record<string, string>> = {
  ellipsis: ELLIPSIS_CHAR,
  "three-dots": "...",
  "spaced-dots": ". . .",
};

function renderEllipsisText(occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  const text = ELLIPSIS_TEXT[targetFormId];
  if (text === undefined) return { manual: "That ellipsis form cannot be rendered." };
  if (occurrence.formId === targetFormId) return { text: occurrence.text, exact: true };
  return { text, exact: true };
}

const DASH_TEXT: Readonly<Record<string, string>> = {
  hyphen: "-",
  "en-dash": EN_DASH,
  "em-dash": EM_DASH,
};

function renderDash(_occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  const text = DASH_TEXT[targetFormId];
  if (text === undefined) return { manual: "That dash form cannot be rendered." };
  return { text, exact: true };
}

function renderEmDashSpacing(_occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (targetFormId === "spaced") return { text: ` ${EM_DASH} `, exact: true };
  if (targetFormId === "unspaced") return { text: EM_DASH, exact: true };
  return { manual: "That em-dash spacing cannot be rendered." };
}

function render(occurrence: VariantOccurrence, targetFormId: string): RenderResult {
  if (occurrence.groupKey === DOUBLE_QUOTES) return renderDoubleQuote(occurrence, targetFormId);
  if (occurrence.groupKey === APOSTROPHES) return renderApostrophe(occurrence, targetFormId);
  if (occurrence.groupKey === ELLIPSIS) return renderEllipsisText(occurrence, targetFormId);
  if (occurrence.groupKey === DASH_ROLE) return renderDash(occurrence, targetFormId);
  if (occurrence.groupKey === EM_DASH_SPACING) return renderEmDashSpacing(occurrence, targetFormId);
  if (occurrence.groupKey === OUTER_QUOTES) {
    return {
      manual: "Changing between single and double quotation marks changes nesting.",
    };
  }
  if (occurrence.groupKey === SERIAL_COMMA_GROUP) {
    return { manual: "Serial comma changes are not applied automatically." };
  }
  return { manual: "That typography form cannot be rendered from this occurrence." };
}

const FORM_LABELS: Readonly<Record<string, string>> = {
  straight: "Straight",
  curly: "Curly",
  single: "Single quotation marks",
  double: "Double quotation marks",
  hyphen: "Hyphen",
  "en-dash": "En dash",
  "em-dash": "Em dash",
  ellipsis: "Ellipsis character",
  "three-dots": "Three dots",
  "spaced-dots": "Spaced dots",
  spaced: "Spaced",
  unspaced: "Unspaced",
  serial: "Serial comma",
  nonSerial: "No serial comma",
};

const GROUP_LABELS: Readonly<Record<string, string>> = {
  [DOUBLE_QUOTES]: "Double quotation marks",
  [APOSTROPHES]: "Word-internal apostrophes",
  [OUTER_QUOTES]: "Outer quotation marks",
  [DASH_ROLE]: "Dash style",
  [EM_DASH_SPACING]: "Em dash spacing",
  [ELLIPSIS]: "Ellipsis form",
  [SERIAL_COMMA_GROUP]: "Serial comma",
};

const UNSETTABLE_GROUPS: Readonly<Record<string, UnsettableSetting>> = {
  [DOUBLE_QUOTES]: "typography.doubleQuotes",
  [APOSTROPHES]: "typography.apostrophes",
  [ELLIPSIS]: "typography.ellipsis",
};

function typographyExpectation(
  policy: VariantRulePolicyView,
  groupKey?: string,
): VariantProfileExpectation {
  if (policy.profileFree === true) return { mode: "silent" };
  const setting = groupKey === undefined ? undefined : UNSETTABLE_GROUPS[groupKey];
  if (setting !== undefined && isUnset(policy.profile, setting)) return { mode: "silent" };
  if (groupKey === DOUBLE_QUOTES) {
    return { mode: "single", formId: policy.typography.doubleQuotes };
  }
  if (groupKey === APOSTROPHES) {
    return { mode: "single", formId: policy.typography.apostrophes };
  }
  if (groupKey === ELLIPSIS) {
    return { mode: "single", formId: policy.typography.ellipsis };
  }
  if (groupKey === SERIAL_COMMA_GROUP) {
    const preference: SerialCommaPreference = resolveVariants(policy.profile).punctuation
      .serialComma;
    return preference === "serial" || preference === "nonSerial"
      ? { mode: "single", formId: preference }
      : { mode: "silent" };
  }
  return { mode: "silent" };
}

const TYPOGRAPHY_PATCHES: Readonly<Record<string, Readonly<Record<string, ProfilePatch>>>> = {
  [DOUBLE_QUOTES]: {
    straight: { path: ["typography", "doubleQuotes"], value: "straight" },
    curly: { path: ["typography", "doubleQuotes"], value: "curly" },
  },
  [APOSTROPHES]: {
    straight: { path: ["typography", "apostrophes"], value: "straight" },
    curly: { path: ["typography", "apostrophes"], value: "curly" },
  },
  [ELLIPSIS]: {
    ellipsis: { path: ["typography", "ellipsis"], value: "ellipsis" },
    "three-dots": { path: ["typography", "ellipsis"], value: "three-dots" },
    "spaced-dots": { path: ["typography", "ellipsis"], value: "spaced-dots" },
  },
  [SERIAL_COMMA_GROUP]: {
    serial: { path: ["variants", "punctuation", "serialComma"], value: "serial" },
    nonSerial: { path: ["variants", "punctuation", "serialComma"], value: "nonSerial" },
  },
};

function typographyProfilePatch(formId: string, groupKey?: string): ProfilePatch | null {
  if (groupKey === undefined) return null;
  return TYPOGRAPHY_PATCHES[groupKey]?.[formId] ?? null;
}

/** The registered typography family adapter (including serial comma). */
export const TYPOGRAPHY_ADAPTER: VariantFamilyAdapter = {
  family: "typography",
  scanner: TYPOGRAPHY_SCANNER,
  profileExpectation: typographyExpectation,
  render,
  exactRender: false,
  exactRenderForGroup: typographyGroupExact,
  formLabel: (formId) => FORM_LABELS[formId] ?? formId,
  groupLabel: (groupKey) => GROUP_LABELS[groupKey] ?? groupKey,
  profilePatch: typographyProfilePatch,
};

function expectedFor(occurrence: VariantOccurrence, dominant: string): string | undefined {
  const rendered = render(occurrence, dominant);
  return "exact" in rendered ? rendered.text : undefined;
}

function typographyMessage(groupKey: string, dominant: string): string {
  if (groupKey === OUTER_QUOTES) {
    const dominantLabel = dominant === "double" ? "double" : "single";
    return `This quotation uses ${dominant === "double" ? "single" : "double"} outer quotation marks while the document mostly uses ${dominantLabel}.`;
  }
  if (groupKey === DASH_ROLE) {
    return "This dash differs from the document's dominant dash style.";
  }
  if (groupKey === EM_DASH_SPACING) {
    return "This em dash spacing differs from the document's dominant style.";
  }
  return "This typography form differs from the document's dominant form.";
}

function internalFindings(tally: VariantTally, policy: VariantRulePolicyView): Finding[] {
  const findings: Finding[] = [];
  tally.groups.forEach((group) => {
    if (group.family !== "typography" || group.groupKey === SERIAL_COMMA_GROUP) return;
    if (group.forms.length < 2) return;
    if (typographyExpectation(policy, group.groupKey).mode !== "silent") return;
    const minority = minorityOccurrences(group);
    if (minority.dominant === null) return;
    const dominant = minority.dominant;
    minority.occurrences.forEach((occurrence) => {
      const expected = expectedFor(occurrence, dominant);
      const safeBatchKey = variantSafeBatchKey({
        family: "typography",
        groupKey: group.groupKey,
        targetFormId: dominant,
        classification: "internal_inconsistency",
        rendersExactly: typographyGroupExact(group.groupKey) && expected !== undefined,
      });
      findings.push(
        makeVariantFinding(occurrence, {
          ruleId: RULE_ID,
          category: CATEGORY,
          profilePath: PROFILE_PATH,
          classification: "internal_inconsistency",
          message: typographyMessage(group.groupKey, dominant),
          ...(expected === undefined ? {} : { expected }),
          ...(safeBatchKey === undefined ? {} : { safeBatchKey }),
          correctionReason: INTERNAL_REASON,
        }),
      );
    });
  });
  return findings;
}

/** Run the typography mixing rule over one rule context. */
export function findTypographyVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "typography"));
  return internalFindings(tally, ruleContext.policy).sort(
    (left, right) => left.range.start - right.range.start,
  );
}

function serialFindings(tally: VariantTally, preference: SerialCommaPreference): Finding[] {
  const group: VariantGroupTally | undefined = tally.groups.find(
    (candidate) => candidate.family === "typography" && candidate.groupKey === SERIAL_COMMA_GROUP,
  );
  if (group === undefined || group.forms.length === 0) return [];
  if (preference === "unspecified") {
    if (group.forms.length < 2) return [];
    if (!group.forms.every((form) => form.count >= 2)) return [];
    const minority = minorityOccurrences(group);
    if (minority.dominant === null) return [];
    return minority.occurrences.map((occurrence) =>
      makeVariantFinding(occurrence, {
        ruleId: SERIAL_RULE_ID,
        category: SERIAL_CATEGORY,
        profilePath: SERIAL_PROFILE_PATH,
        classification: "possible_inconsistency",
        message: "This series uses a different serial-comma style from the document's majority.",
        correctionReason: SERIAL_REASON,
      }),
    );
  }
  const expectedForm = preference === "serial" ? "serial" : "nonSerial";
  const expectedLabel = preference === "serial" ? "a serial comma" : "no serial comma";
  return group.occurrences
    .filter((occurrence) => occurrence.formId !== expectedForm)
    .map((occurrence) =>
      makeVariantFinding(occurrence, {
        ruleId: SERIAL_RULE_ID,
        category: SERIAL_CATEGORY,
        profilePath: SERIAL_PROFILE_PATH,
        classification: "policy_violation",
        message: `This series does not use ${expectedLabel}, as your profile expects.`,
        correctionReason: SERIAL_POLICY_REASON,
      }),
    );
}

/** Run the report-only serial-comma rule over one rule context. */
export function findSerialCommaVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  const preference = resolveVariants(ruleContext.policy.profile).punctuation.serialComma;
  const tally = collectVariantTally(ruleContext, scannersForFamily(scanners, "typography"));
  return serialFindings(tally, preference).sort(
    (left, right) => left.range.start - right.range.start,
  );
}
