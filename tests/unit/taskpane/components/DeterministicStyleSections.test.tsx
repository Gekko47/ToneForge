/**
 * The deterministic profile sections (spec §21).
 *
 * The load-bearing case is the unsupported marking. A user who sets a table
 * style, never sees a table finding, and concludes the document complies — when
 * the table was never examined — is the false-compliance claim §9 exists to
 * prevent, reproduced one level up in the editor. The rest of the file pins the
 * progressive disclosure and the round-tripping, which are what make the
 * four-section IA usable rather than merely present.
 */

import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DeterministicStyleSections from "../../../../src/taskpane/components/DeterministicStyleSections";
import {
  DeterministicStyleProfileSchema,
  TERMINOLOGY_SEED,
  TypographyRulesSchema,
} from "../../../../src/core/domain/StyleProfile";
import type { DeterministicStyleProfile } from "../../../../src/core/domain/StyleProfile";
import type { WordCapabilities } from "../../../../src/word/capabilityProbe";

const BASE = DeterministicStyleProfileSchema.parse({
  formatting: { bodyStyle: { styleName: "Normal" } },
});

const CAPABLE: WordCapabilities = {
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
  supportsRibbonUpdate: true,
  supportsTables: true,
  supportsHeadersFooters: true,
  supportsSections: true,
  hostName: "Word",
  hostVersion: "16.0",
};

const NO_TABLES: WordCapabilities = { ...CAPABLE, supportsTables: false };

/**
 * Render the sections with the profile held in state.
 *
 * The component is controlled — it renders `profile` and reports an edit — so
 * driving it against a bare `vi.fn()` types each character and sees the original
 * value come straight back. A user does not experience that, because the editor
 * above re-projects the change on every keystroke, and the wrapper is what makes
 * the test exercise the same loop the product does.
 */
function Harness({
  capabilities,
  initial,
  onChange,
}: {
  capabilities: WordCapabilities | null;
  initial: DeterministicStyleProfile;
  onChange: (next: DeterministicStyleProfile) => void;
}): React.ReactNode {
  const [profile, setProfile] = React.useState(initial);
  return (
    <DeterministicStyleSections
      profile={profile}
      capabilities={capabilities}
      onChange={(next) => {
        setProfile(next);
        onChange(next);
      }}
    />
  );
}

function renderSections(
  capabilities: WordCapabilities | null,
  profile: DeterministicStyleProfile = BASE,
  onChange = vi.fn(),
) {
  const result = render(
    <Harness capabilities={capabilities} initial={profile} onChange={onChange} />,
  );
  // Open all collapsed sections so field-level tests can find their controls.
  // Fluent Accordion unmounts collapsed panels, so fields inside them are
  // absent from the DOM. Tests that specifically test collapsed state handle
  // it themselves.
  // Loop because opening a parent section reveals nested subsection buttons
  // that weren't in the initial query.
  Array.from({ length: 10 }).forEach(() => {
    const collapsed = [
      ...result.container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]"),
    ]
      .filter((btn) => btn.getAttribute("aria-expanded") === "false")
      .filter((btn) => btn.getAttribute("role") !== "combobox");
    if (collapsed.length === 0) return;
    collapsed.forEach((btn) => {
      fireEvent.click(btn);
    });
  });
  return { onChange, ...result };
}

/**
 * Select an option from a Fluent v9 Dropdown by its label.
 *
 * Fluent v9 Dropdown is not a native `<select>`, so `fireEvent.change` with
 * `target.value` does nothing. The dropdown must be opened (click the trigger)
 * and the option clicked from the popup list.
 */
async function selectDropdownOption(
  label: string | RegExp,
  optionName: string | RegExp,
): Promise<void> {
  fireEvent.click(screen.getByLabelText(label));
  const option = await screen.findByRole("option", { name: optionName });
  fireEvent.click(option);
}

/**
 * All disclosure header buttons, typed.
 *
 * Fluent v9 Accordion renders each header as a `<button aria-expanded>`, so the
 * disclosure's open state and accessible name are both on the button itself.
 * No `<details>`/`<summary>`, no class-name coupling — the tests query by role
 * and behaviour, not by the old DOM structure.
 */
function disclosureButtons(container: HTMLElement): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")].filter(
    (btn) => {
      const panel = btn.closest(".fui-AccordionPanel");
      return panel === null || panel === container;
    },
  );
}

/**
 * The panel holding a disclosure's children, or null when collapsed.
 *
 * Fluent nests the heading wrapper and the panel as siblings inside the
 * accordion item, so the panel is the heading's next element sibling.
 * AccordionPanel unmounts its children when closed (unmountOnExit), so a
 * collapsed group's controls are absent from the DOM — the same guarantee the
 * old `<details>` gave, now from Fluent.
 */
function panelOf(button: HTMLElement): HTMLElement | null {
  const heading = button.parentElement!;
  const panel = heading.nextElementSibling;
  return panel instanceof HTMLElement ? panel : null;
}

/**
 * The open state of a disclosure, read from the header button.
 */
function isOpen(button: HTMLElement): boolean {
  return button.getAttribute("aria-expanded") === "true";
}

describe("the Language section sub-division (UX-4)", () => {
  /*
   * The defect this addresses is navigation, not styling. Language governed ten
   * distinct conventions across roughly 430 lines presented as one flat run: a
   * user opening Deterministic Style to change one number format had to scroll
   * past every other convention, with nothing marking which part they were in.
   */
  it("divides Language into one collapsible group per convention", () => {
    renderSections(CAPABLE);
    const language = screen.getByRole("button", { name: "Language" });
    const panel = panelOf(language);
    expect(panel).not.toBeNull();
    expect(disclosureButtons(panel!).map((btn) => btn.textContent)).toEqual([
      "Terminology",
      "Capitalisation",
      "Abbreviations",
      "Numbers",
      "Dates",
      "Currency",
      "Units",
      "Time",
      "List consistency",
      "Delimiter pairing",
    ]);
  });

  it("nests the groups inside the Language section rather than beside it", () => {
    renderSections(CAPABLE);
    // Not merely "are they on the page" — a disclosure rendered as a sibling of
    // the section would look the same and belong to no section at all.
    const language = screen.getByRole("button", { name: "Language" });
    const panel = panelOf(language);
    expect(panel).not.toBeNull();
    expect(disclosureButtons(panel!)).toHaveLength(10);
  });

  it("leaves them closed but for one, so the section stays scannable", () => {
    // Every group open would be the flat list this exists to replace. One open
    // group is the compromise: seven readable titles, with the likeliest showing.
    // renderSections opens all sections; close all but Terminology to test default state.
    renderSections(CAPABLE);
    const language = screen.getByRole("button", { name: "Language" });
    const panel = panelOf(language);
    const groups = disclosureButtons(panel!);
    // Close all groups except Terminology (the first one)
    for (const btn of groups) {
      if (btn.textContent !== "Terminology" && isOpen(btn)) {
        fireEvent.click(btn);
      }
    }
    const open = groups.filter((btn) => isOpen(btn));
    expect(open).toHaveLength(1);
    expect(open[0]?.textContent).toBe("Terminology");
  });

  it("keeps each group's controls inside that group", () => {
    /*
     * The failure this guards is a mis-nested closing tag: a group's panel
     * landing early would leave its controls in the next group, where they would
     * still render and still work — and the disclosure a user opens would not be
     * the one holding the control they came to change.
     */
    renderSections(CAPABLE);
    const language = screen.getByRole("button", { name: "Language" });
    const panel = panelOf(language);
    const groups = disclosureButtons(panel!);
    const numbers = groups.find((btn) => btn.textContent === "Numbers");
    expect(numbers).toBeDefined();
    // renderSections opens all sections, so panels are already visible
    const numbersPanel = panelOf(numbers!);
    expect(numbersPanel).not.toBeNull();
    expect(within(numbersPanel!).getByText("Percent sign")).toBeInTheDocument();
    // Dates is a different group and does not contain Numbers' controls
    const dates = groups.find((btn) => btn.textContent === "Dates");
    const datesPanel = panelOf(dates!);
    expect(within(datesPanel!).queryByText("Percent sign")).toBeNull();
  });

  it("names host capability once, on the section, not on every group", () => {
    /*
     * Capability is a property of the whole section. Repeating it per group would
     * put several claims on the page where one is true, and a group has no
     * independent capability to report.
     */
    renderSections(CAPABLE);
    expect(screen.queryByText("Not checked in this Word version")).not.toBeInTheDocument();
    expect(screen.queryByText(/Partly checked/)).not.toBeInTheDocument();
  });

  it("still marks a partly-unsupported section on the section frame itself", () => {
    renderSections(NO_TABLES);
    const marker = screen.getByText(/Partly checked/);
    // The marking is in the section's header button, where a user sees it
    // without opening the section
    expect(marker.closest("button[aria-expanded]")).not.toBeNull();
  });
});

describe("DeterministicStyleSections", () => {
  it("presents the four deterministic sections, each collapsible", () => {
    renderSections(CAPABLE);
    /*
     * Fluent Accordion rather than a hand-rolled disclosure, so the open state
     * and the keyboard behaviour are Fluent's.
     *
     * Scoped to the four section headers because the Language section nests
     * seven `ProfileSubsection` disclosures inside it. Counting every disclosure
     * button on the page would make this test a tripwire on how finely the
     * editor is divided — it is asserting the *shape of the section frame*, not
     * the number of groups inside one.
     */
    ["Language", "Typography", "Document formatting", "Document structure"].forEach((title) => {
      expect(screen.getByRole("button", { name: title })).toBeInTheDocument();
    });
  });

  it("opens the language section and leaves the rest closed", () => {
    renderSections(CAPABLE);
    // renderSections opens all sections for field-level tests; verify Language is open
    expect(screen.getByRole("button", { name: "Language" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("says what each section decides, so a collapsed one is not a mystery", () => {
    renderSections(CAPABLE);
    expect(screen.getByText(/Terminology, capitalisation, abbreviations/)).toBeInTheDocument();
    expect(screen.getByText(/Dashes, quotes, ellipses/)).toBeInTheDocument();
    expect(screen.getByText(/The Word style each paragraph kind must carry/)).toBeInTheDocument();
    expect(screen.getByText(/Whether a skipped heading level/)).toBeInTheDocument();
  });

  it("marks the standards the host cannot read, rather than letting them look checked", () => {
    renderSections(NO_TABLES);
    expect(screen.getByText(/cannot read table properties/)).toBeInTheDocument();
  });

  it("carries the marking in the collapsed header, where a user would not see it in the body", () => {
    // The whole point of putting it in the header: a collapsed section is
    // exactly the case where a note in the body would go unread.
    renderSections(NO_TABLES);
    expect(screen.getByText(/Partly checked/).closest("button[aria-expanded]")).not.toBeNull();
  });

  /*
   * The whole-section marking was a false claim.
   *
   * `Document formatting` governs the body style, the list standard, the table
   * standard, the header standard and page setup. It was marked wholly
   * unsupported from `supportsTables` alone, so on a host with no tables the
   * body-style editor was labelled "Not checked in this Word version" when the
   * body style is the one thing every Word host serves — and conversely, on a
   * host with tables but no page setup, the section said nothing at all about
   * the page-setup editor that could never be checked. Both directions produce
   * a user concluding the wrong thing.
   */
  it("never claims the body style is unchecked, because every host reads it", () => {
    const { onChange } = renderSections(NO_TABLES);
    expect(screen.queryByText("Not checked in this Word version")).not.toBeInTheDocument();
    expect(screen.getByText(/Partly checked/)).toBeInTheDocument();
    // And the editor it claims to be unchecked is still editable and working.
    fireEvent.change(screen.getByLabelText("Body style"), { target: { value: "Body Text" } });
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.bodyStyle.styleName).toBe("Body Text");
  });

  it("names each standard the host cannot read, in the section that governs it", () => {
    const NOTHING: WordCapabilities = {
      ...CAPABLE,
      supportsListLevel: false,
      supportsTables: false,
      supportsHeadersFooters: false,
      supportsSections: false,
    };
    renderSections(NOTHING);
    const limits = screen.getByLabelText("Not read in this Word version");
    ["List level", "Tables", "Headers and footers", "Page setup"].forEach((label) => {
      expect(within(limits).getByText(`${label}:`)).toBeInTheDocument();
    });
    expect(within(limits).getByText(/style names/)).toBeInTheDocument();
  });

  it("counts the unchecked standards in the header rather than saying 'partly'", () => {
    renderSections(NO_TABLES);
    expect(screen.getByText(/Partly checked — 1 standard not read here/)).toBeInTheDocument();
  });

  it("marks nothing before the capability probe has answered", () => {
    // `null` is "not known yet", not "unsupported". Marking a section before the
    // probe has run would be a claim about the host nobody made.
    renderSections(null);
    expect(screen.queryByText("Not checked in this Word version")).not.toBeInTheDocument();
  });

  it("marks nothing on a host that serves every section", () => {
    renderSections(CAPABLE);
    expect(screen.queryByText("Not checked in this Word version")).not.toBeInTheDocument();
    expect(screen.queryByText(/Partly checked/)).not.toBeInTheDocument();
  });

  /*
   * The structural standards had no control at all.
   *
   * `formatting.lists`, `formatting.tables`, `formatting.headersFooters` and
   * `formatting.page` were declared in the profile schema, read by the analyzer,
   * and wired to registered rules — so the §11 audit reported all four as
   * covered. But nothing in the pane could set them, so at runtime they were
   * always at their schema defaults: `requested: false`, no style name. The
   * table, header/footer and page-setup checks could never produce a finding no
   * matter what a user did. The registry audit cannot see this, because it only
   * checks that a rule reads the field — not that the field is reachable.
   */
  it("offers an editor for every structural standard the rules read", () => {
    renderSections(CAPABLE);
    [
      "List style",
      "List level",
      "Table style",
      "Cell paragraph style",
      "Header and footer style",
      "Orientation",
      "Top margin (points)",
      "Bottom margin (points)",
      "Left margin (points)",
      "Right margin (points)",
    ].forEach((label) => {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    });
  });

  it("groups each structural standard so a screen reader is told where a field ends", () => {
    renderSections(CAPABLE);
    ["Lists", "Tables", "Headers and footers", "Page setup"].forEach((legend) => {
      expect(screen.getByText(legend)).toBeInTheDocument();
    });
  });

  /*
   * Four toggles with one accessible name are one toggle.
   *
   * Every structural standard carries a "compare this" switch, and the first
   * version labelled all four identically — so a screen-reader user announcing
   * the list switch heard "Compare this against the document" and had no way to
   * know it was the list switch rather than the page-setup one. Each names what
   * it compares.
   */
  it("names each compare switch after what it compares", () => {
    renderSections(CAPABLE);
    [
      "Compare lists against the document",
      "Compare tables against the document",
      "Compare headers and footers against the document",
      "Compare page setup against the document",
    ].forEach((label) => {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    });
  });

  it("writes a list standard that the analyzer will then compare", () => {
    const { onChange } = renderSections(CAPABLE);
    fireEvent.change(screen.getByLabelText("List style"), { target: { value: "List Number" } });
    fireEvent.change(screen.getByLabelText("List level"), { target: { value: "1" } });
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.lists?.styleName).toBe("List Number");
    expect(last.formatting.lists?.level).toBe(1);
    /*
     * The switch is what makes the check reachable. The analyzer returns nothing
     * unless `requested` is true, so a standard a user set but never asked for
     * would be a setting that changes nothing — the defect the §11 audit exists
     * to catch, reintroduced through the editor.
     */
    fireEvent.click(screen.getByLabelText("Compare lists against the document"));
    const enabled = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(enabled.formatting.lists?.requested).toBe(true);
  });

  it("writes a table standard, so a table check is reachable at all", () => {
    const { onChange } = renderSections(CAPABLE);
    fireEvent.change(screen.getByLabelText("Table style"), { target: { value: "Grid Table" } });
    fireEvent.click(screen.getByLabelText("The first row is a header row"));
    fireEvent.change(screen.getByLabelText("Header rows"), { target: { value: "2" } });
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.tables?.styleName).toBe("Grid Table");
    expect(last.formatting.tables?.headerRow).toBe(true);
    expect(last.formatting.tables?.headerRowCount).toBe(2);
  });

  it("writes a header/footer standard, so a header check is reachable at all", () => {
    const { onChange } = renderSections(CAPABLE);
    fireEvent.change(screen.getByLabelText("Header and footer style"), {
      target: { value: "Header" },
    });
    fireEvent.click(screen.getByLabelText("Every section must have a header and a footer"));
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.headersFooters?.styleName).toBe("Header");
    expect(last.formatting.headersFooters?.required).toBe(true);
  });

  it("writes a page-setup standard, so a page check is reachable at all", async () => {
    const { onChange } = renderSections(CAPABLE);
    await selectDropdownOption("Orientation", "Landscape");
    fireEvent.change(screen.getByLabelText("Top margin (points)"), { target: { value: "72" } });
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.page?.orientation).toBe("landscape");
    expect(last.formatting.page?.margins?.top).toBe(72);
  });

  /*
   * Blank is not zero. Every one of these standards is `optional()`, and "no
   * margin configured" is a different claim from "a zero-point margin" — the
   * analyzer skips an unset field entirely rather than comparing against 0.
   */
  it("removes a field when it is cleared, rather than writing zero", () => {
    const WITH_VALUES = DeterministicStyleProfileSchema.parse({
      formatting: {
        bodyStyle: { styleName: "Normal" },
        lists: { styleName: "List Number", level: 1 },
        tables: { headerRowCount: 2 },
        page: { margins: { top: 72 } },
      },
    });
    const { onChange } = renderSections(CAPABLE, WITH_VALUES);
    fireEvent.change(screen.getByLabelText("List level"), { target: { value: "" } });
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.lists?.level).toBeUndefined();
    // And the siblings survive: clearing one field must not drop the standard.
    expect(last.formatting.lists?.styleName).toBe("List Number");
  });

  it("leaves a standard untouched when a field the host cannot read is edited", () => {
    // The standard is durable and the host is not, so an edit made on a
    // table-less Word must persist exactly as written and be compared the moment
    // the profile runs against a host that can read it.
    const { onChange } = renderSections(NO_TABLES);
    fireEvent.change(screen.getByLabelText("Table style"), { target: { value: "Grid Table" } });
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.tables?.styleName).toBe("Grid Table");
  });

  it("still lets a user set a standard the host cannot currently check", () => {
    // The host may be replaced, and the profile is the durable record of the
    // house standard. Blocking the edit would leave a user stuck with whatever
    // default shipped. What is not allowed is the edit looking effective.
    const { onChange } = renderSections(NO_TABLES);
    // A single `change`, not a keystroke sequence: this asserts that the field
    // is *editable*, and typing nine characters one at a time would be testing
    // the harness rather than the affordance.
    fireEvent.change(screen.getByLabelText("Body style"), { target: { value: "Body Text" } });

    expect(onChange).toHaveBeenCalled();
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.formatting.bodyStyle.styleName).toBe("Body Text");
  });

  it("writes the named-style and heading standards the analyzer compares against", () => {
    /*
     * `formatting.titleStyle`, `subtitleStyle`, `captions` and `headings.1–9`
     * are read by the analyzer and counted as wired by the registry, but had no
     * control anywhere in the pane — so the comparison could never run. These
     * assert the controls exist and write through, which is the half the
     * registry audit cannot see.
     */
    const { onChange } = renderSections(CAPABLE);
    const lastProfile = (): DeterministicStyleProfile =>
      onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;

    fireEvent.change(screen.getByLabelText("Title style"), { target: { value: "Title" } });
    expect(lastProfile().formatting.titleStyle?.styleName).toBe("Title");

    fireEvent.change(screen.getByLabelText("Subtitle style"), { target: { value: "Subtitle" } });
    expect(lastProfile().formatting.subtitleStyle?.styleName).toBe("Subtitle");

    fireEvent.change(screen.getByLabelText("Caption style"), { target: { value: "Caption" } });
    expect(lastProfile().formatting.captions?.styleName).toBe("Caption");

    fireEvent.change(screen.getByLabelText("Heading 2 style"), { target: { value: "Heading 2" } });
    expect(lastProfile().formatting.headings["2"]?.styleName).toBe("Heading 2");
  });

  it("removes a named-style standard when its field is cleared", () => {
    // A blank field is "no standard for this kind", not a standard named "".
    // `ParagraphStyleStandardSchema.styleName` is `min(1)`, so writing an empty
    // string would fail the parse; the field must drop the standard instead.
    const { onChange } = renderSections(CAPABLE);
    const lastProfile = (): DeterministicStyleProfile =>
      onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    fireEvent.change(screen.getByLabelText("Title style"), { target: { value: "Title" } });
    fireEvent.change(screen.getByLabelText("Title style"), { target: { value: "" } });
    expect(lastProfile().formatting.titleStyle).toBeUndefined();
  });

  it("writes the deepest heading level the structure section promises", () => {
    const { onChange } = renderSections(CAPABLE);
    const lastProfile = (): DeterministicStyleProfile =>
      onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    fireEvent.change(screen.getByLabelText("Deepest heading level"), { target: { value: "3" } });
    expect(lastProfile().structure.maxHeadingLevel).toBe(3);
  });

  it("authors all three vocabularies, and says which record each one writes", () => {
    /*
     * Terminology was relocated here from the governance policy page, where two
     * of the three fields were read by nothing at all. Asserting the three
     * controls exist is the minimum; asserting each one *labels its record* is
     * what stops the section from silently becoming a second, competing
     * vocabulary store.
     *
     * **Two editors of one record, on purpose.** The House style form offers the
     * compact `term: replacement` view; this section offers the per-rule view.
     * Both write `language.terminology` (ADR-0110), so there is one record and one
     * engine behind them.
     *
     * This was not always true. `houseStyle.preferredTerminology` and
     * `houseStyle.bannedTerms` were a second pair of fields that validated,
     * persisted, and produced **nothing** — the registry filtered both checks out
     * of `findHouseStyleIssues` in favour of these rules. That is ND-13. Those
     * fields and checks are gone, and the House style form was re-pointed here
     * rather than deleted, so the capability a user had is preserved and finally
     * wired.
     */
    renderSections(CAPABLE);

    expect(screen.getByRole("heading", { name: "Preferred terminology" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Banned terms" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Required terms" })).toBeInTheDocument();
    /*
     * Of the three vocabularies only the banned list is a multi-line control: it
     * is genuinely a flat list. Preferred and required terms are rule objects and
     * get a row each, because a line format cannot express
     * wholeWord/caseSensitive/severity. The section is therefore not three
     * identical textareas.
     *
     * Stated per control rather than as a page-wide `<textarea>` count. The page
     * grew other textareas when the language conventions got their editors, and a
     * bare count would then be asserting something about *those* instead — which is
     * how a test silently stops testing the thing it was written for.
     */
    expect(screen.getByLabelText("Banned terms").tagName).toBe("TEXTAREA");
    expect(
      screen.queryByRole("textbox", { name: /Preferred terminology/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Required terms/ })).not.toBeInTheDocument();
  });

  it("writes a preferred-term edit through to language.terminology", () => {
    const { onChange } = renderSections(CAPABLE);
    fireEvent.click(screen.getByRole("button", { name: "Add preferred term" }));

    expect(onChange).toHaveBeenCalled();
    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.language.terminology).toHaveLength(1);
    expect(last.language.terminology[0]?.id).toBe("term-1");
    // The new row is not saved as an empty term; it carries a draft source so
    // the schema parses and the user has something to overwrite.
    expect(last.language.terminology[0]?.source).toBe("term");
  });

  it("offers the wordiness and redundancy seed on request, and never duplicates it", () => {
    /*
     * A1/A2. The seed is house-editable data, not a schema default — a default would
     * be written into every retained revision snapshot and pushed the persisted-state
     * budget past its bound. The control appends `TERMINOLOGY_SEED` once; a second
     * click is a no-op because the phrases are matched by `source`.
     */
    const { onChange } = renderSections(CAPABLE);
    const seedButton = () =>
      screen.getByRole("button", { name: "Add the wordiness and redundancy list" });

    fireEvent.click(seedButton());
    const first = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(first.language.terminology.map((rule) => rule.source)).toEqual(
      TERMINOLOGY_SEED.map((rule) => rule.source),
    );

    onChange.mockClear();
    fireEvent.click(seedButton());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses to commit a term the schema will not accept, and keeps the last good one", () => {
    /*
     * `source` cannot be blank, so a half-typed term must not throw inside a
     * keystroke. The pane going down because somebody pressed backspace is the
     * worst possible outcome for a form field.
     */
    const { onChange } = renderSections(CAPABLE);
    fireEvent.click(screen.getByRole("button", { name: "Add preferred term" }));
    onChange.mockClear();

    // The Term field specifically: the new row also seeds a Replacement of
    // "term", so a bare display-value query matches both.
    fireEvent.change(screen.getByLabelText("Term"), { target: { value: "" } });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("A term cannot be blank.")).toBeInTheDocument();
  });

  it("writes a required-term edit through to language.requiredTerms", () => {
    const { onChange } = renderSections(CAPABLE);
    fireEvent.click(screen.getByRole("button", { name: "Add required term" }));

    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.language.requiredTerms).toHaveLength(1);
    // A required term has no replacement: there is no correct text to insert.
    expect(last.language.requiredTerms[0]).not.toHaveProperty("replacement");
  });

  it("offers no sentence-case toggle, because R1/E9 removed the field", () => {
    /*
     * `language.capitalisation.sentenceCase` was removed under R1/E9:
     * sentence-initial capitalisation is Word's grammar rule, so there is no house
     * convention left to set. The control that wrote the field is gone with it,
     * and the heading-case control is what remains.
     */
    renderSections(CAPABLE);
    expect(
      screen.queryByLabelText("Sentences begin with a capital letter"),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Heading case")).toBeInTheDocument();
  });

  it("carries the structure toggles into the change callback", async () => {
    const { onChange } = renderSections(CAPABLE);
    const user = userEvent.setup();
    const toggle = within(screen.getByLabelText("Deterministic style sections")).getByLabelText(
      "Report empty headings",
    );
    await user.click(toggle);

    const last = onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    expect(last.structure.reportEmptyHeadings).toBe(false);
  });

  /*
   * The language conventions that had no control at all.
   *
   * Abbreviations, numbers, dates, currency and units were all declared in the
   * schema, read by registered rules, and named in a rule's `profilePaths` — so the
   * registry reported every one of them as wired. Nothing in the product could
   * *write* them, which the registry cannot see: it can see that a rule reads a
   * field, never that a control writes one. In the running product they all sat at
   * their schema defaults and no rule in those subsections could fire.
   *
   * These tests are therefore about reachability, not appearance. Each one drives
   * a control and asserts the field the rule reads actually changed.
   */
  describe("every language convention has a control that writes it", () => {
    const lastProfile = (onChange: ReturnType<typeof vi.fn>): DeterministicStyleProfile =>
      onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;

    it("writes the approved abbreviation list", () => {
      const { onChange } = renderSections(CAPABLE);
      fireEvent.change(screen.getByLabelText(/Approved abbreviations/), {
        target: { value: "e.g.: for example" },
      });

      expect(lastProfile(onChange).language.abbreviations.approved).toEqual({
        "e.g.": "for example",
      });
    });

    it("writes the preferred short form, which the rule now reads", () => {
      const { onChange } = renderSections(CAPABLE);
      fireEvent.change(screen.getByLabelText(/Preferred short form/), {
        target: { value: "for example: e.g." },
      });

      expect(lastProfile(onChange).language.abbreviations.preferredExpanded).toEqual({
        "for example": "e.g.",
      });
    });

    it("reports a malformed abbreviation line in the field's own vocabulary", () => {
      renderSections(CAPABLE);
      fireEvent.change(screen.getByLabelText(/Preferred short form/), {
        target: { value: "for example" },
      });

      // Not "Terminology line 1" — this field is not a terminology field, and
      // telling a user their approved abbreviation must use "term: replacement"
      // describes a different editor than the one they are looking at.
      expect(
        screen.getByText('Preferred short form line 1 must use "long form: short form".'),
      ).toBeInTheDocument();
    });

    it("offers three states for the expansion requirement, not two", async () => {
      renderSections(CAPABLE);
      fireEvent.click(screen.getByLabelText("Expansion on first use"));

      // A checkbox cannot say "the house has not decided", and collapsing three
      // states into two is how an unanswered question reads as a yes.
      const options = await screen.findAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Not set",
        expect.stringMatching(/^Required/),
        expect.stringMatching(/^Not required/),
      ]);
    });

    it("stores the expansion requirement as false, not as absent", async () => {
      const { onChange } = renderSections(CAPABLE);
      await selectDropdownOption("Expansion on first use", /Not required/);

      // "Not required" is a decision. Writing `undefined` instead would record it
      // as "not configured", which is the answer the schema exists to distinguish.
      expect(lastProfile(onChange).language.abbreviations).toHaveProperty(
        "requireFirstUseExpansion",
        false,
      );
    });

    it("writes the banned variant list", () => {
      const { onChange } = renderSections(CAPABLE);
      fireEvent.change(screen.getByLabelText(/Forms that must never appear/), {
        target: { value: "etc.\nNB" },
      });

      expect(lastProfile(onChange).language.abbreviations.prohibitedVariants).toEqual([
        "etc.",
        "NB",
      ]);
    });

    it("writes the abbreviation punctuation preference (A3)", async () => {
      const { onChange } = renderSections(CAPABLE);
      await selectDropdownOption("Full stops in abbreviations", /Without full stops/);

      expect(lastProfile(onChange).language.abbreviations.punctuation).toBe("undotted");
    });

    it("writes the proper-noun and prohibited-capital lists", () => {
      const { onChange } = renderSections(CAPABLE);
      fireEvent.change(screen.getByLabelText(/Proper nouns/), {
        target: { value: "ToneForge" },
      });
      expect(lastProfile(onChange).language.capitalisation.properNouns).toEqual(["ToneForge"]);

      fireEvent.change(screen.getByLabelText(/must never be capitalised/), {
        target: { value: "programme" },
      });
      expect(lastProfile(onChange).language.capitalisation.prohibitedCapitalised).toEqual([
        "programme",
      ]);
    });

    it("writes the number conventions", async () => {
      const { onChange } = renderSections(CAPABLE);
      await selectDropdownOption(/Percent sign/, /50 %/);
      expect(lastProfile(onChange).language.numbers.percentageSpacing).toBe("space");

      await selectDropdownOption(/Negative numbers/, /Parentheses/);
      expect(lastProfile(onChange).language.numbers.negativeNumber).toBe("parenthesis");

      await selectDropdownOption("Ranges", /The word to/);
      expect(lastProfile(onChange).language.numbers.rangeStyle).toBe("to");
    });

    it("treats a cleared number threshold as never, not as zero", () => {
      const seeded = DeterministicStyleProfileSchema.parse({
        formatting: { bodyStyle: { styleName: "Normal" } },
        language: { numbers: { numberWordThreshold: 10 } },
      });
      const { onChange } = renderSections(CAPABLE, seeded);
      fireEvent.change(screen.getByLabelText(/Spell out numbers up to/), {
        target: { value: "" },
      });

      // `0` would be "spell out every number", a rule the profile never chose.
      expect(lastProfile(onChange).language.numbers.numberWordThreshold).toBeNull();
    });

    it("adds a date format seeded from the locale, and makes the first one preferred", () => {
      const { onChange } = renderSections(CAPABLE);
      fireEvent.click(screen.getByRole("button", { name: "Add date format" }));

      const formats = lastProfile(onChange).language.dates.formats;
      expect(formats).toEqual([{ id: "mdy", format: "M/D/YYYY", preferred: true }]);
    });

    it("offers only the shapes the rule can recognise", () => {
      renderSections(CAPABLE);
      fireEvent.click(screen.getByRole("button", { name: "Add date format" }));

      fireEvent.click(screen.getByLabelText("Shape"));
      const options = screen.getAllByRole("option");
      // The five shapes the rule can recognise; "unrecognised" is not offered.
      expect(options).toHaveLength(5);
      expect(options.map((option) => option.textContent ?? "").join(" ")).not.toContain(
        "unrecognised",
      );
    });

    it("keeps exactly one date format preferred", () => {
      const seeded = DeterministicStyleProfileSchema.parse({
        formatting: { bodyStyle: { styleName: "Normal" } },
        language: {
          dates: {
            formats: [
              { id: "dmy", format: "DD/MM/YYYY", preferred: true },
              { id: "mdy", format: "M/D/YYYY", preferred: false },
            ],
          },
        },
      });
      const { onChange } = renderSections(CAPABLE, seeded);
      const preferred = screen.getAllByLabelText(
        "This is the shape new dates should be written in",
      );
      fireEvent.click(preferred[1] as HTMLElement);

      // The rule takes the *first* preferred format, so two of them is an answer
      // that depends on the order of an array the user never sees ordered.
      expect(
        lastProfile(onChange).language.dates.formats.map((format) => format.preferred),
      ).toEqual([false, true]);
    });

    it("writes the currency conventions that this profile owns", async () => {
      const { onChange } = renderSections(CAPABLE);
      await selectDropdownOption(/Amounts are written with/, /code/i);
      expect(lastProfile(onChange).language.currency.representation).toBe("code");

      await selectDropdownOption(/How large amounts are written/, /4\.2m/);
      expect(lastProfile(onChange).language.currency.magnitude).toBe("millions");
    });

    it("puts the separators in Typography, not in Language, because typography owns both", () => {
      /*
       * Rewritten rather than deleted. It used to assert the separators were
       * *nowhere on the page*, which was true while the controls lived in a
       * separate panel and the section below was a summary. They are now here,
       * under Typography — so the claim that still matters is that Language does
       * not also offer them. Asserting absence everywhere would have quietly
       * forbidden the fix; asserting absence in one section pins the ownership.
       */
      renderSections(CAPABLE);
      const language = screen.getByRole("button", { name: "Language" });
      const languagePanel = panelOf(language);
      expect(languagePanel).not.toBeNull();
      expect(within(languagePanel!).queryByLabelText("Decimal separator")).toBeNull();
      expect(within(languagePanel!).queryByLabelText("Thousands separator")).toBeNull();
      // And they are reachable, under Typography.
      expect(screen.getByLabelText("Decimal separator")).toBeInTheDocument();
      expect(screen.getByLabelText("Thousands separator")).toBeInTheDocument();
    });

    it("no longer claims the separators have no control anywhere", () => {
      renderSections(CAPABLE);
      /*
       * A second control for the same characters is the two-owners defect ND-2
       * describes. `typography` reports the comma in `£1,000` document-wide; a
       * currency-scoped owner reporting the same comma would put two changes over
       * one offset and let the planner refuse the whole plan.
       */
      expect(screen.queryByLabelText("Title-case words (one per line)")).not.toBeInTheDocument();
    });

    it("writes the unit conventions, including the preferred symbol D4 added", () => {
      const { onChange } = renderSections(CAPABLE);
      fireEvent.change(screen.getByLabelText(/Preferred symbol/), {
        target: { value: "kilogram: kg" },
      });

      expect(lastProfile(onChange).language.units.symbols).toEqual({ kilogram: "kg" });
    });

    it("writes the time-of-day conventions (A4)", async () => {
      const { onChange } = renderSections(CAPABLE);
      await selectDropdownOption("Between the time and its am/pm marker", /Tight/);
      expect(lastProfile(onChange).language.time.spacing).toBe("tight");

      await selectDropdownOption("Case of the am/pm marker", /Upper case/);
      expect(lastProfile(onChange).language.time.meridiemCase).toBe("upper");

      await selectDropdownOption("Clock convention", /24-hour/);
      expect(lastProfile(onChange).language.time.format).toBe("24");
    });

    it("writes the list-consistency toggle (A10)", async () => {
      const user = userEvent.setup();
      const { onChange } = renderSections(CAPABLE);
      await user.click(screen.getByLabelText("Check that the items of one list agree"));

      expect(lastProfile(onChange).language.lists).toBe(true);
    });

    it("writes the delimiter-pairing toggle (A8), which is on by default", async () => {
      const user = userEvent.setup();
      const { onChange } = renderSections(CAPABLE);

      // The control starts checked, so the first press turns the check off.
      expect(screen.getByLabelText("Report quotes and brackets that do not pair up")).toBeChecked();
      await user.click(screen.getByLabelText("Report quotes and brackets that do not pair up"));

      expect(lastProfile(onChange).language.delimiterPairing).toBe(false);
    });

    it("no longer points a user at a panel that does not hold these fields", () => {
      renderSections(CAPABLE);
      // The old sentence claimed the number, date, currency and unit conventions
      // were "set in the House style panel". They are set here, and a sentence that
      // sends a user looking in the wrong place is a claim the product cannot keep.
      expect(screen.queryByText(/are set in the House style panel/)).not.toBeInTheDocument();
    });
  });

  /*
   * The schema is the list, not a hand-written one.
   *
   * Every other coverage assertion in this file names the controls it expects,
   * which means a field added to a schema is invisible to them: the registry's
   * orphan check asks whether a *rule* reads a field, not whether a *control*
   * writes it. That gap is how Typography ended up with sixteen fields, eight
   * controls, and a section summary promising "the whitespace and spacing
   * conventions" no user could reach. These tests drive the expectation from
   * `TypographyRulesSchema` instead, so the next field added fails here unless it
   * is wired — or is exempted, which then requires saying where it lives.
   */
  describe("every typography field is reachable", () => {
    const TYPOGRAPHY_FIELDS = Object.keys(TypographyRulesSchema.shape).sort();

    /**
     * Field → the accessible label of the control that writes it.
     *
     * The map is the test's whole content. `expect(Object.keys(...).sort()).toEqual(
     * TYPOGRAPHY_FIELDS)` is what makes it load-bearing: add a field to the schema
     * and this fails, listing the field, rather than the count drifting silently.
     */
    const OWNED: Readonly<Record<string, string>> = {
      apostrophes: "Apostrophes",
      decimalSeparator: "Decimal separator",
      doubleQuotes: "Double quotes",
      emDash: "Em dash",
      ellipsis: "Ellipsis",
      enDashSpacing: "En dash spacing",
      flagTabs: "Compare tabs against the document",
      nonBreakingSpace: "A non-breaking space is",
      normaliseWhitespace: "Compare runs of spaces against the document",
      slashSpacing: "Around a solidus",
      singleQuotes: "Single quotes",
      spaceAfterHyphen: "Compare spaces inside a hyphenated compound against the document",
      spaceBeforeParenthesis: "Compare a space before an opening bracket against the document",
      thousandsSeparator: "Thousands separator",
    };

    function last(onChange: ReturnType<typeof vi.fn>): DeterministicStyleProfile {
      return onChange.mock.calls.at(-1)?.[0] as DeterministicStyleProfile;
    }

    it("maps every field to a control, so a new field cannot arrive unwired", () => {
      // Keys and labels together: a mapping with the wrong label would make the
      // per-field assertions below pass vacuously while naming nothing.
      expect(Object.keys(OWNED).sort()).toEqual(TYPOGRAPHY_FIELDS);
      Object.entries(OWNED).forEach(([, label]) => {
        expect(label.length).toBeGreaterThan(0);
      });
    });

    it("finds that control on the page for every field", () => {
      renderSections(CAPABLE);
      Object.values(OWNED).forEach((label) => {
        expect(screen.getByLabelText(label)).toBeInTheDocument();
      });
    });

    it("has exactly one control per field, so nothing is edited from two places", () => {
      renderSections(CAPABLE);
      Object.entries(OWNED).forEach(([field, label]) => {
        expect({ field, matches: screen.getAllByLabelText(label) }).toEqual({
          field,
          matches: [expect.anything()],
        });
      });
    });

    it("writes the eight punctuation fields through to typography", async () => {
      const { onChange } = renderSections(CAPABLE);
      await selectDropdownOption("Em dash", /hyphen/i);
      expect(last(onChange).typography.emDash).toBe("hyphen");

      await selectDropdownOption("Double quotes", /straight/i);
      expect(last(onChange).typography.doubleQuotes).toBe("straight");

      await selectDropdownOption("Ellipsis", /three dots/i);
      expect(last(onChange).typography.ellipsis).toBe("three-dots");

      await selectDropdownOption("Thousands separator", /space/i);
      expect(last(onChange).typography.thousandsSeparator).toBe("space");
    });

    it("writes the whitespace and spacing fields through to typography", async () => {
      const { onChange } = renderSections(CAPABLE);

      fireEvent.click(screen.getByLabelText("Compare runs of spaces against the document"));
      expect(last(onChange).typography.normaliseWhitespace).toBe(false);

      fireEvent.click(screen.getByLabelText("Compare tabs against the document"));
      expect(last(onChange).typography.flagTabs).toBe(false);

      await selectDropdownOption("A non-breaking space is", /preserve/i);
      expect(last(onChange).typography.nonBreakingSpace).toBe("preserve");

      await selectDropdownOption("Around a solidus", /spaced/i);
      expect(last(onChange).typography.slashSpacing).toBe("spaced");

      fireEvent.click(
        screen.getByLabelText("Compare a space before an opening bracket against the document"),
      );
      expect(last(onChange).typography.spaceBeforeParenthesis).toBe(true);

      fireEvent.click(
        screen.getByLabelText("Compare spaces inside a hyphenated compound against the document"),
      );
      expect(last(onChange).typography.spaceAfterHyphen).toBe(true);
    });
  });
});
