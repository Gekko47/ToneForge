/**
 * Learn a house style from a sample, on the computer (ST-P, ADR-0195).
 *
 * It counts the same conventions the Style review counts. A form becomes a
 * choice only when the sample uses it often enough and nearly always. Anything
 * mixed is named and left unset, because a guess would be enforced later.
 *
 * No model, no network and no Word: text in, choices out.
 */
import { DocumentNodeSchema } from "../../core/domain/DocumentSnapshot";
import { createEmptyProfile, type StyleProfile } from "../../core/domain/StyleProfile";
import { markSettings, UNSETTABLE_SETTINGS } from "../../core/domain/unsetSettings";
import { applyProfilePatch, type SparseProfilePatch } from "../../core/domain/StyleProfileVariants";
import { VARIANT_ADAPTERS } from "../../rules/variants";
import { documentOnlyPolicy } from "./documentOnlyPolicy";
import { buildVariantReport } from "./variantReport";

/** Used at least this often, */
export const LEARN_MIN_USES = 3;
/** and in at least this share of the places. */
export const LEARN_MIN_SHARE = 0.8;

export interface LearnedConvention {
  readonly key: string;
  readonly label: string;
  /** The form chosen, in the words the review uses. */
  readonly form: string;
  readonly count: number;
  readonly total: number;
  readonly patches: readonly SparseProfilePatch[];
}

export interface LearnedStyle {
  readonly conventions: readonly LearnedConvention[];
  /** Conventions the sample uses both ways, so none was chosen. */
  readonly mixed: readonly string[];
}

/** Families whose first form is the British one. */
const REGIONAL_FAMILIES = new Set(["our", "re", "yse", "ll", "ence", "ogue"]);

const DATE_GROUP = "numbers:date";

/**
 * "10 to 20". The review does not offer it as a mark to change, but a writer who
 * uses it beside "10-20" has not settled on a dash, so it counts against one.
 */
const WORDED_RANGE = /\d[%\p{L}]{0,3}\s+to\s+\d/gu;
const RANGE_SETTING = "language.numbers.rangeStyle";

/** The date shapes a profile can name, by what the review calls them. */
const DATE_FORMATS: Readonly<Record<string, { id: string; format: string }>> = {
  iso: { id: "year-first", format: "YYYY-MM-DD" },
  "text-day-first": { id: "day-month-year", format: "D MMMM YYYY" },
  "day-first": { id: "dmy", format: "DD/MM/YYYY" },
  "month-first": { id: "mdy", format: "MM/DD/YYYY" },
};

function datePatch(formId: string): SparseProfilePatch | null {
  const format = DATE_FORMATS[formId];
  return format === undefined
    ? null
    : { path: ["language", "dates", "formats"], value: [{ ...format, preferred: true }] };
}

function contextFor(text: string): Parameters<typeof buildVariantReport>[0] {
  // Word gives one line for each paragraph; pasted text leaves blank ones between.
  const paragraphs = text
    .split(/[\r\n]+/u)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const fullText = paragraphs.join("\n");
  let start = 0;
  const examinedNodes = paragraphs.map((paragraph, index) => {
    const nodeId = `sample-${index}`;
    const sourceRange = { nodeId, startOffset: start, endOffset: start + paragraph.length };
    start += paragraph.length + 1;
    return DocumentNodeSchema.parse({
      nodeId,
      type: "paragraph",
      text: paragraph,
      sourcePath: `body/paragraph/${index}`,
      sourceRange,
    });
  });
  return {
    examinedNodes,
    context: { identity: { fullText, analysisText: fullText, analysisStart: 0 } },
    policy: documentOnlyPolicy(),
  };
}

interface Choice {
  readonly form: string;
  readonly patches: readonly SparseProfilePatch[];
  count: number;
}

/** Every use that bears on one setting, whichever word or unit it was seen in. */
interface Setting {
  readonly key: string;
  readonly label: string;
  readonly choices: Map<string, Choice>;
  other: number;
}

function add(setting: Setting, choice: Omit<Choice, "count">, count: number): void {
  const id = JSON.stringify(choice.patches);
  const known = setting.choices.get(id);
  if (known === undefined) setting.choices.set(id, { ...choice, count });
  else known.count += count;
}

/** "Unit spacing (kilogram)" and "Spelling (-ise): organise" are one setting each. */
function settingLabel(label: string, family: string): string {
  return family === "units"
    ? label.replace(/\s*\([^)]*\)$/u, "")
    : family === "spelling"
      ? label.replace(/:\s.*$/u, "")
      : label;
}

export function learnConventions(text: string): LearnedStyle {
  const { variantGroups } = buildVariantReport(contextFor(text), []);
  const settings = new Map<string, Setting>();
  const settingAt = (key: string, label: string): Setting => {
    const setting = settings.get(key) ?? { key, label, choices: new Map(), other: 0 };
    settings.set(key, setting);
    return setting;
  };

  variantGroups.forEach((group) => {
    const adapter = VARIANT_ADAPTERS.find((entry) => entry.family === group.family);
    const spellingFamily = group.family === "spelling" ? (group.groupKey.split(":")[1] ?? "") : "";
    const patchOf = (formId: string): SparseProfilePatch | null =>
      group.groupKey === DATE_GROUP
        ? datePatch(formId)
        : (adapter?.profilePatch?.(formId, group.groupKey) ?? null);

    group.forms.forEach((form) => {
      if (REGIONAL_FAMILIES.has(spellingFamily)) {
        const british = form.formId === "a";
        add(
          settingAt("locale", "English"),
          {
            form: british ? "British" : "American",
            patches: [
              { path: ["language", "locale"], value: british ? "en-GB" : "en-US" },
              { path: ["variants", "spelling", "enforceLocale"], value: true },
            ],
          },
          form.count,
        );
        return;
      }
      const patches = group.forms.map((entry) => patchOf(entry.formId));
      const known = patches.find((entry) => entry !== null);
      if (known === undefined || known === null) return;
      const setting = settingAt(known.path.join("."), settingLabel(group.label, group.family));
      const patch = patchOf(form.formId);
      if (patch !== null) add(setting, { form: form.label, patches: [patch] }, form.count);
      // A form no setting can express still counts against the others.
      else setting.other += form.count;
    });
  });

  const ranges = settings.get(RANGE_SETTING);
  if (ranges !== undefined) ranges.other += text.match(WORDED_RANGE)?.length ?? 0;

  const conventions: LearnedConvention[] = [];
  const mixed: string[] = [];
  settings.forEach(({ key, label, choices, other }) => {
    const ranked = [...choices.values()].sort((left, right) => right.count - left.count);
    const leader = ranked[0];
    const total = ranked.reduce((sum, choice) => sum + choice.count, other);
    if (leader === undefined || total < LEARN_MIN_USES) return;
    if (leader.count / total < LEARN_MIN_SHARE) {
      mixed.push(label);
      return;
    }
    const { form, patches, count } = leader;
    conventions.push({ key, label, form, count, total, patches });
  });
  return { conventions, mixed };
}

/**
 * A profile that insists on nothing the sample did not show.
 *
 * The ordinary defaults would flag "£8.2 million" or a tab in the very document
 * the style was learned from. Keeping a choice sets it.
 */
export function createLearnedBase(name: string): StyleProfile {
  const blank = createEmptyProfile(name);
  const { numbers, currency } = blank.language;
  const quiet: StyleProfile = {
    ...blank,
    typography: { ...blank.typography, flagTabs: false, nonBreakingSpace: "preserve" },
    language: {
      ...blank.language,
      numbers: { ...numbers, negativeNumber: "asWritten", rangeStyle: "asWritten" },
      currency: { ...currency, magnitude: "asWritten" },
    },
  };
  return markSettings(quiet, UNSETTABLE_SETTINGS, false);
}

/** Put the kept choices into a profile. */
export function applyLearned(
  profile: StyleProfile,
  kept: readonly LearnedConvention[],
): StyleProfile {
  return kept
    .flatMap((convention) => convention.patches)
    .reduce<StyleProfile>((current, patch) => applyProfilePatch(current, patch), profile);
}
