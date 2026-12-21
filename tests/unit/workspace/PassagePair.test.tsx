import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import PassagePair from "../../../src/taskpane/workspace/components/PassagePair";
import { samplePassages } from "../../fixtures/reviewItems";

describe("PassagePair", () => {
  it("renders nothing when the item carries no passage", () => {
    const { container } = render(<PassagePair passages={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows this passage and what it is compared with, in that order", () => {
    render(<PassagePair passages={samplePassages()} />);

    const thisHeading = screen.getByText("This passage");
    const comparedHeading = screen.getByText("Compared with");
    expect(
      thisHeading.compareDocumentPosition(comparedHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText(/Section 5.2, paragraph 1/)).toBeInTheDocument();
    expect(screen.getByText(/Section 5.2, paragraph 1/)).toHaveTextContent("Section 5.2");
    expect(
      screen.getByText("The summary states this more firmly than section 5.2."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Most claims in this section use qualifying words."),
    ).toBeInTheDocument();
  });

  it("labels an other-role passage", () => {
    render(
      <PassagePair
        passages={[
          {
            role: "other",
            label: "Section 3",
            excerpt: "Another statement.",
            locator: { section: "3" },
          },
        ]}
      />,
    );
    expect(screen.getByText("Other passage")).toBeInTheDocument();
    expect(screen.getByText("Another statement.")).toBeInTheDocument();
  });

  it("stacks the two columns below 360 px", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/taskpane/workspace/components/PassagePair.tsx"),
      "utf8",
    );
    expect(source).toMatch(/@media \(max-width: 359px\)/);
    expect(source).toContain("gridTemplateColumns");
  });
});
