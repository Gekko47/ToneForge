import { describe, expect, it } from "vitest";
import type { Theme } from "@fluentui/react-components";
import { toneForgeDarkTheme, toneForgeLightTheme } from "../../../src/taskpane/theme/index";

/** WCAG 2.2 relative luminance and contrast, from the theme's own values. */
function luminance(hex: string): number {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = parseInt(full.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, two: string): number {
  const [high = 0, low = 0] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

type Token = keyof Theme;
type Pair = readonly [text: Token, on: Token, least: number];

const PAGE: Token = "colorNeutralBackground1";
const PANEL: Token = "colorNeutralBackground2";

const PAIRS: readonly Pair[] = [
  // What people read.
  ...[PAGE, PANEL].flatMap((on): Pair[] => [
    ["colorNeutralForeground1", on, 7],
    ["colorNeutralForeground2", on, 7],
    ["colorNeutralForeground3", on, 7],
  ]),
  // Blue: act here, or you are here.
  ["colorBrandForeground1", PAGE, 4.5],
  ["colorBrandForeground1", "colorBrandBackground2", 4.5],
  ["colorBrandForegroundLink", PAGE, 4.5],
  ["colorBrandForegroundLinkHover", PAGE, 4.5],
  ["colorCompoundBrandForeground1", PAGE, 4.5],
  ["colorNeutralForeground2BrandHover", PAGE, 4.5],
  ["colorNeutralForegroundOnBrand", "colorBrandBackground", 4.5],
  ["colorNeutralForegroundOnBrand", "colorBrandBackgroundHover", 4.5],
  ["colorNeutralForegroundOnBrand", "colorBrandBackgroundPressed", 4.5],
  // Amber: these words differ, and warnings.
  ["colorNeutralForeground1", "colorStatusWarningBackground2", 4.5],
  ["colorNeutralForeground1", "colorStatusWarningBackground1", 4.5],
  ["colorPaletteYellowForeground2", "colorPaletteYellowBackground1", 4.5],
  // Red: fix first, failed, delete.
  ["colorStatusDangerForeground1", PAGE, 4.5],
  ["colorNeutralForegroundStaticInverted", "colorStatusDangerBackground3", 4.5],
  ["colorNeutralForegroundStaticInverted", "colorStatusDangerBackground3Hover", 4.5],
  // Green: done.
  ["colorStatusSuccessForeground1", PAGE, 4.5],
  // Bars, the current tab and focus.
  ["colorStatusWarningBackground3", PAGE, 3],
  ["colorStatusDangerForeground1", PAGE, 3],
  ["colorCompoundBrandStroke", PAGE, 3],
  ["colorNeutralStrokeAccessible", PAGE, 3],
  ["colorStrokeFocus2", PAGE, 3],
];

describe.each([
  ["light", toneForgeLightTheme],
  ["dark", toneForgeDarkTheme],
])("%s theme", (_name, theme) => {
  it.each(PAIRS)("%s on %s is at least %s:1", (text, on, least) => {
    expect(contrast(String(theme[text]), String(theme[on]))).toBeGreaterThanOrEqual(least);
  });

  it("shows the tint behind the current item", () => {
    expect(theme.colorBrandBackground2).not.toBe(theme.colorNeutralBackground1);
  });
});
