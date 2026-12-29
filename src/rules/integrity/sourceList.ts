/**
 * The documents a report cites, against its own list of them (ST-18).
 *
 * Three things are reported: cited but not listed, listed but never cited, and one source
 * given two titles or two dates. Exhibits are matched by number, and other documents by
 * kind and date. Where the list gives its documents codes, a code cited for a document is
 * matched too. Books, cases and web pages are cited in ways this check cannot read, so
 * they are counted and never reported.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { readableText, reportPlace, type ReadableText, type ReportedPlace } from "../reportPlace";
import { namesThing, shapedUses } from "./notes/codeShapes";
import { givenTitles, otherTitle } from "./notes/exhibitTitles";
import { compareNoteDates, datesIn, type NoteDate } from "./notes/figures";
import { documentsIn, exhibitsIn, namesPublished, type NamedDocument } from "./notes/sources";

export const SOURCES_RULE_ID = "integrity/sourceList";
export const SOURCES_CATEGORY = "integrity.sources";
const REASON = "Only you know which is right. Edit the list or the text in Word.";

const LIST_HEADING =
  /\b(?:documents?|materials?|sources?|records|information)\b.{0,30}\b(?:relied|considered|reviewed|seen|provided|examined|referred|cited|supplied)\b|\b(?:list|schedule|index|table) of (?:the )?(?:documents|exhibits|sources|references)\b|^[\d.\s]*(?:appendix \w+\s*[:.–—-]?\s*)?(?:exhibits|bibliography|references|sources|documents)\s*$/iu;

/** JS1, JS-1/45, RT 2, ZQ-L-033; as it stands alone in a list or in running text. */
const REFERENCE = String.raw`(?:[A-Z]{1,5}-){0,2}[A-Z]{1,5}[- ]?\d+(?:[/.]\d+)*`;
const ENTRY = new RegExp(`^\\s*(?:exhibit\\s+)?(${REFERENCE})(?![\\p{L}\\p{N}])`, "iu");
/** "ZQ-L-044: Letter on keys", with a space, or alone in a cell. Three make a coded list. */
const CODED_LINE = new RegExp(
  `^\\s*(?:[Ee]xhibit\\s+)?(${REFERENCE})(?:\\s*:\\s*\\S|\\s+\\p{L}|\\s*$)`,
  "u",
);
/** A code after a kind of document, or alone in brackets. */
const CODED_USE = new RegExp(
  String.raw`(?:\b(?:[Dd]rawing|[Ll]etter|[Cc]ertificate|[Rr]eport|[Ee]-?mail|[Mm]inutes|[Nn]otice|[Ii]nstruction|[Ss]tatement|[Rr]ecord|[Pp]hotograph|[Dd]ocument|[Ii]nvoice)s?\s+(?:(?:[Nn]o|[Rr]ef)\.?\s+)?|[([](?=\s*${REFERENCE}\s*[)\]]))\s*(${REFERENCE})(?![\p{L}\p{N}-])`,
  "gu",
);
/** A code as a list may write it, with spaces for hyphens. */
const SPACED_CODE = /(?<![\p{L}\p{N}])(?:[A-Z]{1,5}[- ]){0,2}[A-Z]{1,5}[- ]?\d+(?:[/.]\d+)*/gu;
/** Published standards, which are not the report's own documents. */
const STANDARD = /^(?:BS|EN|ISO|IEC|DIN|ASTM)(?![A-Z])/u;
const ONLY_NUMBER = /^\s*(\d{1,3})\.?\s*$/u;
/** "Exhibits RT-1 to RT-3", "Exhibits RT-1, RT-2 and RT-4". */
const SEVERAL = new RegExp(
  `\\bexhibits\\s+(${REFERENCE}|\\d+)((?:\\s*(?:,|and|&|to|[-–])\\s*(?:and\\s+)?(?:${REFERENCE}|\\d+))+)`,
  "giu",
);
/** Kinds of document so general that they do not name one. */
const GENERAL = new Set(["record", "statement", "submission", "application", "order", "contract"]);

export interface SourceCheck {
  readonly findings: readonly ReportedPlace[];
  /** Whether the report has a list to compare with. */
  readonly hasList: boolean;
  readonly compared: number;
  /** Listed or cited in a way this check cannot read. */
  readonly unread: number;
}

interface Place {
  readonly entry: ReadableText;
  readonly start: number;
  readonly end: number;
}

interface Listed extends Place {
  readonly key: string | null;
  /** The reference as the list writes it. */
  readonly raw: string | null;
  readonly name: string;
  readonly document: NamedDocument | null;
}

interface Cited extends Place {
  readonly key: string;
  readonly raw: string;
}

const withArticle = (noun: string): string => `${/^[aeiou]/u.test(noun) ? "an" : "a"} ${noun}`;
const keyOf = (raw: string): string => raw.replace(/[-\s]/gu, "").toUpperCase();
const within = (part: string, whole: string): boolean =>
  part === whole || part.startsWith(`${whole}/`) || part.startsWith(`${whole}.`);
const related = (a: string, b: string): boolean => within(a, b) || within(b, a);

/** The list runs from its heading to the next one. */
function splitList(entries: readonly ReadableText[]) {
  const listed: ReadableText[] = [];
  const text: ReadableText[] = [];
  let inside = false;
  entries.forEach((entry) => {
    if (entry.node.type === "heading") inside = LIST_HEADING.test(entry.text);
    else (inside ? listed : text).push(entry);
  });
  return { listed, text };
}

const isDateOnly = (text: string): NoteDate | null => {
  const [date, ...more] = datesIn(text);
  if (date === undefined || more.length > 0) return null;
  return text.replace(date.raw, "").trim().length <= 1 ? date : null;
};

/** A list set out as a table arrives cell by cell: number, title, date. */
function readList(entries: readonly ReadableText[]): { listed: Listed[]; unread: number } {
  const listed: Listed[] = [];
  let unread = 0;
  let key: (Place & { key: string; raw: string }) | null = null;
  const numbered = entries.some(({ text }) => /^\s*(?:exhibit|tab)(?:\s+no\.?)?\s*$/iu.test(text));
  entries.forEach((entry, i) => {
    const { text } = entry;
    const reference = ENTRY.exec(text)?.[1] ?? (numbered ? ONLY_NUMBER.exec(text)?.[1] : undefined);
    const alone = reference !== undefined && text.trim().length <= reference.length + 10;
    const at = reference === undefined ? 0 : text.indexOf(reference);
    if (reference !== undefined && alone) {
      key = { entry, start: at, end: at + reference.length, key: keyOf(reference), raw: reference };
      const next = entries[i + 1]?.text ?? "";
      if (ENTRY.test(next) || next === "") listed.push({ ...key, name: reference, document: null });
      return;
    }
    if (isDateOnly(text) !== null) return;
    const after = isDateOnly(entries[i + 1]?.text ?? "");
    const [first = null] = documentsIn(text);
    const document = first === null ? null : { ...first, date: first.date ?? after };
    const own = reference === undefined ? key : { key: keyOf(reference), raw: reference };
    key = null;
    const name = (/^[^.;]*/u.exec(text)?.[0] ?? text).trim().slice(0, 80);
    if (own !== null || (document !== null && document.date !== null)) {
      const end = Math.max(1, text.trimEnd().length);
      listed.push({
        entry,
        start: 0,
        end,
        key: own?.key ?? null,
        raw: own?.raw ?? null,
        name,
        document,
      });
    } else if (text.trim().split(/\s+/u).length > 2 || namesPublished(text)) unread += 1;
  });
  return { listed, unread };
}

function citedIn(entries: readonly ReadableText[]): Cited[] {
  return entries.flatMap((entry) => {
    const { text } = entry;
    const single = exhibitsIn(text).map((e) => ({
      entry,
      ...{ start: e.start, end: e.end, key: e.key, raw: e.raw },
    }));
    const several = [...text.matchAll(SEVERAL)].flatMap((match) => {
      const place = { entry, start: match.index, end: match.index + match[0].length };
      const keys = [
        match[1] ?? "",
        ...(match[2] ?? "").split(/,|\band\b|&|\bto\b|(?<=\d)\s*[-–]/iu),
      ]
        .map((part) => keyOf(part.trim()))
        .filter((part) => /\d/u.test(part));
      const letters = /^[A-Z]*/u.exec(keys[0] ?? "")?.[0] ?? "";
      const whole = keys.map((k) => (/^\d/u.test(k) ? `${letters}${k}` : k));
      const [from, to] = whole.map((k) => Number(/(\d+)$/u.exec(k)?.[1] ?? NaN));
      const isRange = whole.length === 2 && /\bto\b|\d\s*[-–]\s*[A-Z\d]/iu.test(match[2] ?? "");
      const all =
        isRange && from !== undefined && to !== undefined && to > from && to - from < 200
          ? Array.from({ length: to - from + 1 }, (_x, n) => `${letters}${from + n}`)
          : whole;
      // "RT-4", as the report writes the first of them.
      const prefix = (match[1] ?? "").replace(/\d[\d/.]*$/u, "").toUpperCase();
      const written = (k: string): string => `${prefix}${k.slice(letters.length)}`;
      return all.map((k) => ({ ...place, key: k, raw: `Exhibit ${written(k)}` }));
    });
    return [...single, ...several];
  });
}

/**
 * Documents cited by their code. A code must be built like a listed one, with two groups of
 * letters, or begin as one does, so that "pump P-101" is not taken for a document.
 */
function codedUses(region: readonly ReadableText[], text: readonly ReadableText[]): Cited[] {
  const coded = region.flatMap(({ text: line }) => CODED_LINE.exec(line)?.[1] ?? []);
  if (coded.length < 3) return [];
  const first = (code: string): string => /^[A-Z]+/u.exec(code)?.[0] ?? "";
  const prefixes = new Set(coded.map(first));
  const written = new Set(
    region.flatMap(({ text: line }) => [...line.matchAll(SPACED_CODE)].map(([c]) => keyOf(c))),
  );
  const worded = text.flatMap((entry) =>
    [...entry.text.matchAll(CODED_USE)].flatMap((match): Cited[] => {
      const raw = match[1] ?? "";
      const alike = (raw.match(/[A-Z]+/gu)?.length ?? 0) > 1 || prefixes.has(first(raw));
      if (!alike || STANDARD.test(raw) || written.has(keyOf(raw))) return [];
      if (namesThing(entry.text.slice(0, match.index + match[0].length - raw.length))) return [];
      const end = match.index + match[0].length;
      return [{ entry, start: end - raw.length, end, key: keyOf(raw), raw }];
    }),
  );
  const shaped = shapedUses(coded, text).flatMap((use): Cited[] =>
    STANDARD.test(use.raw) || written.has(keyOf(use.raw)) ? [] : [{ ...use, key: keyOf(use.raw) }],
  );
  return [...worded, ...shaped].sort((a, b) => a.start - b.start);
}

/** The list's title for a line, without its code and anything said after the title. */
const listTitle = (name: string): string =>
  name
    .replace(new RegExp(`^\\s*(?:exhibit\\s+)?${REFERENCE}\\s*[:–—-]?\\s*`, "iu"), "")
    .split(/\s+(?:from|of|dated|by|to|on|for)\b|[,(]/iu)[0]
    ?.trim() ?? "";

/** Every reference standing in the text, with or without the word "Exhibit". */
function mentioned(entries: readonly ReadableText[], cited: readonly Cited[]): Set<string> {
  const keys = new Set(cited.map(({ key }) => key));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${REFERENCE}`, "gu");
  entries.forEach(({ text }) => {
    for (const match of text.matchAll(pattern)) keys.add(keyOf(match[0]));
  });
  return keys;
}

const sameDay = (a: NoteDate, b: NoteDate): boolean => compareNoteDates(a, b) !== "differs";
const dated = (document: NamedDocument | null): document is NamedDocument & { date: NoteDate } =>
  document?.date != null && document.date.day > 0;

export function checkSources(nodes: readonly DocumentNode[]): SourceCheck {
  const entries = readableText(nodes);
  const { listed: region, text } = splitList(entries);
  const { listed, unread: unreadLines } = readList(region);
  const cited = citedIn(text);
  const uses = [...cited, ...codedUses(region, text)];
  const documents = text.flatMap((entry) =>
    documentsIn(entry.text).map((document) => ({ entry, document })),
  );
  const findings: ReportedPlace[] = [];
  const report = (place: Place, message: string, group: string): void => {
    if (place.entry.quoted(place.start, place.end)) return;
    const finding = reportPlace({
      ruleId: SOURCES_RULE_ID,
      category: SOURCES_CATEGORY,
      node: place.entry.node,
      start: place.start,
      end: place.end,
      message,
      classification: "possible_inconsistency",
      correctionReason: REASON,
      group,
    });
    if (finding !== null) findings.push(finding);
  };

  // One source, two dates: the same kind of document with the same reference or exhibit.
  const byReference = new Map<string, NamedDocument & { date: NoteDate }>();
  const everywhere = [
    ...documents,
    ...listed.flatMap(({ entry, document }) => (document === null ? [] : [{ entry, document }])),
  ];
  everywhere.forEach(({ entry, document }) => {
    if (!dated(document) || document.reference === null) return;
    const key = `${document.noun}|${document.reference}`;
    const known = byReference.get(key);
    if (known === undefined) byReference.set(key, document);
    else if (!sameDay(known.date, document.date)) {
      const { start, end, noun, reference, date } = document;
      const message = `The ${noun} ${reference} is dated ${date.raw} here and ${known.date.raw} elsewhere.`;
      report({ entry, start, end }, message, `two|${key}`);
    }
  });

  if (listed.length === 0) {
    return { findings, hasList: region.length > 0, compared: 0, unread: unreadLines };
  }
  const keys = [...new Set(listed.flatMap(({ key }) => (key === null ? [] : [key])))];
  const reported = new Set<string>();
  if (keys.length > 0) {
    uses.forEach((use) => {
      if (reported.has(use.key) || keys.some((key) => related(use.key, key))) return;
      reported.add(use.key);
      report(use, `${use.raw} is cited but is not in the list of documents.`, "cited");
    });
  }
  const used = [...mentioned(text, cited)];
  const kinds = new Set(listed.flatMap(({ document }) => (dated(document) ? [document.noun] : [])));
  const seen = new Set<string>();
  documents.forEach(({ entry, document }) => {
    if (!dated(document) || !kinds.has(document.noun) || GENERAL.has(document.noun)) return;
    const { noun, date, start } = document;
    const id = `${noun}|${date.year}-${date.month}-${date.day}`;
    const known = listed.some(
      (line) =>
        (dated(line.document) && sameDay(line.document.date, date)) ||
        datesIn(line.entry.text).some((other) => sameDay(other, date)),
    );
    // A letter named with its exhibit is compared by the exhibit's number below.
    const hasExhibit = exhibitsIn(entry.text).some(({ key }) => keys.some((k) => related(key, k)));
    if (known || hasExhibit || seen.has(id)) return;
    seen.add(id);
    const end = Math.max(document.end, date.end);
    const message = `The ${noun} of ${date.raw} is cited but is not in the list of documents.`;
    report({ entry, start: Math.min(start, date.start), end }, message, "cited");
  });

  const textDates = text.flatMap((entry) => datesIn(entry.text));
  listed.forEach((line) => {
    const { key, raw, document, name } = line;
    const isUsed =
      (key !== null && used.some((use) => related(use, key))) ||
      (dated(document) && textDates.some((date) => date.day > 0 && sameDay(date, document.date)));
    if (!isUsed) {
      const label = raw === null || name.includes(raw) ? name : `${raw}, ${name},`;
      report(line, `${label} is listed but is not cited in the report.`, "listed");
    }
    if (key === null) return;
    // One exhibit given another title or date where the text names it.
    const title = listTitle(name);
    text.forEach((entry) => {
      for (const use of exhibitsIn(entry.text)) {
        if (use.key !== key) continue;
        for (const given of givenTitles(entry.text, use)) {
          if (!otherTitle(given.title, title)) continue;
          // Two kinds of document that the check below reads are reported there.
          if (document !== null && documentsIn(given.title).length > 0) continue;
          const message = `${use.raw} is called the ${given.title} here and “${title}” in the list.`;
          report({ entry, start: given.start, end: given.end }, message, `two|${key}`);
        }
      }
      if (document === null) return;
      const [exhibit, ...others] = exhibitsIn(entry.text);
      const [named, ...more] = documentsIn(entry.text);
      if (exhibit?.key !== key || named === undefined || others.length + more.length > 0) return;
      const between = entry.text.slice(
        Math.min(named.end, exhibit.end),
        Math.max(named.start, exhibit.start),
      );
      if (/[.;]\s/u.test(between)) return;
      const place = { entry, start: Math.min(named.start, exhibit.start), end: exhibit.end };
      const span = { ...place, end: Math.max(named.end, exhibit.end) };
      if (named.noun !== document.noun) {
        if (GENERAL.has(named.noun) || GENERAL.has(document.noun) || between.length > 20) return;
        const message = `${exhibit.raw} is called ${withArticle(named.noun)} here and ${withArticle(document.noun)} in the list.`;
        report(span, message, `two|${key}`);
      } else if (dated(named) && dated(document) && !sameDay(named.date, document.date)) {
        const message = `${exhibit.raw} is dated ${named.date.raw} here and ${document.date.raw} in the list.`;
        report(span, message, `two|${key}`);
      }
    });
  });
  const published = text.filter((entry) => namesPublished(entry.text)).length;
  return {
    findings: findings.sort((a, b) => a.range.start - b.range.start),
    hasList: true,
    compared: listed.length,
    unread: unreadLines + published,
  };
}
