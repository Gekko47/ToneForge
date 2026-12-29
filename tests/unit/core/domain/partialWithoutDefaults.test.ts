import { describe, expect, it } from "vitest";
import { z } from "zod";
import { partialWithoutDefaults } from "../../../../src/core/domain/partialWithoutDefaults";
import { EditorialPolicySchema } from "../../../../src/core/domain/GovernanceProfile";

describe("partialWithoutDefaults", () => {
  const schema = partialWithoutDefaults(
    z.object({
      defaulted: z.string().default("x"),
      prefaulted: z.object({ inner: z.boolean().default(true) }).prefault({}),
      plain: z.number(),
    }),
  );

  it("leaves an absent field absent", () => {
    expect(schema.parse({})).toEqual({});
  });

  it("still validates a field that is given", () => {
    expect(schema.parse({ defaulted: "y" })).toEqual({ defaulted: "y" });
    expect(schema.safeParse({ plain: "1" }).success).toBe(false);
  });

  it("keeps an unset editorial group from overriding the learned style", () => {
    const policy = EditorialPolicySchema.parse({});
    expect(policy.tone).toEqual({});
    expect(policy.voice).toEqual({});
  });
});
