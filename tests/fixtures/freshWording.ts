/**
 * Sentences written after the checks, to see how far they reach beyond their own tests.
 *
 * SEEN was used to improve the checks, so it shows only that those causes are fixed.
 * HELD_BACK was written afterwards and run once. Do not tune a check against it: write a
 * new set instead. A case that is missed stays here, marked as it stands.
 */
export type Fresh = readonly [found: boolean, lines: readonly string[]];

/** Each holds one slip. `true` where it is found. */
export const SEEN_SLIPS: readonly Fresh[] = [
  [true, ["[JS to confirm] The pour began at 7am."]],
  [true, ["This section is to follow."]],
  [true, ["DRAFT 3 - PRIVILEGED AND CONFIDENTIAL"]],
  [true, ["I was told that that the works stopped."]],
  [true, ["The Contract Administrator wrote. The contract administrator replied."]],
  [true, ["The Programme was rebaselined. It was re-baselined twice."]],
  [true, ["The EoT was refused. The EoT was granted."]],
  [true, ["Of the £500,000 claimed, £125,000 (or 30%) relates to labour."]],
  [true, ["The delay between 1 June 2021 and 1 July 2021 amounts to 40 days."]],
  [true, ["Prolongation: 12 weeks at £8,400 per week, namely £108,000."]],
  [true, ["The total of £90,000 is made up of £50,000 for labour and £30,000 for plant."]],
  [true, ["The three items (£10,000, £20,000 and £30,000) total £65,000."]],
  [
    true,
    [
      "There were 14 days in window 1, 21 days in window 2 and 7 days in window 3, giving 44 days overall.",
    ],
  ],
  [true, ["The figure rose from 40 to 60, an increase of 40%."]],
  [true, ["| Item | Value", "| Labour | £12,500", "| Plant | £7,500", "| | £22,000"]],
  [false, ["Harker Build Limited began. Harker Building Limited stopped."]],
  [false, ["See Section 5 and section 6. See section 7."]],
  [false, ["See clauses 4 and 5, clause 6 and Cls 7 and 8."]],
  [false, ["The site wide survey was done. The site-wide review failed."]],
  [false, ["He laid five beams, 6 columns and 7 slabs."]],
  [true, ["The rate used was £[to be agreed] per hour."]],
  [true, ["Photographs are at Appendix ??."]],
  [true, ["I inspected the the roof on two occasions."]],
  [true, ["{Insert summary of qualifications}"]],
  [true, ["See the table on page XX."]],
  [true, ["My CV is at Appendix A [attach]."]],
  [true, ["I spoke to Mr [surname] on site."]],
  [true, ["NTD: check the dates against the diary."]],
  [
    true,
    [
      "Northfield Estates Limited paid. Northfield Estates Ltd wrote. Northfield Estates Limited left.",
    ],
  ],
  [
    true,
    ["Orchard & Vale LLP advised. Orchard and Vale LLP then left. Orchard & Vale LLP returned."],
  ],
  [true, ["Kestrel Homes PLC began. Kestrel Homes plc ended. Kestrel Homes PLC paid."]],
  [
    true,
    [
      "The Quantity Surveyor valued it. The Quantity Surveyor left. I asked the quantity surveyor why.",
    ],
  ],
  [true, ["See clause 12.3 and clause 14. See also cl. 15.2."]],
  [true, ["I refer to paragraph 7 and paragraph 9, and to para. 11."]],
  [true, ["See Exhibit MW-1, Exhibit MW-2 and Exhibit MW 3."]],
  [
    true,
    ["The sub-structure was late. The substructure was then tested. The substructure passed."],
  ],
  [true, ["The hand-over was in May. The handover slipped. A second handover followed."]],
  [true, ["The delay was 4 weeks, then 5 weeks, and finally two weeks."]],
  [true, ["The LDs were deducted. The LDs were disputed."]],
  [true, ["The PC certificate was issued by the CA. The CA then resigned."]],
  [true, ["We met on site on Thursday 12 August 2022."]],
  [true, ["The bond expired on 29 February 2023."]],
  [
    false,
    ["The award was made on 5 May 2020 and paid on 19 May 2020, some two weeks and 20 days later."],
  ],
  [true, ["Notice was given on 3 June 2021 and work stopped on 17 June 2021, 16 days later."]],
  [true, ["The suspension lasted from 4 October 2021 until 18 October 2021 (21 days)."]],
  [true, ["I allow 18 visits at £350 each, totalling £6,500."]],
  [true, ["Labour of £14,200 and materials of £9,300 come to £24,500."]],
  [true, ["Adding £42,000 and £18,500 gives £61,500."]],
  [
    true,
    [
      "The claim comprises loss of £80,000, expense of £15,000 and finance charges of £5,000, in all £110,000.",
    ],
  ],
  [true, ["Deducting £12,000 from £50,000 leaves £39,000."]],
  [true, ["VAT at 20% on £45,000 is £8,000."]],
  [true, ["The contractor was paid £300,000 of the £400,000 due, or 70%."]],
  [true, ["Productivity fell from 12 m² per hour to 9 m² per hour, a loss of 35%."]],
  [false, ["Half of the 48 days, or 26 days, was critical."]],
  [false, ["The overspend was £35,000: £250,000 spent against a budget of £225,000."]],
  [
    true,
    ["| Cause | Days", "| Weather | 6", "| Design | 11", "| Access | 4", "| Total delay | 22"],
  ],
  [
    true,
    [
      "| Trade | Hours | Rate | Cost",
      "| Joiner | 40 | £32.00 | £1,280.00",
      "| Plumber | 25 | £38.00 | £850.00",
    ],
  ],
  [true, ["| Item | Q1 | Q2 | Total", "| Plant | 400 | 500 | 900", "| Staff | 700 | 650 | 1,450"]],
  [
    true,
    ["| Description | Amount", "| Prelims | £22,000", "| Works | £61,000", "| Sum due | £85,000"],
  ],
  [true, ["My valuation is £72,000.", "As stated above, I value the claim at £74,000."]],
];

/** Each is correct as it stands. `true` where a check wrongly reports it. */
export const SEEN_CORRECT: readonly Fresh[] = [
  [false, ["The Court of Appeal and the court below agreed."]],
  [false, ["He paid £20,000 and £30,000 in June, and a total of £80,000 that year."]],
  [false, ["I met J&B Ltd and JB Ltd. J&B Ltd is not related to JB Ltd."]],
  [false, ["It ran from 1 March 2021 to 12 March 2021, a period of 10 days excluding weekends."]],
  [false, ["The Judge asked the witness to pause. A judge may do so."]],
  [false, ["He said it was “to be confirmed” by the bank."]],
  [false, ["The [first] Defendant relied on [2020] EWCA Civ 12."]],
  [false, ["Mr Dodd did not object. New York New York is a song."]],
  [false, ["Northfield Estates Limited is the parent of Northfield Homes Limited."]],
  [false, ["The Project Manager is Ms Lowe. A good project manager keeps records."]],
  [false, ["Under clause 4 of the contract, and Part 2 of the Act, notice was due."]],
  [
    false,
    ["The LADs (liquidated and ascertained damages) were £500 per day. LADs ran for 9 days."],
  ],
  [false, ["See BS EN 1992, NEC3 and the SCL Protocol (Society of Construction Law)."]],
  [false, ["We met on Friday 12 August 2022 at 10 am."]],
  [false, ["The bond ran from 1 April 2021 to 31 March 2022, one year in all."]],
  [false, ["Notice was given on 3 June 2021 and work stopped on 17 June 2021, 14 days later."]],
  [false, ["Work ran from 4 October 2021 to 18 October 2021, of which 5 days were wet."]],
  [false, ["I allow 18 visits at £350 each, totalling £6,300, and £200 for reports."]],
  [false, ["Labour was £14,200 and materials £9,300. The total with plant was £31,000."]],
  [false, ["Of the £80,000 claimed, £20,000 (25%) is agreed and £60,000 is not."]],
  [false, ["The price rose from £100,000 to £120,000, an increase of 20% over two years."]],
  [
    false,
    ["The crew worked 8 hours a day for 5 days and 4 hours on Saturday, a total of 44 hours."],
  ],
  [false, ["Two of the 14 defects (about 14%) were serious."]],
  [
    false,
    [
      "| Item | Quoted | Paid",
      "| Tiles | 4,000 | 3,800",
      "| Paint | 1,000 | 1,100",
      "| Total | 5,000 | 4,900",
    ],
  ],
  [false, ["| Year | Rainfall (mm)", "| 2019 | 640", "| 2020 | 710", "| Average | 675"]],
  [
    false,
    ["| Activity | Start day | End day", "| Dig | 1 | 14", "| Pour | 15 | 30", "| Total | 1 | 30"],
  ],
  [false, ["The Claimant values the claim at £90,000. The Defendant values the claim at £40,000."]],
  [false, ["In 2020 I valued the works at £72,000. Today I value the claim at £74,000."]],
];

/** Run once on 2026-12-26: 26 of 40 found. */
export const HELD_BACK_SLIPS: readonly Fresh[] = [
  [false, ["The invoice total is £[figure to come]."]],
  [false, ["I attended the site on [day] June 2021."]],
  [false, ["I was assisted by A. N. Other."]],
  [false, ["The photograph below shows ***."]],
  [true, ["As I explain in in Section 4, access was late."]],
  [false, ["Refer to Appendix [B?] for the drawings."]],
  [false, ["The claim is worth £0,000."]],
  [
    true,
    [
      "Beckford Glazing Ltd quoted. Beckford Glazing Limited started. Beckford Glazing Ltd stopped.",
    ],
  ],
  [
    true,
    ["Stone and Marsh Limited paid. Stone & Marsh Limited left. Stone and Marsh Limited returned."],
  ],
  [true, ["The Site Manager signed it. I asked the site manager. The Site Manager agreed."]],
  [true, ["I refer to Clause 8 and clause 9. See clause 10 too."]],
  [true, ["See Appendix C and App D. Appendix E follows."]],
  [true, ["I refer to Exhibits PB1 and PB2, and to Exhibit PB-3."]],
  [true, ["The pre-cast units came. The precast stairs followed. The precast planks did not."]],
  [
    true,
    ["The co-ordination was poor. Better coordination was needed. No coordination took place."],
  ],
  [true, ["It rained for 6 days, then 8 days, then three days."]],
  [true, ["The RFI was sent. No reply to the RFI came."]],
  [true, ["The BoQ was wrong. The BoQ was reissued."]],
  [true, ["The hearing is on Monday 25 December 2024."]],
  [true, ["The survey was done on the 31st of June 2022."]],
  [true, ["The gap between 10 January 2022 and 24 January 2022 was 12 days."]],
  [true, ["He was told on 1 March 2022. He replied on 11 March 2022, 8 days later."]],
  [false, ["Hire was £900 per week for 7 weeks, or £6,400."]],
  [false, ["I multiply 250 m² by £42 per m² to reach £10,200."]],
  [false, ["Scaffolding cost £8,000, plant £6,000 and skips £1,500: £16,500 altogether."]],
  [false, ["The deduction is 15% of £62,000, i.e. £9,600."]],
  [true, ["Only 9 of the 30 panels, or 40%, had failed."]],
  [true, ["Costs increased from £40,000 to £50,000, which is a rise of 20%."]],
  [true, ["The balance is £75,000 less £12,500, namely £63,500."]],
  [
    false,
    [
      "The six visits took 2 hours, 3 hours, 1 hour, 4 hours, 2 hours and 3 hours: 16 hours in all.",
    ],
  ],
  [false, ["Net of VAT the sum is £50,000; with VAT at 20% it is £62,000."]],
  [false, ["The programme allowed 10 weeks. It took 16 weeks, so the overrun was 7 weeks."]],
  [false, ["| Window | Planned | Actual | Delay", "| A | 20 | 26 | 6", "| B | 15 | 24 | 8"]],
  [
    true,
    [
      "| Head | £",
      "| Loss of profit | 44,000",
      "| Extra staff | 18,250",
      "| Interest | 3,100",
      "| TOTAL | 65,250",
    ],
  ],
  [
    true,
    [
      "| Description | Qty | Unit | Rate | Total",
      "| Skirting | 120 | m | 9.50 | 1,140.00",
      "| Doors | 14 | nr | 260.00 | 3,460.00",
    ],
  ],
  [true, ["| Month | Cost", "| May | £11,200", "| June | £9,800", "| Grand total | £22,000"]],
  [true, ["I assess the claim at £51,000.", "In conclusion, I assess the claim at £15,000."]],
  [true, ["All costs are at May 2021 prices.", "The rates are at June 2022 prices."]],
  [
    true,
    [
      "I rely on Exhibit PB-4.",
      "# List of documents",
      "| Exhibit | Document | Date",
      "| PB-3 | Site diary | 4 May 2021",
      "| PB-5 | Minutes | 9 May 2021",
    ],
  ],
  [
    true,
    [
      "The letter dated 4 May 2021 (Exhibit PB-3) is clear.",
      "# Documents relied on",
      "| Exhibit | Document | Date",
      "| PB-3 | Letter | 14 May 2021",
    ],
  ],
];

/** Run once on 2026-12-26: none of 30 reported. */
export const HELD_BACK_CORRECT: readonly Fresh[] = [
  [
    false,
    [
      "I am a chartered engineer with 24 years of experience. I have given evidence on 11 occasions, 3 of them in the High Court.",
    ],
  ],
  [
    false,
    [
      "The Claimant engaged the Defendant on 14 June 2019 to refurbish a four-storey building. Work began on 1 July 2019 and was due to finish on 27 March 2020, a period of 39 weeks.",
    ],
  ],
  [
    false,
    [
      "The first notice was sent on 3 October 2019, 28 days before the date for possession of Area 2, and asked for a further 21 days.",
    ],
  ],
  [
    false,
    [
      "I measured 14 cracks. Five were wider than 2 mm, 6 were between 1 mm and 2 mm and 3 were narrower.",
    ],
  ],
  [
    false,
    [
      "The Defendant paid £120,000 on 5 May 2020 and £80,000 on 9 June 2020, leaving a balance of £45,000 on the agreed price of £245,000.",
    ],
  ],
  [
    false,
    [
      "In my opinion the slab was 150 mm thick, not 175 mm as drawn, and the shortfall of 25 mm matters.",
    ],
  ],
  [
    false,
    [
      "Of the 62 days of delay, I attribute 40 to the late steel, 15 to weather and the remaining 7 to neither party.",
    ],
  ],
  [
    false,
    [
      "The witness says he saw water on 3 or 4 occasions in May. He does not say when it was first reported.",
    ],
  ],
  [
    false,
    [
      "Prelims are claimed at £4,250 per week for 11 weeks. I accept the rate but allow 8 weeks, which gives £34,000.",
    ],
  ],
  [
    false,
    [
      "The architect issued Revision C on 8 November 2019 and Revision D on 22 November 2019, two weeks apart.",
    ],
  ],
  [false, ["Moisture readings of 18%, 22% and 31% were taken, the average being about 24%."]],
  [
    false,
    [
      "The clause says that the works must finish “on or before 27 March 2020”. They finished on 19 June 2020, 12 weeks late.",
    ],
  ],
  [false, ["The tender was £1.24 million. The final account is £1.31 million, about 6% more."]],
  [
    false,
    [
      "I was shown photographs 1 to 46. Photographs 12, 15 and 31 show the joint. I took the other 9 myself.",
    ],
  ],
  [
    false,
    ["The Employer's Agent wrote to the Contractor. The agent for the landlord was copied in."],
  ],
  [false, ["The board fixed the price at its meeting. The Board of Directors has seven members."]],
  [
    false,
    [
      "The specification calls for C35 concrete to BS 8500 and rebar to BS 4449. Both were supplied.",
    ],
  ],
  [false, ["The 3-week lookahead was issued weekly. It covered three weeks of work each time."]],
  [false, ["Interest at 8% on £50,000 for two years is £8,000."]],
  [false, ["He worked 37.5 hours a week for 46 weeks and was paid £22 per hour."]],
  [
    false,
    [
      "Rent is £2,500 per month. Over 14 months, less a rent-free period of 2 months, £30,000 was due.",
    ],
  ],
  [
    false,
    [
      "The windows were delivered in 3 loads: 24 on 2 March 2020, 18 on 9 March 2020 and 30 on 16 March 2020.",
    ],
  ],
  [false, ["A total of 14 workers were on site: 6 joiners, 5 labourers and 3 others."]],
  [false, ["The pump delivers 40 litres per minute. In 8 hours it moves about 19,000 litres."]],
  [
    false,
    [
      "Practical completion was certified on Friday 19 June 2020. The rectification period ended on 19 June 2021.",
    ],
  ],
  [
    false,
    [
      "| Item | Claimed | Allowed | Comment",
      "| Lift | £12,000 | £9,500 | Rate reduced",
      "| Ramp | £4,000 | £4,000 | Agreed",
      "| Total | £16,000 | £13,500 | ",
    ],
  ],
  [
    false,
    [
      "| Sample | Depth (mm) | Strength (N/mm²)",
      "| 1 | 40 | 31.5",
      "| 2 | 45 | 28.0",
      "| 3 | 40 | 33.5",
    ],
  ],
  [
    false,
    [
      "| Date | Event",
      "| 14 June 2019 | Contract signed",
      "| 1 July 2019 | Possession given",
      "| 27 March 2020 | Date for completion",
    ],
  ],
  [
    false,
    [
      "| Period | Income | Costs | Profit",
      "| 2018 | 410,000 | 330,000 | 80,000",
      "| 2019 | 455,000 | 362,000 | 93,000",
    ],
  ],
  [
    false,
    [
      "I understand my duty is to help the court. I confirm that I have made clear which facts are within my own knowledge.",
    ],
  ],
];
