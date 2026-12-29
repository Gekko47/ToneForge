/**
 * One document called agreed or final in one place, and a draft or not approved in another.
 * Read from the words alone, so nothing is asked.
 */
import type { ArgumentFinding } from "../contracts/argument";
import { dayKey, DAY_DATE } from "../normalisation/periods";
import { findingKey, type ArgumentCheckPlan, type ArgumentInput } from "./check";
import { mayConflict } from "./denial";
import { unquoted } from "./reading";
import { isPartyAccount, placeOf, type ReportSentence } from "./sentences";

const EVERY_DATE = new RegExp(`\\b${DAY_DATE}`, "gi");
const SETTLED = "agreed|approved|signed|accepted|final";
const OPEN = "draft|unsigned|unapproved|rejected|awaiting approval";
const KINDS =
  "[Mm]inutes|[Pp]rogramme|[Rr]eport|[Cc]ertificate|[Dd]rawing|[Aa]greement|[Cc]ontract|[Aa]ccount|[Ss]tatement|[Ss]pecification|[Ll]etter";
const MEETING = String.raw`(?:the [\w -]{0,30}?meeting (?:of|on|held on) )`;
/**
 * A document, in its parts: whose, which state, date, kind, meeting, code or revision,
 * and the date after it. "Revision C of the programme" gives the revision first.
 */
const DOCUMENT = new RegExp(
  String.raw`(?:\b[Rr]evision ([A-Z\d]{1,3}) of )?\b(?:([Tt]he|[Aa]n?|[Tt]his|[Mm]y|[Oo]ur) )?(?:([Ss]ame) )?(?:(${SETTLED}|${OPEN}) )?(?:(${DAY_DATE}) )?(?:method )?(${KINDS})\b(?: of the [\w -]{0,30}?meeting\b)?(?: (?:revision|rev\.?|[Nn]o\.?) ?([A-Z\d]{1,6})\b| \(?((?:[A-Z]{1,5}-)+[A-Z]?\d[\w-]*)\b\)?)?(?:,? (?:of|dated|for) ${MEETING}?(${DAY_DATE}))?`,
  "g",
);
/** "… had not been approved", "… is only a draft", "… was awaiting approval". */
const SAID_TO_BE = new RegExp(
  String.raw`^,? (?:(?:was|were|is|are|has been|have been|had been|remains?|remained)(?: still| also| only| just)?(?: marked(?: as)?)?(?: an?| in)?(?: (not|never)(?: yet)?(?: been)?)?|(?:had|has|have|was|were) (not|never)(?: yet)? been) (${SETTLED}|${OPEN})\b`,
  "i",
);
/** "… are described in Section 2 as agreed minutes". */
const DESCRIBED_AS = new RegExp(
  String.raw`^(?: (?:is|are|was|were) described(?: in (?:Section|Paragraph|Appendix) [\w.]*\w)?)? as (?:(not) )?(?:an? )?(${SETTLED}|${OPEN})\b`,
  "i",
);
/** "Section 5 describes …": one of the report's own parts, never a party, does the describing. */
const REPORT_DESCRIBES =
  /(?:\b(?:Section|Paragraph|Appendix|Table|Schedule) [\w.]*\w|\b[Tt]he (?:report|narrative|summary|schedule|chronology)) (?:also )?describes $/;
const PASSIVELY = /^ (?:is|are|was|were) described\b/i;
/** "Neither party says …" turns round whatever follows. */
const DENIED_BY_ALL = /\b(?:neither|nobody|no one|no party)\b/i;
/** The day a state changed: each may then have been so at its own time. */
const CHANGED_ON = new RegExp(
  String.raw`(?:^\s*(?:On|By|As at|Until) |\b(?:${SETTLED}|${OPEN}|sent|issued|circulated|finalised)(?: out)? (?:on|by|until) )${DAY_DATE}`,
  "i",
);
/** A draft that was later agreed has had both states, and there is nothing to settle. */
const CHANGED = /\b(?:later|subsequently|afterwards|eventually|became|until|superseded)\b/i;
/** How far on "the same minutes" still points back. */
const NEARBY = 3;

interface Mention {
  readonly sentence: ReportSentence;
  /** The state is said of the document, and is not only its name: "the draft minutes". */
  readonly said: boolean;
  readonly kind: string;
  readonly open: boolean;
  readonly same: boolean;
  readonly date?: string | undefined;
  readonly reference?: string | undefined;
  /** A document code such as "PM-4", which a list may date. */
  readonly code?: string | undefined;
}

/** Undefined for "not a draft", which says too little. */
function isOpen(word: string, negated: boolean): boolean | undefined {
  const open = new RegExp(`^(?:${OPEN})$`, "i").test(word);
  if (negated) return open ? undefined : true;
  return open;
}

function mentionsIn(sentence: ReportSentence): Mention[] {
  const text = unquoted(sentence.text);
  if (CHANGED.test(text) || CHANGED_ON.test(text) || DENIED_BY_ALL.test(text)) return [];
  return [...text.matchAll(DOCUMENT)].flatMap((match): Mention[] => {
    const [whole, first, owner = "", same, before, dated, kind = "", number, code, after] = match;
    // "My draft report" and "this report" are the one being written.
    // "No draft minutes survive" speaks of no document.
    if (/\bno $/i.test(text.slice(0, match.index))) return [];
    if (/^report$/i.test(kind) && /^(?:this|my|our)$/i.test(owner)) return [];
    const rest = text.slice(match.index + whole.length);
    const described =
      PASSIVELY.test(rest) || REPORT_DESCRIBES.test(text.slice(0, match.index))
        ? DESCRIBED_AS.exec(rest)
        : null;
    const said = SAID_TO_BE.exec(rest);
    const predicated = [
      ...(said === null ? [] : [isOpen(said[3] ?? "", (said[1] ?? said[2]) !== undefined)]),
      ...(described === null ? [] : [isOpen(described[2] ?? "", described[1] !== undefined)]),
    ];
    const states = [...(before === undefined ? [] : [isOpen(before, false)]), ...predicated];
    const [open] = states;
    if (open === undefined || states.some((other) => other !== open)) return [];
    const date = dated ?? after;
    return [
      {
        sentence,
        said: predicated.length > 0,
        kind: kind.toLowerCase(),
        open,
        same: same !== undefined,
        date: date === undefined ? undefined : dayKey(date),
        reference: (first ?? number ?? code)?.toLowerCase(),
        code,
      },
    ];
  });
}

/** Two dates agree when the day and month do, and the years where both give one. */
const sameDate = (a: string, b: string): boolean => a.startsWith(b) || b.startsWith(a);

/**
 * The date that belongs to the document with this code: on a list line that starts with it,
 * or directly after it. None where two differ, because nothing says which is its own.
 */
function datedByCode(mention: Mention, sentences: readonly ReportSentence[]): Mention {
  const { code, date, kind } = mention;
  if (code === undefined || date !== undefined) return mention;
  const listed = new RegExp(
    String.raw`^\s*(?:\d{1,3}[.)]\s*)?${code}(?![\w-])[:,]? (?:[\w-]+ )?${kind}\b`,
    "i",
  );
  const after = new RegExp(String.raw`(?<![\w-])${code}\)?,? (?:of|dated) (${DAY_DATE})`, "i");
  const dates = sentences.flatMap(({ text }) => {
    if (listed.test(text)) return [...text.matchAll(EVERY_DATE)].map(([found]) => dayKey(found));
    const found = after.exec(text)?.[1];
    return found === undefined ? [] : [dayKey(found)];
  });
  const [first] = dates;
  return first === undefined || !dates.every((other) => sameDate(first, other))
    ? mention
    : { ...mention, date: first };
}

function oneDocument(a: Mention, b: Mention): boolean {
  if (a.kind !== b.kind) return false;
  if (a.date !== undefined && b.date !== undefined && !sameDate(a.date, b.date)) return false;
  if (a.reference !== undefined && b.reference !== undefined && a.reference !== b.reference) {
    return false;
  }
  const shared =
    (a.date !== undefined && b.date !== undefined) ||
    (a.reference !== undefined && b.reference !== undefined);
  const later = a.sentence.order > b.sentence.order ? a : b;
  return shared || (later.same && Math.abs(a.sentence.order - b.sentence.order) <= NEARBY);
}

export function planDocumentStatus(
  input: ArgumentInput,
  questions: readonly ReportSentence[],
): ArgumentCheckPlan {
  const lines = input.sentences.filter((sentence) => !isPartyAccount(sentence));
  const mentions = mayConflict(input, questions)
    .filter((sentence) => !isPartyAccount(sentence))
    .flatMap(mentionsIn)
    .map((mention) => datedByCode(mention, lines));
  return {
    tasks: [],
    read: () =>
      mentions
        .filter(({ open }) => open)
        .flatMap((draft): ArgumentFinding[] => {
          const settled = mentions.find(
            (other) =>
              !other.open &&
              other.sentence !== draft.sentence &&
              (draft.said || other.said) &&
              oneDocument(draft, other),
          );
          if (settled === undefined) return [];
          const [first, second] = [draft.sentence, settled.sentence].sort(
            (a, b) => a.order - b.order,
          ) as [ReportSentence, ReportSentence];
          return [
            {
              key: findingKey("denial", first.text, second.text),
              check: "denial",
              readFrom: "words",
              priority: "high",
              headline: "One document, two states",
              summary:
                "One place treats it as agreed or final. Another treats it as a draft or not approved.",
              whyItMatters: "The weight a document can bear depends on its state.",
              places: [placeOf(first), placeOf(second)],
            },
          ];
        }),
  };
}
