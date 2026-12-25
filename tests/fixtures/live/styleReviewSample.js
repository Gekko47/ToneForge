/**
 * Reusable live-Word sample for a manual ToneForge review. Every name, figure and
 * organisation in it is invented.
 *
 * Load it into the TEMPORARY document that `npm run start:desktop` opens by running
 * this file with the `playwright-word` MCP tool `browser_run_code_unsafe`
 * (`filename: "tests/fixtures/live/styleReviewSample.js"`). It replaces the whole
 * body. `styleReviewSample.docx` beside it is the same content for opening by hand.
 *
 * Planted differences. They are what a reviewer should look for, not a record of
 * what the checks report.
 *
 *   Spelling       organise / organize, colour / color
 *   Units          12 km / 8 miles
 *   Numbers        1,500 / 2500
 *   Typography     curly and straight quotes, "..." and the ellipsis character
 *   Serial comma   one list with it, one without
 *   Capitalisation the Board / the board
 *   Abbreviations  e.g. / eg, U.K. / UK
 *   Citations      [1] / (Harlow, 2024)
 *   Integrity      empty heading, "Section 9" that does not exist, unknown style,
 *                  unclosed quote, ambiguous date 05/03/2026
 *   Formatting     one centred body paragraph, one in Courier New, one at 14 pt,
 *                  one unnumbered heading, one caption written "Fig 3 -"
 *   Substance      budget 4.2 million / 4.8 million, completion June / September,
 *                  12 staff / 15 staff
 *   Tone           one casual paragraph in an otherwise formal report
 */
// The MCP tool wraps this file in a call, so a trailing semicolon breaks it.
// prettier-ignore
async (page) => {
  const paragraphs = [
    { style: "Title", text: "Riverside Library Renewal: Progress Report" },
    { style: "Heading1", text: "1. Summary" },
    {
      text: "The Board approved the renewal programme to organise the collection, refit the reading rooms and improve access. The approved budget is 4.2 million pounds, and completion is expected in June 2027.",
    },
    {
      text: "The project team of 12 staff will organize the move in three phases. The colour scheme follows the earlier survey [1], and the new color palette was agreed by the board in March.",
    },
    {
      text: "Visitors travel an average of 12 km to the library, although some come from more than 8 miles away. Last year the building received 1,500 visits a week and lent 2500 items.",
    },
    { style: "Heading1", text: "2. Progress" },
    {
      text: "Work on the roof, windows, and heating is complete. Work on the lifts, ramps and signage has started (Harlow, 2024).",
    },
    {
      text: "Contractors use several materials, e.g. oak, slate and glass. Suppliers are drawn from across the U.K. wherever possible, eg for the shelving, and other UK firms supply the lighting.",
    },
    {
      text: "The architect described the atrium as “the heart of the building”. The librarian called it \"a place to linger\"... The mayor agreed… and asked for more seating.",
    },
    {
      align: "Centered",
      text: "The reading rooms will reopen first, so that study space is available during the examination period.",
    },
    {
      font: "Courier New",
      text: "The archive store will remain closed until the humidity controls have been tested and signed off.",
    },
    {
      size: 14,
      text: "Temporary access will be provided through the garden entrance while the main doors are replaced.",
    },
    { style: "Caption", text: "Figure 1: Ground floor plan" },
    { style: "Caption", text: "Figure 2: First floor plan" },
    { style: "Caption", text: "Fig 3 - Garden entrance" },
    { style: "Heading1", text: "Risks and next steps" },
    { style: "Heading1", text: "" },
    {
      text: "The inspection is due on 05/03/2026. The surveyor noted that “the east wall needs further work. See Section 9 for the full risk register.",
    },
    {
      text: "The total budget of 4.8 million pounds covers all phases. The team of 15 staff expects to finish the works in September 2027.",
    },
    {
      text: "Honestly, the lifts are a total nightmare and we're kind of hoping they just sort themselves out. Fingers crossed!",
    },
    { custom: "Report Aside", text: "This note uses a style of its own." },
  ];

  return page.evaluate(async (items) => {
    await Word.run(async (context) => {
      const body = context.document.body;
      body.clear();
      const styles = context.document.getStyles();
      styles.load("items/nameLocal");
      await context.sync();
      const custom = items.find((item) => item.custom)?.custom;
      if (custom && !styles.items.some((style) => style.nameLocal === custom)) {
        context.document.addStyle(custom, Word.StyleType.paragraph);
      }
      const added = items.map((item, index) => {
        const paragraph =
          index === 0 ? body.paragraphs.getFirst() : body.insertParagraph("", "End");
        if (item.text) paragraph.insertText(item.text, "Replace");
        if (item.custom) paragraph.style = item.custom;
        else paragraph.styleBuiltIn = item.style ?? "Normal";
        return paragraph;
      });
      await context.sync();
      // Manual overrides go on last, so a later paragraph does not inherit them.
      added.forEach((paragraph, index) => {
        const item = items[index];
        if (item.align) paragraph.alignment = item.align;
        if (item.font) paragraph.font.name = item.font;
        if (item.size) paragraph.font.size = item.size;
      });
      await context.sync();
    });
    return `${items.length} paragraphs loaded`;
  }, paragraphs);
}
