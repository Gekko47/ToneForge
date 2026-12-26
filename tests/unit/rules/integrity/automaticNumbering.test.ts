/**
 * EN-7. The planted breaks and the correct reports are written cases, not real ones,
 * and nothing here proves what Word returns.
 */
import { describe, expect, it } from "vitest";
import { findAutomaticNumberingIssues } from "../../../../src/rules/integrity/automaticNumbering";
import { scanInternalReferences } from "../../../../src/rules/integrity/internalReferences";
import { DeterministicFindingSchema } from "../../../../src/analysis/deterministic/contracts";
import {
  buildReport,
  captionLine,
  para,
  plain,
  section,
  type Line,
} from "../../../helpers/numberedReport";

function messages(lines: readonly Line[]): string[] {
  const { nodes, styles } = buildReport(lines);
  return [
    ...findAutomaticNumberingIssues(nodes, styles),
    ...scanInternalReferences(nodes).findings,
  ].map((finding) => finding.message);
}

/** Section `n` with `count` numbered paragraphs, and changes made by the case. */
const run = (n: number, count: number): Line[] => [
  section(`${n}`, `Topic ${n}`),
  ...Array.from({ length: count }, (_unused, index) => para(`${n}.${index + 1}`)),
];

interface Planted {
  readonly name: string;
  readonly lines: readonly Line[];
  readonly says: RegExp;
}

const SEQUENCE: Planted[] = [
  ...[2, 3, 4, 5].map((gone) => ({
    name: `skips 4.${gone}`,
    lines: run(4, 6)
      .filter((line) => line.label !== `4.${gone}`)
      .map((line) => ({ ...line, label: line.label === "4" ? "1" : line.label! })),
    says: new RegExp(`so 4\\.${gone} is missing`, "u"),
  })),
  {
    name: "starts late",
    lines: run(2, 4).filter((l) => l.label !== "2.1"),
    says: /starts at 2\.2/u,
  },
  {
    name: "repeats a number from another list",
    lines: [para("1.1"), para("1.2"), para("1.2", "Pasted.", { list: 9 }), para("1.3")],
    says: /1\.2 is used twice/u,
  },
  {
    name: "goes back",
    lines: [para("1.1"), para("1.2"), para("1.3"), para("1.2"), para("1.3")],
    says: /goes back from 1\.3 to 1\.2/u,
  },
  {
    name: "restarts in a new list and never resumes",
    lines: [para("1.1"), para("1.2"), para("1.1", "Pasted.", { list: 9 })],
    says: /goes back from 1\.2 to 1\.1/u,
  },
  {
    name: "skips a letter's neighbour in one list",
    lines: [1, 2, 4].map((n) => para(`${n}.`, "Item.", { level: 0, list: 5 })),
    says: /so 3 is missing/u,
  },
  {
    name: "skips a section",
    lines: [section("1", "Introduction"), section("3", "Delay")],
    says: /so 2 is missing/u,
  },
];

const NEIGHBOURS: Planted[] = [
  ...["4.2", "4.3", "4.4"].map((typed) => ({
    name: `types ${typed}`,
    lines: run(1, 0).concat(
      [1, 2, 3, 4, 5].map((n) =>
        `4.${n}` === typed
          ? plain(`${typed} The Contractor stopped.`, "Report Para")
          : para(`4.${n}`),
      ),
    ),
    says: new RegExp(`${typed.replace(".", "\\.")} is typed, but`, "u"),
  })),
  {
    name: "types a number Word also shows",
    lines: [para("2.1"), para("2.2", "2.2 The Employer agreed.")],
    says: /typed as well as added/u,
  },
  ...[1, 2, 3, 4].map((n) => ({
    name: `loses the number after 5.${n}`,
    lines: [
      ...Array.from({ length: n }, (_unused, index) => para(`5.${index + 1}`)),
      plain("The Contractor left the site.", "Report Para"),
      para(`5.${n + 1}`),
    ],
    says: new RegExp(`no number, between 5\\.${n}`, "u"),
  })),
];

const CAPTIONS: Planted[] = [
  ...["Figure", "Table", "Chart", "Plate"].flatMap((kind) => [
    {
      name: `${kind} skips`,
      lines: [captionLine(`${kind} 1: One`), captionLine(`${kind} 3: Three`)],
      says: /numbering skips 2 after 1/u,
    },
    {
      name: `${kind} repeats`,
      lines: [captionLine(`${kind} 1: One`), captionLine(`${kind} 1: Again`)],
      says: new RegExp(`${kind} 1 is duplicated`, "u"),
    },
  ]),
];

CAPTIONS.push({
  name: "a figure number with its section skips",
  lines: [captionLine("Figure 4.1: One"), captionLine("Figure 4.3: Three")],
  says: /numbering skips 4\.2 after 4\.1/u,
});

const TARGETS: Planted[] = [
  ["see paragraph 4.9", /Paragraph 4\.9 is mentioned but no paragraph numbered 4\.9/u],
  ["As stated at para 1.7 above", /1\.7 is mentioned/u],
  ["Paragraphs 2.1 to 2.4 deal with this", /2\.4 is mentioned/u],
  ["I return to this in Section 6", /Section 6 is mentioned/u],
  ["(see section 3.8)", /3\.8 is mentioned/u],
  ["In this report, paragraph 2.9 explains", /2\.9 is mentioned/u],
].map(([text, says]) => ({
  name: String(text),
  lines: [...run(1, 3), ...run(2, 3), ...run(3, 3), ...run(4, 2), para("4.3", `${String(text)}.`)],
  says: says as RegExp,
}));

const FIELDS: Planted[] = [
  ...[
    ["4.11", "4.12"],
    ["3", "4"],
    ["Figure 2", "Figure 3"],
    ["Table 7", "Table 8"],
    ["(b)", "(c)"],
  ].map(([shown, current]) => ({
    name: `shows ${shown} for ${current}`,
    lines: [
      {
        ...plain(`As noted at ${shown} above.`),
        references: [{ shown: shown!, current: current! }],
      },
    ],
    says: /its target is now/u,
  })),
  {
    name: "a lost target",
    lines: [plain("See Error! Reference source not found. for the programme.")],
    says: /no longer exists/u,
  },
  {
    name: "a lost bookmark",
    lines: [plain("See page Error! Bookmark not defined. for the programme.")],
    says: /no longer exists/u,
  },
];

const PLANTED = [...SEQUENCE, ...NEIGHBOURS, ...CAPTIONS, ...TARGETS, ...FIELDS];

describe("planted numbering breaks", () => {
  it("covers 40 breaks across the five kinds", () => {
    expect(PLANTED).toHaveLength(40);
  });

  it.each(PLANTED.map((planted) => [planted.name, planted] as const))("%s", (_name, planted) => {
    const found = messages(planted.lines);
    expect(found.filter((message) => planted.says.test(message))).toHaveLength(1);
    // One break is one finding, not a run of them.
    expect(found).toHaveLength(1);
  });
});

const CLEAN: Record<string, Line[]> = {
  "a delay report with lettered lists and quotations": [
    ...run(1, 3),
    para("(a)", "First.", { level: 2 }),
    para("(b)", "Second.", { level: 2 }),
    para("1.4"),
    para("(a)", "First again.", { level: 2 }),
    plain("“Clause 2.4 applies to the whole of the Works.”"),
    para("1.5", "See paragraph 1.4 and clause 20.1 of the Contract. Clause 44 also applies."),
    ...run(2, 2),
  ],
  "a contract extract with its own list inside a section": [
    ...run(1, 2),
    para("1.1", "The Contractor shall proceed.", { list: 7, style: "Contract Quote" }),
    para("1.2", "The Employer shall pay.", { list: 7, style: "Contract Quote" }),
    para("1.3"),
    ...run(2, 2),
  ],
  "appendices that start again": [
    ...run(1, 2),
    captionLine("Figure 1: Site"),
    { ...section("Appendix A", "Curriculum vitae"), list: 3 },
    para("1.1", "I qualified in 1990.", { list: 4 }),
    para("1.2", "I joined the firm.", { list: 4 }),
    captionLine("Figure 1: Project list"),
  ],
  "contents, measurements, dates and other people's paragraphs": [
    plain("1.1 Introduction\t4", "TOC 2"),
    plain("1.9 Closing\t40", "TOC 2"),
    ...run(1, 2),
    para("1.3", "3.5 metres of trench was dug."),
    plain("1.4 metres remained.", "Report Para 2"),
    plain("12 March 2024 was the completion date.", "Normal"),
    para("1.4", "Ms Smith says so in her witness statement, paragraph 45."),
    para("1.5", "See paragraph 7.2 of the Defence, and the Joint Statement at paragraph 1.9."),
    captionLine("Table 1: Costs"),
    captionLine("Table 1: Costs (continued)"),
  ],
  "roman lists, bullets, and references Word shows in part": [
    ...run(1, 2),
    ...["i.", "ii.", "iii.", "iv.", "v."].map((label) =>
      para(label, "Item.", { level: 2, list: 6 }),
    ),
    para("•", "Bullet.", { level: 0, list: 8 }),
    para("•", "Bullet.", { level: 0, list: 8 }),
    {
      ...plain("See paragraph 1.2(a), Section 1 and Figure 1."),
      references: [
        { shown: "1.2(a)", current: "(a)" },
        { shown: "1", current: "Section 1" },
        { shown: "Figure 1", current: "Figure 1" },
      ],
    },
    plain("A continuing paragraph.", "Normal"),
  ],
};

describe("correctly numbered reports", () => {
  it.each(Object.entries(CLEAN))("%s gives nothing", (_name, lines) => {
    expect(messages(lines)).toEqual([]);
  });

  it("says nothing when Word gave no numbers", () => {
    expect(messages([plain("4.2 The Contractor stopped.", "Normal"), plain("Text.")])).toEqual([]);
  });
});

describe("numbering findings", () => {
  it("offer no change, and never call a number wrong", () => {
    const { nodes, styles } = buildReport([para("1.1"), para("1.3")]);
    const [finding] = findAutomaticNumberingIssues(nodes, styles);

    expect(DeterministicFindingSchema.safeParse(finding).success).toBe(true);
    expect(finding?.expected).toBeUndefined();
    expect(finding?.deterministic?.correctionAvailable).toBe(false);
    expect(`${finding?.message} ${finding?.explanation}`).not.toMatch(/\berror|wrong|incorrect/iu);
  });
});
