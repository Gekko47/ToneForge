import { describe, expect, it, vi } from "vitest";
import { runDeterministicReview } from "../../../src/analysis/deterministic/deterministicReviewEngine";
import {
  documentOnlyPolicy,
  profileFreeRuleFilter,
} from "../../../src/analysis/deterministic/documentOnlyPolicy";
import { classificationOf } from "../../../src/analysis/deterministic/contracts";
import type {
  DeterministicFinding,
  DeterministicReviewReport,
} from "../../../src/analysis/deterministic/contracts";
import {
  buildStyleItems,
  STYLE_RESOLUTION_IDS,
} from "../../../src/taskpane/workspace/presenters/styleItems";
import { assertNoDeadEnds } from "../../helpers/noDeadEnds";
import { createNoProfileDocumentContext } from "../../fixtures/noProfileDocument";

async function fixtureReport(): Promise<DeterministicReviewReport> {
  return runDeterministicReview({
    context: createNoProfileDocumentContext(),
    resolvedPolicy: documentOnlyPolicy(),
    ruleFilter: profileFreeRuleFilter,
  });
}

function actions() {
  return {
    accept: vi.fn(),
    acceptAllOfType: vi.fn(),
    goTo: vi.fn(),
    skip: vi.fn(),
    ignore: vi.fn(),
  };
}

describe("styleItems presenter", () => {
  it("turns the no-profile findings into schema-valid review items with no dead ends", async () => {
    const report = await fixtureReport();
    const { items } = buildStyleItems(report, actions());

    expect(items.length).toBe(report.findings.length);
    expect(items.every((item) => item.engine === "style")).toBe(true);
    expect(items.every((item) => item.recheck.mode === "live")).toBe(true);
    expect(
      items.every((item) => item.passages.every((passage) => passage.excerpt.length <= 240)),
    ).toBe(true);
    expect(() => assertNoDeadEnds(items, "styleItems")).not.toThrow();

    const first = items[0];
    const firstFinding = report.findings[0];
    expect(first?.headline).toBe(firstFinding?.message);
    // A report-only finding leads with Go to and says why there is no fix.
    expect(first?.resolutions.map((resolution) => resolution.label)).toEqual([
      "Go to",
      "Acknowledge and skip",
      "Not an issue",
    ]);
    expect(first?.resolutions[0]).toMatchObject({ placement: "decision", enabled: true });
    expect(first?.notice).toBe(firstFinding?.deterministic?.correctionReason);
    expect(first?.details?.rows?.some((row) => row.label === "Classification")).toBe(true);
  });

  it("keeps the classification on the presented item's technical details", async () => {
    const report = await fixtureReport();
    const { items } = buildStyleItems(report, actions());

    report.findings.forEach((finding, index) => {
      const classification = classificationOf(finding);
      const details = items[index]?.details?.rows ?? [];
      const row = details.find((entry) => entry.label === "Classification");
      expect(row?.value).toBe(
        classification === "possible_inconsistency"
          ? "Possible inconsistency"
          : classification === "internal_inconsistency"
            ? "Internal inconsistency"
            : "Style profile difference",
      );
    });
  });

  it("delegates every resolution to the injected callbacks", async () => {
    const report = await fixtureReport();
    const callbacks = actions();
    const correctable: DeterministicFinding = {
      ...(report.findings[0] as DeterministicFinding),
      actionable: true,
      deterministic: {
        ...(report.findings[0] as DeterministicFinding).deterministic!,
        correctionAvailable: true,
      },
    };
    const { items, onResolution } = buildStyleItems(
      { ...report, findings: [correctable], groups: [] },
      callbacks,
    );
    const item = items[0];
    const finding = correctable;
    expect(item).toBeDefined();
    expect(finding).toBeDefined();
    if (item === undefined || finding === undefined) return;

    const byId = (id: string) => item.resolutions.find((resolution) => resolution.id === id);
    onResolution(item, byId(STYLE_RESOLUTION_IDS.accept)!);
    onResolution(item, byId(STYLE_RESOLUTION_IDS.goTo)!);
    onResolution(item, byId(STYLE_RESOLUTION_IDS.skip)!);
    onResolution(item, byId(STYLE_RESOLUTION_IDS.ignore)!);

    expect(callbacks.accept).toHaveBeenCalledWith(finding);
    expect(callbacks.goTo).toHaveBeenCalledWith(finding);
    expect(callbacks.skip).toHaveBeenCalledWith(finding);
    expect(callbacks.ignore).toHaveBeenCalledWith(finding);
  });

  it("offers accept-all-of-type only for a safe group and delegates it", async () => {
    const report = await fixtureReport();
    const [first, second] = report.findings.map((finding) => ({
      ...finding,
      actionable: true,
      deterministic: { ...finding.deterministic!, correctionAvailable: true },
    }));
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (first === undefined || second === undefined) return;
    const grouped: DeterministicReviewReport = {
      ...report,
      findings: [first, second],
      groups: [
        {
          id: "group-1",
          category: first.category,
          ruleId: first.ruleId ?? first.category,
          occurrenceIds: [first.id, second.id],
          safeBatchApproval: true,
        },
      ],
    };
    const callbacks = actions();
    const { items, onResolution } = buildStyleItems(grouped, callbacks);
    const item = items[0];
    expect(item).toBeDefined();
    if (item === undefined) return;
    const acceptAll = item.resolutions.find(
      (resolution) => resolution.id === STYLE_RESOLUTION_IDS.acceptAll,
    );
    expect(acceptAll?.enabled).toBe(true);
    expect(acceptAll?.label).toContain("Fix all 2");
    expect(() => assertNoDeadEnds(items, "grouped styleItems")).not.toThrow();

    onResolution(item, acceptAll!);
    expect(callbacks.acceptAllOfType).toHaveBeenCalledWith(grouped.groups[0]);
  });

  it("caps a long evidence excerpt at 240 characters", async () => {
    const report = await fixtureReport();
    const longEvidence = "x".repeat(500);
    const finding: DeterministicFinding = {
      ...(report.findings[0] as DeterministicFinding),
      evidence: longEvidence,
    };
    const { items } = buildStyleItems({ ...report, findings: [finding] }, actions());
    expect(items[0]?.passages[0]?.excerpt.length).toBe(240);
  });
});
