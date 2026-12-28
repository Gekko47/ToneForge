/** Reports with one planted gap or clash each, and the pairs a careful reader would match. */
import type { ArgumentCheck } from "../../src/analysis/consistency/contracts/argument";
import type { TruePair } from "../helpers/judgedArgument";

export interface PlantedArgument {
  readonly check: ArgumentCheck;
  /** False where the slip is known to be missed. */
  readonly found: boolean;
  readonly lines: readonly string[];
  readonly pairs?: readonly TruePair[];
}

const denial = (found: boolean, first: string, second: string): PlantedArgument => ({
  check: "denial",
  found,
  lines: ["# 3. Inspection", first, "The roof is made of slate.", "# 6. Findings", second],
  pairs: [["denies", first, second]],
});

export const PLANTED_DENIALS: readonly PlantedArgument[] = [
  denial(true, "The boiler was serviced in May 2020.", "The boiler was not serviced in May 2020."),
  denial(
    true,
    "I inspected the cellar on my first visit.",
    "I did not inspect the cellar on my first visit.",
  ),
  denial(true, "Mr Hale signed the variation order.", "No variation order was signed by Mr Hale."),
  denial(
    true,
    "The drawings were issued to the joiner.",
    "The joiner was never issued with the drawings.",
  ),
  denial(
    true,
    "The alarm was working on the night of the fire.",
    "On the night of the fire there was no working alarm.",
  ),
  denial(
    true,
    "Notice was given to the insurer in June.",
    "The insurer received no notice in June.",
  ),
  denial(
    true,
    "The foundations were tested before the frame went up.",
    "The frame went up without the foundations being tested.",
  ),
  denial(
    true,
    "The contractor provided weekly progress reports.",
    "The contractor failed to provide weekly progress reports.",
  ),
  denial(true, "The gate was locked each evening.", "Nobody locked the gate in the evening."),
  denial(true, "The cable had an earth connection.", "The cable had no earth connection."),
  denial(
    true,
    "The employer paid the March invoice.",
    "The March invoice was unpaid by the employer.",
  ),
  denial(true, "There were two exits from the basement.", "The basement did not have two exits."),
  denial(true, "The tiles were fixed with adhesive.", "Adhesive was not used to fix the tiles."),
  denial(true, "The survey covered the east wing.", "The survey did not cover the east wing."),
  denial(true, "Rain delayed the concrete pour.", "The concrete pour was not delayed by rain."),
  denial(true, "The crane was certified in January.", "The crane had no certificate in January."),
  denial(
    true,
    "The engineer approved the new beam.",
    "The new beam did not have the engineer's approval.",
  ),
  denial(
    true,
    "The lift had an emergency telephone.",
    "There was no emergency telephone in the lift.",
  ),
  denial(
    true,
    "The dampness was present when the tenants moved in.",
    "The rooms were dry when the tenants moved in.",
  ),
  denial(true, "Asbestos was found in the ceiling.", "The ceiling was free of asbestos."),
];

/** Alike in words, and right together. The judge matches none of them. */
export const DENIAL_LOOK_ALIKES: readonly (readonly [string, string])[] = [
  ["The boiler was serviced in May 2020.", "The boiler was not serviced in June 2020."],
  ["I inspected the cellar on my first visit.", "I did not inspect the loft on my first visit."],
  ["The survey covered the east wing.", "The survey did not cover the west wing."],
  ["The March invoice was paid.", "The April invoice was not paid."],
  ["The claimant says that the gate was locked.", "I found no lock on the gate."],
];

const strength = (found: boolean, body: string, summary: string): PlantedArgument => ({
  check: "strength",
  found,
  lines: ["# 1. Summary", summary, "# 5. Cause of the leak", body, "The pipe is made of copper."],
  pairs: [["same", summary, body]],
});

export const PLANTED_STRENGTHS: readonly PlantedArgument[] = [
  strength(true, "In my opinion the frost may have split the pipe.", "The frost split the pipe."),
  strength(
    true,
    "It is possible that the joint was overtightened.",
    "The joint was overtightened by the plumber.",
  ),
  strength(
    true,
    "The staff probably left the valve open.",
    "I conclude that the staff left the valve open.",
  ),
  strength(
    true,
    "I consider that corrosion could have weakened the bracket.",
    "Corrosion weakened the bracket.",
  ),
  strength(true, "The pump appears to have run dry.", "The pump ran dry."),
  strength(
    true,
    "On the balance of probabilities the sealant failed first.",
    "The sealant failed first.",
  ),
  strength(
    true,
    "Vibration might have loosened the bolts.",
    "The bolts were loosened by vibration.",
  ),
  strength(true, "The leak was likely to have begun in autumn.", "The leak began in autumn."),
  strength(
    true,
    "It cannot be ruled out that the tank was overfilled.",
    "The tank was overfilled.",
  ),
  strength(true, "There is some evidence that mice damaged the hose.", "Mice damaged the hose."),
];

/** Ten questions; the third and the eighth have no answer. */
export const TEN_QUESTIONS: { lines: readonly string[]; pairs: readonly TruePair[] } = {
  lines: [
    "# 2. My instructions",
    "I am asked the following questions:",
    "(a) Whether the roof was built to the drawings.",
    "(b) What caused the ceiling to fall?",
    "(c) Whether the repairs of 2019 were adequate.",
    "(d) When the leak began.",
    "(e) How much the repair should have cost.",
    "(f) Who was responsible for the gutters?",
    "(g) To what extent the delay was caused by weather.",
    "(h) Whether the insurer should have been told sooner.",
    "(i) What work is still needed?",
    "(j) Whether the scaffold was safe.",
    "# 5. My opinion",
    "In my opinion the roof departs from the drawings at the ridge.",
    "In my view the ceiling fell because the plaster was soaked.",
    "I consider that the leak began in the winter of 2020.",
    "I consider £4,200 to be a fair price for the repair.",
    "In my opinion the managing agent had charge of the gutters.",
    "I believe that rain accounts for nine of the twenty days lost.",
    "In my opinion the ridge and two valleys still need to be renewed.",
    "I am satisfied that the scaffold met the usual standard.",
  ],
  pairs: [
    ["answers", "built to the drawings", "departs from the drawings"],
    ["answers", "ceiling to fall", "plaster was soaked"],
    ["answers", "When the leak began", "winter of 2020"],
    ["answers", "repair should have cost", "£4,200"],
    ["answers", "responsible for the gutters", "managing agent"],
    ["answers", "caused by weather", "nine of the twenty"],
    ["answers", "still needed", "two valleys"],
    ["answers", "scaffold was safe", "usual standard"],
  ],
};

const basis = (found: boolean, opinion: string): PlantedArgument => ({
  check: "noBasis",
  found,
  lines: [
    "# 4. The house",
    "The house was built in 1931.",
    "It has three floors.",
    "# 6. Opinion",
    opinion,
  ],
});

export const PLANTED_NO_BASIS: readonly PlantedArgument[] = [
  basis(true, "In my opinion the chimney was removed without support."),
  basis(true, "I consider that the wiring was unsafe."),
  basis(true, "I conclude that the extension caused the cracking."),
  basis(true, "My conclusion is that the drains were undersized."),
  basis(true, "~The plaster was applied over damp brick."),
  basis(true, "In my view a competent builder would have noticed the movement."),
  basis(true, "It is my opinion that the lintel was too short."),
  basis(true, "~The damp course had been bridged by the new path."),
  basis(true, "I am of the opinion that the floor was overloaded."),
  basis(true, "I would expect the repair to last five years at most."),
];

const changed = (found: boolean, first: string, second: string): PlantedArgument => ({
  check: "assumptionChanged",
  found,
  lines: ["# 3. Assumptions", first, "# 7. Calculation", "The rate was agreed.", second],
  pairs: [["changes", first, second]],
});

export const PLANTED_ASSUMPTIONS: readonly PlantedArgument[] = [
  changed(
    true,
    "I have assumed a working week of five days.",
    "The calculation allows six working days a week.",
  ),
  changed(
    true,
    "I am instructed to assume that the crane was on site throughout.",
    "The crane was away from site for two weeks in May.",
  ),
  changed(
    true,
    "I have assumed that the drawings were issued on time.",
    "I have added two weeks for the late issue of the drawings.",
  ),
  changed(
    true,
    "It is assumed that all labour was directly employed.",
    "I have priced the labour as subcontracted.",
  ),
  changed(true, "I have assumed an interest rate of 4%.", "Interest is taken at 5% in Table 3."),
  changed(
    true,
    "My assumption is that the building was heated all year.",
    "With no heating in summer, the cost is £900.",
  ),
  {
    check: "assumptionDropped",
    found: true,
    lines: [
      "# 3. Assumptions",
      "I have assumed that the access road was open.",
      "# 7. Opinion",
      "In my opinion the plaster failed because it was wet.",
    ],
  },
  {
    check: "assumptionDropped",
    found: true,
    lines: [
      "# 3. Assumptions",
      "I am instructed to assume that the tests were carried out properly.",
      "# 7. Opinion",
      "I consider that the price was fair.",
    ],
  },
  {
    check: "assumptionDropped",
    found: true,
    lines: [
      "# 3. Basis of this report",
      "This report proceeds on the footing that the survey plan is accurate.",
      "# 7. Opinion",
      "I consider that the price was fair.",
    ],
  },
  {
    check: "assumptionDropped",
    found: true,
    lines: [
      "# 3. Assumptions",
      "On the assumption that no permit was needed, I have not considered planning.",
      "# 7. Opinion",
      "I consider that the price was fair.",
    ],
  },
];

export const PLANTED_DELAY: readonly PlantedArgument[] = [
  {
    check: "windows",
    found: true,
    lines: [
      "# 5. Delay",
      "Window 1 shows a critical delay of 12 days.",
      "Window 2 shows a critical delay of 20 days.",
      "Window 3 shows a critical delay of 9 days.",
      "The total critical delay is 43 days.",
    ],
  },
  {
    check: "windows",
    found: true,
    lines: [
      "# 1. Summary",
      "In total the windows show a delay of 30 days.",
      "# 5. Delay",
      "In window A the delay was 14 days, and in window B it was 11 days.",
    ],
  },
  {
    check: "windows",
    found: true,
    lines: [
      "# 5. Delay",
      "In the first window the delay was 10 days.",
      "In the second window the delay was 8 days.",
      "The delay is therefore 20 days in total.",
    ],
  },
  {
    check: "programme",
    found: true,
    lines: [
      "# 4. Method",
      "My analysis uses a data date of 3 March 2020.",
      "# 6. Results",
      "This analysis is based on a data date of 31 March 2020.",
    ],
  },
  {
    check: "programme",
    found: true,
    lines: [
      "# 4. Method",
      "I have used the programme at revision 4.",
      "# 6. Results",
      "I have adopted the contractor's programme, revision 6, as the baseline.",
    ],
  },
  {
    check: "programme",
    found: true,
    lines: [
      "# 4. Method",
      "The baseline for my analysis is programme Rev C.",
      "# 6. Results",
      "Delay is measured from the Rev D programme.",
    ],
  },
  {
    check: "method",
    found: true,
    lines: [
      "# 4. Method",
      "I have carried out a time impact analysis.",
      "# 6. Results",
      "My collapsed as-built analysis gives a delay of 31 days.",
    ],
    pairs: [["method", "time impact", "collapsed as-built"]],
  },
  {
    check: "method",
    found: true,
    lines: [
      "# 4. Method",
      "The method I adopted is an as-planned versus as-built comparison.",
      "# 6. Results",
      "The windows analysis shows that the roof was late.",
    ],
    pairs: [["method", "as-planned versus", "windows analysis"]],
  },
  {
    check: "method",
    found: true,
    lines: [
      "# 4. Method",
      "This report is based on the longest path method.",
      "# 6. Results",
      "The events were impacted one at a time into the programme.",
    ],
    pairs: [["method", "longest path", "impacted one at a time"]],
  },
];

const versions = (found: boolean, a: string, b: string, view: string): PlantedArgument => ({
  check: "versions",
  found,
  lines: ["# 4. The accounts", a, b, "# 6. Opinion", view],
  pairs: [
    ["version", a, b],
    ["opinionOn", a, view],
  ],
});

export const PLANTED_VERSIONS: readonly PlantedArgument[] = [
  versions(
    true,
    "The claimant says that the brakes were checked in May.",
    "The defendant says that the brakes were last checked in January.",
    "If the brakes were checked in May, the wear is hard to explain.",
  ),
  versions(
    true,
    "Mr Dean states that the light was green.",
    "Mrs Orr states that the light was red.",
    "If the light was green, the van had time to stop.",
  ),
  versions(
    true,
    "According to the landlord, the damp began in 2019.",
    "The tenant's evidence is that the damp was there from the start.",
    "If the damp began in 2019, the paint would show it.",
  ),
  versions(
    true,
    "The contractor contends that the site was handed over late.",
    "The employer maintains that the site was handed over on time.",
    "In my opinion a late handover would explain two weeks.",
  ),
  versions(
    true,
    "The seller recalls telling the buyer about the crack.",
    "The buyer recalls no mention of the crack.",
    "If the crack was mentioned, a survey was the usual next step.",
  ),
];
