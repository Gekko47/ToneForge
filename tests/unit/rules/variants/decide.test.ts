import { describe, expect, it } from "vitest";
import { decideGroup } from "../../../../src/rules/variants/decide";

const SILENT = { mode: "silent" as const };
const SINGLE_A = { mode: "single" as const, formId: "a" };
const ONE_OF_AB = { mode: "one_of" as const, formIds: ["a", "b"] };

describe("decideGroup", () => {
  it("reports a single form as consistent", () => {
    expect(decideGroup({ forms: [{ formId: "a", count: 4 }], profileExpectation: SILENT })).toEqual(
      {
        dominant: "a",
        status: "consistent",
        share: 1,
        dominantCount: 4,
        nonExemptCount: 4,
      },
    );
  });

  it("reports a strict plurality with minority forms as mixed under silence", () => {
    const result = decideGroup({
      forms: [
        { formId: "a", count: 3 },
        { formId: "b", count: 1 },
      ],
      profileExpectation: SILENT,
    });
    expect(result.status).toBe("mixed");
    expect(result.dominant).toBe("a");
    expect(result.share).toBe(0.75);
  });

  it("reports a strict dominant against a single profile expectation as profile_conflict", () => {
    const result = decideGroup({
      forms: [
        { formId: "b", count: 3 },
        { formId: "a", count: 1 },
      ],
      profileExpectation: SINGLE_A,
    });
    expect(result.status).toBe("profile_conflict");
    expect(result.dominant).toBe("b");
  });

  it("reports the profile form dominant with a minority as mixed, and alone as consistent", () => {
    const mixed = decideGroup({
      forms: [
        { formId: "a", count: 3 },
        { formId: "b", count: 1 },
      ],
      profileExpectation: SINGLE_A,
    });
    expect(mixed.status).toBe("mixed");
    expect(mixed.dominant).toBe("a");

    const single = decideGroup({
      forms: [{ formId: "a", count: 1 }],
      profileExpectation: SINGLE_A,
    });
    expect(single.status).toBe("consistent");

    const wrongOnly = decideGroup({
      forms: [{ formId: "b", count: 1 }],
      profileExpectation: SINGLE_A,
    });
    expect(wrongOnly.status).toBe("profile_conflict");
  });

  it("reports a tie as no_dominant with zero dominant share", () => {
    const result = decideGroup({
      forms: [
        { formId: "a", count: 2 },
        { formId: "b", count: 2 },
      ],
      profileExpectation: SILENT,
    });
    expect(result.status).toBe("no_dominant");
    expect(result.dominant).toBeNull();
    expect(result.share).toBe(0);
    expect(result.dominantCount).toBe(2);
  });

  it("handles three-form plurality and one_of expectations", () => {
    const plurality = decideGroup({
      forms: [
        { formId: "a", count: 4 },
        { formId: "b", count: 3 },
        { formId: "c", count: 2 },
      ],
      profileExpectation: SILENT,
    });
    expect(plurality.dominant).toBe("a");
    expect(plurality.status).toBe("mixed");
    expect(plurality.share).toBeCloseTo(4 / 9);

    const allowed = decideGroup({
      forms: [
        { formId: "b", count: 3 },
        { formId: "a", count: 1 },
      ],
      profileExpectation: ONE_OF_AB,
    });
    expect(allowed.status).toBe("mixed");
    expect(allowed.dominant).toBe("b");

    const outside = decideGroup({
      forms: [
        { formId: "b", count: 3 },
        { formId: "a", count: 1 },
      ],
      profileExpectation: { mode: "one_of", formIds: ["a"] },
    });
    expect(outside.status).toBe("profile_conflict");
  });

  it("ignores zero counts and empty input (exempt occurrences never enter forms)", () => {
    expect(
      decideGroup({
        forms: [
          { formId: "a", count: 0 },
          { formId: "b", count: 0 },
        ],
        profileExpectation: SILENT,
      }),
    ).toEqual({
      dominant: null,
      status: "consistent",
      share: 0,
      dominantCount: 0,
      nonExemptCount: 0,
    });
  });
});
