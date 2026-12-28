import {
  createDarkTheme,
  createLightTheme,
  type BrandVariants,
  type Theme,
} from "@fluentui/react-components";

/**
 * ToneForge's Fluent v9 theme.
 *
 * Fluent v9 owns theming through `FluentProvider`, which writes the design-token
 * CSS variables at the provider root. There is no hand-authored global theme
 * file and no parallel `--tf-*` colour ramp after migration (ADR-0130): the
 * brand and the light/dark neutrals are produced here, once, and every component
 * reads them through `tokens.*`.
 *
 * The ramp is anchored on the accent the pane already used (`#0078d4`). Fluent's own
 * mapping of it leaves some text too faint, so the steps in use are chosen below.
 *
 * This file *is* the palette: a colour literal here is the definition, not a
 * bypass, which is why `eslint.config.mjs` exempts it alongside the retired
 * `fluentTheme.ts`.
 */
export const toneForgeBrandRamp: BrandVariants = {
  10: "#020305",
  20: "#111723",
  30: "#16263D",
  40: "#193253",
  50: "#1B3F6A",
  60: "#1B4C82",
  70: "#18599B",
  80: "#0078D4",
  90: "#106EBE",
  100: "#2B88D8",
  110: "#71AFE5",
  120: "#C7E0F4",
  130: "#DEECF9",
  140: "#EFF6FC",
  150: "#F5F9FD",
  160: "#FFFFFF",
};

/** One blue for fills, text, lines and the current tab, with its two pressed steps. */
function blues(blue: { rest: string; hover: string; pressed: string }): Partial<Theme> {
  return {
    colorBrandBackground: blue.rest,
    colorBrandBackgroundHover: blue.hover,
    colorBrandBackgroundPressed: blue.pressed,
    colorBrandBackgroundSelected: blue.rest,
    colorCompoundBrandBackground: blue.rest,
    colorCompoundBrandBackgroundHover: blue.hover,
    colorCompoundBrandBackgroundPressed: blue.pressed,
    colorBrandForeground1: blue.rest,
    colorBrandForeground2: blue.rest,
    colorBrandForeground2Hover: blue.hover,
    colorBrandForeground2Pressed: blue.pressed,
    colorBrandForegroundLink: blue.rest,
    colorBrandForegroundLinkHover: blue.hover,
    colorBrandForegroundLinkPressed: blue.pressed,
    colorBrandForegroundLinkSelected: blue.rest,
    colorCompoundBrandForeground1: blue.rest,
    colorCompoundBrandForeground1Hover: blue.hover,
    colorCompoundBrandForeground1Pressed: blue.pressed,
    colorNeutralForeground2BrandHover: blue.rest,
    colorNeutralForeground2BrandPressed: blue.pressed,
    colorNeutralForeground2BrandSelected: blue.rest,
    colorNeutralForeground3BrandHover: blue.rest,
    colorNeutralForeground3BrandPressed: blue.pressed,
    colorNeutralForeground3BrandSelected: blue.rest,
    colorNeutralStrokeAccessibleSelected: blue.rest,
    colorBrandStroke1: blue.rest,
    colorCompoundBrandStroke: blue.rest,
    colorCompoundBrandStrokeHover: blue.hover,
    colorCompoundBrandStrokePressed: blue.pressed,
  };
}

/**
 * Fluent maps the ramp to its own steps. These overrides choose the steps that stay
 * readable (ADR-0192): secondary text at least 7:1, all other text at least 4.5:1. Blue
 * means "act here" or "you are here", so its tint must also be visible.
 */
export const toneForgeLightTheme: Theme = {
  ...createLightTheme(toneForgeBrandRamp),
  colorNeutralForeground3: "#525252",
  /* Warning badges are yellow in Fluent. Amber is the pane's one colour for them. */
  colorPaletteYellowBackground1: "#FFF9F5",
  colorPaletteYellowForeground2: "#8A3707",
  colorPaletteYellowBorder1: "#FDCFB4",
  ...blues({ rest: "#18599B", hover: "#1B4C82", pressed: "#193253" }),
  colorBrandBackground2: "#DEECF9",
  colorBrandBackground2Hover: "#C7E0F4",
  colorBrandBackground2Pressed: "#C7E0F4",
};

export const toneForgeDarkTheme: Theme = {
  ...createDarkTheme(toneForgeBrandRamp),
  colorNeutralForeground3: "#BDBDBD",
  colorPaletteYellowBackground1: "#4A1E04",
  colorPaletteYellowForeground2: "#FDCFB4",
  colorPaletteYellowBorder1: "#F7630C",
  ...blues({ rest: "#71AFE5", hover: "#C7E0F4", pressed: "#C7E0F4" }),
  /* A pale fill, so its text is near-black. */
  colorNeutralForegroundOnBrand: "#141414",
  colorBrandBackgroundHover: "#2B88D8",
  colorBrandBackgroundPressed: "#2B88D8",
  colorBrandBackground2: "#193253",
  colorBrandBackground2Hover: "#1B3F6A",
  colorBrandBackground2Pressed: "#1B3F6A",
  colorStatusDangerForeground1: "#F1707B",
};
