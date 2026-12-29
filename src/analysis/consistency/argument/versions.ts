/** SB-21: two accounts of one fact, and an opinion on each. A question, not a fault. */
import type { ArgumentFinding } from "../contracts/argument";
import { compare } from "./ask";
import { findingKey, mostFollowed, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { oneOf, remember } from "./related";
import { isCell, isPartyAccount, partyOf, placeOf } from "./sentences";

/** The author says that which account is right is not theirs to say, or does not matter. */
const NOT_CHOOSING =
  /\bI (?:have|was|am) not (?:been )?(?:asked|instructed) to (?:decide|determine|resolve|choose) (?:between (?:the|these|those|their) accounts|which (?:account|version))\b|\b(?:my|this) opinion does not depend (?:on|upon) (?:that|this|the) choice\b/i;

export function planVersions(input: ArgumentInput): ArgumentCheckPlan {
  const all = input.sentences.filter((sentence) => isPartyAccount(sentence) && !isCell(sentence));
  const unasked = new Set(
    input.sentences.filter(({ text }) => NOT_CHOOSING.test(text)).map(({ sectionId }) => sectionId),
  );
  const accounts = all.slice(0, mostFollowed(input));
  const reported = oneOf(all);
  const party = remember(partyOf);
  const pairs = accounts.flatMap((account) => {
    const others = input.related(
      account,
      (other) => reported(other) && other.order > account.order && party(other) !== party(account),
      { limit: 5, atLeast: 1 },
    );
    return others.length === 0
      ? []
      : [
          {
            account,
            others,
            versions: compare(`version-${account.id}`, "version", account.text, others),
          },
        ];
  });
  const disputed = new Set(pairs.flatMap(({ account, others }) => [account, ...others]));
  const opinions = new Map(
    [...disputed].map((account) => [
      account,
      compare(
        `opinion-${account.id}`,
        "opinionOn",
        account.text,
        input.related(account, (sentence) => !reported(sentence), { limit: 15, atLeast: 0 }),
      ),
    ]),
  );
  return {
    skipped: all.length - accounts.length,
    tasks: [
      ...pairs.flatMap(({ versions }) => versions.tasks),
      ...[...opinions.values()].flatMap(({ tasks }) => tasks),
    ],
    read: (given) =>
      !input.complete
        ? []
        : pairs.flatMap(({ account, versions }): ArgumentFinding[] => {
            const [other] = versions.matches(given) ?? [];
            if (other === undefined) return [];
            if (unasked.has(account.sectionId) || unasked.has(other.sectionId)) return [];
            const both = [account, other].map((entry) => ({
              entry,
              found: opinions.get(entry)?.matches(given),
            }));
            if (both.some(({ found }) => found === undefined)) return [];
            const without = both.filter(({ found }) => found?.length === 0);
            const [first] = without;
            if (first === undefined) return [];
            const rest = both.filter((side) => side !== first);
            return [
              {
                key: findingKey("versions", account.text, other.text),
                check: "versions",
                priority: "low",
                headline:
                  without.length === 2
                    ? "Two accounts of a fact, and no opinion found on either"
                    : "No opinion found on one account of a disputed fact",
                summary: "Do you need to say what follows if this account is right?",
                whyItMatters:
                  "Where a fact is in dispute, the court may need your opinion on each version.",
                places: [
                  placeOf(first.entry),
                  ...rest.map(({ entry }) => placeOf(entry, without.length === 1)),
                ],
              },
            ];
          }),
  };
}
