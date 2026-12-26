import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadProfileRecord, loadState } from "../../../../src/core/state/index";
import { editableProfile } from "../../../../src/core/domain/ProfileRecord";
import ProfileEditor from "../../../../src/taskpane/components/ProfileEditor";

const START = "Start from UK expert report";

function activeProfile() {
  const id = loadState().activeProfileId;
  const record = id ? loadProfileRecord(id) : null;
  return record ? editableProfile(record) : null;
}

describe("starting from the UK expert report profile", () => {
  beforeEach(() => localStorage.clear());

  it("creates, saves and uses the profile in one press", async () => {
    render(<ProfileEditor />);
    await userEvent.click(screen.getByRole("button", { name: START }));

    const profile = activeProfile();
    expect(profile?.name).toBe("UK expert report");
    expect(profile?.language.locale).toBe("en-GB");
    expect(profile?.language.currency.magnitude).toBe("asWritten");
    expect(screen.getByLabelText(/Profile name/)).toHaveValue("UK expert report");
    expect(screen.getByTestId("profile-editor-success")).toHaveTextContent("Profile saved.");
  });

  it("asks before dropping unsaved edits, and keeps them on Cancel", async () => {
    render(<ProfileEditor />);
    const name = screen.getByLabelText(/Profile name/);
    await userEvent.type(name, " mine");
    await userEvent.click(screen.getByRole("button", { name: START }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(activeProfile()).toBeNull();
    expect((name as HTMLInputElement).value).toContain("mine");
  });
});
