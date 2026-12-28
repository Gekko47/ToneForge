/** Writing a role, a recurring word or an acronym in another case, and keeping that case. */
import type { ResolvedPolicy } from "../../core/domain/ResolvedPolicy";
import { STOP_WORDS } from "./capitalisationLexicon";
import { PHRASE_GROUP_PREFIX } from "./capitalisationPhrases";
import {
  ACRONYM_GROUP_PREFIX,
  DEFINED_GROUP_PREFIX,
  RECURRING_GROUP_PREFIX,
} from "./capitalisationText";
import type { ProfilePatch, VariantProfileExpectation } from "./types";

type Case = "title" | "lower" | "upper";
/** Groups whose words mean the same in every report, so a profile may name their case. */
const KEPT = [PHRASE_GROUP_PREFIX, RECURRING_GROUP_PREFIX, ACRONYM_GROUP_PREFIX];

const isCase = (formId: string): formId is Case =>
  formId === "title" || formId === "lower" || formId === "upper";

/** The text in another case, or null where a small word leaves the capitals to the author. */
function inCase(text: string, form: Case): string | null {
  if (form === "lower") return text.toLowerCase();
  if (form === "upper") return text.toUpperCase();
  const words = text.toLowerCase().split(/[\s-]+/u);
  if (words.some((word) => STOP_WORDS.has(word))) return null;
  return text.toLowerCase().replace(/(?<=^|[\s-])\p{Ll}/gu, (letter) => letter.toUpperCase());
}

export function renderCapitals(text: string, groupKey: string, formId: string): string | null {
  const known = [...KEPT, DEFINED_GROUP_PREFIX].some((prefix) => groupKey.startsWith(prefix));
  return known && isCase(formId) ? inCase(text, formId) : null;
}

function keptTerm(groupKey: string): { term: string; acronym: boolean } | null {
  const prefix = KEPT.find((each) => groupKey.startsWith(each));
  return prefix === undefined
    ? null
    : { term: groupKey.slice(prefix.length), acronym: prefix === ACRONYM_GROUP_PREFIX };
}

export function capitalsExpectation(
  policy: ResolvedPolicy,
  groupKey: string | undefined,
): VariantProfileExpectation {
  const kept = groupKey === undefined ? null : keptTerm(groupKey);
  const lists = policy.profile.language?.capitalisation;
  if (kept === null || lists === undefined) return { mode: "silent" };
  const isTerm = (word: string): boolean => word.trim().toLowerCase() === kept.term;
  const name = lists.properNouns?.find(isTerm)?.trim();
  if (name !== undefined) {
    const form = (["title", "upper"] as const).find((each) => inCase(kept.term, each) === name);
    return form === undefined ? { mode: "silent" } : { mode: "single", formId: form };
  }
  return lists.prohibitedCapitalised?.some(isTerm) === true
    ? { mode: "single", formId: "lower" }
    : { mode: "silent" };
}

export function capitalsPatch(formId: string, groupKey: string): ProfilePatch | null {
  const kept = keptTerm(groupKey);
  if (kept === null || !isCase(formId)) return null;
  // "boq" is not a common word that somebody capitalised.
  if (formId === "lower" && kept.acronym) return null;
  if (formId === "upper" && !kept.acronym) return null;
  const value = inCase(kept.term, formId);
  if (value === null) return null;
  const list = formId === "lower" ? "prohibitedCapitalised" : "properNouns";
  return { path: ["language", "capitalisation", list], value, add: true };
}
