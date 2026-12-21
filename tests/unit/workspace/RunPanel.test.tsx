import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RunPanel from "../../../src/taskpane/workspace/components/RunPanel";
import {
  deriveRunPanelState,
  type RunPanelInput,
} from "../../../src/taskpane/workspace/runPanelModel";

const BASE: RunPanelInput = {
  consentGranted: false,
  providerConfigured: true,
  running: false,
  providerName: "openrouter",
  modelName: "gpt-test",
  wordCount: 12_400,
  allowedAt: "2026-12-19T10:00:00.000Z",
};

function renderPanel(
  input: Partial<RunPanelInput> = {},
  overrides: Partial<React.ComponentProps<typeof RunPanel>> = {},
) {
  const handlers = {
    onAllow: vi.fn(),
    onSend: vi.fn(),
    onConnect: vi.fn(),
    onManage: vi.fn(),
    onCancel: vi.fn(),
  };
  const props: React.ComponentProps<typeof RunPanel> = {
    feature: "consistencyReview",
    model: deriveRunPanelState({ ...BASE, ...input }),
    ...handlers,
    ...overrides,
  };
  return { ...render(<RunPanel {...props} />), handlers, props };
}

describe("RunPanel", () => {
  it("gathers consent inline when the persisted flag is off", async () => {
    const { handlers, container } = renderPanel();

    expect(screen.getByRole("region", { name: "AI run panel" })).toBeInTheDocument();
    expect(screen.getByText("Substance")).toBeInTheDocument();
    expect(screen.getByText(/Substance sends the whole document/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Send/ })).toBeNull();
    expect(screen.getByRole("switch", { name: "Allow" })).not.toBeChecked();
    expect(screen.queryByRole("checkbox")).toBeNull();

    await userEvent.click(screen.getByRole("switch", { name: "Allow" }));
    expect(handlers.onAllow).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toMatch(/unredacted/i);
  });

  it("exposes the next real step: Connect when no provider is configured", async () => {
    const { handlers } = renderPanel({ providerConfigured: false });

    await userEvent.click(screen.getByRole("button", { name: "Connect an AI provider" }));
    expect(handlers.onConnect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /Send/ })).toBeNull();
  });

  it("shows destination, size and disclosure before the affirmative Send", async () => {
    const { handlers } = renderPanel({ consentGranted: true });

    expect(screen.getByText("Allowed on 19 Dec 2026 ·", { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/To: openrouter · gpt-test · 12,400 words/)).toBeInTheDocument();
    expect(screen.getByText("Exact text is sent, nothing is stored.")).toBeInTheDocument();
    expect(
      screen.getByText("Body text only: headers, footers, notes and comments are left out."),
    ).toBeInTheDocument();
    expect(screen.getByText("Duration depends on the provider.")).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Allow" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Manage in Settings" }));
    expect(handlers.onManage).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Send 12,400 words and review" }));
    expect(handlers.onSend).toHaveBeenCalledTimes(1);
  });

  it("shows the injected progress surface while running and offers no Send", () => {
    const { handlers } = renderPanel(
      { consentGranted: true, running: true },
      { progress: <div data-testid="run-progress">Extracting claims…</div> },
    );

    expect(screen.getByTestId("run-progress")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Send/ })).toBeNull();

    renderPanel({ consentGranted: true, running: true });
    // The fallback cancel button is available when no progress slot is given.
    expect(screen.getAllByRole("button", { name: "Cancel review" }).length).toBeGreaterThan(0);
    void handlers;
  });

  it("keeps keyboard focus on the inline switch and uses no banned vocabulary", async () => {
    const { container } = renderPanel();
    await userEvent.tab();
    const focused = document.activeElement;
    expect(focused).toBe(screen.getByRole("switch", { name: "Allow" }));
    await userEvent.keyboard(" ");
    expect(screen.getByRole("switch", { name: "Allow" })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(
      /deterministic|semantic|baseline|dimension|adjudication|fingerprint|cluster|\bC(?:10|[1-9])\b|\bE-[A-Z]|\bD-[A-Z]|unredacted/i,
    );
  });

  it("never renders a disabled Send without a visible reason", () => {
    renderPanel({ consentGranted: true, wordCount: null });

    expect(screen.getByRole("button", { name: "Send and review" })).toBeDisabled();
    expect(screen.getByText("Measuring the document…")).toBeInTheDocument();
  });
});
