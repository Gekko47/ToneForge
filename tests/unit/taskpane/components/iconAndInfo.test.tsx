/** Icon buttons say what they are, and an explanation opens without a mouse (UX-W3, UX-W4). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Field, Input } from "@fluentui/react-components";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { explained, IconButton } from "../../../../src/taskpane/components/common";
import { FluentV9Provider } from "../../../../src/taskpane/theme/FluentV9Provider";

const show = (node: React.ReactNode) => render(<FluentV9Provider>{node}</FluentV9Provider>);

describe("an icon button", () => {
  it("shows its spoken name when reached by keyboard", async () => {
    show(<IconButton name="Next finding" icon={<span />} />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Next finding" })).toHaveFocus();
    expect(await screen.findByRole("tooltip", { hidden: true })).toHaveTextContent("Next finding");
  });

  it("is the only way an icon stands alone", () => {
    const root = "src/taskpane";
    const bare = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith("IconButton.tsx"))
      .filter((file) =>
        /<Button\b(?:[^<>{}]|\{(?:[^{}]|\{[^{}]*\})*\}|=>)*\bicon=(?:[^<>{}]|\{(?:[^{}]|\{[^{}]*\})*\}|=>)*\/>/.test(
          readFileSync(join(root, file), "utf8"),
        ),
      );
    expect(bare).toEqual([]);
  });
});

describe("an explained field", () => {
  it("keeps its own name, and opens the explanation by keyboard", async () => {
    show(
      <Field label={explained("Ranges", "What joins the two ends of a range.")}>
        <Input />
      </Field>,
    );
    expect(screen.getByRole("textbox", { name: "Ranges" })).toBeInTheDocument();
    expect(screen.queryByText(/What joins/)).not.toBeInTheDocument();
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByText(/What joins/)).toBeInTheDocument();
  });
});
