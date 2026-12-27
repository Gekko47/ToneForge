/** The Profile page: what is pressed, what reviews then use, and where focus lands. */
import React from "react";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createExpertReportProfile } from "../../../../src/core/domain/expertReportProfile";
import { withTone } from "../../../../src/core/domain/profileHalves";
import { effectiveProfile } from "../../../../src/core/domain/ProfileRecord";
import { createEmptySemanticStyleProfile } from "../../../../src/core/domain/SemanticStyleProfile";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import { loadState, saveState } from "../../../../src/core/state";
import { selectActiveRecord } from "../../../../src/core/state/profileSelectors";
import { learnStyleDraft } from "../../../../src/style/learnStyle";
import ProfilePage, { type ProfileTab } from "../../../../src/taskpane/profile/ProfilePage";
import type { ProfileNotice } from "../../../../src/taskpane/profile/useOutcome";
import { createAndUse } from "../../../../src/taskpane/profile/profileActions";
import { isGeneralRoleConfigured } from "../../../../src/taskpane/settings/providerComposition";
import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";
import { renderWithFluent } from "../../../helpers/fluentV9";

vi.mock("../../../../src/style/learnStyle", () => ({ learnStyleDraft: vi.fn() }));
vi.mock("../../../../src/taskpane/settings/providerComposition", async (original) => ({
  ...(await original<object>()),
  isGeneralRoleConfigured: vi.fn(),
  generalRegistryFromState: vi.fn(() => ({})),
}));

const notices: string[] = [];

function Page({ tab }: { tab: ProfileTab }): React.ReactNode {
  const [notice, setNotice] = React.useState<ProfileNotice | null>(null);
  return (
    <ProfilePage
      tab={tab}
      onOpenSettings={vi.fn()}
      onOpenStyle={vi.fn()}
      notice={notice}
      onNotice={(next) => {
        notices.push(next.text);
        setNotice(next);
      }}
    />
  );
}

function show(tab: ProfileTab = "style"): ReturnType<typeof renderWithFluent> {
  return renderWithFluent(<Page tab={tab} />);
}

/** What a review would be judged against at this moment. */
function reviewed(): StyleProfile {
  return effectiveProfile(selectActiveRecord(loadState())!)!;
}

const press = (name: string | RegExp): Promise<void> =>
  userEvent.click(screen.getByRole("button", { name }));

async function menu(item: string): Promise<void> {
  await press("Profile options");
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

async function chooseEnglish(name: string): Promise<void> {
  await press(/^Spelling/);
  await userEvent.click(screen.getByLabelText("English"));
  await userEvent.click(await screen.findByRole("option", { name }));
}

/** Word's own settings, which are read before the browser's. */
function roaming(): { set: (key: string, value: unknown) => void } {
  const host = globalThis as unknown as {
    Office: { roamingSettings: ReturnType<typeof roaming> };
  };
  return host.Office.roamingSettings;
}

const inUse = (): HTMLElement => screen.getByRole("combobox", { name: "Profile in use" });

beforeEach(() => {
  window.localStorage.clear();
  __resetPersistedStore();
  notices.length = 0;
  vi.mocked(isGeneralRoleConfigured).mockReturnValue(true);
});

describe("starting a profile (UX-P2)", () => {
  it("works after one press, with no typing", async () => {
    show();
    await press("UK expert report");
    expect(reviewed().name).toBe("UK expert report");
    expect(reviewed().language.locale).toBe("en-GB");
    expect(notices).toEqual(["UK expert report is in use."]);
    await waitFor(() => expect(inUse()).toHaveFocus());
  });

  it("learns from pasted text on the computer, and uses only what is kept", async () => {
    show();
    await press("Learn from a sample");
    fireEvent.change(screen.getByLabelText("Paste some of your writing"), {
      target: {
        value:
          "It weighed 10kg, or 5 %.\nIt weighed 12kg, or 6 %.\nIt weighed 14kg, or 7 %, in all.",
      },
    });
    await press("Use this text");
    const list = screen.getByRole("list", { name: "What was learned" });
    expect(within(list).getAllByRole("checkbox")).toHaveLength(2);
    await userEvent.click(within(list).getByRole("checkbox", { name: /^Unit spacing/ }));
    await press("Use these 1");

    expect(reviewed().name).toBe("My style");
    expect(JSON.stringify(reviewed().language)).toContain('"percentageSpacing":"space"');
    expect(reviewed().language.units).toEqual(createEmptyProfile("My style").language.units);
    expect(learnStyleDraft).not.toHaveBeenCalled();
  });
});

describe("changing a profile (UX-P4, P6 to P9)", () => {
  beforeEach(() => {
    createAndUse("House", withTone(createExpertReportProfile(), createEmptySemanticStyleProfile()));
    __resetPersistedStore();
  });

  it("keeps a change away from reviews until Use now", async () => {
    show();
    await chooseEnglish("American");
    expect(screen.getByText("1 change")).toBeInTheDocument();
    expect(reviewed().language.locale).toBe("en-GB");

    await press("Use now");
    expect(reviewed().language.locale).toBe("en-US");
    expect(screen.queryByRole("button", { name: "Use now" })).toBeNull();
    expect(notices.at(-1)).toBe("Your changes are in use.");
  });

  it("keeps the change as a draft when the page is left, and shows it on return", async () => {
    const { unmount } = show();
    await chooseEnglish("American");
    unmount();
    expect(reviewed().language.locale).toBe("en-GB");
    show();
    expect(screen.getByRole("button", { name: /^Spelling/ })).toHaveAccessibleName(/American/);
    expect(screen.getByRole("button", { name: "Use now" })).toBeEnabled();
  });

  it("goes back to the row it was opened from", async () => {
    show();
    await press(/^Lists/);
    expect(screen.queryByRole("combobox", { name: "Profile in use" })).toBeNull();
    await press("Profile");
    expect(screen.getByRole("button", { name: /^Lists/ })).toHaveFocus();
  });

  it("undoes to what is in use", async () => {
    show();
    await chooseEnglish("American");
    await press("Undo");
    expect(screen.getByLabelText("English")).toHaveTextContent("British");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(reviewed().language.locale).toBe("en-GB");
  });

  it("goes back to an earlier version from one list", async () => {
    show();
    await chooseEnglish("American");
    await press("Use now");
    await press("Profile");
    await menu("History");
    const versions = screen.getByRole("list", { name: /Versions/ });
    expect(within(versions).getAllByText("In use")).toHaveLength(1);
    await press(/^Go back to this version/);
    expect(reviewed().language.locale).toBe("en-GB");
  });

  it("copies, renames and deletes, and never leaves two of one name", async () => {
    show();
    await menu("Copy");
    const copy = inUse().textContent!;
    expect(copy).not.toBe("House");

    await menu("Rename");
    const name = screen.getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "House");
    await press("Rename");
    expect(screen.getByText("Another profile has this name.")).toBeInTheDocument();
    await userEvent.type(name, " two");
    await press("Rename");
    expect(inUse()).toHaveTextContent("House two");

    await menu("Delete");
    await userEvent.click(await screen.findByRole("button", { name: "Delete profile" }));
    await waitFor(() => expect(inUse()).toHaveTextContent("House"));
    expect(Object.values(loadState().profileRecords).map((record) => record.name)).toEqual([
      "House",
    ]);
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it("changes nothing when a delete is refused", async () => {
    show();
    await menu("Delete");
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    // The page is hidden from assistive technology until the dialog has closed.
    await waitFor(() => expect(inUse()).toHaveTextContent("House"));
  });

  it("shows the same picker on every tab", () => {
    for (const tab of ["style", "tone", "protection"] as const) {
      const { unmount } = show(tab);
      expect(inUse()).toHaveTextContent("House");
      unmount();
    }
  });
});

describe("learning a tone sends text only with permission", () => {
  const SAMPLE = "The works were late because the ground was wet. ".repeat(60);

  function permit(semanticOptIn: boolean): void {
    const state = loadState();
    saveState({ ...state, settings: { ...state.settings, semanticOptIn } });
    __resetPersistedStore();
  }

  async function give(): Promise<void> {
    await press("Learn from a sample");
    fireEvent.change(screen.getByLabelText("Paste some of your writing"), {
      target: { value: SAMPLE },
    });
    await press("Use this text");
  }

  beforeEach(() => createAndUse("House", createExpertReportProfile()));

  it("sends nothing without it, and says why", async () => {
    permit(false);
    show("tone");
    await give();
    const send = screen.getByRole("button", { name: "Send and learn" });
    expect(send).toBeDisabled();
    expect(send).toHaveAccessibleDescription(/\S/);
    expect(learnStyleDraft).not.toHaveBeenCalled();
  });

  it("sends nothing if permission was withdrawn while the page was open", async () => {
    permit(true);
    show("tone");
    await give();
    const send = screen.getByRole("button", { name: "Send and learn" });
    // Written straight to Word's settings, so the page is not told of it.
    const state = loadState();
    const key = Object.keys(window.localStorage).find((name) => name.includes(".State."))!;
    const withdrawn = { ...state, settings: { ...state.settings, semanticOptIn: false } };
    roaming().set(key, JSON.stringify(withdrawn));
    expect(loadState().settings.semanticOptIn).toBe(false);
    expect(send).toBeEnabled();
    await userEvent.click(send);
    expect(learnStyleDraft).not.toHaveBeenCalled();
  });

  it("keeps what was learned as a draft, and leaves the style alone", async () => {
    permit(true);
    const learned = createEmptySemanticStyleProfile();
    learned.technicality.density = "high";
    vi.mocked(learnStyleDraft).mockResolvedValue({
      draft: withTone(createExpertReportProfile(), learned),
      evidence: {
        source: "pasted_text",
        wordCount: 540,
        sentenceCount: 60,
        paragraphCount: 1,
        capturedAt: "2026-01-01T00:00:00.000Z",
        sampleHash: "h",
      },
    } as unknown as Awaited<ReturnType<typeof learnStyleDraft>>);
    show("tone");
    await give();
    await press("Send and learn");
    const before = reviewed();
    await userEvent.click(await screen.findByRole("button", { name: /^Keep \d+/ }));
    expect(reviewed()).toEqual(before);

    await press("Use now");
    expect(reviewed().semantic.technicality.density).toBe("high");
    expect(reviewed().language).toEqual(before.language);
    expect(screen.getByText(/Learned from 540 words of pasted text/)).toBeInTheDocument();
  });
});
