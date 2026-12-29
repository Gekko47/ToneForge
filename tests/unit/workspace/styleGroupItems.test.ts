// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  DeterministicFindingSchema,
  DeterministicReviewReportSchema,
} from "../../../src/analysis/deterministic/contracts";
import type { VariantOccurrence } from "../../../src/rules/variants";
import StyleSheetBody from "../../../src/taskpane/workspace/components/StyleSheetBody";
import {
  buildStyleGroupItems,
  buildStyleSummaryRows,
  groupRecheckStatus,
  preselectedOptionId,
  STYLE_GROUP_ITEM_CLASS,
  STYLE_GROUP_RESOLUTION_IDS,
  changedSentence,
} from "../../../src/taskpane/workspace/presenters/styleGroupItems";
import { buildStyleItems } from "../../../src/taskpane/workspace/presenters/styleItems";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";
import type { ResolutionOption } from "../../../src/taskpane/workspace/resolutions";
import { assertNoDeadEnds } from "../../helpers/noDeadEnds";
import { occurrencesFor, option, reportWith, summary } from "../../fixtures/styleGroupFixtures";

const actions = () => ({
  applyChoice: vi.fn(),
  updateProfile: vi.fn(),
  goToOccurrence: vi.fn(),
  skipGroup: vi.fn(),
  ignoreGroup: vi.fn(),
  nextGroup: vi.fn(),
});

function choice(item: ReviewItem, optionId: string): ResolutionOption {
  const found = item.resolutions.find(
    (resolution) => resolution.id === `${STYLE_GROUP_RESOLUTION_IDS.optionPrefix}${optionId}`,
  );
  if (found === undefined) throw new Error(`missing resolution ${optionId}`);
  return found;
}

describe("styleGroupItems presenter", () => {
  it("names a profile form the document never uses", () => {
    const group = summary({
      groupKey: "spelling:our:color",
      family: "spelling",
      forms: [{ formId: "b", label: "-or", count: 4, share: 1, example: "color" }],
      dominant: "b",
      profileExpectation: { mode: "single", formId: "a" },
      status: "profile_conflict",
      resolutions: [option("follow_profile", "Change 4 occurrences to match your profile", 4)],
    });
    const [item] = buildStyleGroupItems(
      reportWith([group], occurrencesFor(group, [["b", 4]])),
      actions(),
    ).items;

    expect(choice(item!, "follow_profile").shortLabel).not.toMatch(/ to a$/);
    expect(choice(item!, "follow_profile").shortLabel).toMatch(/^Change 4 to .{2,}/);
  });

  it("builds a decision card with counts, manual edits, exempt summary and no dead ends", () => {
    const group = summary({
      exemptCount: 1,
      resolutions: [
        option(
          "follow_profile",
          "Match your profile",
          0,
          false,
          0,
          "The profile does not name one expected form",
        ),
        option("follow_document", "Change 1 occurrence to match the document", 1),
        option(
          "update_profile",
          "Update your profile to match the document",
          0,
          false,
          0,
          "The profile cannot express this preference yet",
        ),
      ],
    });
    const occurrences: VariantOccurrence[] = [
      ...occurrencesFor(group, [
        ["straight", 2],
        ["curly", 1],
      ]),
      {
        nodeId: "exempt-1",
        nodeStart: 0,
        nodeEnd: 1,
        documentStart: 50,
        documentEnd: 51,
        text: '"',
        formId: "straight",
        groupKey: group.groupKey,
        family: "typography",
        exempt: "quoted" as const,
      },
    ];
    const callbacks = actions();
    const { items } = buildStyleGroupItems(reportWith([group], occurrences), callbacks);
    expect(items).toHaveLength(1);
    const item = items[0]!;
    expect(item.itemClass).toBe(STYLE_GROUP_ITEM_CLASS);
    expect(item.key).toBe(group.groupKey);
    // The split is drawn from the tally, so the summary does not repeat it.
    expect(item.headline).toBe("Double quotation marks: Straight (2), Curly (1)");
    expect(item.tally?.map((entry) => entry.count)).toEqual([2, 1]);
    expect(item.summary).toContain("Your profile sets no preference.");
    expect(item.summary).toContain("1 use inside quotations was not checked.");
    expect(choice(item, "follow_document").label).toBe("Change 1 occurrence to match the document");
    expect(choice(item, "follow_document").description).toContain("1 change in the document");
    expect(choice(item, "update_profile").enabled).toBe(false);
    expect(choice(item, "update_profile").disabledReason).toBe(
      "The profile cannot express this preference yet",
    );
    expect(item.headline).not.toContain("typography:double-quotes");
    expect(item.summary).not.toContain("language/variantTypography");
    expect(item.details?.rows?.some((row) => row.value === "language/variantTypography")).toBe(
      true,
    );
    expect(() => assertNoDeadEnds(items, "styleGroupItems")).not.toThrow();
    expect(callbacks.applyChoice).not.toHaveBeenCalled();
  });

  it("preselects follow_profile only for a safe exact mixed single-form group", () => {
    const safe = summary({
      status: "mixed",
      profileExpectation: { mode: "single", formId: "straight" },
      safeOneClick: true,
      resolutions: [
        option("follow_profile", "Change 1 occurrence to match your profile", 1),
        option("follow_document", "Change 1 occurrence to match the document", 1),
        option(
          "update_profile",
          "Update your profile to match the document",
          0,
          false,
          0,
          "The profile cannot express this preference yet",
        ),
      ],
    });
    const safeItem = buildStyleGroupItems(
      reportWith(
        [safe],
        occurrencesFor(safe, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      actions(),
    ).items[0]!;
    expect(preselectedOptionId(safe)).toBe("follow_profile");
    expect(choice(safeItem, "follow_profile")).toMatchObject({
      preselected: true,
      oneClick: true,
    });
    // One filled button: the preselected change is the only one offered.
    expect(safeItem.resolutions.filter((resolution) => resolution.kind === "apply")).toHaveLength(
      1,
    );

    expect(preselectedOptionId({ ...safe, status: "profile_conflict" })).toBe("follow_profile");

    const noPreselection = [
      summary({
        status: "profile_conflict",
        profileExpectation: { mode: "single", formId: "straight" },
        safeOneClick: false,
      }),
      summary({ status: "no_dominant", dominant: null, safeOneClick: true }),
      summary({ status: "mixed", profileExpectation: { mode: "silent" }, safeOneClick: true }),
    ];
    noPreselection.forEach((candidate) => {
      expect(preselectedOptionId(candidate)).toBeNull();
      const item = buildStyleGroupItems(
        reportWith(
          [candidate],
          occurrencesFor(candidate, [
            ["straight", 2],
            ["curly", 1],
          ]),
        ),
        actions(),
      ).items[0]!;
      expect(item.resolutions.some((resolution) => resolution.preselected === true)).toBe(false);
      expect(item.resolutions.some((resolution) => resolution.oneClick === true)).toBe(false);
    });
  });

  it("shows manual edits for an option the adapter cannot render", async () => {
    const group = summary({
      groupKey: "typography:outer-quotes",
      label: "Outer quotation marks",
      dominant: "double",
      forms: [
        { formId: "double", label: "Double quotation marks", count: 2, share: 2 / 3, example: '"' },
        {
          formId: "single",
          label: "Single quotation marks",
          count: 1,
          share: 1 / 3,
          example: "\u2018",
        },
      ],
      resolutions: [
        option(
          "follow_profile",
          "Match your profile",
          0,
          false,
          0,
          "The profile does not name one expected form",
        ),
        option("follow_document", "Change 1 occurrence to match the document", 0, true, 1),
        option(
          "update_profile",
          "Update your profile to match the document",
          0,
          false,
          0,
          "The profile cannot express this preference yet",
        ),
      ],
    });
    const occurrences = occurrencesFor(group, [
      ["double", 2],
      ["single", 1],
    ]);
    const item = buildStyleGroupItems(reportWith([group], occurrences), actions()).items[0]!;
    // Nothing can be changed automatically: go there, and say why.
    expect(item.resolutions.some((resolution) => resolution.kind === "apply")).toBe(false);
    expect(item.notice).toMatch(/no automatic change/);
    const first = item.resolutions.find(
      (resolution) => (resolution.placement ?? "decision") === "decision",
    );
    expect(first?.label).toBe("Go to");
    expect(first?.manual?.[0]?.reason).toMatch(/nesting/i);
    render(
      React.createElement(StyleSheetBody, {
        item,
        selected: undefined,
        onChoose: vi.fn(),
        onSelect: vi.fn(),
      }),
    );
    expect(screen.getByRole("heading", { name: "1 more needs editing by hand" })).toBeTruthy();
  });

  it("dispatches choices and standard group actions through the injected callbacks", () => {
    const group = summary();
    const callbacks = actions();
    const { items, onResolution } = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      callbacks,
    );
    const item = items[0]!;
    onResolution(item, choice(item, "follow_document"));
    expect(callbacks.applyChoice).toHaveBeenCalledWith(group, "follow_document");
    onResolution(
      item,
      item.resolutions.find((resolution) =>
        resolution.id.startsWith(STYLE_GROUP_RESOLUTION_IDS.goTo),
      )!,
    );
    expect(callbacks.goToOccurrence).toHaveBeenCalledWith(group, expect.any(Object));
    onResolution(
      item,
      item.resolutions.find((resolution) => resolution.id === STYLE_GROUP_RESOLUTION_IDS.skip)!,
    );
    expect(callbacks.skipGroup).toHaveBeenCalledWith(group);
  });

  it("dispatches an expressible update_profile as a profile patch with no document change", () => {
    const group = summary({
      resolutions: [
        option("follow_profile", "Match your profile", 0, false, 0),
        option("follow_document", "Change 1 occurrence to match the document", 1),
        option("update_profile", "Update your profile to match the document", 0, true, 0),
      ],
    });
    const callbacks = actions();
    const { items, onResolution } = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      callbacks,
    );
    const item = items[0]!;
    const update = choice(item, "update_profile");
    expect(update.enabled).toBe(true);
    onResolution(item, update);
    expect(callbacks.updateProfile).toHaveBeenCalledWith(group, {
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
    expect(callbacks.applyChoice).not.toHaveBeenCalled();
  });

  it("offers no update_profile when the view injects no profile callback", () => {
    const group = summary({
      resolutions: [
        option("follow_profile", "Match your profile", 0, false, 0),
        option("follow_document", "Change 1 occurrence to match the document", 1),
        option("update_profile", "Update your profile to match the document", 0, true, 0),
      ],
    });
    const { items } = buildStyleGroupItems(
      reportWith(
        [group],
        occurrencesFor(group, [
          ["straight", 2],
          ["curly", 1],
        ]),
      ),
      {},
    );
    expect(items[0]!.resolutions.some((entry) => entry.id.endsWith("update_profile"))).toBe(false);
  });
});

describe("styleGroupItems integration and copy", () => {
  it("prepends non-consistent group cards and keeps existing finding items", () => {
    const group = summary();
    const base = reportWith(
      [group],
      occurrencesFor(group, [
        ["straight", 2],
        ["curly", 1],
      ]),
    );
    const finding = DeterministicFindingSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      kind: "deterministic",
      category: "language.delimiterPairing",
      range: { start: 0, end: 5, unit: "character" },
      message: "The double quotes do not pair up.",
      severity: "warning",
      evidence: "quote",
      confidence: 1,
      nodeIds: [],
      source: "deterministic",
      risk: "none",
      reversible: true,
      status: "new",
      actual: "quote",
      deterministic: {
        profilePath: "typography.doubleQuotes",
        correctionAvailable: false,
        correctionReason: "A delimiter that does not pair up cannot be closed automatically.",
      },
    });
    const report = DeterministicReviewReportSchema.parse({
      ...base,
      findings: [finding],
    });
    const callbacks = {
      ...actions(),
      skip: vi.fn(),
      ignore: vi.fn(),
      goTo: vi.fn(),
    };
    const { items } = buildStyleItems(report, callbacks);
    expect(items[0]?.itemClass).toBe(STYLE_GROUP_ITEM_CLASS);
    expect(items.some((item) => item.headline === "The double quotes do not pair up.")).toBe(true);
    expect(() => assertNoDeadEnds(items, "styleItems group")).not.toThrow();
  });

  it("marks a group fixed only when the re-scan reports it consistent (or gone)", () => {
    const mixed = summary();
    const consistent = summary({ status: "consistent", dominant: null });
    expect(groupRecheckStatus(reportWith([mixed], []), mixed.groupKey).status).toBe("open");
    expect(groupRecheckStatus(reportWith([consistent], []), mixed.groupKey).status).toBe("fixed");
    expect(groupRecheckStatus(reportWith([], []), mixed.groupKey).status).toBe("fixed");
  });

  it("formats the result sentence and summary rows with non-consistent first", () => {
    expect(changedSentence(1)).toBe("Changed 1 place, tracked in Word.");
    expect(changedSentence(14)).toBe("Changed 14 places, tracked in Word.");
    const rows = buildStyleSummaryRows(
      reportWith([summary({ status: "consistent", label: "Consistent group" }), summary()], []),
    );
    expect(rows.map((row) => row.label)).toEqual(["Double quotation marks", "Consistent group"]);
    expect(rows[1]?.statusLabel).toBe("Consistent");
    expect(rows[0]?.updateProfile).toEqual({
      available: false,
      unavailableReason: "The profile cannot express this preference yet",
    });
  });
});
