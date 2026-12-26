/** Only the words between quotation marks are protected (ADR-0181). */
import { describe, expect, it } from "vitest";
import { ChangeSchema, type Change } from "../../../src/core/domain/Change";
import {
  changeKeepsQuotations,
  keepsQuotations,
  protectsQuotations,
} from "../../../src/rules/quotationGuard";
import { quotationsIn } from "../../../src/shared/utils/quotations";
import { makeNode } from "./variants/fixtures";

/** Replace the one place `find` occurs. */
function edit(before: string, find: string, text: string) {
  const start = before.indexOf(find);
  if (start < 0 || before.indexOf(find, start + 1) >= 0) throw new Error(`Not unique: ${find}`);
  return keepsQuotations(quotationsIn(before), { start, end: start + find.length, text });
}

const CURLY = "They said \u201cyes, very  much\u201d and  left.";

describe("keepsQuotations", () => {
  it.each([
    ["a word before it", CURLY, "They", "We"],
    ["a space after it", CURLY, "and  left", "and left"],
    ["an opening mark", CURLY, "\u201c", '"'],
    ["a closing mark, to a single one", CURLY, "\u201d", "\u2019"],
    ["a sentence rewritten around it", CURLY, CURLY, "\u201cyes, very  much\u201d, they said."],
    ["a paragraph with no quotation", "It's fine.", "fine", "good"],
  ])("allows %s", (_name, before, find, text) => {
    expect(edit(before, find, text)).toBe(true);
  });

  it.each([
    ["a word inside", CURLY, "very", "so"],
    ["a space inside", CURLY, "very  much", "very much"],
    ["the last word with its mark", CURLY, "much\u201d", "much.\u201d"],
    ["the whole quotation removed", CURLY, "\u201cyes, very  much\u201d ", ""],
    ["a sentence rewritten with other words", CURLY, CURLY, "They said \u201cyes\u201d."],
    ["an apostrophe inside", 'He said "don\'t" twice.', "'", "\u2019"],
    ["a stray mark that would re-pair it", 'He said "yes" twice.', "He", '"He'],
    ["one of two equal quotations", '"No," then "No," again.', 'then "No,"', "then"],
  ])("refuses %s", (_name, before, find, text) => {
    expect(edit(before, find, text)).toBe(false);
  });

  it("treats single marks the same way", () => {
    const before = "They said \u2018the dogs\u2019 bowl is full\u2019 and left.";
    expect(edit(before, "They", "We")).toBe(true);
    expect(edit(before, "bowl", "dish")).toBe(false);
    expect(edit(before, "\u2018", "\u201c")).toBe(true);
    expect(edit(before, "left", "went")).toBe(true);
  });

  it("counts a point beside a mark as inside on one side only", () => {
    const before = 'Say "no" now.';
    const at = (start: number) =>
      keepsQuotations(quotationsIn(before), { start, end: start, text: "x" });
    expect([4, 5, 7, 8].map(at)).toEqual([true, false, false, true]);
  });
});

describe("changeKeepsQuotations", () => {
  const text = 'He said "yes" and  left.';
  const node = makeNode(text, 100);
  const change = (overrides: Record<string, unknown>): Change =>
    ChangeSchema.parse({
      id: "123e4567-e89b-12d3-a456-426614174000",
      type: "replaceText",
      range: { start: 117, end: 119, unit: "character" },
      payload: { text: " " },
      precondition: { kind: "text", expectedText: "  " },
      rationale: "test",
      reversible: true,
      source: "deterministic",
      risk: "none",
      ...overrides,
    });

  it("places a change by the paragraph's own offset", () => {
    expect(changeKeepsQuotations(change({}), node, [node])).toBe(true);
    const inside = { start: 109, end: 112, unit: "character" };
    const precondition = { kind: "text", expectedText: "yes" };
    expect(changeKeepsQuotations(change({ range: inside, precondition }), node, [node])).toBe(
      false,
    );
  });

  it("does not trust raw offsets that count deleted text", () => {
    const deleted = {
      ...node,
      sourceRange: { ...node.sourceRange!, rawStartOffset: 100, rawEndOffset: 130 },
    };
    const raw = (start: number, end: number, expectedText: string) =>
      changeKeepsQuotations(
        change({
          range: { start, end, unit: "character", coordinateSpace: "raw" },
          precondition: { kind: "text", expectedText },
        }),
        deleted,
        [deleted],
      );
    expect(raw(123, 127, "left")).toBe(true);
    expect(raw(115, 118, "yes")).toBe(false);
    // Found twice, so its place is unknown.
    expect(raw(100, 101, "e")).toBe(false);
  });

  it("refuses a change that runs out of the paragraph", () => {
    const range = { start: 119, end: 130, unit: "character" };
    const precondition = { kind: "text", expectedText: "left.\nNext" };
    expect(changeKeepsQuotations(change({ range, precondition }), node, [node])).toBe(false);
  });

  it("compares a rewritten paragraph, and lets a paragraph style through", () => {
    const range = { start: 0, end: 1, unit: "paragraph" };
    const whole = (written: string) =>
      changeKeepsQuotations(change({ range, payload: { text: written } }), node, [node]);
    expect(whole('Having said "yes", they left.')).toBe(true);
    expect(whole('Having said "no", they left.')).toBe(false);

    const style = change({ type: "applyStyle", range, payload: { styleName: "Body Text" } });
    expect(changeKeepsQuotations(style, node, [node])).toBe(true);
    const reset = change({ type: "resetCharacterFormatting", range, payload: {} });
    expect(changeKeepsQuotations(reset, node, [node])).toBe(false);
  });

  it("judges a paragraph by a quotation that began in another", () => {
    const nodes = [
      makeNode("He wrote: \u2018The start.", 0),
      makeNode("The middle.", 50),
      makeNode("The end.\u2019 Then he left.", 100),
    ];
    const replace = (at: number, find: string, text: string) => {
      const target = nodes[at]!;
      const start = target.sourceRange!.startOffset! + target.text!.indexOf(find);
      const range = { start, end: start + find.length, unit: "character" };
      const precondition = { kind: "text", expectedText: find };
      return changeKeepsQuotations(
        change({ range, payload: { text }, precondition }),
        target,
        nodes,
      );
    };
    expect(replace(0, "wrote", "said")).toBe(true);
    expect(replace(0, "start", "opening")).toBe(false);
    expect(replace(1, "middle", "centre")).toBe(false);
    expect(replace(2, "end", "close")).toBe(false);
    expect(replace(2, "Then", "So")).toBe(true);
    // Without its closing mark the first two paragraphs would stop being quoted.
    expect(replace(2, "\u2019 Then", " Then")).toBe(false);
    expect(replace(2, "\u2019", "\u201d")).toBe(true);
  });

  it("protects quotations when no policy is given", () => {
    expect(protectsQuotations(undefined)).toBe(true);
  });
});
