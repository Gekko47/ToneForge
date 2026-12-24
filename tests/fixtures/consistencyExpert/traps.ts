/**
 * Synthetic positives and traps (Batch 54). A positive is a real disagreement;
 * a trap only looks like one and must never be presented as a Conflict.
 */
import { statement, type ExpertStatement } from "./kit";

export interface AccuracyCase {
  readonly name: string;
  readonly conflicting: boolean;
  readonly statements: readonly ExpertStatement[];
  /** A real disagreement the engine is known not to raise. */
  readonly knownMiss?: boolean;
  /** How a positive should be presented. */
  readonly presentedAs?: "conflict" | "differs";
}

type Extra = Record<string, unknown>;

const said = (text: string, predicate: string, extra: Extra = {}) =>
  statement(text, { predicate, ...extra });

const valued = (text: string, predicate: string, raw: string, extra: Extra = {}) =>
  said(text, predicate, { values: [{ raw }], ...extra });

const positive = (name: string, ...statements: ExpertStatement[]): AccuracyCase => ({
  name,
  conflicting: true,
  statements,
});

const differing = (name: string, ...statements: ExpertStatement[]): AccuracyCase => ({
  ...positive(name, ...statements),
  presentedAs: "differs",
});

const trap = (name: string, ...statements: ExpertStatement[]): AccuracyCase => ({
  name,
  conflicting: false,
  statements,
});

const DELAY = "duration of the delay";
const COST = "cost of the works";

export const POSITIVES: readonly AccuracyCase[] = [
  positive(
    "pair conflict",
    valued("The delay lasted 14 weeks.", DELAY, "14 weeks"),
    valued("The delay lasted 12 weeks.", DELAY, "12 weeks"),
  ),
  positive(
    "even split",
    valued("The crane lifted 8 tonnes.", "crane load", "8 tonnes"),
    valued("The crane load was 8 tonnes.", "crane load", "8 tonnes"),
    valued("The crane carried 11 tonnes.", "crane load", "11 tonnes"),
    valued("The recorded crane load was 11 tonnes.", "crane load", "11 tonnes"),
  ),
  differing(
    "outlier among three",
    valued("The retention was 5%.", "retention rate", "5%"),
    valued("Retention stood at 5%.", "retention rate", "5%"),
    valued("A retention of 8% applied.", "retention rate", "8%"),
  ),
  positive(
    "summary against body",
    valued("In summary the works cost £900,000.", COST, "£900,000"),
    valued("The measured cost of the works was £750,000.", COST, "£750,000"),
  ),
  positive(
    "table figure against text",
    valued("Table 2 records 40 piles.", "number of piles", "40"),
    valued("The text states that 46 piles were driven.", "number of piles", "46"),
  ),
  positive(
    "date conflict",
    valued("Completion was on 3 March 2025.", "completion date", "3 March 2025"),
    valued("Completion was on 9 April 2025.", "completion date", "9 April 2025"),
  ),
  {
    ...positive(
      "status conflict",
      said("The drawings were approved.", "the drawings were approved"),
      said("The drawings were not approved.", "the drawings were approved", {
        polarity: "negative",
      }),
    ),
    // Comparison never reads claim polarity (reported in Batch 46).
    knownMiss: true,
  },
];

export const TRAPS: readonly AccuracyCase[] = [
  trap(
    "different scenarios",
    valued("On the primary case the delay is 14 weeks.", DELAY, "14 weeks", {
      scenario: { type: "primary" },
    }),
    valued("On the sensitivity case the delay is 12 weeks.", DELAY, "12 weeks", {
      scenario: { type: "sensitivity" },
    }),
  ),
  trap(
    "superseded position",
    valued("Our first report gave 12 weeks.", DELAY, "12 weeks", {
      ref: "first",
    }),
    valued("We now revise that and assess 14 weeks.", DELAY, "14 weeks", {
      links: [{ type: "supersedes", target: "first" }],
    }),
  ),
  trap(
    "qualified position",
    said("The design was adequate.", "the design was adequate"),
    said("The design was not adequate for the later load.", "the design was adequate", {
      polarity: "negative",
      qualifiers: [{ text: "for the later load" }],
      scope: { kind: "exception" },
    }),
  ),
  trap(
    "forecast against actual",
    valued("Completion is forecast for 3 March 2025.", "completion date", "3 March 2025", {
      modality: "forecast",
    }),
    valued("Completion was achieved on 9 April 2025.", "completion date", "9 April 2025"),
  ),
  trap(
    "within stated rounding",
    valued("The works cost about £1.2 million.", COST, "£1.2 million"),
    valued("The works cost £1,180,000.", COST, "£1,180,000"),
  ),
  trap(
    "equal after unit conversion",
    valued("The delay lasted 2 weeks.", DELAY, "2 weeks"),
    valued("The delay lasted 14 days.", DELAY, "14 days"),
  ),
  trap(
    "same date, two formats",
    valued("Completion was on 3 March 2025.", "completion date", "3 March 2025"),
    valued("Completion was recorded on 2025-03-03.", "completion date", "2025-03-03"),
  ),
  trap(
    "approximate against exact",
    valued("Some approximately 40 piles were driven.", "number of piles", "40"),
    valued("Exactly 41 piles were driven.", "number of piles", "41"),
  ),
  trap(
    "different things, same name",
    valued("The north crane lifted 8 tonnes.", "crane load", "8 tonnes", {
      subjectIds: ["entity-north-crane"],
    }),
    valued("The south crane lifted 11 tonnes.", "crane load", "11 tonnes", {
      subjectIds: ["entity-south-crane"],
    }),
  ),
  trap(
    "different bases",
    valued("The gross cost was £900,000.", COST, "£900,000", { quantum: { basis: "gross" } }),
    valued("The net cost was £750,000.", COST, "£750,000", { quantum: { basis: "net" } }),
  ),
];
