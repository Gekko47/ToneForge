/** The line beside Send names every model the ticked reviews send text to. */
import { describe, expect, it } from "vitest";
import { sendStateOf, type EngineRow } from "../../../src/taskpane/workspace/components/StartPanel";
import { deriveRunPanelState } from "../../../src/taskpane/workspace/runPanelModel";

const row = (id: "tone" | "substance", modelName: string, included = true): EngineRow =>
  ({
    id,
    label: id,
    included,
    words: 100,
    model: deriveRunPanelState({
      consentGranted: true,
      providerConfigured: true,
      running: false,
      providerName: "openrouter",
      modelName,
      wordCount: 100,
    }),
  }) as unknown as EngineRow;

describe("the destination beside Send", () => {
  it("covers both reviews when both are ticked", () => {
    const rows = [row("tone", "d/decider"), row("substance", "g/writer and d/decider")];
    expect(sendStateOf(rows).shown?.model.destinationLine).toBe(
      "To: openrouter · g/writer and d/decider · 100 words",
    );
  });

  it("names only Tone's model when Tone is sent alone", () => {
    const rows = [row("tone", "d/decider"), row("substance", "g/writer and d/decider", false)];
    expect(sendStateOf(rows).shown?.model.destinationLine).toBe(
      "To: openrouter · d/decider · 100 words",
    );
  });
});
