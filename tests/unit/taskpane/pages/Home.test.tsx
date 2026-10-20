import { render, screen } from "@testing-library/react";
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
    control: "Deterministic Style Profile → Save profile",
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
      screen.getByRole("button", { name: "Save profile: Deterministic Style Profile" }),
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
      screen.getByRole("button", { name: "Save profile: Deterministic Style Profile" }),
    );
    await user.click(screen.getByRole("button", { name: "Create empty profile: Semantic Style" }));
    await user.click(screen.getByRole("button", { name: "Connect a provider: LLM Settings" }));

    expect(onNavigate.mock.calls.map(([destination]) => destination)).toEqual([
      "profile",
      "semantic-style",
      "llm-settings",
    ]);
  });

  it("states a ready page with one pill, and no setup card", () => {
    render(<Home state={state({ setup: setup(true) })} onNavigate={vi.fn()} />);

    expect(screen.getByText("Ready")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Complete setup" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Save profile/ })).toBeNull();
  });

  it("does not claim the page is ready while something is missing", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.getByRole("heading", { name: "Complete setup" })).toBeTruthy();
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
