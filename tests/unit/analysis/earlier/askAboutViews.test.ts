/** Asking about opinions the words do not settle (SB-22). The answers are scripted. */
import { describe, expect, it } from "vitest";
import {
  askAboutViews,
  MOST_VIEW_PAIRS,
  viewsToSend,
} from "../../../../src/analysis/earlier/askAboutViews";
import { compareReports } from "../../../../src/analysis/earlier/compareReports";
import { decisionProvider } from "../../../helpers/decisionProvider";
import { inventedStructure } from "../../../helpers/inventedTone";

const BEFORE = "In my opinion the crack in the wall was plain to any careful surveyor.";
const CHANGED = "In my opinion a surveyor could easily miss so fine a crack.";
const OTHER_WORDS = "In my view anybody competent would have spotted the crack.";

const compare = (now: string) =>
  compareReports(
    [
      { text: "Opinion", heading: true },
      { text: BEFORE, heading: false },
    ],
    inventedStructure(["# Opinion", now]),
  );
const says = (answers: Record<string, number>) => decisionProvider((name) => answers[name]);
const changed = { same: 0.95, changed: 0.96, agree: 0.01 };
const agrees = { same: 0.98, changed: 0.02, agree: 0.97 };

describe("opinions compared by a decision model", () => {
  it("hands over only opinions the words did not settle", () => {
    const { unsettled } = compare(CHANGED);
    expect(unsettled.map(({ before, now }) => [before.text, now.map(({ text }) => text)])).toEqual([
      [BEFORE, [CHANGED]],
    ]);
    expect(viewsToSend({ unsettled })).toBe(2);
  });

  it("shows a changed opinion beside the earlier one", async () => {
    const { unsettled } = compare(CHANGED);
    const { changes, notRead } = await askAboutViews(unsettled, {
      provider: says(changed),
      includeRawText: true,
    });
    expect(changes.map(({ kind, before, now }) => [kind, before.text, now?.text])).toEqual([
      ["view", BEFORE, CHANGED],
    ]);
    expect(notRead).toBe(0);
  });

  it("takes back a missing opinion that is there in other words", async () => {
    const { changes, unsettled } = compare(OTHER_WORDS);
    const asked = await askAboutViews(unsettled, { provider: says(agrees), includeRawText: true });
    expect(asked.changes).toEqual([]);
    expect(changes.map(({ kind }) => kind)).toEqual(["removed"]);
    expect(changes.every(({ key }) => asked.settled.has(key))).toBe(true);
  });

  it.each([
    ["the two are about different things", { ...changed, same: 0.2 }],
    ["the two may agree", { ...changed, agree: 0.3 }],
    ["nothing shows that they cannot both be held", { ...changed, changed: 0.2 }],
  ])("reports nothing when %s", async (_when, given) => {
    const { unsettled } = compare(CHANGED);
    const { changes } = await askAboutViews(unsettled, {
      provider: says(given),
      includeRawText: true,
    });
    expect(changes).toEqual([]);
  });

  it("counts what it could not read, and what it left out", async () => {
    const [view] = compare(CHANGED).unsettled;
    if (view === undefined) throw new Error("nothing to ask");
    const many = Array.from({ length: MOST_VIEW_PAIRS + 3 }, () => ({ ...view }));
    const provider = says({});
    const { notRead } = await askAboutViews(many, { provider, includeRawText: true });
    expect(provider.requests).toHaveLength(MOST_VIEW_PAIRS);
    expect(notRead).toBe(MOST_VIEW_PAIRS + 3);
  });

  it("sends nothing without permission, or to a model that cannot answer", async () => {
    const { unsettled } = compare(CHANGED);
    const provider = says(changed);
    await expect(askAboutViews(unsettled, { provider, includeRawText: false })).rejects.toThrow(
      /consent/,
    );
    const { answersQuestions: _drop, ...chat } = provider;
    await expect(
      askAboutViews(unsettled, { provider: chat, includeRawText: true }),
    ).rejects.toThrow(/yes-or-no/);
    expect(provider.requests).toHaveLength(0);
  });
});
