/**
 * One reading of a sentence that says who or what caused a loss: which loss, in which
 * part of the matter, who is named, and whether they are given all of it, part or none.
 */
import { limitsIn, NEGATOR, phraseAfter, phraseBefore, unquoted, type Named } from "./reading";

export interface Loss {
  readonly loss: string;
  /** The word that says which one: "flood damage". */
  readonly kind: string;
}

export interface Causes {
  readonly loss: Loss | undefined;
  readonly limits: string;
  /** Who or what is named as a cause, one entry for each. */
  readonly agents: readonly Named[];
  /** Said to cover the whole of the loss. */
  readonly all: boolean;
  /** Who is said to bear none of it. */
  readonly spared: string | undefined;
  /** The loss is shared between two or more named. */
  readonly divided: boolean;
}

const LOSS = /(?:\b([\w-]+) )?\b(delay|damage|loss|cost|overrun|defect|critical path)(?:e?s)?\b/i;
const NOT_A_KIND =
  /^(?:the|a|an|this|that|all|of|any|whole|entire|its|no|such|same|total|critical)$/i;
const DAYS = /\b(?:day|week|month)s?\b/i;

/** The loss a sentence speaks of. Time on the critical path is delay, and so are days. */
export function lossIn(text: string): Loss | undefined {
  const [, before = "", found] = LOSS.exec(text) ?? [];
  if (found === undefined) return undefined;
  const name = found.toLowerCase();
  return {
    loss: name === "critical path" ? "delay" : name,
    kind: NOT_A_KIND.test(before) ? "" : before.toLowerCase(),
  };
}

const ADVERB = String.raw`(?:(?:wholly|solely|entirely|exclusively|partly|in part|also|largely|mainly|alone) )?`;
/** The cause follows these words. */
const OBJECT_AFTER = new RegExp(
  [
    String.raw`\b(?:caused|due|attributable|down) ${ADVERB}(?:by|to)`,
    String.raw`\b(?:resulted|resulting|results|arose|arising|arises|stemmed|stems?) ${ADVERB}from`,
    String.raw`\b(?:lies|lay|rests) ${ADVERB}with`,
    String.raw`\b(?:fault|responsibility) of`,
    String.raw`\b(?:no one|nobody) (?:other than|but)`,
    String.raw`\b(?:partly|in part) (?:by|from|to)`,
    String.raw`\bcause of (?:the |this )?(?:[\w-]+ ){0,2}?[\w-]+ (?:was|is)`,
  ].join("|"),
  "gi",
);
/** The cause stands before these words. */
const SUBJECT_BEFORE = new RegExp(
  [
    String.raw`\b(?:alone )?(?:is|are|was|were|be) ${ADVERB}(?:(?:the )?(?:only|sole) (?:party |person )?)?(?:responsible|to blame|liable)`,
    String.raw`\b(?:bears?|take|takes|carry|carries) (?:(?:the|sole|full|all|entire|whole|of) ){0,4}responsibility`,
    String.raw`(?<!\b(?:is|are|was|were|be|been|being) (?:\w+ly )?)\bcaused\b(?! (?:by|to|from)\b)`,
    String.raw`\bcontributed to\b`,
    String.raw`\badded to\b`,
    String.raw`\baccounts? for\b|\baccounted for\b`,
  ].join("|"),
  "gi",
);
/** "Caused the damage: the hose and the drain." */
const LISTED =
  /\b(?:caused|contributed to)\b[^:.]{0,40}: (.+?) and (?!(?:by|to|from)\b)(.+?)[.;]?$/i;
/** "In part the plasterer's doing": the owner of the fault. */
const DOING = /\b([\w-]+)['’]s (?:doing|fault|responsibility)\b/gi;
/** Only words that divide or lay blame make "to somebody" a share of a loss. */
const DIVIDING =
  /\b(?:(?:attribut|apportion|allocat|assign)(?:e[sd]?|ing|able)?|due|responsib\w+)\b/i;
const AMOUNT = /(?:[£$€] ?)?\d[\d,.]*%?/;
const APPORTIONS = /\b(?:attribut|apportion|allocat|assign)(?:e[sd]?|ing)?\b/i;
/** "Apportioned between the joiner and the glazier". */
const BETWEEN =
  /\b(?:attribut|apportion|allocat|divid|shar|split)\w*\b[^.;]*?\bbetween (.+?) and (.+?)[.;]?$/i;
/** A lost time or a thing done, with nobody named whose it was. */
const UNOWNED_ACT = new Set(
  "start finish rework work delivery order failure absence choice error decision issue approval instruction response progress planning performance attendance return visit change design".split(
    " ",
  ),
);
const NOBODY = /^(?:it|this|that|which|who|them|these|those|delay|damage|loss|cost|days?|i)$/i;

const ALL =
  /\b(?:all|whole|entire(?:ly)?|wholly|solely|sole|exclusively|only|alone|(?:no one|nobody) (?:other than|but))\b/i;
const SHARE_WORDS = /\b(?:part|partly|some of|contributed|added to)\b/i;
const SPARED =
  /\b(?:none of|no part of) (?:it|the [\w -]{0,30}?) (?:can|could|should|may|must|ought to|is to)(?: (?!not\b)\w+)? be (?:(?:put|laid|placed|attributed|blamed) (?:on|to|against)|laid at the door of) ([^.;,]+)/i;
/** Who agreed to pay is not who caused. */
const PAYMENT = /\bagreed to (?:pay|meet|bear|cover|fund)\b/i;

const usable = (named: Named | undefined): Named[] =>
  named === undefined || NOBODY.test(named.head) ? [] : [named];

/** "6 days to the joiner and 4 to the glazier", "the drawings for 9 days". */
function shares(text: string): { agents: Named[]; recipients: string[] } {
  const agents: Named[] = [];
  const recipients: string[] = [];
  text.split(/\band\b|[,;](?!\d)/i).forEach((part) => {
    const at = [...part.matchAll(/\bto (?=(?:the |a |an )?[a-z])/gi)].at(-1);
    if (DIVIDING.test(text) && at !== undefined && AMOUNT.test(part.slice(0, at.index))) {
      const rest = part.slice(at.index + at[0].length);
      const found = usable(phraseAfter(rest));
      agents.push(...found);
      if (found.length > 0) recipients.push(at[0] + rest);
      return;
    }
    const given = /^\s*(.+?) for (?:[£$€] ?)?\d[\d,.]*%? (?:days?|weeks?|months?)\b/i.exec(part);
    if (given !== null) agents.push(...usable(phraseBefore(given[1] ?? "")));
  });
  return { agents, recipients };
}

/** Undefined where the sentence denies, or is about who pays. */
export function causesIn(sentence: string): Causes | undefined {
  const text = unquoted(sentence);
  if (PAYMENT.test(text)) return undefined;
  const spared = SPARED.exec(text);
  const rest = spared === null ? text : text.replace(spared[0], "");
  if (NEGATOR.test(rest.replace(/\b(?:no one|nobody) (?:other than|but)\b/gi, ""))) {
    return undefined;
  }
  const given = shares(rest);
  // Only a verb that divides makes one "to" enough to be a share, and it takes two.
  const apportioned = APPORTIONS.test(rest) && given.agents.length < 2 ? [] : given.agents;
  const listed = LISTED.exec(rest) ?? BETWEEN.exec(rest);
  const agents = [
    ...apportioned,
    ...(listed === null
      ? []
      : [listed[1], listed[2]].flatMap((part) => usable(phraseAfter(part ?? "")))),
    ...[...rest.matchAll(OBJECT_AFTER)].flatMap((match) => {
      const after = rest.slice(match.index + match[0].length).trimStart();
      return usable(phraseAfter(after));
    }),
    ...[...rest.matchAll(SUBJECT_BEFORE)].flatMap((match) =>
      usable(phraseBefore(rest.slice(0, match.index))).map((named) => ({ ...named, owned: true })),
    ),
  ];
  agents.push(
    ...[...rest.matchAll(DOING)].map(([, owner = ""]) => ({
      head: owner.toLowerCase(),
      owned: true,
    })),
  );
  const distinct = [...new Map(agents.map((named) => [named.head, named])).values()];
  const loss = lossIn(text) ?? (DAYS.test(rest) ? { loss: "delay", kind: "" } : undefined);
  // "To the joiner" says who, not where.
  const where = given.recipients.reduce((left, taken) => left.replace(taken, ""), rest);
  return {
    loss,
    limits: limitsIn(where),
    agents: distinct,
    all: ALL.test(rest) && !SHARE_WORDS.test(rest) && !AMOUNT.test(rest),
    spared: spared === null ? undefined : phraseAfter(spared[1] ?? "")?.head,
    divided: distinct.length > 1,
  };
}

const causeOf = (head: string): RegExp =>
  new RegExp(
    String.raw`\b${head} (?:was|is|were|are|had been|has been) (?:\w+ )?(?:caused|due)\b`,
    "i",
  );

const oneLoss = (a: Loss, b: Loss): boolean =>
  a.loss === b.loss && (a.kind === b.kind || a.kind === "" || b.kind === "");

/**
 * Whether `other` gives part of the loss to somebody `whole` leaves none for.
 * `loss` is the other sentence's, which it may take from the sentence before.
 */
export function givenElsewhere(
  whole: Causes,
  other: Causes,
  otherText: string,
  loss: Loss | undefined,
): boolean {
  if (whole.loss === undefined) return false;
  // A division that names no loss, and counts no time, may be of any loss but delay.
  if (
    loss === undefined ? !other.divided || whole.loss.loss === "delay" : !oneLoss(whole.loss, loss)
  ) {
    return false;
  }
  const [only, ...more] = whole.all ? whole.agents : [];
  const alone = more.length === 0 ? only : undefined;
  // "None of it" covers every part of the matter. Otherwise the two must speak of the same.
  const everyPart = alone === undefined && whole.spared !== undefined;
  if (!everyPart && whole.limits !== other.limits) return false;
  if (alone === undefined && !everyPart) return false;
  const rivals = other.agents.filter(
    ({ head }) => head !== alone?.head && (whole.spared === undefined || head === whole.spared),
  );
  if (rivals.length === 0) return false;
  // "The damp was caused by the roof" goes back a step, and divides nothing of the loss.
  if (alone !== undefined && causeOf(alone.head).test(otherText)) return false;
  if (other.divided || alone === undefined) return true;
  // One cause alone: it may be the first one's own act, or somebody they answer for.
  if (new RegExp(String.raw`\b${alone.head}\b`, "i").test(otherText)) return false;
  return rivals.some(({ head, owned }) => owned || !UNOWNED_ACT.has(head));
}
