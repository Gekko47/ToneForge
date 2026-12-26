/** Seventy planted notes, ten of each type (EN-6). The first forty each hold one fault. */
import type { NotedLine } from "../helpers/notedReport";

type Pair = readonly [text: string, note: string];
const of = (type: NonNullable<NotedLine["type"]>, pairs: readonly Pair[]): NotedLine[] =>
  pairs.map(([text, note]) => ({ text, note, type }));

/** Notes 1 to 10. */
export const WRONG_SOURCES = of("source", [
  [
    "Acme gave notice by its letter of 12 March 2021.^",
    "Letter from Acme to Beta dated 14 March 2021.",
  ],
  [
    "The delay was recorded in the minutes of 3 May 2020.^",
    "Minutes of progress meeting 14, 5 May 2020.",
  ],
  ["Beta issued Invoice No. 1043 for this work.^", "Invoice No. 1034, Exhibit JS-1/22."],
  ["The notice is at Exhibit JS-4.^", "Notice of delay dated 1 June 2021, Exhibit JS-5."],
  [
    "The programme dated 1 February 2021 showed no float.^",
    "Programme dated 1 February 2020, Exhibit JS-2/4.",
  ],
  ["Acme wrote to Beta on 9 July 2021 to object.^", "Letter from Acme to Beta dated 19 July 2021."],
  ["Interim Certificate No. 7 certified the sum.^", "Certificate No. 8, page 2."],
  [
    "The email of 4 April 2022 confirmed the instruction.^",
    "Email from A Jones to B Smith, 14 April 2022.",
  ],
  [
    "This appears in the site diary for 11 October 2020.^",
    "Site diary, 12 October 2020, Exhibit JS-9/3.",
  ],
  [
    "The valuation of 30 June 2021 omits the item [JS-3/14].^",
    "Valuation dated 30 June 2021 [JS-3/41].",
  ],
]);

/** Notes 11 to 20. */
export const WRONG_CALCULATIONS = of("calculation", [
  ["The prolongation cost is £54,000.^", "12 weeks × £4,500 per week = £56,000."],
  ["The direct cost was £45,000.^", "£30,000 + £12,000 = £42,000."],
  ["The delay amounts to 48 days.^", "30 days + 16 days = 48 days."],
  ["I assess overheads at £30,000.^", "15% of £200,000 = £35,000."],
  ["The balance due is £1.1m.^", "£3.4m - £2.1m = £1.1m."],
  ["The total of the three items is £30,000.^", "£10,000, £12,000 and £9,000, a total of £30,000."],
  ["The area affected was 240 m2.^", "12 × 25 = 300 m2."],
  ["The unit rate is £125.^", "£50,000 ÷ 400 = £135."],
  ["The recovery rate was 75%.^", "45 ÷ 60 = 70%."],
  ["The net addition is £18,500.^", "(£25,000 - £5,000) × 0.9 = £18,500."],
]);

/** Notes 21 to 30. */
export const WRONG_REFERENCES = of("reference", [
  ["The critical path moved in window 2.^", "See Figure 9."],
  ["The costs are set out by head.^", "See Table 7."],
  ["The period is considered later in this report.^", "See paragraph 4.12."],
  ["The records are listed at the end of this report.^", "See Appendix F."],
  ["The effect can be seen in Figure 2.^", "Figure 3."],
  ["The sums are drawn from Table 1.^", "See Table 2."],
  ["The method is explained in Section 3.^", "See Section 4."],
  ["Beta relies on Clause 8.3.^", "Clause 8.4."],
  ["The photographs are at Exhibit JS-6.^", "Exhibit JS-7."],
  ["The staff records are in Appendix B.^", "Appendix C."],
]);

/** Notes 31 to 40. */
export const WRONG_POINTERS = of("pointer", [
  ["The same document records the date.^", "See note 95."],
  ["The point is made earlier.^", "See note 40 above."],
  ["The point is made again later.^", "See note 5 below."],
  ["This repeats the earlier point.^", "See footnote 34."],
  ["The working is given elsewhere.^", "For the calculation, see note 3."],
  ["The letter is cited elsewhere.^", "For the source, see note 12."],
  ["This is explained in the endnotes.^", "See endnote 2."],
  ["The document has been cited already.^", "Source as at footnote 0."],
  ["The same calculation applies.^", "The breakdown is at note 21."],
  ["The words are set out elsewhere.^", "The quotation is at note 11."],
]);

/** Notes 41 to 50. */
export const QUOTATIONS = of("quotation", [
  [
    "The contract requires “notice within 28 days of the event becoming known”.^",
    "“notice within 21 days of the event becoming known”.",
  ],
  [
    "Beta agreed that “the works were not complete on that date”.^",
    "“the works were complete on that date”.",
  ],
  ["Acme's position was plain.^", "“We do not accept that any delay was caused by us”."],
  [
    "The manager said “we had no access to the north side until June”.^",
    "“we had no access to the north side until July”.",
  ],
  [
    "The term is “all work shall be tested before it is covered up”.^",
    "“all work shall be tested before it is covered up”.",
  ],
  ["The record is clear on this.^", "“No labour on site today because of high winds”."],
  [
    "The reply was “the drawings will follow by Friday at the latest”.^",
    "“the drawings will follow … at the latest”.",
  ],
  ["The witness did not agree.^", "'That is not how I remember the meeting at all'."],
  [
    "It says “the Employer shall give possession of the whole site”.^",
    "“the Employer shall give possession of part of the site”.",
  ],
  ["The instruction was brief.^", "“Stop all work in the basement until further notice”."],
]);

/** Notes 51 to 60. */
export const EXPLANATIONS = of("explanation", [
  ["The delay to the piling works was 14 days.^", "The delay to the piling works was 16 days."],
  ["The sum claimed for scaffolding is £12,000.^", "The scaffolding sum claimed is £12,500."],
  ["Labour was reduced in May.^", "This excludes supervisors and engineers."],
  ["I have used the later record.^", "The earlier record was incomplete and unsigned."],
  ["The programme was revised.^", "The revision did not change the completion date."],
  ["The rate is reasonable.^", "Rates of this kind vary with the size of the project."],
  ["I have not inspected the roof.^", "Access was refused on the day of the visit."],
  ["The crane was idle for 6 days.^", "The crane was idle for 6 days, not counting weekends."],
  ["Handover took place in stages.^", "The first stage covered the ground floor only."],
  ["The works stopped on 4 May 2021.^", "The works stopped on 6 May 2021 at midday."],
]);

/** Notes 61 to 70. */
export const MIXED = of("mixed", [
  ["The cost was £48,000.^", "12 × £4,000 = £48,000. See Table 2."],
  [
    "Notice was given.^",
    "Letter from Acme dated 3 May 2021. The copy is unsigned and hard to read.",
  ],
  ["The delay was 20 days.^", "See Section 4. This does not count weekends."],
  ["The clause was relied on.^", "“the Contractor shall proceed with due diligence”. See note 3."],
  ["The sum was paid.^", "Invoice No. 88. £400 + £600 = £1,000."],
  ["The area was closed.^", "See Figure 2. Access was by the north gate only."],
  ["The rate was agreed.^", "Email dated 6 June 2021. “we are content with the rate you propose”."],
  ["The test failed.^", "See note 4. The second test was never carried out."],
  ["The total is £9,000.^", "£4,000 + £5,000 = £9,000. This leaves out the cost of transport."],
  ["The report was late.^", "Letter dated 8 July 2021. See Appendix A."],
]);

export const PLANTED_NOTES: readonly NotedLine[] = [
  ...WRONG_SOURCES,
  ...WRONG_CALCULATIONS,
  ...WRONG_REFERENCES,
  ...WRONG_POINTERS,
  ...QUOTATIONS,
  ...EXPLANATIONS,
  ...MIXED,
];
