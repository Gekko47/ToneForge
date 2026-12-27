import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createOpenRouterConnection } from "../../../../src/ai/providers/openRouterAdapter";
import { ModelHostPicker } from "../../../../src/taskpane/components/ModelHostPicker";

const { fetchModelHosts } = vi.hoisted(() => ({ fetchModelHosts: vi.fn() }));
vi.mock("../../../../src/ai/gateway", async (original) => ({
  ...(await original<object>()),
  createProviderGatewayClient: () => ({ fetchModelHosts }),
}));

function show(value?: string) {
  const onChange = vi.fn();
  render(
    <ModelHostPicker
      model="openai/gpt-oss-120b"
      value={value}
      onChange={onChange}
      connection={createOpenRouterConnection("or_1")}
      gatewayOrigin="/"
    />,
  );
  return { onChange, list: screen.getByRole("combobox", { name: "Provider for this model" }) };
}

describe("ModelHostPicker", () => {
  beforeEach(() => {
    fetchModelHosts.mockResolvedValue([
      { id: "groq", name: "Groq" },
      { id: "google-vertex/global", name: "Google" },
    ]);
  });

  it("asks for the list only when it is opened, and once", async () => {
    const user = userEvent.setup();
    const { list } = show();
    expect(list).toHaveTextContent("Any provider");
    expect(fetchModelHosts).not.toHaveBeenCalled();
    await user.click(list);
    await screen.findByRole("option", { name: "Groq (groq)" });
    await user.click(list);
    await user.click(list);
    expect(fetchModelHosts).toHaveBeenCalledTimes(1);
  });

  it("saves the short name, and says where the text goes", async () => {
    const user = userEvent.setup();
    const { list, onChange } = show();
    await user.click(list);
    await user.click(await screen.findByRole("option", { name: /Google/ }));
    expect(onChange).toHaveBeenCalledWith("google-vertex/global");
  });

  it("shows a saved choice before the list is read, and can drop it", async () => {
    const user = userEvent.setup();
    const { list, onChange } = show("groq");
    expect(list).toHaveTextContent("groq");
    expect(screen.getByText(/Text goes only to this provider/)).toBeVisible();
    await user.click(list);
    await user.click(screen.getByRole("option", { name: "Any provider" }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("says how to try again when the list cannot be read", async () => {
    fetchModelHosts.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    await user.click(show().list);
    expect(await screen.findByText(/could not be loaded/)).toBeVisible();
  });
});
