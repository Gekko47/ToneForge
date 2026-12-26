/**
 * Notes written after the rules, to see how they do on wording they were not made for (EN-6).
 *
 * First run: all 20 faults found, and 6 of the first 20 agreeing notes reported. The rules
 * were tightened and the last 25 written: none of those was reported, and one of the first
 * 20 still was, which was then fixed. All of them now guard against either coming back.
 */
type Pair = readonly [text: string, note: string];

export const FURTHER_FAULTS: readonly Pair[] = [
  [
    "Following the Contractor's email dated 7 February 2019,^ the Engineer took no action.",
    "Email, Contractor to Engineer, 17 February 2019, 14:32.",
  ],
  ["Payment Application No. 11 was submitted late.^", "Application No. 12 dated 2 June 2020."],
  [
    "The as-planned programme (Rev C, 5 March 2018) is the baseline.^",
    "Programme Rev C dated 5 May 2018.",
  ],
  [
    "Mr Hall's witness statement of 4 November 2022 confirms this.^",
    "Hall witness statement, 14 November 2022, para 18.",
  ],
  ["The drawing is exhibited at Tab 14.^", "Tab 41."],
  [
    "I calculate the thickening cost at £126,000.^",
    "420 m³ at £300 per m³, i.e. 420 × £300 = £128,000.",
  ],
  ["Preliminaries total £88,200.^", "£4,200 per week x 21 weeks = £82,200."],
  ["The remaining float is 9 days.^", "21 days less 14 days equals 9 days."],
  ["The overhead percentage is 8.5%.^", "£1,700,000 / £20,000,000 = 9.5%."],
  ["The disallowed sum is £37,450.^", "£12,150 + £9,300 + £15,000 = £37,450."],
  ["The logic links are shown in Figure 1.^", "See Figure 3 above."],
  ["The breakdown appears in Table 2.^", "Table 3."],
  ["I return to this below.^", "See paragraphs 5.7 to 5.9."],
  ["The CV is attached.^", "Appendix H."],
  ["The Employer relies on clause 20.1.^", "Clause 20.4."],
  ["This is the same letter.^", "Op. cit., footnote 63."],
  ["The delay was identified above.^", "See n. 19 above."],
  [
    "The Engineer stated that “the slab was poured in heavy rain without protection”.^",
    "“the slab was poured in light rain without protection”: Engineer's letter.",
  ],
  [
    "The survey measured a settlement of 35 mm at the north corner.^",
    "The survey measured settlement at the north corner of 53 mm.",
  ],
  [
    "Possession was given on 1 September 2017.^",
    "Possession of the site was given on 11 September 2017.",
  ],
];

export const FURTHER_MATCHING: readonly Pair[] = [
  [
    "Following the Contractor's email dated 7 February 2019,^ the Engineer took no action.",
    "Email, Contractor to Engineer, 7 February 2019, 14:32.",
  ],
  [
    "The Engineer certified £210,000 in March 2020.^",
    "Interim Payment Certificate No. 9, 31 March 2020, gross value £1,450,000.",
  ],
  [
    "The programme shows completion on 30 June 2021.^",
    "Programme Rev F, data date 1 February 2021.",
  ],
  [
    "The Contractor replied by letter on 3 June 2020.^",
    "In response to the Engineer's letter dated 28 May 2020.",
  ],
  ["Labour was 40% of cost.^", "Industry norms are 30% to 35%."],
  ["The piling rig stood for 11 days.^", "The rig was hired at £1,150 per day."],
  ["The 11 days cost £12,650.^", "11 days × £1,150 = £12,650."],
  ["I allow 10% for profit.^", "The tender allowed 7.5% for profit; I consider that too low."],
  ["The wall was 3 m high.^", "The specification permitted a wall up to 4 m high."],
  ["See the logic in Figure 1.^", "The full network is at Appendix B."],
  ["The delay in Window 3 was 25 days.^", "Critical delay in Window 2 was 18 days."],
  ["The claim is put at £2.4 million.^", "Statement of Claim, paragraph 88."],
  ["Clause 20.1 requires notice within 28 days.^", "See also Clause 20.5."],
  ["Paragraph 3.2 describes the site.^", "Hall Report, paragraph 5.6."],
  [
    "The Contractor claims 64 days.^",
    "The Contractor first claimed 71 days in its interim submission.",
  ],
  ["Both experts agree on this.^", "Joint Statement dated 9 January 2023, item 4."],
  [
    "The letter of 6 May 2020 was sent by hand.^",
    "Copied to the Architect under cover of a letter dated 8 May 2020.",
  ],
  ["The slab was 250 mm thick.^", "Core samples ranged from 238 mm to 262 mm."],
  ["The notice was served on 2 March 2020.^", "Notice No. 4, received 4 March 2020."],
  [
    "The temperature on 5 January 2018 was too low for pouring.^",
    "Met Office record, station 414, 5 January 2018: -3 degrees.",
  ],

  [
    "The Engineer issued Instruction No. 31 on 4 May 2019.^",
    "Instruction No. 31, Exhibit KP-2/17.",
  ],
  [
    "The Contractor's letter of 5 May 2019 disputes this.^",
    "Letter, Contractor to Engineer, 5 May 2019; the Engineer answered on 12 May 2019.",
  ],
  ["Work began on 3 June 2019.^", "Daily report dated 4 June 2019."],
  [
    "The report of 1 July 2019 records 60% progress.^",
    "Monthly Report No. 6, 1 July 2019, section 3: 60%.",
  ],
  ["The contract price is £14,200,000.^", "Contract Agreement, page 3."],
  ["The adjusted price is £14,650,000.^", "£14,200,000 + £450,000 = £14,650,000."],
  ["The Contractor seeks £3,200 per day.^", "Of which £1,900 is for staff and £1,300 for plant."],
  ["Staff cost £1,900 per day.^", "4 staff at an average of £475 = £1,900."],
  ["The concrete reached 28 N/mm2 at 7 days.^", "The required strength at 28 days was 40 N/mm2."],
  ["Excavation reached 6 m in depth.^", "The depth was measured from existing ground level."],
  ["In my opinion the delay was 33 days.^", "The Contractor's expert puts the delay at 45 days."],
  ["The delay was 33 days.^", "33 calendar days, or 23 working days."],
  ["The bridge opened on 9 September 2020.^", "The bridge was due to open on 1 June 2020."],
  [
    "I refer to the minutes of 6 August 2019.^",
    "Minutes of Meeting No. 22 held on 6 August 2019 and issued on 9 August 2019.",
  ],
  ["Table 1 lists the events.^", "The dates in Table 1 are taken from the Contractor's claim."],
  ["Section 4 deals with delay.^", "Quantum is dealt with in Section 5."],
  ["Figure 2 shows the critical path.^", "Prepared from the programme described in Section 3."],
  [
    "The parties exchanged letters in May 2019.^",
    "Letters dated 5 May 2019 and 12 May 2019, Exhibits KP-2/18 and KP-2/19.",
  ],
  [
    "The Contractor said it was “unable to proceed without further drawings”.^",
    "Compare its later statement that it was “able to proceed with the drawings it had”.",
  ],
  [
    "The Engineer agreed.^",
    "Letter dated 20 May 2019, Exhibit KP-2/20, paragraph 3: “we accept that the drawings were late”.",
  ],
  ["The cost of re-work was £8,000.^", "2 men x 20 days x £200 per day."],
  [
    "The sample was taken on 3 March 2020 and tested on 10 March 2020.^",
    "Test certificate 5512 dated 11 March 2020.",
  ],
  ["The extension granted was 14 days.^", "The extension sought was 30 days."],
  ["A sum of £5,000 was withheld.^", "The sum withheld rose to £9,000 in the next certificate."],
  ["The rate of 5% is contractual.^", "Clause 14.8, which provides for 3% above base rate."],
];
