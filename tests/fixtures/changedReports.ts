/** Invented sentences from an earlier report, and what a later report by the same expert says. */
import type { ChangeKind } from "../../src/analysis/earlier/compareReports";

export type Changed = readonly [ChangeKind, string, string | null];

export const PLANTED_CHANGES: readonly Changed[] = [
  [
    "figure",
    "The late steel delayed the roof by 42 days.",
    "The late steel delayed the roof by 57 days.",
  ],
  ["figure", "I value the measured work at £324,050.", "I value the measured work at £318,200."],
  ["figure", "The slab is 225 mm thick at the edge.", "The slab is 200 mm thick at the edge."],
  [
    "figure",
    "Disruption accounts for 12% of the labour cost.",
    "Disruption accounts for 9% of the labour cost.",
  ],
  ["figure", "The repair would take 6 weeks.", "The repair would take about 10 weeks."],
  ["figure", "I counted 17 cracks in the ceiling.", "I counted 19 cracks in the ceiling."],
  [
    "figure",
    "The cost of the new boiler is £8,400.",
    "In my opinion the new boiler would cost £9,900.",
  ],
  [
    "figure",
    "Three weeks of the delay fell on the critical path.",
    "Five weeks of the delay fell on the critical path.",
  ],
  [
    "figure",
    "The total loss of profit is £0.9 million.",
    "The total loss of profit is £1.2 million.",
  ],
  [
    "figure",
    "Window 2 shows 9 days of critical delay.",
    "Window 2 shows 14 days of critical delay.",
  ],
  ["date", "The frame was complete on 3 May 2021.", "The frame was complete on 17 May 2021."],
  ["date", "Access was given on 1 March 2022.", "Access to the site was given on 8 March 2022."],
  ["date", "The leak was first seen in June 2020.", "The leak was first seen in August 2020."],
  ["date", "Notice was served on 4 January 2023.", "Notice was served on 4 February 2023."],
  [
    "conclusion",
    "In my opinion the damp was caused by failed pointing.",
    "In my opinion the damp was caused by a leaking gutter.",
  ],
  [
    "conclusion",
    "In my opinion the Contractor was responsible for the delay to the cladding.",
    "In my opinion the Employer was responsible for the delay to the cladding.",
  ],
  [
    "conclusion",
    "I consider that the beam was adequate for the load.",
    "I consider that the beam was inadequate for the load.",
  ],
  [
    "conclusion",
    "In my opinion the price was reasonable for work of this kind.",
    "In my opinion the price was not reasonable for work of this kind.",
  ],
  [
    "conclusion",
    "I conclude that the fire started in the kitchen.",
    "I conclude that the fire did not start in the kitchen.",
  ],
  [
    "conclusion",
    "In my view the lintel should be repaired.",
    "In my view the lintel should be replaced.",
  ],
  [
    "conclusion",
    "I accept the method used by Dr Venn.",
    "I do not accept the method used by Dr Venn.",
  ],
  [
    "conclusion",
    "In my opinion the wall failed because of overloading.",
    "In my opinion the wall failed because of frost.",
  ],
  [
    "conclusion",
    "I believe that Marlow supplied the faulty valve.",
    "I believe that Penrose supplied the faulty valve.",
  ],
  [
    "conclusion",
    "In my opinion the late drawings were on the critical path.",
    "In my opinion the late drawings were never on the critical path.",
  ],
  [
    "firmness",
    "In my opinion it is possible that salt damaged the plaster.",
    "In my opinion salt damaged the plaster.",
  ],
  ["firmness", "I think the pump probably ran dry.", "I think the pump may have run dry."],
  [
    "firmness",
    "In my view the roof was poorly fixed.",
    "In my view the roof was probably poorly fixed.",
  ],
  ["removed", "In my opinion the drains were blocked by builders' rubble.", null],
  ["removed", "I consider that the second survey was carried out carelessly.", null],
  ["removed", "In my view the tenant could have reduced the loss by moving stock.", null],
];

/** The same thing said another way, or not a view at all. */
export const ONLY_REWORDED: readonly (readonly [string, string])[] = [
  [
    "The late steel delayed the roof by 42 days.",
    "The roof was delayed by 42 days because the steel was late.",
  ],
  ["I value the measured work at £324,050.", "My valuation of the measured work is £324,050."],
  ["The total is £1.2 million.", "The total is £1,200,000."],
  [
    "In my opinion the damp was caused by failed pointing.",
    "In my view, failed pointing caused the damp.",
  ],
  ["The frame was complete on 3 May 2021.", "The frame was finished on 03/05/2021."],
  [
    "I consider that the beam was adequate for the load.",
    "In my opinion the beam was adequate for the load it carried.",
  ],
  ["It is likely that the pump ran dry.", "The pump probably ran dry."],
  ["I inspected the cellar on 8 June 2022.", "On 8 June 2022 I inspected the cellar."],
  ["In my opinion the price was not reasonable.", "In my opinion the price was unreasonable."],
  ["The contractor started late.", "The contractor made a late start."],
  ["The repair would take 6 weeks.", "The repair would take six weeks."],
  [
    "I conclude that the fire started in the kitchen.",
    "My conclusion is that the fire started in the kitchen.",
  ],
  [
    "In my view the Contractor caused the delay to the cladding.",
    "In my view the delay to the cladding was caused by the Contractor.",
  ],
  ["The slab is 225 mm thick at the edge.", "At its edge the slab is 225 mm thick."],
  ["In my opinion the wall is unsafe.", "In my opinion the wall is not safe."],
];

/** Written afterwards and never used to improve the comparison. */
export const KEPT_BACK_CHANGES: readonly Changed[] = [
  [
    "figure",
    "Labour was under-recovered by £14,300.",
    "The under-recovery of labour comes to £11,750.",
  ],
  ["figure", "I allow 26 weeks of site costs.", "I now allow 22 weeks of site costs."],
  [
    "figure",
    "The crack was 0.4 mm wide when I measured it.",
    "When I measured it, the crack was 1.4 mm wide.",
  ],
  ["figure", "Half of the bricks had failed.", "A third of the bricks had failed."],
  [
    "figure",
    "The flat was worth £410,000 in March 2020.",
    "In March 2020 the flat was worth £385,000.",
  ],
  ["date", "Work stopped on Friday 12 June 2020.", "Work stopped on Monday 15 June 2020."],
  [
    "date",
    "The last delivery reached the site on 2 October.",
    "The last delivery reached the site on 9 October.",
  ],
  [
    "conclusion",
    "I consider that the surveyor should have seen the crack.",
    "I consider that no surveyor would have seen the crack.",
  ],
  [
    "conclusion",
    "The cause of the collapse was scour.",
    "The cause of the collapse was poor concrete.",
  ],
  [
    "conclusion",
    "In my opinion the extra cost falls to the landlord.",
    "In my opinion the extra cost falls to the tenant.",
  ],
  [
    "conclusion",
    "In my opinion the design met the standard.",
    "In my opinion the design fell short of the standard.",
  ],
  ["conclusion", "In my view the delay was avoidable.", "In my view the delay was inevitable."],
  [
    "firmness",
    "I am sure that the valve was shut.",
    "I think it more likely than not that the valve was shut.",
  ],
  ["firmness", "It may be that the wiring overheated.", "I find that the wiring overheated."],
  ["removed", "I am of the opinion that the sealant was past its date.", null],
  ["removed", "I would expect a competent roofer to have used longer nails.", null],
];

export const KEPT_BACK_REWORDED: readonly (readonly [string, string])[] = [
  ["Work stopped for nine days.", "There was a stoppage of 9 days."],
  [
    "In my opinion the roof leaked because the flashing had lifted.",
    "I consider that lifted flashing let the water in.",
  ],
  ["The meter reading was wrong.", "The reading on the meter was incorrect."],
  ["I consider that the works were done well.", "In my view the works were well done."],
  [
    "The claim is worth £2.4 million in my opinion.",
    "In my opinion the claim is worth £2,400,000.",
  ],
  ["The engineer visited twice.", "There were two visits by the engineer."],
  ["In my view the valve was shut.", "I consider that the valve was closed."],
  [
    "It is probable that frost split the pipe.",
    "On the balance of probabilities frost split the pipe.",
  ],
];
