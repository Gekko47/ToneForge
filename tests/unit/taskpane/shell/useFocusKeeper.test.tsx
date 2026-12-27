import React, { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useFocusKeeper } from "../../../../src/taskpane/shell/useFocusKeeper";

function Page({ claim = false }: { claim?: boolean }): React.ReactNode {
  useFocusKeeper();
  const [tip, setTip] = useState(true);
  return (
    <main>
      <button>Menu</button>
      <div>
        {tip ? (
          <section>
            <button
              onClick={() => {
                setTip(false);
                if (claim) document.getElementById("claimed")?.focus();
              }}
            >
              Got it
            </button>
          </section>
        ) : null}
        <button disabled>Not ready</button>
        <button>Next</button>
        <button id="claimed">Claimed</button>
      </div>
    </main>
  );
}

describe("keeping focus on the page", () => {
  it("moves to the nearest control left when the pressed one goes", async () => {
    render(<Page />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toHaveFocus());
  });

  it("leaves focus alone when something has already placed it", async () => {
    render(<Page claim />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Got it" }));
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(screen.getByRole("button", { name: "Claimed" })).toHaveFocus();
  });

  it("does not pull focus back after a press on plain text", async () => {
    render(<Page />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Next" }));
    (document.activeElement as HTMLElement).blur();
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(document.body).toHaveFocus();
  });
});
