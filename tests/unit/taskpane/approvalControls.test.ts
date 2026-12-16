/**
 * Manual-correction refusals (spec §15, §14.7).
 *
 * `unapprovableReason` names why a finding offers no automatic correction, in
 * the engine's own words when it supplied one. The old single review control
 * treated queued, declined, and unapprovable findings alike; the active review
 * flow keeps the refusal separate from any accept decision.
 */

import { describe, expect, it } from "vitest";
import { v4 as uuidv4 } from "uuid";
import { unapprovableReason } from "../../../src/taskpane/approvalControls";
import { FindingSchema, type Finding } from "../../../src/core/domain/Finding";

function finding(overrides: Partial<Finding> = {}): Finding {
  return FindingSchema.parse({
    id: uuidv4(),
    kind: "deterministic",
    category: "formatting.bodyStyle",
    range: { start: 0, end: 1, unit: "paragraph" },
    message: "Paragraph carries Normal but the profile expects Body Text.",
    severity: "warning",
    nodeIds: [],
    source: "deterministic",
    ...overrides,
  });
}

describe("unapprovableReason", () => {
  it("is null for a finding that can be corrected", () => {
    expect(unapprovableReason(finding())).toBeNull();
  });

  it("quotes the engine's own reason for an advisory finding", () => {
    // The engine's sentence is more specific than anything the UI could
    // compose, and paraphrasing it throws away the only information the user has
    // about what to do next.
    const reason = "the span could not be anchored in the document";
    expect(unapprovableReason(finding({ actionable: false, advisoryReason: reason }))).toBe(reason);
  });

  it("says there is nothing to approve when an advisory finding gives no reason", () => {
    expect(unapprovableReason(finding({ actionable: false }))).toContain(
      "no correction to approve",
    );
  });

  it("names a neutral reason when a correction exists but none is offered (C7, G7)", () => {
    const reason = unapprovableReason(
      finding({
        deterministic: {
          profilePath: "formatting.bodyStyle.alignment",
          correctionAvailable: false,
        },
      }),
    );
    expect(reason).toBe("Detected, but ToneForge offers no safe correction for this property.");
    // The defect G7 names is a host-scoped fallback, which is usually false: the
    // obstacle is a semantic decision, an absent mapping or the absence of text.
    expect(reason?.toLowerCase()).not.toContain("host");
  });

  it("prefers the engine's correction reason over the generic wording", () => {
    const specific = "A property override is corrected by applying the configured Word style.";
    expect(
      unapprovableReason(
        finding({
          deterministic: {
            profilePath: "formatting.bodyStyle.alignment",
            correctionAvailable: false,
            correctionReason: specific,
          },
        }),
      ),
    ).toBe(specific);
  });
});
