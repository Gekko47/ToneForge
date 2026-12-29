/** How a Substance argument finding says where it came from. */
import { describe, expect, it, vi } from "vitest";
import type { ArgumentFinding } from "../../../src/analysis/consistency/contracts/argument";
import { buildArgumentItems } from "../../../src/taskpane/workspace/presenters/argumentItems";

const finding = (extra: Partial<ArgumentFinding> = {}): ArgumentFinding => ({
  key: "k",
  check: "denial",
  priority: "high",
  headline: "Two places say different things",
  summary: "These two statements do not seem able to be right together.",
  whyItMatters: "The reader cannot tell which you rely on.",
  places: [{ text: "A.", section: "One", start: 0, end: 2 }],
  ...extra,
});

const labelOf = (extra: Partial<ArgumentFinding>) =>
  buildArgumentItems([finding(extra)], {
    goTo: vi.fn(),
    skip: vi.fn(),
    accept: vi.fn(),
    recheck: vi.fn(),
  }).items[0]?.confidenceLabel;

describe("where an argument finding came from", () => {
  it.each<[Partial<ArgumentFinding>, string]>([
    [{}, "Found by AI"],
    [{ check: "windows" as const }, "Found by comparison"],
    [{ readFrom: "words" as const }, "Found by comparison"],
    [{ readFrom: "words" as const, unconfirmed: true }, "Not confirmed"],
  ])("labels %j as %s", (extra, label) => {
    expect(labelOf(extra)).toBe(label);
  });
});
