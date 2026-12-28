/** The requirements checklist and the earlier report on screen (SB-18, SB-22, ADR-0190). */
import React, { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as LoggerModule from "../../../src/shared/utils/logger";
import { loadState } from "../../../src/core/state/persistence";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import ListSheet from "../../../src/taskpane/workspace/components/ListSheets";
import { useReportSheets } from "../../../src/taskpane/workspace/useReportSheets";
import { REQUIRED } from "../../fixtures/requiredContents";
import { inventedStructure } from "../../helpers/inventedTone";
import { installPaneHost, removePaneHost } from "../../helpers/paneHost";
import { p, t, word, zip } from "../../helpers/wordFile";

const mocks = vi.hoisted(() => ({ goToFinding: vi.fn(), logged: [] as unknown[] }));
vi.mock("../../../src/taskpane/findingNavigation", () => ({
  goToFinding: mocks.goToFinding,
  goToNote: vi.fn(),
}));
vi.mock("../../../src/shared/utils/logger", async (importOriginal) => {
  const { logger } = await importOriginal<typeof LoggerModule>();
  const log = (...said: unknown[]): void => void mocks.logged.push(said);
  return { logger: { ...logger, debug: log, info: log, warn: log, error: log } };
});

const structure = inventedStructure([
  ...Object.entries(REQUIRED).flatMap(([id, lines]) => (id === "duty" ? [] : lines)),
  "# Opinion",
  "The late steel delayed the roof by 57 days.",
]);

const connect = vi.fn();
function Sheets({ kind }: { kind: "requirements" | "earlier" }): React.ReactNode {
  const [store] = useState(createWorkspaceStore);
  const { sheets, links } = useReportSheets(
    { structure },
    null,
    store,
    { sheet: kind },
    {
      onOutcome: vi.fn(),
      onConnect: connect,
      rescan: vi.fn(),
    },
  );
  return (
    <AnnouncementProvider>
      <p>{links.map(({ kind: name, count }) => `${name}=${count ?? "none"}`).join(" ")}</p>
      <ListSheet
        kind={kind}
        onBack={vi.fn()}
        checked={{ facts: [], coverage: [] }}
        explained={[]}
        documentStyle={{ rows: [], onSelect: vi.fn() }}
        report={sheets}
        refusal={null}
        minor={null}
      />
    </AnnouncementProvider>
  );
}

beforeEach(() => {
  mocks.logged.length = 0;
  mocks.goToFinding.mockResolvedValue({ refused: false });
});

/** The choice is kept between tests, as it is between reviews. */
async function choose(user: ReturnType<typeof userEvent.setup>, names: RegExp): Promise<void> {
  for (const box of screen.getAllByRole<HTMLInputElement>("checkbox", { name: names })) {
    if (!box.checked) await user.click(box);
  }
}

describe("report requirements", () => {
  it("asks which rules apply, keeps the choice, and names what is not found", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Sheets kind="requirements" />);
    expect(screen.queryByText(/not found/i)).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: /^Practice Direction 35/ }));

    const toCheck = screen.getByRole("region", { name: "To check" });
    expect(within(toCheck).getAllByRole("listitem")).toHaveLength(1);
    expect(toCheck).toHaveTextContent(/duty to the court.*Not found.*3\.2\(9\)\(a\)/);
    expect(screen.getByText(/requirements=1/)).toBeInTheDocument();
    expect(loadState().settings.reportRules).toEqual(["pd35"]);

    unmount();
    render(<Sheets kind="requirements" />);
    expect(screen.getByRole("checkbox", { name: /^Practice Direction 35/ })).toBeChecked();
  });

  it("opens the passage, and lets the author correct a row either way", async () => {
    const user = userEvent.setup();
    render(<Sheets kind="requirements" />);
    await choose(user, /^Practice Direction 35/);
    await user.click(screen.getByRole("button", { name: "Go to: Addressed to the court" }));
    expect(mocks.goToFinding.mock.calls[0]?.[0].actual).toBe(
      "This report is addressed to the Court.",
    );

    await user.click(screen.getByRole("button", { name: /^It is there: That you understand/ }));
    expect(screen.queryByRole("region", { name: "To check" })).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "This is not it: Addressed to the court" }),
    );
    expect(screen.getByRole("region", { name: "To check" })).toHaveTextContent(
      /Addressed to the court.*Not found, marked by you/,
    );
  });

  it("never says that the report complies", async () => {
    const user = userEvent.setup();
    const { container } = render(<Sheets kind="requirements" />);
    await choose(user, /./);
    expect(container).not.toHaveTextContent(/complian|satisf|\bpass(?:ed|es)?\b/i);
    expect(container).toHaveTextContent(/does not show that the report meets the rules/);
  });
});

describe("comparing with an earlier report", () => {
  const fileOf = (name: string, ...lines: string[]): File => {
    const bytes = zip(word(lines.map((line) => p(t(line))).join("")));
    const file = new File([bytes], name);
    // jsdom has no File.arrayBuffer.
    return Object.assign(file, { arrayBuffer: async () => bytes });
  };
  const SECRET = "The late steel delayed the roof by 42 days.";
  const pick = (user: ReturnType<typeof userEvent.setup>, file: File) =>
    user.upload(screen.getByLabelText("Earlier report"), file);

  it("shows both passages, opens the present one, and asks if the change is explained", async () => {
    const user = userEvent.setup();
    render(<Sheets kind="earlier" />);
    await pick(
      user,
      fileOf("first.docx", SECRET, "I confirm that I am independent of both sides."),
    );
    expect(await screen.findByText("42 days, now 57 days")).toBeInTheDocument();
    expect(screen.getByText(SECRET)).toBeInTheDocument();
    expect(screen.getByText("Does your report explain this change?")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 sentences are the same in both.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Go to/ }));
    expect(mocks.goToFinding.mock.calls[0]?.[0].actual).toContain("57 days");
    await user.click(screen.getByRole("button", { name: /^It is explained/ }));
    expect(screen.queryByText("42 days, now 57 days")).toBeNull();
    expect(screen.getByText("1 marked by you as explained.")).toBeInTheDocument();
  });

  it("sends, saves and logs none of it, and keeps none after Remove or closing", async () => {
    const send = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    const { unmount } = render(<Sheets kind="earlier" />);
    await pick(user, fileOf("first.docx", SECRET));
    await screen.findByText(SECRET);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByText(SECRET)).toBeNull();

    await pick(user, fileOf("first.docx", SECRET));
    await screen.findByText(SECRET);
    const kept = (): string =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }, loadState(), mocks.logged]);
    expect(kept()).not.toMatch(/late steel|first\.docx/);
    unmount();
    expect(kept()).not.toMatch(/late steel|first\.docx/);
    expect(send).not.toHaveBeenCalled();
    render(<Sheets kind="earlier" />);
    expect(screen.queryByText(SECRET)).toBeNull();
  });

  it("drops the file when the pane is closed, though closing unloads nothing", async () => {
    const host = installPaneHost();
    render(<Sheets kind="earlier" />);
    await pick(userEvent.setup(), fileOf("first.docx", SECRET));
    await screen.findByText(SECRET);
    act(() => host.close());
    expect(screen.queryByText(SECRET)).toBeNull();
    expect(screen.queryByText(/first\.docx/)).toBeNull();
    removePaneHost();
  });

  it("says why a file cannot be used, and uses only the last one picked", async () => {
    const user = userEvent.setup();
    render(<Sheets kind="earlier" />);
    const bad = Object.assign(new File(["x"], "bad.docx"), {
      arrayBuffer: async () => new TextEncoder().encode("not a Word file").buffer,
    });
    await pick(user, bad);
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be read/);

    let finish: (bytes: ArrayBuffer) => void = () => undefined;
    const slow = Object.assign(new File(["x"], "slow.docx"), {
      arrayBuffer: () => new Promise<ArrayBuffer>((resolve) => (finish = resolve)),
    });
    await pick(user, slow);
    await pick(user, fileOf("second.docx", SECRET));
    await screen.findByText("Compared with second.docx");
    finish(zip(word(p(t("Something else entirely.")))));
    await waitFor(() => expect(screen.getByText("Compared with second.docx")).toBeInTheDocument());
  });
});
