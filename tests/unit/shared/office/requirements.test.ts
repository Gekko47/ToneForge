import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  readRequirementSetSupport,
  supportsRequirementSet,
  supportsWordApiDesktop14,
} from "../../../../src/shared/office/requirements";

function requirementSupport(
  supported: unknown,
  expectedSet = "WordApiDesktop",
  expectedVersion = "1.4",
) {
  return {
    isSetSupported(set: string, version: string): unknown {
      return set === expectedSet && version === expectedVersion && supported;
    },
  };
}

describe("readRequirementSetSupport", () => {
  it("queries the requirement set with the requirements object as receiver", () => {
    const receivers: unknown[] = [];
    const requirements = {
      isSetSupported(this: unknown, set: string, version: string): boolean {
        receivers.push(this);
        return set === "WordApiDesktop" && version === "1.4";
      },
    };

    expect(readRequirementSetSupport(requirements, "WordApiDesktop", "1.4")).toBe(true);
    expect(receivers).toEqual([requirements]);
  });

  it("returns false when the host answers negatively", () => {
    expect(readRequirementSetSupport(requirementSupport(false), "WordApiDesktop", "1.4")).toBe(
      false,
    );
  });

  it("requires a strict true answer rather than any truthy value", () => {
    expect(readRequirementSetSupport(requirementSupport("yes"), "WordApiDesktop", "1.4")).toBe(
      false,
    );
  });

  it("returns null when the requirements object cannot answer", () => {
    expect(readRequirementSetSupport(null, "WordApiDesktop", "1.4")).toBeNull();
    expect(readRequirementSetSupport(undefined, "WordApiDesktop", "1.4")).toBeNull();
    expect(readRequirementSetSupport("WordApiDesktop", "WordApiDesktop", "1.4")).toBeNull();
    expect(readRequirementSetSupport({}, "WordApiDesktop", "1.4")).toBeNull();
    expect(readRequirementSetSupport({ isSetSupported: true }, "WordApiDesktop", "1.4")).toBeNull();
  });

  it("returns null when isSetSupported throws", () => {
    const requirements = {
      isSetSupported(): boolean {
        throw new Error("host error");
      },
    };

    expect(readRequirementSetSupport(requirements, "WordApiDesktop", "1.4")).toBeNull();
  });

  it("returns null when reading the isSetSupported property throws", () => {
    const requirements = {};
    Object.defineProperty(requirements, "isSetSupported", {
      get() {
        throw new Error("getter unavailable");
      },
    });

    expect(readRequirementSetSupport(requirements, "WordApiDesktop", "1.4")).toBeNull();
  });
});

describe("supportsRequirementSet", () => {
  const originalOffice = (globalThis as { Office?: unknown }).Office;

  beforeEach(() => {
    (globalThis as { Office?: unknown }).Office = undefined;
  });

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
  });

  it("uses the request context when it answers positively", () => {
    expect(
      supportsRequirementSet({ requirements: requirementSupport(true) }, "WordApiDesktop", "1.4"),
    ).toBe(true);
  });

  it("uses the request context when it answers negatively", () => {
    (globalThis as { Office?: unknown }).Office = {
      context: { requirements: requirementSupport(true) },
    };

    expect(
      supportsRequirementSet({ requirements: requirementSupport(false) }, "WordApiDesktop", "1.4"),
    ).toBe(false);
  });

  it("falls back to global Office.context.requirements when the request context omits it", () => {
    (globalThis as { Office?: unknown }).Office = {
      context: { requirements: requirementSupport(true) },
    };

    expect(supportsRequirementSet({}, "WordApiDesktop", "1.4")).toBe(true);
    expect(supportsRequirementSet(undefined, "WordApiDesktop", "1.4")).toBe(true);
  });

  it("falls back to global Office.context.requirements when the request context cannot answer", () => {
    (globalThis as { Office?: unknown }).Office = {
      context: { requirements: requirementSupport(true) },
    };

    expect(
      supportsRequirementSet(
        {
          requirements: {
            isSetSupported(): boolean {
              throw new Error("request context cannot answer");
            },
          },
        },
        "WordApiDesktop",
        "1.4",
      ),
    ).toBe(true);
  });

  it("falls back to global Office.context.requirements when reading requestContext.requirements throws", () => {
    (globalThis as { Office?: unknown }).Office = {
      context: { requirements: requirementSupport(true) },
    };
    const requestContext = {};
    Object.defineProperty(requestContext, "requirements", {
      get() {
        throw new Error("request context getter unavailable");
      },
    });

    expect(supportsRequirementSet(requestContext, "WordApiDesktop", "1.4")).toBe(true);
  });

  it("reports false when the global requirement set answers negatively", () => {
    (globalThis as { Office?: unknown }).Office = {
      context: { requirements: requirementSupport(false) },
    };

    expect(supportsRequirementSet({}, "WordApiDesktop", "1.4")).toBe(false);
  });

  it("reports false when neither context answers", () => {
    expect(supportsRequirementSet({}, "WordApiDesktop", "1.4")).toBe(false);
    expect(supportsRequirementSet(null, "WordApiDesktop", "1.4")).toBe(false);
    expect(supportsRequirementSet({ requirements: {} }, "WordApiDesktop", "1.4")).toBe(false);
  });

  it("reports false when reading the global Office context throws", () => {
    Object.defineProperty(globalThis, "Office", {
      configurable: true,
      get() {
        throw new Error("Office global unavailable");
      },
    });
    try {
      expect(supportsRequirementSet({}, "WordApiDesktop", "1.4")).toBe(false);
    } finally {
      Object.defineProperty(globalThis, "Office", {
        configurable: true,
        writable: true,
        value: originalOffice,
      });
    }
  });

  it("reports false when reading the global requirements property throws", () => {
    const context: { requirements?: unknown } = {};
    Object.defineProperty(context, "requirements", {
      get() {
        throw new Error("requirements getter unavailable");
      },
    });
    (globalThis as { Office?: unknown }).Office = { context };

    expect(supportsRequirementSet({}, "WordApiDesktop", "1.4")).toBe(false);
  });

  it("passes the requirement set and version through to isSetSupported", () => {
    const isSetSupported = (set: string, version: string): boolean =>
      set === "WordApi" && version === "1.3";
    expect(supportsRequirementSet({ requirements: { isSetSupported } }, "WordApi", "1.3")).toBe(
      true,
    );
    expect(
      supportsRequirementSet({ requirements: { isSetSupported } }, "WordApiDesktop", "1.4"),
    ).toBe(false);
  });
});

describe("supportsWordApiDesktop14", () => {
  const originalOffice = (globalThis as { Office?: unknown }).Office;

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
  });

  it("answers the WordApiDesktop 1.4 question through the shared query", () => {
    (globalThis as { Office?: unknown }).Office = {
      context: { requirements: requirementSupport(true) },
    };

    expect(supportsWordApiDesktop14({})).toBe(true);
  });

  it("reports false without a positive requirement-set signal", () => {
    (globalThis as { Office?: unknown }).Office = undefined;

    expect(supportsWordApiDesktop14({})).toBe(false);
  });
});
