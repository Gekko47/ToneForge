/**
 * Points the report itself says are still open: an item cited in one part and missing from
 * another, one exhibit with two titles, or something still to be confirmed.
 *
 * This reads what the author admits. It does not check a list of sources; `sourceList.ts`
 * does that where there is one.
 */
import { sentencesOf } from "./notes/sentence";

export interface OpenPoint {
  readonly start: number;
  readonly end: number;
  readonly message: string;
  /** Keeps two open points apart, though they use the same words. */
  readonly group: string;
}

const MESSAGE = "The report says this is still open. Settle it, or say why it stays open.";

const CITED = String.raw`(?:cited|referred to|relied (?:up)?on|mentioned)`;
const MISSING = String.raw`(?:absent from|missing from|not (?:listed|included|identified|shown) (?:in|on|among)|omitted from)`;
const CITED_WORD = new RegExp(String.raw`\b${CITED}\b`, "iu");
const MISSING_WORDS = new RegExp(String.raw`\b(?:is|was|are|were)\s+${MISSING}\b`, "iu");
const LISTED_UNCITED = new RegExp(
  String.raw`\b(?:is|was|are|were)\s+(?:listed|included)\s+(?:in|on|among)\b[^.;]{0,60}?\b(?:but|yet|although|and)\b[^.;]{0,30}?\b(?:not|never)\s+${CITED}\b`,
  "iu",
);
/** "requires confirmation" and "is still to be confirmed". */
const UNCONFIRMED =
  /\brequires?\s+confirmation\b(?!\s+(?:in writing|by|from)\b)|\b(?:is|are|remains?)\s+(?:still\s+|yet\s+)?to be confirmed\b(?!\s+by\b)/iu;
/** "Unresolved" is read only of something the report itself holds. */
const UNRESOLVED =
  /\b(?:date|figure|reference|title|amount|discrepancy|conflict|point|question|item|value|number|attribution|status|position|identity|version|name|citation|source|total|difference|inconsistency|calculation|quantity)\b[^.;,]{0,50}?\b(?:is|are|remains?)\s+(?:still\s+)?unresolved\b/iu;

/** The same words said of a party's document, or passed on from someone else. */
const PARTYS =
  /\b(?:Claimant|Defendant|Respondent|Contractor|Employer|Mr\s+\p{Lu}\p{Ll}+|Ms\s+\p{Lu}\p{Ll}+|Mrs\s+\p{Lu}\p{Ll}+)['’]s\s+(?:\p{Ll}+\s+){0,2}(?:schedule|list|report|statement|bundle|index|pleading|claim|submission|disclosure)\b|\b(?:his|her|their)\s+(?:\p{Ll}+\s+)?(?:schedule|list|report|statement|bundle|index|pleading|claim|submission|disclosure)\b|\b(?:says|said|contends?|alleges?|states? that|stated that|according to|between the (?:parties|experts)|dispute)\b/iu;
/** A rule or advice about any such thing, not a point left open here. */
const GENERAL =
  /\b(?:any|each|every|all|should|must|shall|may|would|could|if|whether|unless|before)\b/iu;

const ID = String.raw`\b(?:(?:Exhibit|Appendix|Document|Drawing|Letter|Item|Photograph)\s+[A-Z0-9][\w./-]*|[A-Z]{1,5}-?\d+[A-Za-z]?)`;
const TITLE = String.raw`[“"]([^”"]+)[”"]`;
const TWO_TITLES = new RegExp(
  String.raw`(${ID})[^.;“"]{0,40}?\b(?:cited|referred to|described|listed|titled|called|identified)\b[^.;“"]{0,60}?\bas\s+${TITLE}[,;]?\s*(?:whereas|while|but|yet)\s+[^.;“"]{0,60}?\b(?:describes|calls|titles|lists|cites|names|identifies|refers to)\s+(?:it|this|(${ID}))\s+as\s+${TITLE}`,
  "u",
);

/** "Exhibit KR-4" and "KR-4" are one reference. */
const refOf = (id: string): string =>
  id
    .replace(/^\p{L}+\s+/u, "")
    .replace(/[-\s]/gu, "")
    .toUpperCase();

function openIn(sentence: string): { start: number; end: number } | null {
  if (PARTYS.test(sentence)) return null;
  const titles = TWO_TITLES.exec(sentence);
  const [, id = "", one = "", again, two = ""] = titles ?? [];
  const same = again === undefined || refOf(again) === refOf(id);
  if (titles !== null && same && one.toLowerCase() !== two.toLowerCase()) {
    // Only the identifier, which stands outside the quotation marks.
    return { start: titles.index, end: titles.index + id.length };
  }
  if (GENERAL.test(sentence)) return null;
  const missing = CITED_WORD.test(sentence) ? MISSING_WORDS.exec(sentence) : null;
  const match =
    missing ??
    LISTED_UNCITED.exec(sentence) ??
    UNCONFIRMED.exec(sentence) ??
    UNRESOLVED.exec(sentence);
  return match === null ? null : { start: match.index, end: match.index + match[0].length };
}

export function openPointsIn(text: string): OpenPoint[] {
  return sentencesOf(text).flatMap((span) => {
    const sentence = text.slice(span.start, span.end);
    const open = openIn(sentence);
    return open === null
      ? []
      : [
          {
            start: span.start + open.start,
            end: span.start + open.end,
            message: MESSAGE,
            group: sentence.trim().toLowerCase(),
          },
        ];
  });
}
