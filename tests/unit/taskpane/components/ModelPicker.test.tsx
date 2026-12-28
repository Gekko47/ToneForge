import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { useState } from "react";
import ModelPicker from "../../../../src/taskpane/components/ModelPicker";
import { GatewayError } from "../../../../src/ai/gateway";
import {
  ModelCatalogSchema,
  ProviderConnectionSchema,
  type ModelCatalog,
  type ProviderConnection,
} from "../../../../src/core/domain/index";

/**
 * The picker's contract for a connection the gateway no longer knows.
 *
 * The gateway holds its connections for the life of its process, so a dev-server
 * restart leaves a persisted connection reference it cannot resolve. Every
 * connection-scoped route then answers 404. The picker must say "reconnect"
 * rather than offering a retry that can never succeed, and it must still allow
 * manual entry so a user who knows the model id is not blocked.
 */

const mocks = vi.hoisted(() => ({
  fetchModelCatalog: vi.fn(),
  loggerWarn: vi.fn(),
}));

vi.mock("../../../../src/ai/gateway", () => ({
  createProviderGatewayClient: () => ({
    fetchModelCatalog: mocks.fetchModelCatalog,
  }),
  SessionTokenStore: class {
    set(): void {}
    clear(): void {}
  },
  GatewayError: class extends Error {
    constructor(
      message: string,
      public readonly kind: string,
      public readonly retryable = false,
    ) {
      super(message);
    }
  },
}));

vi.mock("../../../../src/shared/utils/logger", () => ({
  logger: { info: vi.fn(), warn: mocks.loggerWarn, error: vi.fn() },
}));

function connection(): ProviderConnection {
  return ProviderConnectionSchema.parse({
    connectionId: "or_ea6a1b5ace07a542b77ba2fcc85735ff",
    provider: "openrouter",
    authMode: "brokerApiKey",
    status: "connected",
  });
}

function catalog(): ModelCatalog {
  return ModelCatalogSchema.parse({
    provider: "openrouter",
    connectionId: "or_ea6a1b5ace07a542b77ba2fcc85735ff",
    fetchedAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2099-01-01T00:00:00.000Z",
    models: [
      {
        id: "openai/gpt-4o-mini",
        displayName: "GPT-4o mini",
        description: "",
        contextWindow: 128_000,
        inputModalities: ["text"],
        outputModalities: ["text"],
        supportsStructuredOutput: true,
        supportsTools: true,
        supportsReasoning: false,
        deprecated: false,
      },
      {
        id: "anthropic/claude-3-haiku-20240307",
        displayName: "Claude 3 Haiku",
        description: "",
        contextWindow: 200_000,
        inputModalities: ["text"],
        outputModalities: ["text"],
        supportsStructuredOutput: true,
        supportsTools: true,
        supportsReasoning: false,
        deprecated: false,
      },
      {
        id: "google/gemini-1.5-flash",
        displayName: "Gemini 1.5 Flash",
        description: "",
        contextWindow: 1_000_000,
        inputModalities: ["text"],
        outputModalities: ["text"],
        supportsStructuredOutput: true,
        supportsTools: true,
        supportsReasoning: false,
        deprecated: false,
      },
    ],
  });
}

function renderPicker(props: Partial<ComponentProps<typeof ModelPicker>> = {}) {
  function Wrapper() {
    const [value, setValue] = useState("");
    return (
      <ModelPicker
        {...props}
        provider="openrouter"
        value={value}
        onChange={(...chosen) => {
          setValue(chosen[0]);
          props.onChange?.(...chosen);
        }}
        connection={connection()}
        gatewayOrigin={props.gatewayOrigin ?? "/"}
      />
    );
  }
  return render(<Wrapper />);
}

describe("ModelPicker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("offers the fetched catalog as a list", async () => {
    mocks.fetchModelCatalog.mockResolvedValue(catalog());
    renderPicker();

    await waitFor(() => expect(screen.getByTestId("model-picker-list")).toBeInTheDocument());
    expect(screen.getByText(/Choose one of 3/)).toBeInTheDocument();
  });

  it("filters the list by substring as the user types", async () => {
    mocks.fetchModelCatalog.mockResolvedValue(catalog());
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    renderPicker();

    await waitFor(() => expect(screen.getByTestId("model-picker-list")).toBeInTheDocument());
    const input = screen.getByRole("combobox") as HTMLInputElement;

    await user.type(input, "haiku");
    // The note describes the connection, not the current search, so it keeps
    // reporting the full catalog while the visible options narrow.
    await waitFor(() => expect(screen.getByText(/Claude 3 Haiku/i)).toBeInTheDocument());
    expect(screen.getByText(/3 available/)).toBeInTheDocument();
    expect(screen.queryByText(/Gemini 1\.5 Flash/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/GPT-4o mini/i)).not.toBeInTheDocument();

    await user.clear(input);
    await waitFor(() => expect(screen.getByText(/Gemini 1\.5 Flash/i)).toBeInTheDocument());
  });

  it("keeps the selected model visible instead of filtering it out", async () => {
    // Selecting an option sets `value` to the model id, not the display name.
    // Filtering only on the display name would then match nothing and the note
    // would read "0 model(s) available" for a model that is plainly selected.
    mocks.fetchModelCatalog.mockResolvedValue(catalog());
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    renderPicker();

    await waitFor(() => expect(screen.getByTestId("model-picker-list")).toBeInTheDocument());
    const input = screen.getByRole("combobox") as HTMLInputElement;

    await user.type(input, "openai/gpt-4o-mini");
    await waitFor(() => expect(screen.getByText(/GPT-4o mini/i)).toBeInTheDocument());
    expect(screen.getByText(/3 available/)).toBeInTheDocument();
    expect(screen.queryByText(/No models match your search/i)).not.toBeInTheDocument();
  });

  it("keeps non-matching typed values because the combobox is freeform", async () => {
    mocks.fetchModelCatalog.mockResolvedValue(catalog());
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderPicker({ onChange });

    await waitFor(() => expect(screen.getByTestId("model-picker-list")).toBeInTheDocument());
    const input = screen.getByRole("combobox") as HTMLInputElement;

    await user.type(input, "my-custom-model");
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith("my-custom-model"));
  });

  it("tells the user to reconnect when the gateway no longer knows the connection", async () => {
    // The exact failure the dev gateway reports after a restart: the persisted
    // connection reference survived, the in-memory credential did not.
    mocks.fetchModelCatalog.mockRejectedValue(
      new GatewayError("Gateway does not know this connection", "unknownConnection", false, 404),
    );
    renderPicker();

    await waitFor(() =>
      expect(screen.getByText(/this connection has expired/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/Disconnect, then connect again/i)).toBeInTheDocument();
    // Manual entry stays available: a user who knows the model id is not blocked.
    expect(screen.getByTestId("model-picker-manual")).toBeInTheDocument();
  });

  it("does not claim a reconnect is needed for an unrelated failure", async () => {
    mocks.fetchModelCatalog.mockRejectedValue(
      new GatewayError("Gateway server error 503", "serverError", true, 503),
    );
    renderPicker();

    await waitFor(() => expect(screen.getByTestId("model-picker-manual")).toBeInTheDocument());
    expect(screen.queryByText(/this connection has expired/i)).not.toBeInTheDocument();
  });

  it("clears the reconnect notice once a later fetch succeeds", async () => {
    mocks.fetchModelCatalog.mockRejectedValue(
      new GatewayError("Gateway does not know this connection", "unknownConnection", false, 404),
    );
    renderPicker();
    await waitFor(() =>
      expect(screen.getByText(/this connection has expired/i)).toBeInTheDocument(),
    );

    mocks.fetchModelCatalog.mockResolvedValue(catalog());
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Load model list/i }));

    await waitFor(() => expect(screen.getByTestId("model-picker-list")).toBeInTheDocument());
    expect(screen.queryByText(/this connection has expired/i)).not.toBeInTheDocument();
  });

  describe("tested and unsuitable models (AI-12)", () => {
    const tested = {
      ...catalog().models[0]!,
      id: "openai/gpt-oss-120b",
      displayName: "Zebra",
    };
    const noFormat = {
      ...catalog().models[0]!,
      id: "acme/free-text",
      displayName: "Free text",
      supportsStructuredOutput: false,
    };
    beforeEach(() => {
      mocks.fetchModelCatalog.mockResolvedValue({
        ...catalog(),
        models: [...catalog().models, tested, noFormat],
      });
    });

    it("puts only a model with a recorded run under Tested", async () => {
      const { default: userEvent } = await import("@testing-library/user-event");
      renderPicker();
      await userEvent.click(await screen.findByRole("combobox"));
      const [first, second] = screen.getAllByRole("group");
      expect(first).toHaveTextContent(/^Tested with ToneForgeZebra$/);
      expect(second).toHaveTextContent("GPT-4o mini");
      expect(second).not.toHaveTextContent("Zebra");
    });

    it("says plainly when a model cannot keep to the form ToneForge reads", async () => {
      const { default: userEvent } = await import("@testing-library/user-event");
      const user = userEvent.setup();
      renderPicker();
      const box = await screen.findByRole("combobox");
      await user.type(box, "openai/gpt-oss-120b");
      expect(screen.queryByText(/cannot promise answers/)).not.toBeInTheDocument();
      await user.clear(box);
      await user.type(box, "acme/free-text");
      expect(screen.getByText(/cannot promise answers/)).toBeInTheDocument();
    });
  });

  describe("decision models", () => {
    const jev = {
      ...catalog().models[0]!,
      id: "typesafe/jev",
      displayName: "Jev",
      outputModalities: ["decisions"],
    };
    beforeEach(() => {
      mocks.fetchModelCatalog.mockResolvedValue({
        ...catalog(),
        models: [...catalog().models, jev],
      });
    });

    it("are offered first for the second model, and marked when chosen", async () => {
      const { default: userEvent } = await import("@testing-library/user-event");
      const user = userEvent.setup();
      const onChange = vi.fn();
      renderPicker({ acceptsDecisionModels: true, onChange });
      await user.click(await screen.findByRole("combobox"));
      const groups = screen.getAllByRole("group");
      expect(groups[0]).toHaveTextContent("Decision models");
      expect(groups[0]).toHaveTextContent("Jev");
      expect(groups[1]).not.toHaveTextContent("Jev");
      await user.click(screen.getByRole("option", { name: "Jev" }));
      expect(onChange).toHaveBeenLastCalledWith("typesafe/jev", "decisions");
      await user.click(screen.getByRole("combobox"));
      await user.click(await screen.findByRole("option", { name: "GPT-4o mini" }));
      expect(onChange).toHaveBeenLastCalledWith("openai/gpt-4o-mini");
    });

    it("are not offered for the first model, and typing one says why", async () => {
      const { default: userEvent } = await import("@testing-library/user-event");
      const user = userEvent.setup();
      renderPicker();
      await user.click(await screen.findByRole("combobox"));
      expect(screen.queryByRole("option", { name: "Jev" })).not.toBeInTheDocument();
      await user.type(screen.getByRole("combobox"), "typesafe/jev");
      expect(screen.getByText(/only answers set questions/)).toBeInTheDocument();
    });
  });
});
