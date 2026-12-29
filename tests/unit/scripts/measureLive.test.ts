// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describePlan, parseArguments } from "../../../scripts/measure-live.mjs";
import { LIVE_PROVIDER, openLiveGateway } from "../../live/liveProvider";
import { loadSet, prepareDocument, type MarkedDocument } from "../../live/markedDocument";
import { planSet, runSet, type EngineRun, type RunSettings } from "../../live/runSet";
import { renderScores, scoreRuns } from "../../live/score";
import { sentSection } from "../../helpers/promptData";
import { FIRM, scriptedToneProvider } from "../../helpers/scriptedToneProvider";
import { prose } from "../analysis/tone/segment/segmentFixture";

const TEXT = [
  "# Summary",
  "The delay to completion was 42 days.",
  "# Analysis",
  "The delay to completion was 57 days.",
].join("\n\n");

const MARKED: MarkedDocument = {
  text: "report.md",
  context: "delay",
  synthetic: true,
  benign: false,
  annotators: ["Reader One", "Reader Two"],
  date: "2026-12-26",
  approval: { by: "Owner Name", date: "2026-12-26", providers: [LIVE_PROVIDER] },
  expected: [
    {
      engine: "substance",
      severity: "high",
      passages: ["was 42 days", "was 57 days"],
    },
    // The stand-in calls this the expert's opinion, and the text gives no reason for it.
    { engine: "substance", category: "noBasis", severity: "medium", passages: ["was 57 days"] },
  ],
  intentionalVariation: [],
};

const SETTINGS: RunSettings = { engines: ["substance"], runs: 2, model: "some/model" };

let folder = "";
beforeEach(() => {
  // The wait between attempts is random, and is tested in `retry.test.ts`. Here it is zero.
  vi.spyOn(Math, "random").mockReturnValue(0);
  folder = mkdtempSync(join(tmpdir(), "toneforge-measure-test-"));
  writeFileSync(join(folder, "report.md"), TEXT);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));
const save = (marked: unknown, name = "report.json"): void =>
  writeFileSync(join(folder, name), JSON.stringify(marked));

/** A plain HTTP client: the test setup replaces `fetch` for chat requests. */
const localFetch = ((url: string, init: RequestInit = {}) =>
  new Promise<Response>((resolve, reject) => {
    const request = http.request(
      url,
      { method: init.method ?? "GET", headers: init.headers as Record<string, string> },
      (reply) => {
        const parts: Buffer[] = [];
        reply.on("data", (part: Buffer) => parts.push(part));
        reply.on("end", () =>
          resolve(new Response(Buffer.concat(parts), { status: reply.statusCode ?? 500 })),
        );
      },
    );
    request.on("error", reject);
    request.end(init.body as string | undefined);
  })) as unknown as typeof fetch;

/** Answers like a provider that reads each delay correctly. */
const answering = (claimClass: string) =>
  (async (_url: unknown, init?: RequestInit) => {
    const { messages } = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
    const { paragraphs } = sentSection(messages.at(-1)?.content ?? "");
    const claims = paragraphs.map(({ paragraphId, text }) => ({
      claimClass,
      predicate: "the delay to completion",
      speaker: { id: "expert", name: "The Expert" },
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["completion"],
      values: [{ raw: /\d+ days/.exec(text)?.[0] ?? "" }],
      evidence: { paragraphId, exactText: text },
    }));
    return Response.json({
      model: "some/model",
      choices: [
        {
          finish_reason: "stop",
          message: { role: "assistant", content: JSON.stringify({ claims }) },
        },
      ],
    });
  }) as typeof fetch;
const upstream = answering("EXPERT_OPINION");

describe("the documents a live run may send", () => {
  it("leaves out a document not approved for this provider", () => {
    save({ ...MARKED, approval: { ...MARKED.approval, providers: ["another"] } });
    expect(loadSet(folder, LIVE_PROVIDER)).toEqual({ documents: [], refused: ["report.json"] });
  });

  it("refuses a document with no approval, or a passage it cannot place", () => {
    const { approval: _approval, ...unapproved } = MARKED;
    save(unapproved);
    expect(() => loadSet(folder, LIVE_PROVIDER)).toThrow(/approval/);
    const [entry] = MARKED.expected;
    save({ ...MARKED, expected: [{ ...entry, passages: ["The delay to completion"] }] });
    expect(() => loadSet(folder, LIVE_PROVIDER)).toThrow("in 2 paragraphs");
  });

  it("says what will be sent before anything is", () => {
    save(MARKED);
    const { documents } = loadSet(folder, LIVE_PROVIDER);
    const plan = planSet(documents, { ...SETTINGS, engines: ["substance", "tone"] });
    expect(plan.documents).toBe(1);
    expect(plan.characters).toBe(TEXT.length * 4);
    expect(plan.calls).toBeGreaterThanOrEqual(4);

    const options = parseArguments(["--set", folder, "--model", "some/model"]);
    const text = describePlan(
      { ...plan, provider: LIVE_PROVIDER, refused: ["b.json"] },
      options,
      9,
    );
    expect(text).toContain("full text of 1 document(s) to openrouter, for some/model");
    expect(text).toContain("never more than 9");
    expect(text).toContain("b.json");
  });

  it.each([
    [["--model", "m"], "--set"],
    [["--set", "x", "--model", "m", "--second-model", "m"], "different model"],
    [["--set", "x", "--model", "m", "--runs", "0"], "1 or more"],
    [["--set", "x", "--model", "m", "--yes", "1"], "Unknown option"],
  ])("refuses %j", (argv, message) => {
    expect(() => parseArguments(argv)).toThrow(message);
  });
});

describe("a measuring run, with a stand-in for the provider", () => {
  async function rehearse(maxRequests: number, provider = upstream) {
    save(MARKED);
    const { documents } = loadSet(folder, LIVE_PROVIDER);
    const gateway = await openLiveGateway({
      apiKey: "stand-in-key",
      maxRequests,
      fetchImpl: provider,
      localFetch,
    });
    try {
      const runs = await runSet(documents, SETTINGS, { general: gateway.provider("some/model") });
      return { runs, sent: gateway.sent(), stoppedAtLimit: gateway.atLimit() };
    } finally {
      await gateway.close();
    }
  }

  it("finds the marked conflict and the opinion with no reason through the real engine, adapter and gateway", async () => {
    const { runs, sent } = await rehearse(50);
    expect(runs.map((run) => run.findings.map((finding) => finding.location))).toEqual([
      ["p4", "p2+p4"],
      ["p4", "p2+p4"],
    ]);
    expect(sent).toBeGreaterThanOrEqual(4);
    expect(scoreRuns(runs, SETTINGS)[0]).toMatchObject({
      correct: 1,
      found: 1,
      repeatable: 1,
      // An invented document is never evidence.
      judged: 0,
      verdict: "not enough evidence",
    });
  });

  it("sends no more than its limit, and says it did not finish", async () => {
    const { runs, sent, stoppedAtLimit } = await rehearse(2);
    expect(sent).toBe(2);
    expect(stoppedAtLimit).toBe(true);
    expect(scoreRuns(runs, SETTINGS)[0]?.verdict).toBe("not finished");
  });

  it("fails a model whose answers cannot be used", async () => {
    const { runs } = await rehearse(50, answering("SOMETHING_ELSE"));
    expect(runs.map((run) => run.state)).toEqual(["failed", "failed"]);
    expect(scoreRuns(runs, SETTINGS)[0]?.verdict).toBe("not finished");
  });

  it("places a Tone finding on the marked paragraph", async () => {
    const names = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
    const odd = `The delay was ${FIRM} caused by one party. ${prose(150, "odd")}`;
    const body = names.map((name, i) => `# ${name}\n\n${i === 4 ? odd : prose(150, name)}`);
    const text = body.join("\n\n");
    const marked = {
      ...MARKED,
      expected: [
        { engine: "tone" as const, category: "T5", severity: "medium" as const, passages: [FIRM] },
      ],
    };
    const settings: RunSettings = { ...SETTINGS, engines: ["tone"] };
    const runs = await runSet([prepareDocument("t.json", marked, text)], settings, {
      general: scriptedToneProvider(),
    });
    expect(runs[0]?.findings).toContainEqual(
      expect.objectContaining({ category: "T5", location: "p10" }),
    );
    expect(scoreRuns(runs, settings)[0]).toMatchObject({ found: 1, repeatable: 1 });
  });

  it("records scores with no document text, file name or person", async () => {
    const { runs, sent, stoppedAtLimit } = await rehearse(50);
    const report = renderScores(scoreRuns(runs, SETTINGS), runs, SETTINGS, {
      provider: LIVE_PROVIDER,
      date: "2026-12-26",
      commit: "abc1234",
      requests: sent,
      stoppedAtLimit,
    });
    expect(report).toContain("1 of 1 documents are invented");
    expect(report).toContain("Prompt versions");
    expect(report).not.toMatch(/42|57 days|completion was|report\.(md|json)|Reader|Owner|stand-in/);
  });
});

describe("the verdict", () => {
  const run = (number: number, hits: number, misses: number, extra = {}): EngineRun => {
    save({ ...MARKED, synthetic: false });
    const [document] = loadSet(folder, LIVE_PROVIDER).documents;
    const finding = { engine: "substance", category: "conflict", severity: "high" } as const;
    const wrong = Array.from({ length: misses }, (_unused, i) => ({
      ...finding,
      location: `x${i}`,
    }));
    const right = Array.from({ length: hits }, () => ({ ...finding, location: "p2+p4" }));
    return {
      document: document!,
      engine: "substance",
      run: number,
      state: "complete",
      findings: [...right, ...wrong],
      ...extra,
    };
  };

  it("is not given on fewer than 100 findings, or after a failure", () => {
    expect(scoreRuns([run(1, 1, 0), run(2, 1, 0)], SETTINGS)[0]?.verdict).toBe(
      "not enough evidence",
    );
    expect(scoreRuns([run(1, 1, 0), run(2, 0, 0, { state: "failed" })], SETTINGS)[0]?.verdict).toBe(
      "not finished",
    );
  });

  it("is not met when too few findings are correct", () => {
    expect(scoreRuns([run(1, 1, 120), run(2, 1, 120)], SETTINGS)[0]?.verdict).toBe("not met");
  });

  it("counts a finding as repeatable only when every run made it", () => {
    expect(scoreRuns([run(1, 1, 1), run(2, 1, 0)], SETTINGS)[0]?.repeatable).toBe(0.5);
  });
});
