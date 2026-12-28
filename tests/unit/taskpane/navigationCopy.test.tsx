import { describe, expect, it } from "vitest";
import commandDefinitions from "../../../src/commands/commandDefinitions.json";
import { COMMAND_REGISTRY } from "../../../src/commands/commandRegistry";
import { FIRST_RUN_TIP } from "../../../src/taskpane/components/FirstRunTips";
import { PLACES, TASKPANE_DESTINATIONS } from "../../../src/taskpane/routes";

/**
 * Plain-language vocabulary in navigation (v2 §3.8, ADR-0161).
 *
 * The banned terms are the engine and calibration vocabulary a user should not
 * meet in navigation. `semantic` is banned as a navigation
 * word; the underlying model code can keep its own identifiers.
 */
const BANNED: readonly { name: string; pattern: RegExp }[] = [
  { name: "deterministic", pattern: /\bdeterministic\b/i },
  { name: "semantic", pattern: /\bsemantic\b/i },
  { name: "baseline", pattern: /\bbaseline\b/i },
  { name: "dimension", pattern: /\bdimension\b/i },
  { name: "adjudication", pattern: /\badjudication\b/i },
  { name: "fingerprint", pattern: /\bfingerprint\b/i },
  { name: "cluster", pattern: /\bcluster\b/i },
  { name: "check id", pattern: /\bC(?:10|[1-9])\b/ },
  { name: "question id", pattern: /\bE-[A-Z]/ },
  { name: "verdict id", pattern: /\bD-[A-Z]/ },
  { name: "unredacted", pattern: /\bunredacted\b/i },
];

function expectPlain(text: string, surface: string): void {
  for (const { name, pattern } of BANNED) {
    expect(pattern.test(text), `${surface} contains banned term "${name}": ${text}`).toBe(false);
  }
}

describe("plain-language navigation", () => {
  it("keeps banned terms out of every place and tab", () => {
    expectPlain(PLACES.map(({ label }) => label).join(" · "), "places");
    expectPlain(TASKPANE_DESTINATIONS.map(({ label }) => label).join(" · "), "tabs");
  });

  it("keeps banned terms out of the ribbon", () => {
    expectPlain(COMMAND_REGISTRY.map(({ label }) => label).join(" · "), "ribbon");
  });

  it("gives each ribbon button the name of the place it opens", () => {
    const places = PLACES.map(({ label }) => label);
    const onRibbon = commandDefinitions.filter((entry) => !("paneOnly" in entry));
    expect(onRibbon.map(({ label }) => label)).toEqual(
      places.slice(0, 1).concat("Profile", "Selection"),
    );
  });

  it("keeps the first-run line plain", () => {
    expectPlain(FIRST_RUN_TIP, "first-run line");
  });
});
