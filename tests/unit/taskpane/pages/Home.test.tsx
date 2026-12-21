import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Home from "../../../../src/taskpane/pages/Home";
import type { HomeState } from "../../../../src/taskpane/pages/homeState";
import type { SetupItem, SetupStatus } from "../../../../src/taskpane/setupStatus";

const ITEMS: readonly SetupItem[] = [
  {
    id: "deterministicProfile",
    label: "Style profile",
    ready: false,
    blocked: "Style review is unavailable until a style profile exists.",
    destination: "profile",
    control: "Style profile → Save draft",
  },
  {
    id: "semanticProfile",
    label: "Tone profile",
    ready: false,
    blocked: "Tone review needs a tone profile; create or learn one.",
    destination: "semantic-style",
    control: "Tone profile → Create empty profile",
  },
  {
    id: "llmProvider",
    label: "AI provider",
    ready: false,
    blocked: "Tone and Substance reviews are unavailable until an AI provider is connected.",
    destination: "llm-settings",
    control: "LLM Settings → General LLM → Connect OpenRouter",
  },
];

function setup(readyIds: readonly SetupItem["id"][] = []): SetupStatus {
  const items = ITEMS.map((item) => {
    const ready = readyIds.includes(item.id);
    return { ...item, ready, blocked: ready ? null : item.blocked };
  });
  return { items, complete: items.every((item) => item.ready), blocksScanning: !items[0]?.ready };
}

function state(overrides: Partial<HomeState> = {}): HomeState {
  return {
    setup: setup(),
    deterministic: null,
    semantic: null,
    consistency: null,
    activeDeterministicProfile: null,
    activeSemanticProfile: null,
    ...overrides,
  };
}

describe("Home", () => {
  it("leads with Review document and offers Review selection as the secondary action", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Home state={state()} onNavigate={onNavigate} />);

    await user.click(screen.getByRole("button", { name: "Review document" }));
    await user.click(screen.getByRole("button", { name: "Review selection" }));
    expect(onNavigate.mock.calls.map(([destination]) => destination)).toEqual([
      "workspace",
      "semantic-review",
    ]);
  });

  it("renders the three lens lines with descriptions, status, guidance and one action", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 2, name: "Style" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Tone" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Substance" })).toBeInTheDocument();
    expect(screen.getByText("How it is written")).toBeInTheDocument();
    expect(screen.getByText("How it sounds")).toBeInTheDocument();
    expect(screen.getByText("What it says")).toBeInTheDocument();

    const style = within(screen.getByLabelText("Style"));
    expect(style.getByText("Unavailable")).toBeInTheDocument();
    expect(style.getByText("No style profile yet")).toBeInTheDocument();
    expect(style.getByRole("button", { name: "Choose style" })).toBeEnabled();

    const tone = within(screen.getByLabelText("Tone"));
    expect(tone.getByText("Unavailable")).toBeInTheDocument();
    expect(tone.getByText("No tone profile yet")).toBeInTheDocument();
    expect(tone.getByRole("button", { name: "Create tone profile" })).toBeEnabled();

    const substance = within(screen.getByLabelText("Substance"));
    expect(substance.getByText("Not checked")).toBeInTheDocument();
    expect(substance.getByText("No substance review yet")).toBeInTheDocument();
    expect(substance.getByRole("button", { name: "Run Substance check" })).toBeEnabled();
  });

  it("lists only the blockers for the chosen action, not every optional feature", () => {
    render(<Home state={state()} onNavigate={vi.fn()} />);

    expect(screen.getByRole("heading", { level: 2, name: "Complete setup" })).toBeInTheDocument();
    expect(
      screen.getByText("Style review is unavailable until a style profile exists."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save draft: Style profile" })).toBeInTheDocument();
    expect(screen.queryByText("Tone review needs a tone profile; create or learn one.")).toBeNull();
    expect(
      screen.queryByText(
        "Tone and Substance reviews are unavailable until an AI provider is connected.",
      ),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Create empty profile: Tone profile" })).toBeNull();
  });

  it("hides the setup card when the chosen action is not blocked", () => {
    render(<Home state={state({ setup: setup(["deterministicProfile"]) })} onNavigate={vi.fn()} />);

    expect(screen.queryByRole("heading", { name: "Complete setup" })).toBeNull();
  });

  it("sends the blocking row to the page it names", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Home state={state()} onNavigate={onNavigate} />);

    await user.click(screen.getByRole("button", { name: "Save draft: Style profile" }));
    expect(onNavigate).toHaveBeenCalledWith("profile");
  });

  it("names each lens action's own destination", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Home state={state()} onNavigate={onNavigate} />);

    await user.click(screen.getByRole("button", { name: "Choose style" }));
    await user.click(screen.getByRole("button", { name: "Create tone profile" }));
    await user.click(screen.getByRole("button", { name: "Run Substance check" }));
    expect(onNavigate.mock.calls.map(([destination]) => destination)).toEqual([
      "profile",
      "semantic-style",
      "consistency",
    ]);
  });

  it("shows the profile labels and enabled review actions once profiles and a report exist", () => {
    render(
      <Home
        state={state({
          setup: setup(["deterministicProfile", "semanticProfile", "llmProvider"]),
          activeDeterministicProfile: { name: "House Style", revision: 3 },
          activeSemanticProfile: { name: "Tone Profile", revision: 1 },
          semantic: { heldChars: 42, preservationRefused: false },
          consistency: { issues: [], finishedAt: "2026-10-09T10:01:00Z" },
        } as unknown as Partial<HomeState>)}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getByText("House Style r3")).toBeInTheDocument();
    expect(screen.getByText("Tone Profile r1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View Substance" })).toBeEnabled();
    expect(screen.queryByRole("heading", { name: "Complete setup" })).toBeNull();
  });

  it("pairs the attention line with the review it is about", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <Home
        state={state({
          setup: setup(["deterministicProfile", "semanticProfile", "llmProvider"]),
          deterministic: {
            phase: "stale",
            stale: true,
            findings: [],
          } as unknown as HomeState["deterministic"],
          activeDeterministicProfile: { name: "House Style", revision: 3 },
        })}
        onNavigate={onNavigate}
      />,
    );

    expect(screen.getByText("Report changed since last review")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Run review again" }));
    expect(onNavigate).toHaveBeenCalledWith("review");
  });
});
