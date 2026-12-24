import { describe, expect, it, vi } from "vitest";
import type { ConsistencyIssue } from "../../../src/analysis/consistency/contracts/report";
import {
  groupConsistencyIssues,
  type ConsistencyIssueGroup,
} from "../../../src/analysis/consistency/grouping";
import {
  buildSubstanceItems,
  SUBSTANCE_RESOLUTION_IDS,
  UNLOCATABLE_REASON,
  CHOOSE_FIRST,
} from "../../../src/taskpane/workspace/presenters/substanceItems";
import { assertNoDeadEnds } from "../../helpers/noDeadEnds";

function baseIssue(overrides: Partial<ConsistencyIssue> = {}): ConsistencyIssue {
  return {
    checkId: "C1",
    fingerprint: "fp-1",
    title: "Completion date differs",
    detail: "One section says the change completes in March and another says April.",
    severity: "warning",
    confidence: 0.82,
    actionable: true,
    nodeIds: ["node-a", "node-b"],
    evidence: {
      left: "The change completes in March.",
      right: "The change completes in April.",
      sectionLeft: "Section 1.2",
      sectionRight: "Section 4.1",
    },
    ...overrides,
  };
}

function locatableIssue(overrides: Partial<ConsistencyIssue> = {}): ConsistencyIssue {
  return baseIssue({
    ranges: {
      left: { start: 10, end: 42 },
      right: { start: 100, end: 133 },
    },
    suggestedNodeId: "node-a",
    reason: "Engine spotted a date disagreement.",
    ...overrides,
  });
}

function groupOf(issue: ConsistencyIssue): ConsistencyIssueGroup {
  const group = groupConsistencyIssues([issue])[0];
  if (group === undefined) throw new Error("Expected one consistency group");
  return group;
}

function actions() {
  return {
    chooseStatement: vi.fn(),
    investigate: vi.fn(),
    notConflict: vi.fn(),
    goTo: vi.fn(),
    skip: vi.fn(),
    copySummary: vi.fn(),
    recheck: vi.fn().mockResolvedValue({ status: "fixed" }),
  };
}

describe("substanceItems presenter", () => {
  it("turns a consistency issue group into a schema-valid decision card with no dead ends", () => {
    const { items } = buildSubstanceItems(groupConsistencyIssues([locatableIssue()]), actions());

    expect(items.length).toBe(1);
    expect(items.every((item) => item.engine === "substance")).toBe(true);
    expect(items.every((item) => item.recheck.mode === "local")).toBe(true);
    expect(
      items.every((item) => item.passages.every((passage) => passage.excerpt.length <= 240)),
    ).toBe(true);
    expect(() => assertNoDeadEnds(items, "substanceItems")).not.toThrow();

    const first = items[0];
    expect(first?.headline).toBe("Completion date differs");
    expect(first?.whyItMatters).toContain("never change the document");
    expect(first?.passages.map((passage) => passage.role)).toEqual(["this", "compared"]);
    expect(first?.resolutions.map((resolution) => resolution.label)).toEqual([
      "Statement A",
      "Statement B",
      "Neither: investigate",
      "Not a conflict",
      "Go to statement A",
      "Go to statement B",
      "Make this match",
      "Write a replacement",
      "Acknowledge and skip",
      "Copy summary",
    ]);
    // Rewording waits for the decision about which statement to keep.
    expect(
      first?.resolutions.filter((resolution) => !resolution.enabled).map((r) => r.disabledReason),
    ).toEqual([
      "This difference is not confirmed, so there is nothing to copy across.",
      CHOOSE_FIRST,
    ]);
  });

  it("offers to match a confirmed value only after the author chooses, and names the kept side", () => {
    const issue = locatableIssue({
      verification: { tier: "direct", confidence: "high", label: "found by direct comparison" },
    });
    const makeMatch = vi.fn();
    let chosen: "left" | "right" | null = null;
    const build = () =>
      buildSubstanceItems(groupConsistencyIssues([issue]), {
        ...actions(),
        makeMatch,
        chosen: () => chosen,
      });
    const option = (result: ReturnType<typeof build>) =>
      result.items[0]!.resolutions.find((r) => r.id === SUBSTANCE_RESOLUTION_IDS.makeMatch)!;

    expect(option(build()).disabledReason).toBe(CHOOSE_FIRST);

    chosen = "right";
    const result = build();
    expect(option(result).enabled).toBe(true);
    result.onResolution(result.items[0]!, option(result));
    expect(makeMatch).toHaveBeenCalledWith(expect.anything(), "right");
  });

  it("explains the check, statements and repeated reports in the details rows", () => {
    const groups = groupConsistencyIssues([
      locatableIssue(),
      locatableIssue({ fingerprint: "fp-2" }),
    ]);
    expect(groups.length).toBe(1);
    const { items } = buildSubstanceItems(groups, actions());
    const rows = items[0]?.details?.rows ?? [];
    const rowValue = (label: string) => rows.find((row) => row.label === label)?.value;

    expect(items[0]?.details?.title).toBe("What was checked");
    expect(rowValue("Check")).toBe("C1 · Completion date differs");
    expect(rowValue("Statement A")).toBe("Section 1.2");
    expect(rowValue("Statement B")).toBe("Section 4.1");
    expect(rowValue("Repeats")).toContain("2 reports");
    expect(rowValue("Note")).toBe("Engine spotted a date disagreement.");
  });

  it("delegates every decision to the injected callbacks", () => {
    const group = groupOf(locatableIssue());
    const callbacks = actions();
    const { items, onResolution } = buildSubstanceItems([group], callbacks);
    const item = items[0];
    expect(item).toBeDefined();
    if (item === undefined) return;

    const byId = (id: string) => item.resolutions.find((resolution) => resolution.id === id);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.statementA)!);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.statementB)!);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.investigate)!);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.notConflict)!);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.goTo)!);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.skip)!);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.copySummary)!);

    expect(callbacks.chooseStatement).toHaveBeenNthCalledWith(1, group, "left");
    expect(callbacks.chooseStatement).toHaveBeenNthCalledWith(2, group, "right");
    expect(callbacks.investigate).toHaveBeenCalledWith(group);
    expect(callbacks.notConflict).toHaveBeenCalledWith(group);
    expect(callbacks.goTo).toHaveBeenCalledWith(group, "left");
    expect(callbacks.skip).toHaveBeenCalledWith(group);
    expect(callbacks.copySummary).toHaveBeenCalledWith(group, expect.any(String));
  });

  it("ignores a resolution for an item key that is not in the batch", () => {
    const callbacks = actions();
    const { items, onResolution } = buildSubstanceItems([groupOf(locatableIssue())], callbacks);
    const item = items[0];
    expect(item).toBeDefined();
    if (item === undefined) return;

    onResolution({ ...item, key: "missing" }, item.resolutions[0]!);
    expect(callbacks.chooseStatement).not.toHaveBeenCalled();
  });

  it("copies both statements, their locations and what was checked", () => {
    const group = groupOf(locatableIssue());
    const callbacks = actions();
    const { items, onResolution } = buildSubstanceItems([group], callbacks);
    const item = items[0];
    expect(item).toBeDefined();
    if (item === undefined) return;

    const copy = item.resolutions.find(
      (resolution) => resolution.id === SUBSTANCE_RESOLUTION_IDS.copySummary,
    );
    onResolution(item, copy!);
    const summary = callbacks.copySummary.mock.calls[0]?.[1] as string | undefined;

    expect(summary).toContain("Completion date differs");
    expect(summary).not.toContain("C1");
    expect(summary).toContain("Section 1.2");
    expect(summary).toContain("Section 4.1");
    expect(summary).toContain("The change completes in March.");
    expect(summary).toContain("The change completes in April.");
  });

  it("offers to reword the statement that was not kept", () => {
    const replace = vi.fn();
    const goTo = vi.fn();
    const group = groupOf(locatableIssue());
    const { items, onResolution } = buildSubstanceItems([group], {
      ...actions(),
      goTo,
      replace,
      chosen: () => "left",
    });
    const item = items[0]!;
    const byId = (id: string) => item.resolutions.find((resolution) => resolution.id === id)!;
    expect(byId(SUBSTANCE_RESOLUTION_IDS.replace).enabled).toBe(true);
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.replace));
    onResolution(item, byId(SUBSTANCE_RESOLUTION_IDS.goToB));
    expect(replace).toHaveBeenCalledWith(group, "right");
    expect(goTo).toHaveBeenCalledWith(group, "right");
  });

  it.each([
    ["conflict", "Conflicts: decide which is correct", false],
    ["differs", "Differs from the rest of the document", false],
    ["possible", "Possible conflicts", true],
  ] as const)("lists a %s finding under its own heading", (verdictClass, title, collapsed) => {
    const issue = locatableIssue({
      verification: { tier: "possible", confidence: "low", label: "not confirmed" },
      comparison: {
        verdictClass,
        confidence: { level: "low", sentence: "This was not confirmed." },
        headline: "Two statements disagree about a date.",
        subject: "completion",
        predicate: "completion",
        positions: [
          {
            value: "March",
            count: 1,
            outlier: false,
            locations: [
              {
                section: "1.2",
                excerpt: "x",
                nodeIds: ["node-a"],
                range: { start: 0, end: 1 },
                evidenceBasis: "site_records",
              },
            ],
          },
          { value: "April", count: 6, outlier: false, locations: [] },
        ],
        clusterSize: 7,
        majorityCount: 6,
        checks: [{ label: "Same subject", result: "passed" }],
        decision: { needed: true },
        nextStep: "Check the source for each.",
      },
    });
    const { items } = buildSubstanceItems(groupConsistencyIssues([issue]), actions());
    expect(items[0]).toMatchObject({
      headline: "Two statements disagree about a date.",
      confidence: "low",
      section: { title, collapsed },
      comparison: {
        banner: title,
        alsoStated: "Also stated in 6 other places.",
        positions: [
          { value: "March", count: "1 place", basis: "site records" },
          { value: "April", count: "6 places" },
        ],
      },
    });
    expect(() => assertNoDeadEnds(items, "compared substanceItems")).not.toThrow();
  });

  it("disables Go to with a reason when the disagreement cannot be located", () => {
    const issue = baseIssue({ reason: "The two statements sit in untracked text." });
    const group = groupOf(issue);
    expect(group.locatable).toBe(false);
    const { items } = buildSubstanceItems([group], actions());
    const item = items[0];
    expect(item).toBeDefined();
    if (item === undefined) return;

    const goTo = item.resolutions.find(
      (resolution) => resolution.id === SUBSTANCE_RESOLUTION_IDS.goTo,
    );
    expect(goTo?.enabled).toBe(false);
    expect(goTo?.disabledReason).toBe(UNLOCATABLE_REASON);
    const rows = item.details?.rows ?? [];
    expect(rows.find((row) => row.label === "Note")?.value).toBe(
      "The two statements sit in untracked text.",
    );
    expect(() => assertNoDeadEnds(items, "unlocatable substanceItems")).not.toThrow();
  });

  it("falls back to Statement A and Statement B when sections are unnamed", () => {
    const issue = baseIssue({
      evidence: {
        left: "The change completes in March.",
        right: "The change completes in April.",
        sectionLeft: " ",
        sectionRight: "",
      },
    });
    const { items } = buildSubstanceItems(groupConsistencyIssues([issue]), actions());
    expect(items[0]?.passages.map((passage) => passage.label)).toEqual([
      "Statement A",
      "Statement B",
    ]);
  });

  it("re-runs the injected re-check and falls back to a needs-recheck outcome", async () => {
    const group = groupOf(locatableIssue());
    const callbacks = actions();
    const { items } = buildSubstanceItems([group], callbacks);
    const withActions = items[0]?.recheck;
    expect(withActions?.mode).toBe("local");
    if (withActions?.mode !== "local") return;
    await expect(withActions.run()).resolves.toEqual({ status: "fixed" });
    expect(callbacks.recheck).toHaveBeenCalledWith(group);

    const fallback = buildSubstanceItems([group]).items[0]?.recheck;
    expect(fallback?.mode).toBe("local");
    if (fallback?.mode !== "local") return;
    await expect(fallback.run()).resolves.toMatchObject({ status: "needsRecheck" });
  });

  it("maps severity to priority and confidence to the displayed confidence band", () => {
    const cases: {
      issue: ConsistencyIssue;
      priority: string | undefined;
      confidence: string | undefined;
    }[] = [
      {
        issue: locatableIssue({ severity: "error", confidence: 0.9 }),
        priority: "high",
        confidence: "high",
      },
      {
        issue: locatableIssue({
          fingerprint: "fp-2",
          checkId: "C2",
          severity: "warning",
          confidence: 0.6,
        }),
        priority: "medium",
        confidence: "moderate",
      },
      {
        issue: locatableIssue({
          fingerprint: "fp-3",
          checkId: "C3",
          severity: "info",
          confidence: 0.2,
        }),
        priority: "low",
        confidence: "low",
      },
    ];
    cases.forEach(({ issue, priority, confidence }) => {
      const item = buildSubstanceItems([groupOf(issue)], actions()).items[0];
      expect(item?.priority).toBe(priority);
      expect(item?.confidence).toBe(confidence);
    });
  });

  it("caps both statement excerpts at 240 characters", () => {
    const longEvidence = "x".repeat(500);
    const issue = locatableIssue({
      evidence: {
        left: longEvidence,
        right: longEvidence,
        sectionLeft: "Section 1.2",
        sectionRight: "Section 4.1",
      },
    });
    const { items } = buildSubstanceItems(groupConsistencyIssues([issue]), actions());
    expect(items[0]?.passages.map((passage) => passage.excerpt.length)).toEqual([240, 240]);
  });
});
