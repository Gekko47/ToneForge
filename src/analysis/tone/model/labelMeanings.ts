/**
 * What each Tone label means, in the words the model is given.
 *
 * Keyed like `MODEL_VOCABULARY`: dimension, then the field's short key, then the
 * permitted answer. Without these a model has to guess where "qualified" stops
 * and "conditional" starts, and two runs guess differently. Raise
 * `TONE_PROMPT_VERSION` when a meaning changes.
 */
import type { ToneDimensionId } from "../contracts/dimensions";

export interface LabelMeaning {
  readonly asks: string;
  /** Each permitted answer with a short meaning or example. */
  readonly labels: Readonly<Record<string, string>>;
}

export const LABEL_MEANINGS: Readonly<
  Partial<Record<ToneDimensionId, Readonly<Record<string, LabelMeaning>>>>
> = {
  T1: {
    stance: {
      asks: "the writer's attitude",
      labels: {
        neutral_objective: 'reports without taking sides, "the notice was served on 3 May"',
        analytical: 'reasons from evidence, "the records show, therefore"',
        assertive: 'states a view firmly, "the delay was caused by late access"',
        cautious_reserved: 'holds back, "it may be that"',
        persuasive_advocacy: 'argues for one side, "it is plain that the claim must succeed"',
        advisory_recommendatory: 'tells the reader what to do, "I recommend a further survey"',
        conversational_informal: 'chats, "so what went wrong?"',
        critical_evaluative: 'judges quality, "the programme was poorly maintained"',
        empathetic_supportive: 'shows sympathy, "the difficulties are understandable"',
      },
    },
  },
  T4: {
    primary: {
      asks: "the reader the wording is pitched at",
      labels: {
        plain: "any reader",
        professional: "a business reader",
        technical: "someone who works in the trade",
        expert: "an expert explaining an opinion to a court or tribunal",
        academic: "a scholar, with theory and literature",
        "legal-technical": "a lawyer, with contract terms and clauses",
      },
    },
  },
  T5: {
    strength: {
      asks: "how firmly the main point is put",
      labels: {
        categorical: '"late access caused the delay"',
        qualified: '"late access was probably the main cause"',
        conditional: '"if the records are right, late access caused the delay"',
        provisional: '"my present view, pending disclosure, is"',
      },
    },
    ordering: {
      asks: "which comes first",
      labels: {
        "evidence-first": "the facts, then the point",
        "conclusion-first": "the point, then the facts",
        interleaved: "the two alternate",
      },
    },
    directness: {
      asks: "how plainly the point is made",
      labels: {
        direct: '"the method is wrong"',
        measured: '"the method has a significant weakness"',
        indirect: '"questions could be asked about the method"',
      },
    },
  },
  T6: {
    frequency: {
      asks: "how often statements are qualified",
      labels: {
        rare: "hardly any",
        occasional: "some",
        frequent: "most",
      },
    },
    conditionals: {
      asks: 'whether "if", "unless" or "provided that" limits a point',
      labels: { true: "at least one point depends on a condition", false: "none does" },
    },
    strength: {
      asks: "how much the qualifications weaken the points",
      labels: {
        light: '"broadly", "in general"',
        moderate: '"probably", "on the evidence seen"',
        heavy: '"it is not possible to be certain"',
      },
    },
    exceptions: {
      asks: "where exceptions are given",
      labels: {
        none: "no exception is given",
        inline: "within the sentence they limit",
        dedicated: "in a sentence or paragraph of their own",
      },
    },
  },
  T7: {
    recordFirst: {
      asks: "whether the record is set out before the comment on it",
      labels: {
        true: '"the diary records rain. I infer"',
        false: '"I infer rain, from the diary"',
      },
    },
    attribution: {
      asks: "how often facts are tied to a source",
      labels: {
        none: "never",
        occasional: "some facts",
        systematic: "nearly every fact",
      },
    },
    quotation: {
      asks: "how often sources are quoted word for word",
      labels: { rare: "hardly ever", selective: "key words only", frequent: "often or at length" },
    },
    explicitReferences: {
      asks: "whether sources can be looked up",
      labels: { true: '"Exhibit JS-1, page 4"', false: '"the correspondence"' },
    },
    progression: {
      asks: "how the passage moves",
      labels: {
        "source-analysis-conclusion": "source, then reasoning, then opinion",
        "claim-evidence": "a point, then its support",
        narrative: "events in the order they happened",
      },
    },
  },
  T8: {
    incompleteEvidence: {
      asks: "how gaps in the evidence are handled",
      labels: {
        stated: '"I have not seen the site diaries for May"',
        implied: '"on the records available"',
        suppressed: "a gap is evident and not mentioned",
      },
    },
    confidenceLanguage: {
      asks: "whether the writer says how sure they are",
      labels: {
        explicit: '"on the balance of probabilities"',
        implicit: '"it appears that"',
        absent: "no sign of how sure",
      },
    },
    modality: {
      asks: 'how often "may", "might", "could" and "would" appear',
      labels: { frequent: "in most sentences", occasional: "in some", rare: "hardly ever" },
    },
    avoidsUnsupportedCertainty: {
      asks: "whether firm statements have support in the passage",
      labels: { true: "each firm statement has a reason or source", false: "one or more has none" },
    },
  },
  T9: {
    actorNaming: {
      asks: "how the people who act are named",
      labels: {
        named: '"Acme Ltd issued the notice"',
        role: '"the Contractor issued the notice"',
        impersonal: '"the notice was issued"',
        mixed: "more than one of these, with none dominant",
      },
    },
    attributionPrecision: {
      asks: "how exactly views and actions are tied to someone",
      labels: {
        exact: '"in his letter of 3 May the Engineer said"',
        general: '"the Employer\'s team said"',
        unspecified: '"it was said"',
      },
    },
  },
  T10: {
    density: {
      asks: "how many specialist terms there are",
      labels: {
        low: "few or none",
        medium: "some in most sentences",
        high: "several in a sentence",
      },
    },
    explainsTerms: {
      asks: "whether specialist terms are explained",
      labels: {
        true: '"float, the time an activity can slip"',
        false: "they are used unexplained",
      },
    },
    abbreviationTendency: {
      asks: "how abbreviations are used",
      labels: {
        none: "there are none",
        "first-use": "spelled out when first used",
        permissive: "used without being spelled out",
      },
    },
  },
  T12: {
    function: {
      asks: "the job the passage does",
      labels: {
        topic: "introduces a subject",
        evidence: "sets out facts or records",
        analysis: "reasons about them",
        conclusion: "gives an opinion or result",
        mixed: "more than one of these, with none dominant",
      },
    },
    ordering: {
      asks: "how the passage is arranged",
      labels: {
        "topic-evidence-conclusion": "subject, facts, then result",
        "conclusion-evidence": "result, then facts",
        chronological: "by date",
        comparative: "one thing set against another",
      },
    },
    propositions: {
      asks: "how many main points it makes",
      labels: { single: "one", multiple: "two or more" },
    },
  },
  T14: {
    style: {
      asks: "the approach taken",
      labels: {
        "direct-analytical": "goes straight to the issue and reasons about it",
        narrative: "tells what happened",
        forensic: "tests records closely against each other",
        comparative: "weighs alternatives",
        argumentative: "presses for one answer",
        explanatory: "makes a subject clear to the reader",
      },
    },
  },
  T16: {
    form: {
      asks: "how the conclusion is given",
      labels: {
        concise: "a short plain result",
        qualified: "a result with its limits",
        recap: "earlier points repeated",
        opinion: '"in my opinion", with reasons',
        none: "no conclusion is given",
      },
    },
    avoidsRepetition: {
      asks: "whether it adds to the earlier text",
      labels: { true: "it draws the points together", false: "it repeats earlier wording" },
    },
  },
};
