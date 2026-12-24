/**
 * Issue wording keyed by field and direction (R §5.6, decisions B1).
 *
 * Headlines carry no document text, so one is safe to store with an ignored
 * finding. Section names appear only in the description.
 */
import type { ToneDimensionId } from "../contracts/dimensions";
import type { ToneComparedWith, ToneIssuePresentation } from "../contracts/issue";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";
import { valueWords } from "./labels";

export type TemplateDirection = "more" | "less" | "differs";

interface DimensionTemplate {
  readonly differs: string;
  readonly why: string;
  readonly prompts: readonly string[];
}

const template = (differs: string, why: string, ...prompts: string[]): DimensionTemplate => ({
  differs,
  why,
  prompts,
});

const DIMENSION_TEMPLATES: Readonly<Record<ToneDimensionId, DimensionTemplate>> = {
  T1: template(
    "takes a different overall tone",
    "A change of tone can make the reader doubt whether one view is being given.",
    "Is this change of tone intended?",
    "Would the surrounding tone suit this passage?",
  ),
  T2: template(
    "uses a different voice",
    "A change of voice can blur who is speaking.",
    "Is it clear who holds this view?",
    "Should the voice match the rest?",
  ),
  T3: template(
    "is written at a different level of formality",
    "An uneven level of formality can read as two authors.",
    "Does this wording suit the reader?",
    "Should it match the wording elsewhere?",
  ),
  T4: template(
    "is aimed at a different reader",
    "Some readers may not follow a passage written for another audience.",
    "Who is meant to read this passage?",
    "Do any terms need explaining?",
  ),
  T5: template(
    "states things with a different level of certainty",
    "A reader may take the view as firmer or weaker than the analysis supports.",
    "Is this level of certainty intended?",
    "Does the evidence support it?",
  ),
  T6: template(
    "qualifies statements differently",
    "A missing or extra caveat can change how an opinion is understood.",
    "Should the same caveat apply here?",
    "Is the difference intended for brevity?",
  ),
  T7: template(
    "handles evidence and sources differently",
    "A reader may not be able to tell what a statement rests on.",
    "Is the source of this statement clear?",
    "Should it be attributed like the rest?",
  ),
  T8: template(
    "expresses uncertainty differently",
    "A reader may misjudge how sure the author is.",
    "Is the remaining doubt stated clearly?",
    "Should confidence be expressed as elsewhere?",
  ),
  T9: template(
    "says who acted in a different way",
    "A reader may not be able to tell who is responsible.",
    "Is it clear who did this?",
    "Should the actor be named as elsewhere?",
  ),
  T10: template(
    "uses a different level of technical detail",
    "The assumed knowledge changes for the reader.",
    "Will the reader follow these terms?",
    "Is the change of depth intended?",
  ),
  T11: template(
    "builds sentences differently",
    "A change of sentence style can interrupt the reading.",
    "Is the change intended?",
    "Would the usual style read better?",
  ),
  T12: template(
    "shapes paragraphs differently",
    "A different paragraph shape can make the argument harder to follow.",
    "Is each paragraph's point easy to find?",
    "Would the usual order help here?",
  ),
  T13: template(
    "links ideas differently",
    "Readers rely on consistent links to follow the reasoning.",
    "Is the connection between ideas clear?",
    "Is the change of style intended?",
  ),
  T14: template(
    "argues in a different way",
    "A change of approach can look like a change of purpose.",
    "Does this approach suit the section?",
    "Should it follow the rest of the document?",
  ),
  T15: template(
    "chooses words differently",
    "Loaded or unusual wording can colour the reader's view.",
    "Is this wording intended?",
    "Would a more neutral word do?",
  ),
  T16: template(
    "reaches its conclusion differently",
    "A reader may weigh the conclusion differently from the analysis.",
    "Does the conclusion match the analysis?",
    "Should the same limits be repeated here?",
  ),
};

/** Ordered fields: what "more" and "less" of each one reads as. */
const DIRECTION_WORDS: Readonly<
  Partial<Record<ObservedFieldId, readonly [more: string, less: string]>>
> = {
  "assertionStyle.strength": ["states things more firmly", "states things more tentatively"],
  "voice.construction": ["uses more passive wording", "uses more active wording"],
  "voice.authorialPresence": ["shows the author more", "shows the author less"],
  "formality.label": ["is more formal", "is less formal"],
  "qualificationStyle.frequency": ["adds more qualifications", "adds fewer qualifications"],
  "qualificationStyle.strength": ["qualifies more heavily", "qualifies more lightly"],
  "uncertaintyStyle.modality": ["sounds less certain", "sounds more certain"],
  "evidenceFraming.attribution": ["credits sources more often", "credits sources less often"],
  "technicality.density": ["is more technical", "is less technical"],
  "sentenceArchitecture.complexity": ["uses more complex sentences", "uses simpler sentences"],
  "sentenceArchitecture.targetWords": ["uses longer sentences", "uses shorter sentences"],
  "sentenceArchitecture.sentenceVariability": [
    "varies sentence length more",
    "varies sentence length less",
  ],
  "paragraphArchitecture.targetWords": ["uses longer paragraphs", "uses shorter paragraphs"],
  "lexicalPreferences.evaluativeLanguage": ["uses more judging words", "uses fewer judging words"],
};

const MAX_SECTION_NAME = 60;

export interface TemplateInput {
  readonly dimension: ToneDimensionId;
  readonly field: ObservedFieldId;
  /** `differs` for unordered fields. */
  readonly direction: TemplateDirection;
  readonly observed: ObservedValue["value"];
  readonly expected: ObservedValue["value"];
  readonly comparedWith: ToneComparedWith;
  readonly section: string;
  readonly documentLevel: boolean;
}

function behaviour(input: TemplateInput): string {
  const words = DIRECTION_WORDS[input.field];
  if (words !== undefined && input.direction !== "differs") {
    return words[input.direction === "more" ? 0 : 1];
  }
  return DIMENSION_TEMPLATES[input.dimension].differs;
}

export function templatePresentation(input: TemplateInput): ToneIssuePresentation {
  const entry = DIMENSION_TEMPLATES[input.dimension];
  const comparison = input.comparedWith === "profile" ? "your profile" : "the rest of the document";
  const place = input.documentLevel ? "Several passages" : "This passage";
  const verb = input.documentLevel ? pluralise(behaviour(input)) : behaviour(input);
  const name = input.section.trim() || "the opening section";
  const section = name.length > MAX_SECTION_NAME ? `${name.slice(0, MAX_SECTION_NAME - 1)}…` : name;
  return {
    headline: `${place} ${verb} than ${comparison}.`
      .replace("differently than", "differently from")
      .replace(/(different [a-z ]+?) than /, "$1 from "),
    description: `In “${section}” the reading is ${valueWords(input.observed)}. In ${comparison} it is ${valueWords(input.expected)}.`,
    whyItMatters: entry.why,
    reviewPrompts: [...entry.prompts],
    source: "template",
  };
}

/** "states" becomes "state" when several passages are the subject. */
function pluralise(phrase: string): string {
  const [first = "", ...rest] = phrase.split(" ");
  const verb = first === "is" ? "are" : first === "does" ? "do" : first.replace(/s$/, "");
  return [verb, ...rest].join(" ");
}
