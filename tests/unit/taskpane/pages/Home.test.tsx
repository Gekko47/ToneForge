import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Home from "../../../../src/taskpane/pages/Home";
import type { HomeState } from "../../../../src/taskpane/pages/homeState";
import type { SetupItem, SetupStatus } from "../../../../src/taskpane/setupStatus";

const ITEMS: readonly SetupItem[] = [
  {
    id: "deterministicProfile",
    label: "Deterministic style profile",
    ready: false,
    blocked: "Scanning this document and applying corrections are unavailable until one exists.",
    destination: "profile",
    control: "Deterministic Style Profile → Save draft",
  },
  {
    id: "semanticProfile",
    label: "Semantic style profile",
    ready: false,
    blocked: "Semantic Review is unavailable until one exists.",
    destination: "semantic-style",
    control: "Semantic Style → Create empty profile",
  },
  {
    id: "llmProvider",
    label: "AI provider",
    ready: false,
    blocked:
      "The consistency check and semantic review are unavailable until a provider is connected.",
    destination: "llm-settings",
    control: "LLM Settings → Connect a provider",
  },
];

function setup(complete: boolean): SetupStatus {
  const items = ITEMS.map((item) => ({
    ...item,
    ready: complete,
    blocked: complete ? null : item.blocked,
  }));
  return { items, complete, blocksScanning: !complete };
}

function state(overrides: Partial<HomeState> = {}): HomeState {
  return {
    setup: setup(false),
    deterministic: null,
    semantic: null,
    consistency: null,
    activeDeterministicProfile: null,
    activeSemanticProfile: null,
    ...overrides,
  };
}

describe("Home", () => {
  it("names the page and the control on every blocking row", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    expect(
      screen.getByRole("button", { name: "Save draft: Deterministic Style Profile" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Create empty profile: Semantic Style" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect a provider: LLM Settings" })).toBeTruthy();
    // "Set up ..." named an act, not the control the user had to press.
    expect(screen.queryByRole("button", { name: /^Set up / })).toBeNull();
  });

  it("sends each row to its own destination rather than to a fixed page", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Home state={state()} onNavigate={onNavigate} />);

    await user.click(
      screen.getByRole("button", { name: "Save draft: Deterministic Style Profile" }),
    );
    await user.click(screen.getByRole("button", { name: "Create empty profile: Semantic Style" }));
    await user.click(screen.getByRole("button", { name: "Connect a provider: LLM Settings" }));

    expect(onNavigate.mock.calls.map(([destination]) => destination)).toEqual([
      "profile",
      "semantic-style",
      "llm-settings",
    ]);
  });

  it("states a configured page with the cards only, and no second status pill", () => {
    /*
     * The header marker strip is the pane's one status signal (PaneHeader). A
     * pill here stated the same fact a second time, lower down the page, where it
     * read as a separate opinion rather than the same one.
     */
    render(<Home state={state({ setup: setup(true) })} onNavigate={vi.fn()} />);

    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Complete setup" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Save draft/ })).toBeNull();
  });

  it("shows the setup card, and nothing that claims the page is configured", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Complete setup" })).toBeTruthy();
    expect(screen.queryByText("Ready")).toBeNull();
  });

  it("offers the same Choose style action on both empty review cards", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Home state={state()} onNavigate={onNavigate} />);

    // The same label, the same enabled state, and each card's own destination.
    const choose = screen.getAllByRole("button", { name: "Choose style" });
    expect(choose).toHaveLength(2);
    choose.forEach((button) => expect(button).toBeEnabled());

    await user.click(choose[0] as HTMLElement);
    await user.click(choose[1] as HTMLElement);
    expect(onNavigate.mock.calls.map(([destination]) => destination)).toEqual([
      "profile",
      "semantic-style",
    ]);
  });

  it("gives both empty cards the same status and guidance shape", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    const deterministic = within(screen.getByLabelText("deterministic"));
    const semantic = within(screen.getByLabelText("semantic"));
    // One status word, one line naming the style that is missing — on both cards.
    expect(deterministic.getByText("Unavailable")).toBeTruthy();
    expect(semantic.getByText("Unavailable")).toBeTruthy();
    expect(deterministic.getByText("No active Deterministic Style")).toBeTruthy();
    expect(semantic.getByText("No active Semantic Style")).toBeTruthy();
  });

  it("holds both metadata lines open, so every card has the same rhythm", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    /*
     * The consistency card has neither a profile line nor a metadata line, so
     * both render as placeholders. Keeping the two line boxes open is what puts
     * its footer at the same offset as the two cards above it — the equal-height
     * rule, expressed as line count rather than a pixel minimum.
     */
    const placeholders = within(screen.getByLabelText("consistency")).getAllByText(
      (_content, element) => element?.textContent === "\u00A0",
    );
    expect(placeholders).toHaveLength(2);
  });

  it("pairs the attention line with the review it is about", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <Home
        state={state({
          setup: setup(true),
          deterministic: {
            phase: "stale",
            stale: true,
            findings: [],
          } as unknown as HomeState["deterministic"],
          activeDeterministicProfile: { name: "House", revision: 3 },
        })}
        onNavigate={onNavigate}
      />,
    );

    expect(screen.getByText("Report changed since last deterministic review")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Run review again" }));
    expect(onNavigate).toHaveBeenCalledWith("review");
  });
});
