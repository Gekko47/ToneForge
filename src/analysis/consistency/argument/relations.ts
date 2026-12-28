/** The one kind of question this part asks the AI: which options stand in this relation? */
import { z } from "zod";
import { parseModelJson } from "../../../ai/providers/modelJson";
import { DOCUMENT_DATA_RULE, documentData } from "../../../shared/utils/documentData";

/** Change when a meaning or the reply shape changes, so old answers are not reused. */
export const RELATIONS_VERSION = "relations-v3";

interface Meaning {
  readonly means: string;
  readonly statement: string;
  readonly yes: string;
  readonly no: string;
}

/** `no` is the near miss that matters most for that relation. */
export const RELATIONS = {
  answers: {
    means:
      "The statement is something the expert was asked. The option gives the expert's own answer to it, or to part of it.",
    statement: "Whether the contractor finished late.",
    yes: "In my opinion the works were finished six weeks late.",
    no: "The contract required the works to be finished by 1 May.",
  },
  basis: {
    means:
      "The statement is the expert's opinion. The option gives a fact, document, calculation or reason that the opinion rests on. The same opinion said again is not a basis.",
    statement: "In my opinion the pump failed because it ran dry.",
    yes: "The seals were burnt, which happens when no water reaches them.",
    no: "I conclude that the pump ran dry and failed.",
  },
  same: {
    means:
      "Both give the expert's opinion on exactly the same point: the same subject and the same event. How sure the expert is may differ.",
    statement: "The leak may have caused the stain.",
    yes: "The leak caused the stain.",
    no: "The leak caused the ceiling to fall.",
  },
  lessSure: {
    means:
      "Both give the expert's opinion on exactly the same point, and the option shows more doubt about it than the statement does.",
    statement: "The leak caused the stain.",
    yes: "One explanation for the stain is the leak.",
    no: "I am sure that the stain came from the leak.",
  },
  denies: {
    means:
      "One says that something is so and the other says that it is not so, of the same thing at the same time and place, so both cannot be true.",
    statement: "The valve was inspected in March.",
    yes: "No inspection of the valve took place in March.",
    no: "The valve was not inspected in April.",
  },
  clashes: {
    means:
      "Both sentences are about exactly the same single thing, and what they say of it cannot both be true: they give it a different name, person, role, meaning, material, place, state, figure, date or cause. It does not count when both can be true: two different items, people, times or stages, a part and the whole, a plan and what happened, one party's view and another's, or one sentence adding detail to the other.",
    statement: "The survey was carried out by Ms Hale.",
    yes: "Mr Dunn carried out the survey.",
    no: "Mr Dunn checked the survey.",
  },
  sameValue: {
    means:
      "Both sentences say how much, how many, how long or when about one single thing, whatever words each uses. The figures or dates in them always differ: that is expected, and never a reason against a match. It is not one thing when one is planned and the other actual, one claimed and the other assessed, one a part and the other the total, or when they concern different items, events, people, times or stages.",
    statement: "The repair of the roof cost £4,000.",
    yes: "Fixing the roof came to £4,700.",
    no: "The roof was expected to cost £4,700.",
  },
  relies: {
    means:
      "The statement is an assumption. The option is an opinion or calculation that depends on it.",
    statement: "I have assumed that the crane was available every day.",
    yes: "With the crane in use each day, the lifts would have taken two weeks.",
    no: "The crane was hired from a local firm.",
  },
  changes: {
    means:
      "The statement is an assumption. The option takes a different position on the same matter, so the expert cannot be relying on both.",
    statement: "I have assumed a working week of five days.",
    yes: "The calculation allows for six working days in each week.",
    no: "I have assumed that no work was done at Christmas.",
  },
  outside: {
    means:
      "The statement says what the report does not deal with. The option gives the expert's own opinion on that very matter. An opinion on a neighbouring matter, or on what the report says it does cover, does not count.",
    statement: "I have not considered the condition of the roof.",
    yes: "In my opinion the roof was badly built.",
    no: "In my opinion the walls were badly built.",
  },
  method: {
    means:
      "The statement gives the method the expert used. The option says that the expert used a different method for the same analysis. A method that is only described, rejected or used by somebody else does not count.",
    statement: "I have used a time impact analysis.",
    yes: "My as-planned against as-built comparison shows the delay to be 40 days.",
    no: "The claimant used an as-planned against as-built comparison.",
  },
  version: {
    means:
      "The statement is one party's account of a fact. The option is another party's account of the same fact, and both accounts cannot be right.",
    statement: "The tenant says that the boiler failed in January.",
    yes: "The landlord's case is that the boiler was working until April.",
    no: "The landlord says that the boiler was serviced each year.",
  },
  opinionOn: {
    means:
      "The statement is a party's account. The option gives the expert's own opinion of that account, or of what follows if it is right.",
    statement: "The tenant says that the boiler failed in January.",
    yes: "If the boiler failed in January, the pipes would have frozen in February.",
    no: "In my opinion the boiler was of a common type.",
  },
  noteConflict: {
    means:
      "The option is a note to the statement. The two cannot both be right. A note that adds detail, a source or a reason does not count.",
    statement: "The survey covered every room.",
    yes: "The cellar could not be opened and was not surveyed.",
    no: "The survey took two days.",
  },
} as const satisfies Readonly<Record<string, Meaning>>;

export type Relation = keyof typeof RELATIONS;

export interface RelationTask {
  readonly id: string;
  readonly relation: Relation;
  readonly statement: string;
  readonly options: readonly string[];
}

export const RELATIONS_SYSTEM = [
  "You compare sentences from one expert report. You do not judge whether the report is right.",
  DOCUMENT_DATA_RULE,
  'Reply with JSON only: {"results": [{"id": "<task id>", "matches": [<option numbers>]}]}.',
  'Give one result for every task. "matches" lists the options that stand in the relation, and is [] when none does.',
  'When a task cannot be decided from the words given, use "matches": null.',
].join("\n");

export function relationsPrompt(
  tasks: readonly RelationTask[],
  opts: { includeRawText: boolean },
): string {
  if (opts.includeRawText !== true) {
    throw new Error(
      "relationsPrompt requires includeRawText: true — raw document text must not leave the add-in without explicit user opt-in",
    );
  }
  const used = [...new Set(tasks.map(({ relation }) => relation))];
  return [
    "For each task, say which options stand in the named relation to the statement.",
    "",
    "The relations:",
    ...used.flatMap((name) => {
      const { means, statement, yes, no } = RELATIONS[name];
      return [
        `- ${name}: ${means}`,
        `  Example: for "${statement}", "${yes}" matches and "${no}" does not.`,
      ];
    }),
    "",
    "The tasks:",
    documentData(
      tasks.map(({ id, relation, statement, options }) => ({
        id,
        relation,
        statement,
        options: options.map((text, index) => ({ number: index + 1, text })),
      })),
    ),
  ].join("\n");
}

const EnvelopeSchema = z.object({ results: z.array(z.unknown()) });
const ResultSchema = z.object({
  id: z.coerce.string(),
  matches: z.array(z.coerce.number().int()),
});

/**
 * The options each task matched, from 0. A task with no usable result is absent, which is
 * never the same as one with no matches. Null when the reply cannot be read at all.
 */
export function readRelations(
  text: string,
  tasks: readonly RelationTask[],
): Map<string, readonly number[]> | null {
  const envelope = parseModelJson(text, EnvelopeSchema);
  if (envelope === null) return null;
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const found = new Map<string, readonly number[]>();
  envelope.results.forEach((entry) => {
    const parsed = ResultSchema.safeParse(entry);
    const task = parsed.success ? byId.get(parsed.data.id) : undefined;
    if (!parsed.success || task === undefined) return;
    const { matches } = parsed.data;
    // A number that is not an option shows the reply cannot be trusted for this task.
    if (matches.some((number) => number < 1 || number > task.options.length)) return;
    found.set(
      task.id,
      [...new Set(matches)].map((number) => number - 1),
    );
  });
  return found;
}
