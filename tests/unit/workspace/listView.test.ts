/** An empty list says no more than was checked. */
import { describe, expect, it } from "vitest";
import { emptyMessage, type EmptyInput } from "../../../src/taskpane/workspace/listView";

const EVERY = { style: true, tone: true, substance: true };
const STYLE_ONLY = { style: true, tone: false, substance: false };

const message = (input: Partial<EmptyInput>) =>
  emptyMessage({
    view: "Open",
    shown: 0,
    resolved: 0,
    lens: "all",
    ran: EVERY,
    limited: false,
    ...input,
  });

describe("emptyMessage", () => {
  it("says nothing was found when every engine finished", () => {
    expect(message({})).toBe("No differences found.");
    expect(message({ lens: "substance" })).toBe("No differences found in Substance.");
  });

  it("limits the claim when an engine did not finish", () => {
    expect(message({ lens: "substance", limited: true })).toBe(
      "No differences found in what was checked.",
    );
    expect(message({ limited: true })).toBe("No differences found in what was checked.");
  });

  it("names on All the engines that have not run", () => {
    expect(message({ ran: STYLE_ONLY })).toBe(
      "No differences found in what was checked. Not run with AI: Tone, Substance.",
    );
    expect(message({ ran: { style: true, tone: true, substance: false }, limited: true })).toBe(
      "No differences found in what was checked. Not run with AI: Substance.",
    );
    expect(message({ lens: "style", ran: STYLE_ONLY })).toBe("No differences found in Style.");
  });

  it("says nothing for an engine that has not run", () => {
    expect(message({ lens: "tone", ran: STYLE_ONLY })).toBeNull();
    expect(message({ ran: { style: false, tone: false, substance: false } })).toBeNull();
  });

  it("keeps the done message for fixed or skipped items", () => {
    expect(message({ resolved: 3, ran: STYLE_ONLY, limited: true })).toBe(
      "All done here. 3 fixed or skipped.",
    );
  });
});
