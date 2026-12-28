/** For the marked reports in `live/argument`: the pairs a careful reader would match. */
import type { TruePair } from "../helpers/judgedArgument";

const answers = (question: string, answer: string): TruePair => ["answers", question, answer];
const basis = (opinion: string, reason: string): TruePair => ["basis", opinion, reason];
const version = (a: string, b: string): TruePair => ["version", a, b];
const view = (account: string, opinion: string): TruePair => ["opinionOn", account, opinion];

export const ARGUMENT_TRUTH: readonly TruePair[] = [
  answers("Was the hull sound", "I do not think the hull was sound"),
  answers("pre-purchase survey", "A competent surveyor"),
  answers("The cost of putting", "£18,400"),
  answers("keel bolts needed", "another five years"),
  answers("condition of the engine", "tired but serviceable"),
  answers("likely date of the grounding", "March and May 2019"),
  answers("sailed to Cowes", "taken her to Cowes"),
  answers("worth in her true condition", "£41,000"),
  basis("the first thing to burn", "Lint catches fire"),
  basis("let the fire grow", "had been painted over"),
  basis("silenced the alarm", "cleared by hand"),
  basis("by the stairs", "Smoke marks run"),
  ["relies", "the ground was clay", "On a clay soil"],
  version("gate was shut", "gate stood open"),
  version("ladder was on the lawn", "ladder was on the gravel"),
  version("lame on arrival", "position is that the mare was sound"),
  version("lights were on", "lights were off"),
  version("heating failed", "heating worked all winter"),
  view("gate was shut", "must have jumped"),
  view("on the gravel", "the feet to slip"),
  view("position is that the mare was sound", "the injury happened"),
  view("lights were on", "With the lights on"),
  answers("retaining wall lean", "Water trapped behind"),
  answers("designed by a competent", "Whoever designed"),
  answers("works now required", "£36,000"),
  answers("excavation played a part", "neighbour's trench"),
  answers("2016 repair was worthwhile", "money thrown away"),
  basis("failing for years", "rusted across half"),
  basis("rain came in", "Rainwater stains"),
  basis("a modern repair", "contains no lime"),
  ["relies", "stored at ground level", "Stored at ground level"],
  version("horse bolted", "horse was walking"),
  version("floor was wet", "mopped dry"),
  version("in place by Friday", "not in place until Tuesday"),
  version("runway lights were out", "runway lights were on"),
  view("horse was walking", "A walking horse"),
  view("floor was wet", "A wet floor"),
  view("in place by Friday", "Had the beam been"),
];
