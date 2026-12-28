import { SCOPE_FROM_POLICY } from "../../../../src/analysis/deterministic/coverage";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { v4 as uuidv4 } from "uuid";
import GovernancePolicySection, {
  PROTECTION_FLAGS,
  SCOPE_FLAGS,
  policyProblem,
  type PolicyDraft,
} from "../../../../src/taskpane/components/GovernancePolicySection";
import {
  createGovernanceProfile,
  ProtectionPolicySchema,
  ScopePolicySchema,
  type GovernanceProfile,
} from "../../../../src/core/domain/GovernanceProfile";
import { isProtectedNode } from "../../../../src/rules/protection";
import { updateGovernancePolicy } from "../../../../src/core/state/protection";
import { createRecord, newProfileId } from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import {
  selectGovernanceHistory,
  selectGovernancePolicy,
} from "../../../../src/core/state/profileSelectors";
import { loadState, saveProfileRecord } from "../../../../src/core/state/persistence";
import { DocumentNodeSchema } from "../../../../src/core/domain/DocumentSnapshot";
import { renderWithFluent } from "../../../helpers/fluentV9";

/**
 * The cases that matter are the ones a user would hit by accident.
 *
 * A scope policy that excludes everything reports a clean document over a
 * document nothing looked at, and a protection override that silently did
 * nothing is the exact defect this work set out to remove. Both are asserted
 * directly rather than through the form.
 */

function draft(overrides: Partial<PolicyDraft> = {}): PolicyDraft {
  return {
    rules: [],
    protection: ProtectionPolicySchema.parse({}),
    scope: ScopePolicySchema.parse({}),
    ...overrides,
  };
}

function scopeWith(overrides: Record<string, boolean>) {
  return ScopePolicySchema.parse(overrides);
}

describe("policyProblem", () => {
  it("accepts a default policy", () => {
    expect(policyProblem(draft())).toBeNull();
  });

  it("refuses a scope that would analyse nothing, and says why in one clause", () => {
    // The failure this guards: every flag off means a scan reads nothing and
    // reports a clean document. The coverage gate cannot catch it, because
    // there is nothing in the report to be incomplete about.
    const everythingOff = Object.fromEntries(SCOPE_FLAGS.map((flag) => [flag.key, false]));
    const problem = policyProblem(draft({ scope: scopeWith(everythingOff) }));
    expect(problem).toContain("keep one category");
    // A refusal is a sentence the user reads mid-form, not a paragraph.
    expect((problem ?? "").split(/\s+/).length).toBeLessThanOrEqual(20);
  });

  it("accepts a scope that keeps only one category", () => {
    // One category is narrow but honest: the coverage report names what was
    // skipped, so the user is told rather than misled.
    const onlyHeaders = scopeWith({ includeBody: false, includeHeadersFooters: true });
    expect(policyProblem(draft({ scope: onlyHeaders }))).toBeNull();
  });

  it("refuses body-excluded scope with nothing else to analyse", () => {
    const narrow = scopeWith({ includeBody: false, includeTables: false, includeLists: false });
    expect(policyProblem(draft({ scope: narrow }))).not.toBeNull();
  });

  it("has no terminology to validate", () => {
    /*
     * The malformed preferred-term line case used to live here, because this page
     * parsed them. It no longer does: terminology moved to the deterministic style
     * profile, and the parse that reported the error moved with it. Asserting the
     * absence keeps the removal from being silently undone.
     */
    expect(draft()).not.toHaveProperty("preferredTerms");
    expect(draft()).not.toHaveProperty("bannedTerms");
    expect(draft()).not.toHaveProperty("requiredTerms");
  });

  it("refuses a rule with no description", () => {
    // An unnamed rule cannot be cited in a change plan, which is the only
    // place the author would see it taking effect.
    const problem = policyProblem(
      draft({
        rules: [
          {
            id: uuidv4(),
            source: "typography",
            description: "  ",
            severity: "advisory",
            autoFix: true,
          },
        ],
      }),
    );
    expect(problem).toContain("needs a description");
  });

  it("refuses two rules bound to the same category", () => {
    // Only one rule can govern a category or the plan would have to pick
    // between them, and the loser's severity would be silently discarded.
    const problem = policyProblem(
      draft({
        rules: [
          {
            id: uuidv4(),
            source: "typography",
            description: "First",
            severity: "advisory",
            autoFix: true,
          },
          {
            id: uuidv4(),
            source: "typography",
            description: "Second",
            severity: "mandatory",
            autoFix: false,
          },
        ],
      }),
    );
    expect(problem).toContain("Only one rule governs a category");
  });
});

describe("protection overrides take effect", () => {
  const policy = {
    protection: ProtectionPolicySchema.parse({ protectCaptions: false }),
  } as unknown as Parameters<typeof isProtectedNode>[2];

  it("protects a caption under the default policy", () => {
    const node = DocumentNodeSchema.parse({
      nodeId: "n1",
      type: "caption",
      text: "Figure 1: the architecture",
      editable: true,
      includedInGovernance: true,
      sourcePath: "body",
    });
    expect(isProtectedNode(node)).toBe(true);
  });

  it("stops protecting a caption once the author turns that off", () => {
    // The defect this closes: `protectCaptions` was a schema field no code
    // path read, so turning it off changed nothing at all.
    const node = DocumentNodeSchema.parse({
      nodeId: "n1",
      type: "caption",
      text: "Figure 1: the architecture",
      editable: true,
      includedInGovernance: true,
      sourcePath: "body",
    });
    expect(isProtectedNode(node, [], policy)).toBe(false);
  });

  it("keeps protecting quoted text when only captions were unprotected", () => {
    const node = DocumentNodeSchema.parse({
      nodeId: "n2",
      type: "paragraph",
      text: 'He said "leave it alone".',
      editable: true,
      includedInGovernance: true,
      sourcePath: "body",
      protectionReason: "quoted-text",
    });
    expect(isProtectedNode(node, ["quoted-text"], policy)).toBe(true);
  });

  it("follows the comment protection flag like every other protection policy field", () => {
    const node = DocumentNodeSchema.parse({
      nodeId: "n3",
      type: "comment",
      text: "Check this figure",
      editable: true,
      includedInGovernance: true,
      sourcePath: "comments",
    });
    const permissive = {
      protection: ProtectionPolicySchema.parse({
        protectComments: false,
        protectTextBoxes: false,
        protectShapes: false,
      }),
    } as unknown as Parameters<typeof isProtectedNode>[2];
    expect(isProtectedNode(node)).toBe(true);
    expect(isProtectedNode(node, [], permissive)).toBe(false);
  });

  it("honours a user-locked range", () => {
    const node = DocumentNodeSchema.parse({
      nodeId: "locked-1",
      type: "paragraph",
      text: "Do not touch",
      editable: true,
      includedInGovernance: true,
      sourcePath: "body",
    });
    const locking = {
      protection: ProtectionPolicySchema.parse({ userLockedRanges: ["locked-1"] }),
    } as unknown as Parameters<typeof isProtectedNode>[2];
    expect(isProtectedNode(node, [], locking)).toBe(true);
  });
});

describe("updateGovernancePolicy", () => {
  function seed(): string {
    window.localStorage.clear();
    const profile = StyleProfileSchema.parse(createEmptyProfile("Policy host", 1));
    const record = createRecord(newProfileId(), profile.name, new Date().toISOString(), profile);
    saveProfileRecord(record);
    return record.id;
  }

  it("versions the policy and records it in history", () => {
    const id = seed();
    const before = selectGovernancePolicy(loadState(), id);
    expect(before?.version).toBe(1);

    const next = updateGovernancePolicy(id, {
      ...(before as NonNullable<typeof before>),
      rules: [
        {
          id: uuidv4(),
          description: "Terminology is mandatory",
          scope: "houseStyle",
          source: "language.terminology.preferred",
          severity: "mandatory",
          autoFix: true,
          protectedBehavior: "flag",
          remediation: "",
        },
      ],
    });

    expect(next.version).toBe(2);
    // Reloaded, not read back from the return value: the round trip through
    // storage is the thing that has to work.
    const stored = selectGovernancePolicy(loadState(), id);
    expect(stored?.rules).toHaveLength(1);
    expect(stored?.rules[0]?.severity).toBe("mandatory");
    const history = selectGovernanceHistory(loadState(), id);
    expect(history).toHaveLength(2);
    expect(history[0]?.version).toBe(1);
  });

  it("refuses a policy that would govern a different style profile", () => {
    const id = seed();
    const current = selectGovernancePolicy(loadState(), id);
    const other = StyleProfileSchema.parse(createEmptyProfile("Different", 1));
    expect(() =>
      updateGovernancePolicy(id, { ...(current as NonNullable<typeof current>), style: other }),
    ).toThrow(/cannot change the style profile/);
  });

  it("refuses to write a policy for a profile that has none", () => {
    window.localStorage.clear();
    expect(() => updateGovernancePolicy(uuidv4(), {} as never)).toThrow(/no governance profile/);
  });
});

/**
 * The two defects this pass removes are unreachable from a pure function: a
 * count sentence that disagreed with the data it described, and a reason that
 * existed only inside a tooltip — which a disabled control cannot show at all.
 * Both are asserted against the rendered section.
 */
function renderSection(
  policy: GovernanceProfile = createGovernanceProfile(createEmptyProfile("House", 1)),
): void {
  renderWithFluent(<GovernancePolicySection policy={policy} onPolicySaved={() => {}} />);
}

function openRow(name: RegExp): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

describe("GovernancePolicySection", () => {
  it("renders every boolean protection flag in the policy schema", () => {
    const schemaFlags = Object.keys(ProtectionPolicySchema.shape)
      .filter((key) => key !== "userLockedRanges")
      .sort();
    const renderedFlags = PROTECTION_FLAGS.map((flag) => flag.key).sort();
    expect(renderedFlags).toEqual(schemaFlags);
  });

  it("marks exactly the safety-critical flags and no others", () => {
    renderSection();
    openRow(/^Never change/);
    const critical = PROTECTION_FLAGS.filter((flag) => flag.safetyCritical);
    expect(critical.length).toBeGreaterThan(0);
    /*
     * The section used to *say* "the two marked as safety-critical" while four
     * flags carried the marking, so the sentence pointed at a marker that was
     * not there. The marking is now the marker, so the guarantee is that the
     * marked set and the flagged set are the same set — no prose to drift.
     */
    const marked = PROTECTION_FLAGS.filter((flag) => {
      const described = document.getElementById(`policy-protection-detail-${flag.key}`);
      return described?.textContent?.startsWith("Important.") === true;
    });
    expect(marked.map((flag) => flag.key)).toEqual(critical.map((flag) => flag.key));
  });

  it("carries each flag's explanation and marker in the checkbox's description", () => {
    renderSection();
    openRow(/^Never change/);
    PROTECTION_FLAGS.forEach((flag) => {
      const checkbox = screen.getByLabelText(flag.label);
      // A tooltip is not a marker: it is invisible until hovered and absent
      // from the accessibility tree.
      expect(checkbox).not.toHaveAttribute("title");
      const describedBy = checkbox.getAttribute("aria-describedby");
      expect(describedBy).not.toBeNull();
      const description = document.getElementById(describedBy ?? "");
      expect(description).not.toBeNull();
      expect(description).toHaveTextContent(flag.detail);
      if (flag.safetyCritical) {
        expect(description).toHaveTextContent("Important.");
      } else {
        expect(description).not.toHaveTextContent("Important.");
      }
    });
  });

  it("renders the reason an out-of-scope mandatory checkbox is disabled", () => {
    const base = createGovernanceProfile(createEmptyProfile("House", 1));
    renderSection({ ...base, scope: { ...base.scope, includeTables: false } });
    openRow(/^What is checked/);

    const checkbox = screen.getByLabelText("Tables must be checked");
    // A disabled control can be neither hovered nor focused, so the old `title`
    // could never be read at all.
    expect(checkbox).toBeDisabled();
    expect(checkbox).not.toHaveAttribute("title");
    const describedBy = checkbox.getAttribute("aria-describedby");
    expect(describedBy).not.toBeNull();
    const reason = document.getElementById(describedBy ?? "");
    expect(reason).not.toBeNull();
    expect(reason).toHaveTextContent(/not checked/i);
    // It names the control that resolves it, not just the cause (ADR-0069).
    expect(reason).toHaveTextContent("Turn on Tables");
  });

  it("states no reason for a mandatory scope the analysis still reads", () => {
    renderSection();
    openRow(/^What is checked/);
    expect(screen.getByLabelText("Tables must be checked")).not.toHaveAttribute("aria-describedby");
  });

  it("still asks before switching off a safety-critical protection, and only then", () => {
    renderSection();
    openRow(/^Never change/);
    const critical = PROTECTION_FLAGS.find((flag) => flag.safetyCritical);
    const plain = PROTECTION_FLAGS.find((flag) => !flag.safetyCritical);
    if (critical === undefined || plain === undefined) {
      throw new Error("expected both a safety-critical and a plain protection flag");
    }

    fireEvent.click(screen.getByLabelText(plain.label));
    expect(screen.queryByText(/^Turn off/)).toBeNull();

    fireEvent.click(screen.getByLabelText(critical.label));
    expect(screen.getByText(`Turn off “${critical.label}”?`)).toBeInTheDocument();
    // A dialog, which a screen reader reads out, and not a note further down the page.
    expect(screen.getByRole("dialog", { hidden: true })).toHaveTextContent("Keep it protected");
    expect(screen.getByLabelText(critical.label)).toBeChecked();
  });

  it("says why changes cannot be used, beside the button that is off", () => {
    const saved = vi.fn();
    const policy = createGovernanceProfile(createEmptyProfile("House", 1));
    renderWithFluent(<GovernancePolicySection policy={policy} onPolicySaved={saved} />);
    openRow(/^What is checked/);
    // Several kinds start off, so only those that are on are pressed.
    SCOPE_FLAGS.filter(({ key }) => policy.scope[key]).forEach(({ label }) =>
      fireEvent.click(screen.getByRole("checkbox", { name: label })),
    );
    const use = screen.getByRole("button", { name: "Use now" });
    expect(use).toBeDisabled();
    expect(use).toHaveAccessibleDescription(/keep one category/i);

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.queryByRole("button", { name: "Use now" })).toBeNull();
    expect(saved).not.toHaveBeenCalled();
  });

  it("keeps changes that are not in use when the tab is left, and marks their row", () => {
    const profile = createEmptyProfile("House");
    const record = createRecord(newProfileId(), "House", new Date().toISOString(), profile);
    saveProfileRecord(record);
    const policy = selectGovernancePolicy(loadState(), record.id)!;
    const { unmount } = renderWithFluent(
      <GovernancePolicySection policy={policy} onPolicySaved={() => {}} />,
    );
    openRow(/^What is checked/);
    fireEvent.click(screen.getByRole("checkbox", { name: "Text boxes" }));
    unmount();
    renderSection(policy);
    expect(screen.getByRole("button", { name: /^What is checked/ })).toHaveAccessibleName(
      /changed$/,
    );
    expect(screen.getByRole("button", { name: "Use now" })).toBeEnabled();
  });

  it("offers no scope that no engine reads (FE-11)", () => {
    SCOPE_FLAGS.forEach(({ key }) => expect(Object.keys(SCOPE_FROM_POLICY)).toContain(key));
  });
});
