import { describe, expect, it } from "vitest";
import {
  MAX_PASSAGE_EXCERPT,
  ReviewItemSchema,
  type ReviewItem,
} from "../../../src/taskpane/workspace/reviewItem";
import {
  RecheckOutcomeSchema,
  type ResolutionOption,
} from "../../../src/taskpane/workspace/resolutions";
import { makeResolution, previewChange, sampleReviewItem } from "../../fixtures/reviewItems";

function raw(overrides: Record<string, unknown> = {}): unknown {
  return { ...sampleReviewItem(), ...overrides };
}

function rawResolution(overrides: Record<string, unknown> = {}): unknown {
  return {
    id: "fix",
    kind: "apply",
    label: "Fix",
    description: "Apply the linked change.",
    enabled: true,
    preview: async () => ({ before: "a", after: "b" }),
    ...overrides,
  };
}

describe("ReviewItemSchema invariants", () => {
  it("accepts the complete fixture", () => {
    expect(ReviewItemSchema.safeParse(raw()).success).toBe(true);
  });

  it("rejects an item with no resolution", () => {
    const result = ReviewItemSchema.safeParse(raw({ resolutions: [] }));
    expect(result.success).toBe(false);
  });

  it("rejects a disabled resolution that does not say why", () => {
    const disabled: ResolutionOption = makeResolution("go", "edit", { enabled: false });
    const result = ReviewItemSchema.safeParse(raw({ resolutions: [disabled] }));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message.includes("state why"))).toBe(true);
    }
  });

  it("accepts a disabled resolution with a visible reason", () => {
    const disabled = makeResolution("go", "edit", {
      enabled: false,
      disabledReason: "Word cannot move the caret to this passage.",
    });
    expect(ReviewItemSchema.safeParse(raw({ resolutions: [disabled] })).success).toBe(true);
  });

  it.each(["apply", "replace", "suggest"] as const)("rejects %s without a preview", (kind) => {
    const missing = rawResolution({
      kind,
      ...(kind === "suggest" ? { parent: "replace" } : {}),
      preview: undefined,
    });
    const result = ReviewItemSchema.safeParse(raw({ resolutions: [missing] }));
    expect(result.success).toBe(false);
  });

  it("rejects suggest outside the replacement panel and accepts it inside", () => {
    const outside: ResolutionOption = {
      id: "ask",
      kind: "suggest",
      label: "Ask for a suggested rewrite",
      description: "Ask the model only from inside the replacement panel.",
      enabled: true,
      preview: previewChange,
    };
    const withoutParent = ReviewItemSchema.safeParse(raw({ resolutions: [outside] }));
    expect(withoutParent.success).toBe(false);

    const inside = makeResolution("ask", "suggest", { parent: "replace" });
    expect(ReviewItemSchema.safeParse(raw({ resolutions: [inside] })).success).toBe(true);
  });

  it("fits at most two decisions and two quiet actions, or four form choices", () => {
    const decisions = (count: number, choice: boolean) =>
      Array.from({ length: count }, (_entry, index) =>
        makeResolution(`d${index}`, "edit", choice ? { choice: true } : {}),
      );
    const quiet = Array.from({ length: 3 }, (_entry, index) =>
      makeResolution(`q${index}`, "acknowledge", { placement: "quiet" }),
    );
    const parse = (resolutions: ResolutionOption[]) =>
      ReviewItemSchema.safeParse(raw({ resolutions })).success;

    expect(parse(decisions(2, false))).toBe(true);
    expect(parse(decisions(3, false))).toBe(false);
    expect(parse(decisions(4, true))).toBe(true);
    expect(parse(decisions(5, true))).toBe(false);
    expect(parse(quiet.slice(0, 2))).toBe(true);
    expect(parse(quiet)).toBe(false);
  });

  it("requires a re-check spec and validates each mode", () => {
    const missing = ReviewItemSchema.safeParse(raw({ recheck: undefined }));
    expect(missing.success).toBe(false);

    const local: unknown = { mode: "local", run: async () => ({ status: "fixed" }) };
    expect(ReviewItemSchema.safeParse(raw({ recheck: { mode: "live" } })).success).toBe(true);
    expect(ReviewItemSchema.safeParse(raw({ recheck: local })).success).toBe(true);
    expect(
      ReviewItemSchema.safeParse(raw({ recheck: { mode: "model", segmentIds: ["seg-1"] } }))
        .success,
    ).toBe(true);
    expect(
      ReviewItemSchema.safeParse(raw({ recheck: { mode: "model", segmentIds: [] } })).success,
    ).toBe(false);
    expect(ReviewItemSchema.safeParse(raw({ recheck: { mode: "local" } })).success).toBe(false);
  });

  it("caps a passage excerpt at 240 characters", () => {
    const atLimit = sampleReviewItem().passages[0];
    if (atLimit === undefined) throw new Error("fixture passage missing");
    const fits = ReviewItemSchema.safeParse(
      raw({
        passages: [{ ...atLimit, excerpt: "x".repeat(MAX_PASSAGE_EXCERPT) }],
      }),
    );
    expect(fits.success).toBe(true);
    const over = ReviewItemSchema.safeParse(
      raw({
        passages: [{ ...atLimit, excerpt: "x".repeat(MAX_PASSAGE_EXCERPT + 1) }],
      }),
    );
    expect(over.success).toBe(false);
  });

  it("rejects unknown fields at the item and resolution level", () => {
    expect(ReviewItemSchema.safeParse(raw({ extra: true })).success).toBe(false);
    const badResolution = rawResolution({ extra: true });
    expect(ReviewItemSchema.safeParse(raw({ resolutions: [badResolution] })).success).toBe(false);
  });

  it("validates re-check outcomes", () => {
    expect(RecheckOutcomeSchema.safeParse({ status: "fixed" }).success).toBe(true);
    expect(
      RecheckOutcomeSchema.safeParse({ status: "fixed", note: "Second pass agrees." }).success,
    ).toBe(true);
    expect(RecheckOutcomeSchema.safeParse({ status: "done" }).success).toBe(false);
    expect(RecheckOutcomeSchema.safeParse({ status: "open", note: "  " }).success).toBe(false);
  });

  it("rejects a malformed item without resolutions at the type boundary", () => {
    const broken = { ...sampleReviewItem(), resolutions: null } as unknown as ReviewItem;
    expect(ReviewItemSchema.safeParse(broken).success).toBe(false);
  });
});
