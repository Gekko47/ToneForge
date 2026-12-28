/** Even treatment of the people a report describes (TN-14). It counts words and never says why. */
import type { LocalToneFinding, TonePlace } from "./types";
import { placeOf, type VoiceSentence } from "./voice";

/** Doubts the speaker. */
const DOUBTS =
  /^(?:alleg(?:es?|ed)|purport(?:s|ed)|assert(?:s|ed)?|insist(?:s|ed)?|complain(?:s|ed)?|claim(?:s|ed)?|would have (?:it|us believe))$/i;
/** Credits the speaker. */
const CREDITS =
  /^(?:explain(?:s|ed)?|confirm(?:s|ed)?|points? out|pointed out|shows?|showed|demonstrat(?:es?|ed)|clarif(?:y|ies|ied)|makes? clear|made clear|establish(?:es|ed)?|observ(?:es?|ed)|identif(?:y|ies|ied)|recognis(?:es?|ed)|not(?:es|ed))$/i;

const ROLE =
  "Claimant|Defendant|Respondent|Applicant|Employer|(?:Main |Principal )?Contractor|Sub-?[Cc]ontractor|Consultant|Architect|Engineer|Designer|Developer|Owner|Buyer|Seller|Purchaser|Supplier|Landlord|Tenant|Authority|Client|Project Manager|Contract Administrator|Quantity Surveyor";
const NAME =
  "(?:(?:Mr|Mrs|Ms|Miss|Dr|Professor|Sir)\\.?\\s+)?[A-Z][\\w&’'-]+(?:\\s+(?:&\\s+|and\\s+)?[A-Z][\\w&-]+){0,4}";
const SUBJECT = new RegExp(
  `(?:\\b[Tt]he\\s+(${ROLE})|(?<![\\w-])(${NAME}))\\s+(?:(?:also|now|then|further|repeatedly|simply|has|had|have|does|did|helpfully|rightly|correctly)\\s+)*(alleg(?:es?|ed)|purport(?:s|ed)|assert(?:s|ed)?|insist(?:s|ed)?|complain(?:s|ed)?|claim(?:s|ed)?(?=\\s+(?:that|to\\b|it\\b|he\\b|she\\b|they\\b|the\\b))|explain(?:s|ed)?|confirm(?:s|ed)?|point(?:s|ed)? out|shows?|showed|demonstrat(?:es?|ed)|clarif(?:y|ies|ied)|ma(?:kes?|de) clear|establish(?:es|ed)?|observ(?:es?|ed)|identif(?:y|ies|ied)|recognis(?:es?|ed)|notes|noted|says?|said|states?|stated|contends?|contended|argues?|argued|submits?|submitted|considers?|considered|believes?|believed|reports?|reported|writes?|wrote|accepts?|accepted)\\b`,
  "g",
);
/** Things, not people. */
const NOT_A_PERSON =
  /^(?:It|He|She|They|This|That|These|Those|The|There|Section|Table|Figure|Exhibit|Appendix|Clause|Paragraph|Drawing|Letter|Report|Programme|Contract|Agreement|Photograph|Annex|Part|Item|Which|Who|As|When|If|Page|Schedule|Specification|Minutes|Diary|Survey|January|February|March|April|May|June|July|August|September|October|November|December)\b/;
const DEFINED = /([A-Z][\w&.’' -]{3,60}?)\s*\((?:the\s+)?[“"](?:the\s+)?([^”"]{2,40})[”"]\)/g;

const MIN_USES = 3;

interface Use {
  readonly verb: string;
  readonly kind: "doubts" | "credits" | "plain";
  readonly place: TonePlace;
}

const kindOf = (verb: string): Use["kind"] =>
  DOUBTS.test(verb) ? "doubts" : CREDITS.test(verb) ? "credits" : "plain";

/** "Acme Limited (the "Contractor")" and "the Contractor" are one party. */
function definitions(sentences: readonly VoiceSentence[]): Map<string, string> {
  const names = new Map<string, string>();
  sentences.forEach(({ raw }) => {
    for (const [, full = "", short = ""] of raw.matchAll(DEFINED)) {
      names.set(full.trim(), short.trim());
      names.set(full.trim().split(/\s+/)[0] ?? full, short.trim());
    }
  });
  return names;
}

const listed = (uses: readonly Use[], kind: Use["kind"]): string =>
  [...new Set(uses.filter((use) => use.kind === kind).map((use) => `“${use.verb}”`))]
    .slice(0, 3)
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1");

export function findUnevenParties(sentences: readonly VoiceSentence[]): LocalToneFinding[] {
  const known = definitions(sentences);
  const parties = new Map<string, Use[]>();
  sentences.forEach((sentence) => {
    for (const match of sentence.text.matchAll(SUBJECT)) {
      const found = (match[1] ?? match[2] ?? "").trim();
      const verb = (match[3] ?? "").toLowerCase();
      if (found === "" || NOT_A_PERSON.test(found)) continue;
      const party = known.get(found) ?? found;
      const at = match.index + match[0].length - verb.length;
      const use: Use = { verb, kind: kindOf(verb), place: placeOf(sentence, at, at + verb.length) };
      parties.set(party, [...(parties.get(party) ?? []), use]);
    }
  });
  const share = (uses: readonly Use[], kind: Use["kind"]): number =>
    uses.filter((use) => use.kind === kind).length / uses.length;
  const heard = [...parties].filter(([, uses]) => uses.length >= MIN_USES);
  const doubted = [...heard].sort(([, a], [, b]) => share(b, "doubts") - share(a, "doubts"))[0];
  const credited = [...heard]
    .filter(([name]) => name !== doubted?.[0])
    .sort(([, a], [, b]) => share(b, "credits") - share(a, "credits"))[0];
  if (doubted === undefined || credited === undefined) return [];
  const [oneName, one] = doubted;
  const [otherName, other] = credited;
  if (share(one, "doubts") - share(other, "doubts") < 0.5 || share(other, "credits") < 0.4)
    return [];
  const pick = (uses: readonly Use[], kind: Use["kind"], compared: boolean): TonePlace[] =>
    uses.filter((use) => use.kind === kind).map(({ place }) => ({ ...place, compared }));
  return [
    {
      key: `tone-local-parties-${oneName}-${otherName}`,
      check: "parties",
      priority: "medium",
      confidence: "moderate",
      headline: `${oneName} and ${otherName} are reported in different words`,
      summary: `${oneName}: ${listed(one, "doubts")}. ${otherName}: ${listed(other, "credits")}. The first group can suggest doubt and the second belief. “Says” or “states” suits both.`,
      whyItMatters: "Even wording shows that each side was given the same hearing.",
      places: [...pick(one, "doubts", false), ...pick(other, "credits", true)],
    },
  ];
}
