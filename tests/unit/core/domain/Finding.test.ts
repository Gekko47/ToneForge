import { describe, it, expect } from "vitest";
import { FindingSchema, RangeSchema } from "../../../../src/core/domain/Finding";

describe("RangeSchema", () => {
  it("accepts valid range", () => {
    const result = RangeSchema.safeParse({ start: 0, end: 10, unit: "character" });
    expect(result.success).toBe(true);
  });

  it("rejects start > end", () => {
    const result = RangeSchema.safeParse({ start: 10, end: 5 });
    expect(result.success).toBe(false);
  });

  it("accepts start === end", () => {
    const result = RangeSchema.safeParse({ start: 5, end: 5 });
    expect(result.success).toBe(true);
  });
});

describe("FindingSchema", () => {
  const base = {
    id: "123e4567-e89b-12d3-a456-426614174000",
    kind: "deterministic" as const,
    category: "em-dash",
    range: { start: 0, end: 5 },
    message: "Found em dash",
    severity: "warning" as const,
  };

  it("accepts a valid finding", () => {
    const result = FindingSchema.safeParse(base);
    expect(result.success).toBe(true);
  });

  it("rejects invalid UUID", () => {
    const result = FindingSchema.safeParse({ ...base, id: "not-a-uuid" });
    expect(result.success).toBe(false);
  });

  it("rejects empty category", () => {
    const result = FindingSchema.safeParse({ ...base, category: "" });
    expect(result.success).toBe(false);
  });

  it("rejects empty message", () => {
    const result = FindingSchema.safeParse({ ...base, message: "" });
    expect(result.success).toBe(false);
  });

  it("rejects confidence outside 0-1", () => {
    const result = FindingSchema.safeParse({ ...base, confidence: 1.5 });
    expect(result.success).toBe(false);
  });

  it("requires a matching target on structural range units", () => {
    expect(
      FindingSchema.safeParse({ ...base, range: { start: 0, end: 1, unit: "table" } }).success,
    ).toBe(false);
    expect(
      FindingSchema.safeParse({
        ...base,
        range: { start: 0, end: 1, unit: "table" },
        target: { kind: "table", index: 0 },
      }).success,
    ).toBe(true);
    expect(
      FindingSchema.safeParse({
        ...base,
        range: { start: 0, end: 1, unit: "header" },
        target: { kind: "header", index: 0, sectionIndex: 0 },
      }).success,
    ).toBe(true);
  });

  it("rejects a target whose kind does not match the range unit", () => {
    expect(
      FindingSchema.safeParse({
        ...base,
        range: { start: 0, end: 1, unit: "section" },
        target: { kind: "table", index: 0 },
      }).success,
    ).toBe(false);
    expect(
      FindingSchema.safeParse({
        ...base,
        range: { start: 0, end: 5, unit: "character" },
        target: { kind: "paragraph", index: 0 },
      }).success,
    ).toBe(false);
    expect(
      FindingSchema.safeParse({
        ...base,
        range: { start: 0, end: 1, unit: "paragraph" },
        target: { kind: "list", paragraphIndex: 0 },
      }).success,
    ).toBe(true);
  });
});
