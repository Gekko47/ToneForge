/** An invented report holding everything the three sets of rules ask for, by requirement. */
import { REQUIREMENTS } from "../../src/analysis/requirements/rules";

const formOf = (id: string): readonly string[] =>
  REQUIREMENTS.find((requirement) => requirement.id === id)?.form ?? [];

export const REQUIRED: Readonly<Record<string, readonly string[]>> = {
  addressed: ["This report is addressed to the Court."],
  name: ["My name is Ada Holm and my address is 4 Mill Lane, Reading."],
  qualifications: ["I am a chartered building surveyor."],
  relationships: ["I have no past or present relationship with any of the parties."],
  independence: ["I confirm that I am independent of both sides."],
  instructions: ["I was asked to say why the wall is damp."],
  fees: ["My fees are charged by the hour."],
  sources: ["The documents I have relied on are listed in Appendix B."],
  facts: ["# The building", "The house was built in 1931 of solid brick."],
  assumptions: ["I have assumed that the gutters were clear."],
  knowledge: ["What I saw for myself is within my own knowledge."],
  tests: ["The moisture tests were carried out by Lena Marsh, under my supervision."],
  method: ["I used a gravimetric method."],
  range: ["Some surveyors would take another view, and I explain below why I do not."],
  limits: ["My opinion is subject to the opening up of the floor."],
  expertise: ["The cost of repair is outside my expertise."],
  conclusions: ["# Summary", "The wall is damp because the pointing has failed."],
  duty: ["I understand my duty to the Court and have complied with it."],
  aware: [
    "I am aware of the requirements of Part 35, its practice direction and the Guidance for the Instruction of Experts in Civil Claims 2014.",
  ],
  truth: formOf("truth"),
  declaration: formOf("declaration"),
  belief: ["The opinions here are my genuine belief."],
  signed: ["Signed: ____________ at Reading, 4 May 2025"],
  translated: ["This report was translated from Danish. It was originally written in Danish."],
  authors: ["Sections 1 to 3 were written by Ada Holm."],
};

/** Other ways of saying the same things. The patterns were widened with these. */
export const OTHER_WORDING: readonly (readonly [string, readonly string[]])[] = [
  ["addressed", ["To: The Technology and Construction Court"]],
  ["addressed", ["I have written this report for the assistance of the Court."]],
  ["name", ["I, Tomas Reid, of 12 Harbour Street, Leith, state as follows."]],
  [
    "qualifications",
    ["# About me", "I qualified as an architect in 1994 and have practised ever since."],
  ],
  ["qualifications", ["My CV is attached as Appendix 1."]],
  ["relationships", ["I have never worked for either party or for their solicitors."]],
  ["relationships", ["I know of no conflict that would prevent me from acting."]],
  ["independence", ["I have given this evidence independently of those who instruct me."]],
  ["instructions", ["Hale & Co wrote to me on 3 May 2024 with four questions."]],
  ["instructions", ["This report answers the questions in the letter of instruction at Tab 1."]],
  ["fees", ["I charge £180 an hour, whatever the result."]],
  ["sources", ["Appendix C lists everything I was sent."]],
  ["sources", ["# Papers", "I was sent two bundles and the site diary."]],
  ["facts", ["# What happened", "The pump stopped on 9 June 2022."]],
  ["assumptions", ["I have taken it that the meter was read correctly."]],
  ["knowledge", ["I say below which facts I know at first hand and which I have been told."]],
  ["tests", ["Dr Obi ran the tests while I watched."]],
  ["method", ["# How I went about it", "I compared the plan with what was built, month by month."]],
  ["range", ["Opinion on this point differs. At one end it is said that no repair is needed."]],
  ["limits", ["Until the roof is opened up I can only give a view in part."]],
  ["expertise", ["Whether the clause was breached is a matter for others."]],
  ["conclusions", ["# My answers in short", "The pump failed because it ran dry."]],
  ["duty", ["I know that my overriding duty is to the Court, and I have complied with that duty."]],
  ["belief", ["I hold these opinions sincerely."]],
  ["signed", ["Tomas Reid, 4 May 2025, Leith (signature)"]],
];

/** Written after that, and never used to improve the patterns. */
export const KEPT_BACK: readonly (readonly [string, readonly string[]])[] = [
  ["addressed", ["IN THE COUNTY COURT AT LEEDS"]],
  ["addressed", ["I write this for the judge, not for those who pay me."]],
  ["name", ["Author: Priya Nair, 7 Dock Road, Hull HU1 2AB"]],
  ["qualifications", ["I am a Fellow of the Institution of Fire Engineers."]],
  ["qualifications", ["For thirty years I designed bridges."]],
  ["relationships", ["Until this case I had not met anyone from either company."]],
  [
    "relationships",
    ["I once gave a talk at the Claimant's offices. I have no other link with it."],
  ],
  ["independence", ["Nobody has influenced what I say here."]],
  ["instructions", ["My task was to value the flat as at 1 March 2020."]],
  ["instructions", ["The solicitors for the Defendant want to know whether the beam was safe."]],
  ["fees", ["My firm receives £12,000 for this report."]],
  ["sources", ["# Reading list", "1. The lease. 2. The survey of May 2019."]],
  ["sources", ["I had before me the contract and forty emails."]],
  ["facts", ["# How the fire began and spread", "The alarm sounded at 02:14."]],
  ["assumptions", ["For my sums I treat the floor area as 88 square metres."]],
  ["knowledge", ["Where I rely on what others told me, I say so."]],
  ["tests", ["The paint was analysed at Kew Labs by J. Orr."]],
  ["tests", ["My assistant weighed each sample and I checked her notes."]],
  ["method", ["# Steps taken", "First I listed each event. Then I found its effect."]],
  ["range", ["A cautious valuer would say £200,000 and a bold one £260,000."]],
  ["limits", ["Without the missing log I am left with a best estimate."]],
  ["expertise", ["I am not a lawyer and say nothing about the lease."]],
  ["conclusions", ["# Key points", "The beam was safe."]],
  ["duty", ["I have kept to my duty to help the Court, and I understand what it requires."]],
  ["belief", ["I stand by every opinion in this report and hold each one honestly."]],
  ["signed", ["Signed by me at Hull on 2 June 2024"]],
];

/** Words of the same kind that do not answer the requirement. */
export const NOT_AN_ANSWER: readonly (readonly [string, readonly string[]])[] = [
  ["addressed", ["The county court claim was issued in May."]],
  ["name", ["The site is at 4 Mill Lane, Reading."]],
  ["qualifications", ["The site manager had ten years of experience."]],
  ["relationships", ["The Claimant and the Defendant had a good working relationship."]],
  ["independence", ["The two roofs are independent structures."]],
  ["instructions", ["The architect instructed the contractor to stop."]],
  ["fees", ["The architect's fees were £12,000."]],
  ["sources", ["The document was signed by both parties."]],
  ["assumptions", ["The contractor assumed that access would be given."]],
  ["knowledge", ["The foreman had no knowledge of the leak."]],
  ["method", ["The contractor's method statement is dated 3 May."]],
  ["range", ["The price range was wide."]],
  ["limits", ["The speed limit on site was 10 mph."]],
  ["expertise", ["The delay was a matter for concern."]],
  ["duty", ["The contractor understood its duty to the employer and complied with it."]],
  ["belief", ["The foreman truly believed that the valve was shut."]],
  [
    "signed",
    [
      "The contract was signed by the employer and the contractor on 3 May 2019, after a long negotiation about price, access and the programme for the works.",
    ],
  ],
  ["authors", ["The specification was written by the engineer."]],
];
