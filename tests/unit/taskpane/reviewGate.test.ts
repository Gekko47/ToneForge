import { describe, expect, it } from "vitest";
import { v4 as uuidv4 } from "uuid";
import {
  acceptBlockerReason,
  changeRefusalReason,
  findChangeForFinding,
} from "../../../src/taskpane/reviewGate";
import { FindingSchema, type Finding } from "../../../src/core/domain/Finding";
import type { Change } from "../../../src/core/domain/Change";
import type { ChangePlan } from "../../../src/core/domain/ChangePlan";
import { createTestPlan } from "../../fixtures/changePlans";

/**
 * Review is a gate now, not a label.
 *
 * Before this, the Review button set a `status` field and persisted a
 * fingerprint, and the status label was the only visible effect â€” so the control
 * appeared to do nothing. It also matched on the *fingerprint*, which is the
 * identity of a rule rather than of an occurrence, so one click would have
 * marked every finding of that kind reviewed.
 *
 * The gate has to be honest in both directions. A finding with an applicable
 * change becomes a pending change the user can act on. A finding without one
 * must say why, because the alternative â€” queueing changes Apply will refuse â€”
 * teaches the user that the list overstates what the tool can do.
 */

/**
 * A deterministic finding.
 *
 * The default range is derived from the call counter rather than fixed, so two
 * findings built with the same overrides are still two *occurrences*. The review
 * identity is rule plus node plus position and deliberately carries no id, so
 * three fixtures that differed only by their generated uuid would be one
 * occurrence to it — which is the correct reading and a useless fixture.
 */
let fixtureSequence = 0;

function finding(overrides: Record<string, unknown> = {}): Finding {
  fixtureSequence += 1;
  const start = 10 + fixtureSequence * 100;
  return FindingSchema.parse({
    id: uuidv4(),
    kind: "deterministic",
    category: "typography",
    message: "An em dash was found.",
    severity: "warning",
    range: { start, end: start + 10 },
    nodeIds: ["n1"],
    ruleId: "typography.em-dash",
    source: "deterministic",
    confidence: 1,
    evidence: "a â€” b",
    reversible: true,
    ...overrides,
  });
}

/**
 * A schema-2 change.
 *
 * Built on the shared `createTestPlan` rather than a hand-rolled plan so the
 * precondition and approval metadata the gate reads are the same ones Apply
 * reads. A fixture that omitted them would let the gate pass on a plan the
 * pane would later reject.
 */
function change(overrides: Partial<Change> = {}): Change {
  return {
    id: uuidv4(),
    type: "insertText",
    range: { start: 0, end: 11, unit: "character" },
    payload: { text: "hello world" },
    source: "deterministic",
    ...overrides,
  };
}

function plan(changes: readonly Change[]): ChangePlan {
  return createTestPlan("abc123", "doc-1", [...changes]);
}

describe("changeRefusalReason", () => {
  it("gives no reason for an applicable change", () => {
    const [first] = plan([change()]).changes;
    if (first === undefined) throw new Error("expected a change");
    expect(changeRefusalReason(first)).toBeNull();
  });
});

describe("findChangeForFinding", () => {
  it("returns the refusal reason alongside the change it found", () => {
    const subject = finding();
    const drafted = change({ findingId: subject.id });
    const parsed = plan([drafted]);

    const match = findChangeForFinding(subject, parsed, [subject]);

    expect(match?.change.id).toBe(drafted.id);
    expect(match?.refusal).toBeNull();
  });
});

/**
 * The reason Accept is unavailable, in one sentence.
 *
 * A disabled button cannot be focused, so a reason carried only in a `title` is a
 * reason the user never sees — which is how a blocked Accept read as a broken
 * one (§15.2 copy rule 2). These cases pin the sentence each distinct condition
 * produces, and the order they win in, so a merged or reworded refusal cannot
 * slip through unnoticed.
 */
describe("acceptBlockerReason", () => {
  const open = { coverageIncomplete: false, remainingScopes: [], refreshingAfterApply: false };

  it("gives no reason when nothing blocks Accept", () => {
    expect(acceptBlockerReason(open)).toBeNull();
  });

  it("names incomplete coverage and its remedy", () => {
    const reason = acceptBlockerReason({ ...open, coverageIncomplete: true });

    expect(reason).toBe("Coverage is incomplete. Re-scan the document before applying changes.");
  });

  it("names an unread scope and both of its remedies", () => {
    const reason = acceptBlockerReason({ ...open, remainingScopes: ["headersFooters"] });

    expect(reason).toBe("Not all scopes are checked. Review again, or change Profile, Protection.");
  });

  it("names the refresh that resolves itself", () => {
    const reason = acceptBlockerReason({ ...open, refreshingAfterApply: true });

    expect(reason).toBe("Refreshing findings for the change just applied…");
  });

  it("prefers coverage over the other two, because coverage is the broadest fact", () => {
    const reason = acceptBlockerReason({
      coverageIncomplete: true,
      remainingScopes: ["headersFooters"],
      refreshingAfterApply: true,
    });

    expect(reason).toBe("Coverage is incomplete. Re-scan the document before applying changes.");
  });

  it("prefers an unread scope over the refresh, which resolves itself", () => {
    const reason = acceptBlockerReason({
      coverageIncomplete: false,
      remainingScopes: ["headersFooters"],
      refreshingAfterApply: true,
    });

    expect(reason).toBe("Not all scopes are checked. Review again, or change Profile, Protection.");
  });

  it("does not merge two blockers into one sentence", () => {
    const coverage = acceptBlockerReason({ ...open, coverageIncomplete: true });
    const scopes = acceptBlockerReason({ ...open, remainingScopes: ["headersFooters"] });

    // Provider missing, scope unread, and consent withheld have distinct causes
    // and distinct remedies, so one reason cannot stand in for another.
    expect(coverage).not.toBe(scopes);
  });
});
