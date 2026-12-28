/**
 * S9 configured usage conventions (Batch 30 / R:B2.11).
 *
 * Every toggle defaults to `unspecified`, so the rule is inert until a profile
 * explicitly chooses `avoid`; `allow` is an explicit no-op. The shared variant
 * tally supplies the duplicate-free node mapping and the quoted/protected/URL
 * exemptions. Contracting and first-person findings are policy violations;
 * fragment and passive findings are `possible_inconsistency`, report-only
 * heuristics.
 *
 * Closed heuristics and limits (see `tests/unit/rules/variants/usageConventions.test.ts`):
 * - contractions match the closed apostrophe list below;
 * - fragments cover only `listItem` and `heading` nodes, skipping more than 12
 *   words and treating any word ending `-ed`/`-ing` or in the closed verb set as
 *   finite, so unlisted verbs err toward silence;
 * - passive covers only a form of `be` (or an `-s` contraction), an optional
 *   `-ly` adverb, and a closed irregular participle; regular `-ed` participles,
 *   modal passives and non-adjacent participles are not detected.
 */
import type { DeterministicClassification, Finding } from "../../core/domain/Finding";
import { resolveVariants } from "../../core/domain/StyleProfileVariants";
import { makeVariantFinding } from "./findingWriter";
import { collectVariantTally } from "./tally";
import type { VariantRuleContext, VariantScanner, VariantTallyContext } from "./types";

const RULE_ID = "language/usageConventions";
const CATEGORY = "language.variant.usage";
const POLICY_REASON = "Usage conventions are report-only; edit the wording in Word.";
const HEURISTIC_REASON =
  "Fragment and passive detection are heuristics and report-only; review the wording in Word.";

export const USAGE_GROUP = {
  contractions: "usage:contractions",
  firstPerson: "usage:first-person",
  fragmentsInLists: "usage:fragments-in-lists",
  passive: "usage:passive",
} as const;

const CONTRACTION_RE =
  /\b(?:i['’]m|i['’]ve|i['’]ll|i['’]d|you['’]re|you['’]ve|you['’]ll|you['’]d|he['’]s|he['’]ll|he['’]d|she['’]s|she['’]ll|she['’]d|it['’]s|it['’]ll|it['’]d|we['’]re|we['’]ve|we['’]ll|we['’]d|they['’]re|they['’]ve|they['’]ll|they['’]d|that['’]s|that['’]ll|that['’]d|there['’]s|there['’]ll|there['’]d|who['’]s(?! who\b)|who['’]ll|who['’]d|what['’]s|what['’]ll|what['’]d|where['’]s|where['’]d|when['’]s|when['’]d|why['’]s|why['’]d|how['’]s|how['’]d|let['’]s|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|don['’]t|doesn['’]t|didn['’]t|haven['’]t|hasn['’]t|hadn['’]t|won['’]t|wouldn['’]t|shan['’]t|shouldn['’]t|can['’]t|couldn['’]t|mightn['’]t|mustn['’]t|needn['’]t|daren['’]t|oughtn['’]t)\b/giu;
const FIRST_PERSON_RE =
  /\b(?:I|we|We|us|Us|our|Our|ours|Ours|ourselves|Ourselves|me|Me|my|My|mine|Mine|myself|Myself)(?!['’])\b/gu;

const IRREGULAR_PARTICIPLES = [
  "become",
  "begun",
  "bent",
  "broken",
  "brought",
  "built",
  "bought",
  "caught",
  "chosen",
  "come",
  "cut",
  "done",
  "drawn",
  "driven",
  "eaten",
  "fallen",
  "felt",
  "fought",
  "found",
  "forgotten",
  "given",
  "gone",
  "grown",
  "heard",
  "held",
  "hidden",
  "hit",
  "kept",
  "known",
  "laid",
  "led",
  "left",
  "lent",
  "let",
  "lost",
  "made",
  "meant",
  "met",
  "paid",
  "put",
  "read",
  "ridden",
  "risen",
  "run",
  "said",
  "seen",
  "sent",
  "set",
  "shaken",
  "shown",
  "shut",
  "sung",
  "sunk",
  "sat",
  "slept",
  "sold",
  "spent",
  "spoken",
  "stood",
  "struck",
  "sworn",
  "taught",
  "thought",
  "thrown",
  "told",
  "understood",
  "woken",
  "won",
  "worn",
  "written",
] as const;

const PASSIVE_RE = new RegExp(
  `\\b(?:(?:am|is|are|was|were|be|been|being|isn['’]t|aren['’]t|wasn['’]t|weren['’]t)|(?:it|that|there|he|she|what|who)['’]s)\\s+(?:[a-z]+ly\\s+)?(?:${IRREGULAR_PARTICIPLES.join("|")})\\b`,
  "giu",
);

const COMMON_VERBS = [
  "add",
  "allow",
  "apply",
  "assess",
  "avoid",
  "build",
  "check",
  "choose",
  "click",
  "compare",
  "complete",
  "confirm",
  "consider",
  "contact",
  "continue",
  "create",
  "define",
  "delete",
  "describe",
  "determine",
  "discuss",
  "edit",
  "ensure",
  "enter",
  "evaluate",
  "explain",
  "find",
  "follow",
  "give",
  "identify",
  "include",
  "install",
  "keep",
  "list",
  "make",
  "note",
  "open",
  "prepare",
  "provide",
  "read",
  "record",
  "remove",
  "report",
  "review",
  "run",
  "save",
  "select",
  "send",
  "set",
  "show",
  "start",
  "stop",
  "submit",
  "take",
  "update",
  "use",
  "verify",
  "write",
] as const;

const AUXILIARIES = [
  "am",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "can",
  "could",
  "will",
  "would",
  "shall",
  "should",
  "may",
  "might",
  "must",
  "ought",
] as const;

const FINITE_VERBS: ReadonlySet<string> = (() => {
  const verbs = new Set<string>([...AUXILIARIES]);
  COMMON_VERBS.forEach((verb) => {
    verbs.add(verb);
    verbs.add(verb.endsWith("e") ? `${verb}d` : `${verb}ed`);
    verbs.add(verb.endsWith("e") ? `${verb.slice(0, -1)}ing` : `${verb}ing`);
    verbs.add(
      verb.endsWith("y") ? `${verb.slice(0, -1)}ies` : `${verb}${verb.endsWith("s") ? "es" : "s"}`,
    );
  });
  return verbs;
})();

const FRAGMENT_MAX_WORDS = 12;
const LIST_MARKER_RE = /^(?:\(?\d+[.)]|\(?[a-zA-Z][.)]|[-*•–—])\s+/u;
const WORD_RE = /[\p{L}][\p{L}'’]*/gu;

function hasFiniteVerb(content: string): boolean {
  const words = content.match(WORD_RE) ?? [];
  if (words.length > FRAGMENT_MAX_WORDS) return true;
  return words.some((word) => {
    const lower = word.toLowerCase();
    if (FINITE_VERBS.has(lower)) return true;
    if (lower.length > 4 && lower.endsWith("ing")) return true;
    return lower.length > 3 && lower.endsWith("ed");
  });
}

function fragmentSpan(text: string): { readonly start: number; readonly end: number } | null {
  const start = text.search(/\S/u);
  if (start < 0) return null;
  const end = text.trimEnd().length;
  if (end <= start) return null;
  const content = text.slice(start, end).replace(LIST_MARKER_RE, "").trim();
  const words = content.match(WORD_RE) ?? [];
  if (words.length === 0 || hasFiniteVerb(content)) return null;
  return { start, end };
}

type TextEmit = (groupKey: string, formId: string, start: number, end: number) => void;

function emitMatches(
  text: string,
  pattern: RegExp,
  groupKey: string,
  formId: string,
  emit: TextEmit,
): void {
  [...text.matchAll(pattern)].forEach((found) => {
    const start = found.index;
    if (start === undefined || found[0].length === 0) return;
    emit(groupKey, formId, start, start + found[0].length);
  });
}

/** "Update: What's the Latest Trend" is the title of something, not the author's sentence. */
function isInTitle(text: string, start: number, end: number): boolean {
  return (
    /^(?!I['’])\p{Lu}/u.test(text.slice(start, end)) &&
    /[\p{L},:]\s$/u.test(text.slice(0, start)) &&
    /^\s+(?:(?:a|an|the)\s+)?\p{Lu}/u.test(text.slice(end))
  );
}

function scanText(text: string, emit: TextEmit): void {
  emitMatches(
    text,
    CONTRACTION_RE,
    USAGE_GROUP.contractions,
    "contraction",
    (group, form, from, to) => {
      if (!isInTitle(text, from, to)) emit(group, form, from, to);
    },
  );
  emitMatches(text, FIRST_PERSON_RE, USAGE_GROUP.firstPerson, "first-person", emit);
  emitMatches(text, PASSIVE_RE, USAGE_GROUP.passive, "passive", emit);
}

/** The configured-usage scanner; it reads node type only for fragment checks. */
export const USAGE_SCANNER: VariantScanner = {
  family: "usage",
  scan(text, emit) {
    scanText(text, emit);
  },
  scanDocument(ruleContext: VariantTallyContext, emit) {
    ruleContext.examinedNodes.forEach((node, nodeIndex) => {
      const text = node.text ?? "";
      if (text.length === 0) return;
      scanText(text, (groupKey, formId, start, end) =>
        emit(nodeIndex, groupKey, formId, start, end),
      );
      if (node.type !== "heading" && node.type !== "listItem") return;
      const span = fragmentSpan(text);
      if (span === null) return;
      emit(
        nodeIndex,
        USAGE_GROUP.fragmentsInLists,
        node.type === "heading" ? "heading" : "listItem",
        span.start,
        span.end,
      );
    });
  },
};

const USAGE_SCANNERS: readonly VariantScanner[] = [USAGE_SCANNER];

interface UsageGroupConfig {
  readonly setting: "contractions" | "firstPerson" | "fragmentsInLists" | "passive";
  readonly profilePath: string;
  readonly classification: DeterministicClassification;
  readonly correctionReason: string;
}

const USAGE_CONFIG: Readonly<Record<string, UsageGroupConfig>> = {
  [USAGE_GROUP.contractions]: {
    setting: "contractions",
    profilePath: "variants.usage.contractions",
    classification: "policy_violation",
    correctionReason: POLICY_REASON,
  },
  [USAGE_GROUP.firstPerson]: {
    setting: "firstPerson",
    profilePath: "variants.usage.firstPerson",
    classification: "policy_violation",
    correctionReason: POLICY_REASON,
  },
  [USAGE_GROUP.fragmentsInLists]: {
    setting: "fragmentsInLists",
    profilePath: "variants.usage.fragmentsInLists",
    classification: "possible_inconsistency",
    correctionReason: HEURISTIC_REASON,
  },
  [USAGE_GROUP.passive]: {
    setting: "passive",
    profilePath: "variants.usage.passive",
    classification: "possible_inconsistency",
    correctionReason: HEURISTIC_REASON,
  },
};

function messageFor(groupKey: string, formId: string): string {
  switch (groupKey) {
    case USAGE_GROUP.contractions:
      return "This contraction is used where your profile avoids contractions.";
    case USAGE_GROUP.firstPerson:
      return "This first-person pronoun is used where your profile avoids first-person wording.";
    case USAGE_GROUP.fragmentsInLists:
      return formId === "heading"
        ? "This heading has no finite verb and may be a fragment."
        : "This list item has no finite verb and may be a fragment.";
    default:
      return "This may be passive voice (be + participle); the check is a heuristic.";
  }
}

/** Run the configured usage rule over one rule context. */
export function findUsageConventionIssues(ruleContext: VariantRuleContext): Finding[] {
  const settings = resolveVariants(ruleContext.policy.profile).usage;
  const avoided = Object.values(USAGE_CONFIG).some(
    (config) => settings[config.setting] === "avoid",
  );
  if (!avoided) return [];
  const tally = collectVariantTally(ruleContext, USAGE_SCANNERS);
  const findings: Finding[] = [];
  tally.groups.forEach((group) => {
    const config = USAGE_CONFIG[group.groupKey];
    if (config === undefined || settings[config.setting] !== "avoid") return;
    group.occurrences
      .filter((occurrence) => occurrence.exempt === undefined)
      .forEach((occurrence) => {
        findings.push(
          makeVariantFinding(occurrence, {
            ruleId: RULE_ID,
            category: CATEGORY,
            profilePath: config.profilePath,
            classification: config.classification,
            message: messageFor(group.groupKey, occurrence.formId),
            correctionReason: config.correctionReason,
          }),
        );
      });
  });
  return findings.sort(
    (left, right) =>
      left.range.start - right.range.start ||
      left.range.end - right.range.end ||
      left.message.localeCompare(right.message),
  );
}
