import { describe, expect, it, vi } from "vitest";
import { buildToneView } from "../../../src/analysis/tone/presentation/viewModel";
import {
  buildToneItems,
  TONE_RESOLUTION_IDS,
} from "../../../src/taskpane/workspace/presenters/toneItems";
import { ReviewItemSchema } from "../../../src/taskpane/workspace/reviewItem";
import { ODD, toneReportFixture } from "../analysis/tone/reportFixture";

describe("buildToneItems", () => {
  it("presents each issue with both sides and no dead ends", async () => {
    const view = buildToneView((await toneReportFixture()).report);
    const { items } = buildToneItems(view);
    expect(items.length).toBeGreaterThan(0);
    items.forEach((item) => ReviewItemSchema.parse(item));
    expect(items[0]?.passages.map((passage) => passage.role)).toEqual(["this", "compared"]);
    expect(items[0]?.passages[0]?.excerpt).toBe(ODD);
    expect(items[0]?.details?.title).toBe("What was checked");
    items[0]?.resolutions.forEach((resolution) => expect(resolution.disabledReason).toBeTruthy());
  });

  it("dispatches the chosen resolution to its issue", async () => {
    const view = buildToneView((await toneReportFixture()).report);
    const fixMyself = vi.fn();
    const { items, onResolution } = buildToneItems(view, { fixMyself });
    const item = items[0]!;
    onResolution(
      item,
      item.resolutions.find((entry) => entry.id === TONE_RESOLUTION_IDS.fixMyself)!,
    );
    expect(fixMyself).toHaveBeenCalledWith(view.priorities[0]!.issue);
  });
});
