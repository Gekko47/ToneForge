/** Values are compared only where the part, basis, subject and limits read alike. */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { inventedNodes, tablesIn } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkFigures(
    inventedNodes(lines),
    tablesIn(lines).map((rows) => ({ rows, headerRows: 1 })),
  ).findings.map(({ message }) => message);

const asked = (cases: readonly (readonly string[])[]) =>
  it.each(cases)("asks about: %s", (...lines) => {
    expect(said(...lines)).toHaveLength(1);
  });
const quiet = (cases: readonly (readonly string[])[]) =>
  it.each(cases)("leaves alone: %s", (...lines) => {
    expect(said(...lines)).toEqual([]);
  });

describe("two parts of the report in one sentence", () => {
  asked([
    ["Appendix C puts the fee at £3,200, while Section 2 shows £3,900."],
    ["The fee appears as £3,200 in the body of the report and £3,900 in the schedule."],
    ["The fee in Table 4 is £3,200 but the fee in Table 7 is £3,900."],
  ]);
  quiet([
    ["Steel is £3,200 in Table 4 and glass is £3,900 in Table 7."],
    ["The pump ran 9 days in Section 3 (yard) and 12 days in Section 4 (dock)."],
    ["The fee is £3,200 in Section 3 of the lease and £3,900 in Section 4 of the lease."],
  ]);
});

describe("a part that restates the sentence before", () => {
  asked([
    ["The total fee is £3,200. In the narrative it is £3,900."],
    ["The quay was closed for 21 days. According to Table 6, the closure was 24 days."],
    ["I assess the fee at £3,200. This sum appears in Appendix D as £3,500."],
    ["The quay was closed for 21 days. Appendix D puts this at 24 days."],
  ]);
  quiet([
    ["The first invoice was £3,200. The schedule shows £3,900 received so far."],
    ["The bond was £3,200. Appendix D shows £19,000."],
    ["Glazing cost £3,200. The table records £900."],
    ["The dredging took 4 days. The summary shows 6 days of fog."],
  ]);
});

describe("one period on two bases", () => {
  asked(
    [
      ["The depot was idle for 14 calendar days.", "In short."],
      ["The depot was idle for 14 calendar days. The depot was idle for 14 working days."],
      ["The depot outage was 14 calendar days. The depot outage cost the firm 14 working days."],
    ].slice(1),
  );
  quiet([
    [
      "The depot was idle for 14 calendar days. The office of the depot was idle for 14 working days.",
    ],
    ["The depot took 14 calendar days to clear. The depot took 14 working days to refit."],
  ]);
});

describe("one number as hours and as days", () => {
  asked([["The crew booked 2,340 hours.", "I price the crew at 2,340 days."]]);
  quiet([["The crane ran for 700 hours.", "The crane was on hire for 700 days."]]);
});

describe("cost heads in two lists", () => {
  asked([
    [
      "The price is made up of £610 for glass, £420 for lead and £75 for putty.",
      "I allow £610 for glass, £420 for lead and £95 for putty.",
    ],
    ["I allow glass (£610), lead (£420) and putty (£75).", "Glass £610, lead £420, putty £95."],
    [
      "The fee comprises glass of £610, lead of £420 and putty of £75.",
      "Glass: £610. Lead: £420. Putty: £95.",
    ],
  ]);
  quiet([
    [
      "Glass: £610. Lead: £420. Putty: £75.",
      "The claimant claims glass £610, lead £420 and putty £95.",
    ],
    [
      "In March the bill was glass £610, lead £420 and putty £75.",
      "In April the bill was glass £610, lead £420 and putty £95.",
    ],
    [
      "Block A needed glass £610, lead £420 and putty £75.",
      "Block B needed glass £610, lead £420 and putty £95.",
    ],
    [
      "The estimate had glass £610, lead £420 and putty £75.",
      "The invoice had glass £610, lead £420 and putty £95.",
    ],
    [
      "| Item | Invoiced (£)",
      "| Glass | £610",
      "| Lead | £420",
      "| Putty | £75",
      "I value glass £610, lead £420 and putty £95.",
    ],
  ]);
});

const HOURS = (header: string) => [
  `| Month | ${header}`,
  "| May | 120",
  "| June | 140",
  "| Total | 260",
];

describe("a column total quoted in prose", () => {
  asked([
    [...HOURS("Standby (hours)"), "I assess 245 hours of standby."],
    [...HOURS("Hours of standby"), "In all, 245 standby hours were worked."],
  ]);
  quiet(
    [
      "The night crew worked a total of 80 standby hours.",
      "I disallow 20 standby hours.",
      "The lease allows 200 standby hours.",
      "I allow 80 standby hours for the dock.",
      "The dredger logged 80 standby hours.",
    ].map((line) => [...HOURS("Standby hours"), line]),
  );
});

const CAUSES = [
  "| Cause | Working days",
  "| Late arrival of the crane | 5",
  "| Fog | 3",
  "| Strike | 2",
];

describe("a row's figure against the prose", () => {
  asked(
    [
      "I attribute 7 working days to the late arrival of the crane.",
      "The effect of the late arrival of the crane was 7 working days.",
      "The late arrival of the crane delayed the works by 7 working days.",
      "The late arrival of the crane caused 7 working days of delay.",
    ].map((line) => [...CAUSES, line]),
  );
  quiet(
    [
      "Fog caused 7 working days of double shifts.",
      "The late arrival of the crane added 7 working days to the hire of the barge.",
    ].map((line) => [...CAUSES, line]),
  );
});

describe("a claim for one thing", () => {
  quiet([
    ["# Dock", "Orwin claims £700 for dredging.", "Orwin claims £250 for piling."],
    ["# Dock", "Orwin claims £700.", "Orwin claims £840 including VAT."],
    ["# Dock", "Orwin claims £700.", "Orwin claims £760 with interest."],
  ]);
});

describe("lookalikes that say which one is meant", () => {
  const put = (lead: string, last: string) =>
    `${lead} brick ties £610, sealant £420 and fixings ${last}.`;
  quiet([
    ["The yard was shut for 8 calendar days. The yard was shut again for 8 working days."],
    [put("For the east wing I allow", "£75"), put("For the west wing I allow", "£95")],
    [put("Last year we spent", "£75"), put("This year we spent", "£95")],
    [put("The kitchen needed", "£75"), put("The bathroom needed", "£95")],
  ]);
});
