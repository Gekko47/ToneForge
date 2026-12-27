/** The statement comparisons, put to a decision model. */
import { describe, expect, it, vi } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import {
  askRelations,
  MAX_RELATION_TASKS,
} from "../../../../../src/analysis/consistency/argument/ask";
import type { RelationTask } from "../../../../../src/analysis/consistency/argument/relations";
import {
  readTypedRelation,
  typedRelationRequest,
} from "../../../../../src/analysis/consistency/argument/typedRelations";
import { createSessionCache } from "../../../../../src/shared/utils/sessionCache";
import { decisionProvider } from "../../../../helpers/decisionProvider";

const task = (id: string, relation: RelationTask["relation"] = "denies"): RelationTask => ({
  id,
  relation,
  statement: `Statement ${id}.`,
  options: ["One.", "Two."],
});
const said = (...likely: number[]): string =>
  JSON.stringify(
    Object.fromEntries(likely.map((noul, index) => [`o${index + 1}`, { type: "noul", noul }])),
  );
const ask = (tasks: readonly RelationTask[], provider: LlmProvider, extra = {}) =>
  askRelations(tasks, { provider, includeRawText: true, model: "maker-d/decider", ...extra });

describe("a comparison put to a decision model", () => {
  it("builds no request and calls nobody without permission", async () => {
    expect(() => typedRelationRequest(task("a"), { includeRawText: false })).toThrow(/consent/);
    const provider = decisionProvider(() => 1);
    await expect(ask([task("a")], provider, { includeRawText: false })).rejects.toThrow(/consent/);
    expect(provider.requests).toHaveLength(0);
  });

  it("asks one question for each option", () => {
    const { prompt, questions } = typedRelationRequest(task("a"), { includeRawText: true });
    expect(prompt).toContain("Statement a.");
    expect(Object.keys(questions ?? {})).toEqual(["o1", "o2"]);
  });

  it("keeps the likely options, and must be surer of a clash", () => {
    expect(readTypedRelation(said(0.6, 0.4), task("a"))).toEqual([0]);
    expect(readTypedRelation(said(0.6, 0.4), task("a", "clashes"))).toEqual([]);
    expect(readTypedRelation(said(0.6, 0.7), task("a", "clashes"))).toEqual([1]);
  });

  it("takes a missing or unreadable answer as no answer", () => {
    expect(readTypedRelation(said(0.9), task("a"))).toBeUndefined();
    expect(readTypedRelation(said(0.9, 7), task("a"))).toBeUndefined();
    expect(readTypedRelation("Sorry.", task("a"))).toBeUndefined();
  });

  it("counts what has no answer, and names the model that replied", async () => {
    const provider = decisionProvider(
      (_name, _question, { prompt }) => (prompt.includes("Statement a.") ? 0.9 : undefined),
      "maker-d/decider-2026",
    );
    const result = await ask([task("a"), task("b")], provider);
    expect(result).toMatchObject({ unanswered: 1, answeredBy: "maker-d/decider-2026" });
    expect(result.answers("a")).toEqual([0, 1]);
  });

  it("goes past the general model's limit, and does not ask twice", async () => {
    const provider = decisionProvider(() => 0.1);
    const cache = createSessionCache<string, readonly number[]>({ maxEntries: 1_000 });
    const tasks = Array.from({ length: MAX_RELATION_TASKS + 5 }, (_, index) => task(`t${index}`));
    expect(await ask(tasks, provider, { cache })).toMatchObject({ skipped: 0, unanswered: 0 });
    const sent = provider.requests.length;
    expect(sent).toBe(tasks.length);
    await ask(tasks, provider, { cache });
    expect(provider.requests).toHaveLength(sent);
  });

  it("stops when told to", async () => {
    const stop = new AbortController();
    const complete = vi.fn(() => {
      stop.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    const provider: LlmProvider = { name: "openrouter", answersQuestions: true, complete };
    await expect(ask([task("a")], provider, { signal: stop.signal })).rejects.toThrow();
  });
});
