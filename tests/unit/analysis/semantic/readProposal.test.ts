import { describe, expect, it } from "vitest";
import { readProposal } from "@/analysis/semantic/readProposal";

const TEXT = 'The site was "closed" on 3 May 2021.';
const NEW = 'On 3 May 2021 the site was "closed".';

describe("reading a proposed revision", () => {
  it("takes an exact copy as it is", () => {
    expect(readProposal({ original: TEXT, revised: NEW }, `${TEXT}\r`)).toEqual({
      original: TEXT,
      revised: NEW,
    });
  });

  // Seen with a live model: the selection is sent as a JSON string and comes back as one.
  it("decodes a copy returned still quoted as JSON", () => {
    const quoted = { original: JSON.stringify(TEXT), revised: JSON.stringify(NEW) };
    expect(readProposal(quoted, TEXT)?.revised).toBe(NEW);
    expect(readProposal({ ...quoted, revised: NEW }, TEXT)?.revised).toBe(NEW);
  });

  it("keeps quotation marks that belong to the selection", () => {
    const quoted = { original: '"Stop."', revised: '"Halt."' };
    expect(readProposal(quoted, '"Stop."')?.revised).toBe('"Halt."');
  });

  it("refuses other text, a changed space, and a revision that empties the span", () => {
    expect(readProposal({ original: '"other words"', revised: '"new"' }, TEXT)).toBeNull();
    expect(readProposal({ original: JSON.stringify(` ${TEXT}`), revised: NEW }, TEXT)).toBeNull();
    expect(readProposal({ original: JSON.stringify(TEXT), revised: '""' }, TEXT)).toBeNull();
  });
});
