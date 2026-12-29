/** One plain idiom of speech is enough to turn a paragraph informal. */
import { describe, expect, it } from "vitest";
import { localTone } from "../../../../helpers/inventedTone";

const FORMAL =
  "The inspection was carried out on two separate visits and the findings are recorded in the schedule.";

const informal = (line: string) =>
  localTone(["# Analysis", FORMAL, `${line} This is recorded in the site diary for that week.`])
    .findings.filter(({ headline }) => headline.includes("informal"))
    .flatMap(({ places }) => places.filter(({ compared }) => compared !== true))
    .map(({ text }) => text);

describe("strong informal idioms", () => {
  it.each([
    ["quick off the mark", "The roofing firm was quick off the mark in ordering the slates."],
    ["dragged its feet", "The roofing firm dragged its feet in ordering the slates."],
    ["dropped the ball", "The roofing firm dropped the ball when the slates were ordered."],
    ["up in the air", "The date for ordering the slates was still up in the air."],
    ["on the back foot", "The roofing firm was on the back foot when ordering the slates."],
    ["in a muddle", "The order for the slates was left in a muddle by the firm."],
    ["messed up", "The roofing firm messed up the order for the replacement slates."],
    ["left the tenant in the lurch", "The roofing firm left the tenant in the lurch over slates."],
    ["a shot in the dark", "The quantity of slates ordered by the firm was a shot in the dark."],
  ])("finds %j", (idiom, line) => {
    expect(informal(line)).toEqual([idiom]);
  });

  it.each([
    "The witness said “the firm dragged its feet” when asked about the slates.",
    "The bracket is 3 mm off the mark shown on the drawing of the north gable.",
    "The cable for the extract fan was left up in the air duct above the landing.",
    "The loose slate was held in the air by the roofer for the photograph to be taken.",
  ])("stays quiet on %j", (line) => {
    expect(informal(line)).toEqual([]);
  });
});
