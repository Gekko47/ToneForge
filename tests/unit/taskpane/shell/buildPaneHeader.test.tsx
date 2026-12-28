import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { buildPaneHeader } from "@/taskpane/shell/buildPaneHeader";
import type { SetupStatus } from "@/taskpane/setupStatus";

const show = (profile: string | null, tone: string | null) =>
  render(
    <>
      {buildPaneHeader({
        page: "semantic-review",
        setup: { items: [] } as unknown as SetupStatus,
        profile: profile ? { name: profile, revision: 1 } : null,
        semanticProfile: tone ? { name: tone, revision: 1 } : null,
        workspace: null,
        onNavigate: vi.fn(),
      })}
    </>,
  );

it("names the profile in use on Selection when it holds no tone yet", () => {
  show("UK expert report", null);
  expect(screen.getByRole("button", { name: /UK expert report/ })).toBeInTheDocument();
  expect(screen.queryByText("Add a profile")).toBeNull();
});

it("offers a profile only when there is none", () => {
  show(null, null);
  expect(screen.getByText("Add a profile")).toBeInTheDocument();
});
