// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getUnsupportedChangeIds,
  isTrackedEditingEnabled,
  prepareTrackedEditing,
  setTrackedEditingEnabled,
} from "../../../src/reformat/trackedEditing";
import * as capabilityProbe from "../../../src/word/capabilityProbe";
import { STAGE_01_PASSED, setStage01Passed } from "../../../src/word/revisionAdapter";
import type { WordCapabilities } from "../../../src/word/capabilityProbe";
import type { Change } from "../../../src/core/domain/Change";

const FULL_CAPABILITIES: WordCapabilities = {
  supportsInsertText: true,
  supportsReplaceText: true,
  supportsInsertParagraph: true,
  supportsInsertBreak: true,
  supportsStyles: true,
  supportsParagraphFormat: true,
  supportsCharacterFormat: true,
  supportsResetCharacterFormatting: true,
  supportsListLevel: true,
  supportsRevisions: true,
  supportsSelection: true,
  supportsRangedReplacement: true,
  supportsParagraphResolution: true,
  supportsHighlight: true,
  supportsContextMenuApi: true,
  supportsTables: false,
  supportsHeadersFooters: false,
  supportsSections: false,
  supportsRibbonUpdate: true,
  supportsTrackedChangeInspection: true,
  hostName: "Word",
  hostVersion: "16.0",
};

function makeChange(overrides: Partial<Change> = {}): Change {
  return {
    id: "change-1",
    type: "resetCharacterFormatting",
    range: { start: 0, end: 0 },
    payload: {},
    reversible: true,
    dependsOn: [],
    ...overrides,
  } as Change;
}

describe("tracked editing preparation", () => {
  beforeEach(() => {
    window.localStorage.removeItem("ToneForge.TrackedEditingEnabled");
    setStage01Passed(false);
  });

  afterEach(() => {
    window.localStorage.removeItem("ToneForge.TrackedEditingEnabled");
    setStage01Passed(false);
    vi.restoreAllMocks();
  });

  it("defaults to enabled and disarms the adapter when switched off", () => {
    expect(isTrackedEditingEnabled()).toBe(true);
    setStage01Passed(true, FULL_CAPABILITIES);
    setTrackedEditingEnabled(false);
    expect(isTrackedEditingEnabled()).toBe(false);
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("probes and arms verified capabilities for a supported plan", async () => {
    const probe = vi
      .spyOn(capabilityProbe, "probeWordCapabilities")
      .mockResolvedValue(FULL_CAPABILITIES);

    const result = await prepareTrackedEditing([makeChange()]);

    expect(probe).toHaveBeenCalledOnce();
    expect(result.error).toBeNull();
    expect(result.unsupportedChangeIds).toEqual([]);
    expect(STAGE_01_PASSED).toBe(true);
  });

  it("refuses the whole plan when a required operation is unsupported", () => {
    const capabilities = { ...FULL_CAPABILITIES, supportsResetCharacterFormatting: false };
    expect(getUnsupportedChangeIds([makeChange()], capabilities)).toEqual(["change-1"]);
  });

  it("maps range-unit and payload sub-capabilities into the same check", () => {
    expect(
      getUnsupportedChangeIds([makeChange()], {
        ...FULL_CAPABILITIES,
        supportsRangedReplacement: false,
      }),
    ).toEqual(["change-1"]);
    expect(
      getUnsupportedChangeIds(
        [makeChange({ type: "setParagraphFormat", payload: { listLevel: 1 } })],
        { ...FULL_CAPABILITIES, supportsListLevel: false },
      ),
    ).toEqual(["change-1"]);
    expect(
      getUnsupportedChangeIds(
        [
          makeChange({
            range: { start: 0, end: 1, unit: "paragraph" },
            precondition: { kind: "node", nodeId: "node-1" },
          }),
        ],
        { ...FULL_CAPABILITIES, supportsParagraphResolution: false },
      ),
    ).toEqual(["change-1"]);
  });

  it("does not arm when tracked-change inspection capability is absent or false", async () => {
    const withoutInspection: WordCapabilities = { ...FULL_CAPABILITIES };
    delete withoutInspection.supportsTrackedChangeInspection;
    const probe = vi
      .spyOn(capabilityProbe, "probeWordCapabilities")
      .mockResolvedValueOnce(withoutInspection)
      .mockResolvedValueOnce({ ...FULL_CAPABILITIES, supportsTrackedChangeInspection: false });

    const absent = await prepareTrackedEditing([makeChange()]);
    expect(absent.error).toContain("tracked change inspection");
    expect(STAGE_01_PASSED).toBe(false);
    const disabled = await prepareTrackedEditing([makeChange()]);
    expect(disabled.error).toContain("tracked change inspection");
    expect(STAGE_01_PASSED).toBe(false);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("does not arm when revisions or an operation in the plan are unsupported", async () => {
    const probe = vi
      .spyOn(capabilityProbe, "probeWordCapabilities")
      .mockResolvedValueOnce({ ...FULL_CAPABILITIES, supportsRevisions: false })
      .mockResolvedValueOnce({ ...FULL_CAPABILITIES, supportsRangedReplacement: false });

    const revisions = await prepareTrackedEditing([makeChange()]);
    expect(revisions.error).toContain("cannot track");
    expect(STAGE_01_PASSED).toBe(false);

    const operation = await prepareTrackedEditing([makeChange()]);
    expect(operation.unsupportedChangeIds).toEqual(["change-1"]);
    expect(operation.error).toContain("does not support every operation");
    expect(STAGE_01_PASSED).toBe(false);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("does not arm from an empty plan", async () => {
    vi.spyOn(capabilityProbe, "probeWordCapabilities").mockResolvedValue(FULL_CAPABILITIES);

    const result = await prepareTrackedEditing([]);

    expect(result.error).toContain("nothing to change");
    expect(STAGE_01_PASSED).toBe(false);
  });

  it("does not probe when tracked editing is disabled", async () => {
    setTrackedEditingEnabled(false);
    const probe = vi.spyOn(capabilityProbe, "probeWordCapabilities");

    const result = await prepareTrackedEditing([makeChange()]);

    expect(probe).not.toHaveBeenCalled();
    expect(result.error).toContain("Changes are switched off");
  });

  it("does not arm for a section or multi-paragraph range", async () => {
    const probe = vi
      .spyOn(capabilityProbe, "probeWordCapabilities")
      .mockResolvedValue(FULL_CAPABILITIES);

    const section = await prepareTrackedEditing([
      makeChange({ range: { start: 0, end: 1, unit: "section" } }),
    ]);
    expect(section.error).toContain("Section-unit range");
    expect(section.unsupportedChangeIds).toEqual(["change-1"]);
    expect(STAGE_01_PASSED).toBe(false);

    const multiParagraph = await prepareTrackedEditing([
      makeChange({
        range: { start: 0, end: 2, unit: "paragraph" },
        precondition: { kind: "node", nodeId: "node-1" },
      }),
    ]);
    expect(multiParagraph.error).toContain("Multi-paragraph range");
    expect(multiParagraph.unsupportedChangeIds).toEqual(["change-1"]);
    expect(STAGE_01_PASSED).toBe(false);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("disarms the adapter when the host probe rejects", async () => {
    setStage01Passed(true, FULL_CAPABILITIES);
    vi.spyOn(capabilityProbe, "probeWordCapabilities").mockRejectedValue(
      new Error("host went away"),
    );

    const result = await prepareTrackedEditing([makeChange()]);

    expect(result.error).toContain("could not be checked");
    expect(result.capabilities).toBeNull();
    expect(STAGE_01_PASSED).toBe(false);
  });
});
