/**
 * One company, one name (ST-16).
 *
 * "Acme Limited" beside "Acme Ltd" is one group, and so is the full name used after a short
 * one was defined for it. "Acme Construction Limited" stays apart: it may be another
 * company, and this check does not guess. Choosing a form is how the author confirms that
 * the names are one party.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { Finding } from "../../core/domain/Finding";
import { resolveVariants } from "../../core/domain/StyleProfileVariants";
import { excludedFromConsistency } from "../protection";
import type { VariantFamilyAdapter } from "./adapter";
import { isSentenceInitial } from "./capitalisationText";
import { makeVariantFinding, minorityOccurrences } from "./findingWriter";
import { collectVariantTally, scannersForFamily } from "./tally";
import type { VariantRuleContext, VariantScanner } from "./types";

const RULE_ID = "language/variantNames";
const CATEGORY = "language.variant.names";
const PROFILE_PATH = "variants.names.internalConsistency";
const GROUP_PREFIX = "names:";
const REASON = "Choose one form in the group, or edit this name in Word.";

const SUFFIX =
  /(?<![\p{L}\p{N}])(Limited|Ltd\.?|LLP|[Pp][Ll][Cc]|Incorporated|Inc\.?|Corporation|Corp\.?|GmbH|LLC)(?![\p{L}\p{N}])/gu;
const SAME_SUFFIX: Readonly<Record<string, string>> = {
  ltd: "limited",
  inc: "incorporated",
  corp: "corporation",
};
/** The words before the suffix that may belong to the name, read backwards. */
const WORD_BEFORE =
  /(?:^|[^\p{L}\p{N}&'’.-])((?:\(\p{Lu}[\p{L} ]*\)|\p{Lu}[\p{L}\p{N}'’.-]*|&|and|of))[ \u00a0]+$/u;
/** Words that take a capital only because they open the sentence. */
const OPENERS = new Set(
  "a after against although an and as at because before both but by during for from had has however i if in is it later neither no of on once only since so that the then these this those through to under until was were when where whereas whether while who with".split(
    " ",
  ),
);
/** (“Acme”), (the “Contractor”), (Acme). */
const SHORT_NAME =
  /^\s*\(\s*((?:the|hereafter|hereinafter)\s+)?(["'“‘])?(\p{Lu}[\p{L}\p{N}&'’-]*(?:[ \u00a0]\p{Lu}[\p{L}\p{N}&'’-]*){0,3})(["'”’])?\s*\)/iu;

interface FullName {
  readonly nodeIndex: number;
  readonly start: number;
  readonly end: number;
  /** The company, however its name ends: "acme limited". */
  readonly key: string;
}

interface ShortName {
  readonly text: string;
  readonly nodeIndex: number;
  /** After the bracket that defines it. */
  readonly from: number;
}

/** Another company's ending, or a sentence's: "Dr." and "J." may be inside a name. */
const ENDS_NAME = new RegExp(`^(?:${SUFFIX.source})\\.?$|\\p{L}{4,}\\.$`, "u");

function wordsBefore(text: string, end: number): { start: number; words: string[] } {
  const words: string[] = [];
  let start = end;
  while (words.length < 7) {
    const match = WORD_BEFORE.exec(text.slice(Math.max(0, start - 60), start));
    const word = match?.[1] ?? "";
    if (word === "" || ENDS_NAME.test(word)) break;
    start = text.lastIndexOf(word, start - 1);
    words.unshift(word);
  }
  while (words.length > 0) {
    const first = words[0] ?? "";
    const joins = /^(?:&|and|of)$/u.test(first);
    const opener = OPENERS.has(first.toLowerCase()) && isSentenceInitial(text, start);
    if (!joins && !opener) break;
    words.shift();
    start = words.length === 0 ? end : text.indexOf(words[0] ?? "", start + first.length);
  }
  return { start, words };
}

function namesIn(text: string, nodeIndex: number): FullName[] {
  return [...text.matchAll(SUFFIX)].flatMap((match) => {
    const suffix = match[1] ?? "";
    const { start, words } = wordsBefore(text, match.index);
    // "ACME LIMITED" on a title page is a style.
    const isCapitals = words.length > 0 && words.every((word) => word === word.toUpperCase());
    const isTitle = isCapitals && suffix === suffix.toUpperCase() && words.join("").length > 6;
    if (words.length === 0 || isTitle) return [];
    const plain = suffix.replace(".", "").toLowerCase();
    // A full stop after "Ltd" also ends the sentence, so it is not part of the form there.
    const end = match.index + suffix.replace(/\.$/u, "").length;
    const base = words.join(" ").toLowerCase().replace(/&/gu, "and").replace(/[.]/gu, "");
    return [{ nodeIndex, start, end, key: `${base} ${SAME_SUFFIX[plain] ?? plain}` }];
  });
}

/** "Later Acme Ltd paid": the first word is the sentence's when the rest is a name used elsewhere. */
function withoutOpener(text: string, name: FullName, keys: ReadonlySet<string>): FullName {
  const rest = name.key.replace(/^\S+ /u, "");
  if (!keys.has(rest) || !isSentenceInitial(text, name.start)) return name;
  const first = /^\S+\s+/u.exec(text.slice(name.start))?.[0].length ?? 0;
  return { ...name, key: rest, start: name.start + first };
}

function shortNameAfter(text: string, name: FullName): ShortName | null {
  const match = SHORT_NAME.exec(text.slice(name.end));
  const short = match?.[3];
  if (match === null || short === undefined) return null;
  const initials = name.key.split(" ").map((word) => word.charAt(0));
  const own =
    name.key.includes(short.toLowerCase()) || initials.join("").startsWith(short.toLowerCase());
  if (match[2] === undefined && match[1] === undefined && !own) return null;
  // “Acme Judgment” names a decision about Acme, not Acme.
  const parts = short.toLowerCase().split(/\s/u);
  const shared = parts.filter((word) => name.key.split(" ").includes(word)).length;
  if (shared > 0 && shared < parts.length) return null;
  return { text: short, nodeIndex: name.nodeIndex, from: name.end + match[0].length };
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/** Running prose: a heading, a caption or a table cell may give a name in full. */
const isProse = ({ type, protectionReason, text = "" }: DocumentNode): boolean =>
  type !== "heading" && protectionReason !== "caption" && /[.:;?!]["'”’)]?\s*$/u.test(text);

type Emit = (nodeIndex: number, group: string, form: string, start: number, end: number) => void;

function scanNames(nodes: readonly DocumentNode[], emit: Emit): void {
  const texts = nodes.map((node) => (excludedFromConsistency(node) ? "" : (node.text ?? "")));
  const byKey = new Map<string, FullName[]>();
  const found = texts.flatMap((text, nodeIndex) => namesIn(text, nodeIndex));
  const keys = new Set(found.map(({ key }) => key));
  found.forEach((name) => {
    const own = withoutOpener(texts[name.nodeIndex] ?? "", name, keys);
    byKey.set(own.key, [...(byKey.get(own.key) ?? []), own]);
  });
  byKey.forEach((names, key) => {
    const group = `${GROUP_PREFIX}${key}`;
    const formOf = ({ nodeIndex, start, end }: FullName): string =>
      (texts[nodeIndex] ?? "").slice(start, end).replace(/\s+/gu, " ");
    const put = (name: FullName): void =>
      emit(name.nodeIndex, group, formOf(name), name.start, name.end);
    const short = names
      .map((name) => shortNameAfter(texts[name.nodeIndex] ?? "", name))
      .find((entry) => entry !== null);
    const isLater = ({ nodeIndex, start }: { nodeIndex: number; start: number }): boolean =>
      short != null &&
      (nodeIndex > short.nodeIndex || (nodeIndex === short.nodeIndex && start >= short.from));
    const again = names.filter((name) => {
      const node = nodes[name.nodeIndex];
      return isLater(name) && node !== undefined && isProse(node);
    });
    if (new Set(names.map(formOf)).size > 1) names.forEach(put);
    else again.forEach(put);
    if (short == null || again.length === 0) return;
    // "Acme House" is a place, not the company.
    const uses = new RegExp(
      `(?<![\\p{L}\\p{N}])${escaped(short.text)}(?![\\p{L}\\p{N}]|[ \\u00a0]\\p{Lu})`,
      "gu",
    );
    texts.forEach((text, nodeIndex) => {
      if (nodeIndex < short.nodeIndex) return;
      for (const { index: start } of text.matchAll(uses)) {
        const end = start + short.text.length;
        const inFull = names.some(
          (n) => n.nodeIndex === nodeIndex && start < n.end && n.start < end,
        );
        if (!inFull && isLater({ nodeIndex, start }))
          emit(nodeIndex, group, short.text, start, end);
      }
    });
  });
}

const ONE_NODE = { type: "paragraph", sourcePath: "scan", editable: true } as const;

export const NAME_SCANNER: VariantScanner = {
  family: "names",
  scan(text, emit) {
    const node = { ...ONE_NODE, nodeId: "name-scan", text };
    scanNames(
      [{ ...node, includedInGovernance: true, includedInAIReview: true }],
      (_node, group, form, start, end) => emit(group, form, start, end),
    );
  },
  scanDocument: ({ examinedNodes }, emit) => scanNames(examinedNodes, emit),
};

const titled = (key: string): string =>
  key.replace(/(?<![\p{L}'’])\p{L}/gu, (letter) => letter.toUpperCase());

export const NAME_ADAPTER: VariantFamilyAdapter = {
  family: "names",
  scanner: NAME_SCANNER,
  profileExpectation: () => ({ mode: "silent" }),
  render: ({ text }, target) => {
    const isFull = (form: string): boolean => namesIn(form, 0).length > 0;
    // "the Contractor" needs an article that "Acme Limited" does not.
    const shares = (a: string, b: string) => a.toLowerCase().includes(b.toLowerCase());
    return (isFull(text) && isFull(target)) || shares(text, target) || shares(target, text)
      ? { text: target, exact: true }
      : { manual: "The words around this name may need to change too. Edit it in Word." };
  },
  exactRender: false,
  groupLabel: (groupKey) => `Name: ${titled(groupKey.slice(GROUP_PREFIX.length))}`,
};

export function findNameVariantIssues(
  ruleContext: VariantRuleContext,
  scanners: readonly VariantScanner[],
): Finding[] {
  if (!resolveVariants(ruleContext.policy.profile).names.internalConsistency) return [];
  const { groups } = collectVariantTally(ruleContext, scannersForFamily(scanners, "names"));
  return groups
    .filter(({ family }) => family === "names")
    .flatMap((group) => {
      const { dominant, occurrences } = minorityOccurrences(group);
      if (dominant === null) return [];
      return occurrences.map((occurrence) =>
        makeVariantFinding(occurrence, {
          ruleId: RULE_ID,
          category: CATEGORY,
          profilePath: PROFILE_PATH,
          classification: "possible_inconsistency",
          message: `This company is mostly called "${dominant}".`,
          expected: dominant,
          correctionReason: REASON,
        }),
      );
    })
    .sort((left, right) => left.range.start - right.range.start);
}
