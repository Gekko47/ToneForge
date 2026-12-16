/**
 * The Semantic Style page.
 *
 * Reassigned from the deleted `Semantic.test.tsx`, then rewritten when the page
 * absorbed the learning controls. What it pins is the split's whole claim: this
 * page is about the style, it sends nothing while you edit, it does not lock a
 * user out of their own profile for declining AI consent, and — the claim P8
 * added — identifying a style is transient, and a draft becomes active only
 * when the user publishes it.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import SemanticStyle from "../../../../src/taskpane/pages/SemanticStyle";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import type { AnnouncementController } from "../../../../src/taskpane/settings/useAnnouncement";

const mocks = vi.hoisted(() => ({
  learnStyleDraft: vi.fn(),
  saveSemanticProfileRecord: vi.fn(),
  saveSemanticSampleEvidence: vi.fn(),
  createSemanticProfileRecord: vi.fn(),
  syncSemanticRibbon: vi.fn(),
  setActiveSemanticProfile: vi.fn(),
  isRemoteProviderConfigured: vi.fn(() => true),
  getDocumentSnapshot: vi.fn(),
  getSelectionText: vi.fn(async () => ""),
  announced: vi.fn(),
  state: {} as Record<string, unknown>,
}));

vi.mock("../../../../src/style/learnStyle", () => ({
  learnStyleDraft: mocks.learnStyleDraft,
}));

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.state as never,
  loadSemanticProfileRecord: (id: string) =>
    (mocks.state["semanticProfileRecords"] as Record<string, unknown>)[id] ?? null,
  loadSemanticSampleEvidence: () => null,
  saveSemanticProfileRecord: mocks.saveSemanticProfileRecord,
  saveSemanticSampleEvidence: mocks.saveSemanticSampleEvidence,
  createSemanticProfileRecord: mocks.createSemanticProfileRecord,
  setActiveSemanticProfile: mocks.setActiveSemanticProfile,
  removeSemanticProfile: vi.fn(),
}));

vi.mock("../../../../src/commands/ribbonState", () => ({
  syncSemanticRibbon: mocks.syncSemanticRibbon,
}));

vi.mock("../../../../src/word/documentReader", () => ({
  getDocumentSnapshot: mocks.getDocumentSnapshot,
  getSelectionText: mocks.getSelectionText,
}));

vi.mock("../../../../src/taskpane/settings/providerComposition", () => ({
  isRemoteProviderConfigured: mocks.isRemoteProviderConfigured,
  isGeneralRoleConfigured: () => true,
  generalRegistryFromState: () => ({ name: "test-registry" }),
  createRegistryFromSettings: () => ({ name: "test" }),
}));

vi.mock("../../../../src/taskpane/settings/useAnnouncement", async (importOriginal) => {
  const actual = (await importOriginal()) as {
    useAnnouncement: (delayMs?: number) => AnnouncementController;
  };
  return {
    useAnnouncement: (delayMs?: number) => {
      const controller = actual.useAnnouncement(delayMs);
      return {
        ...controller,
        announce: (message: string, owner?: object) => {
          mocks.announced(message);
          controller.announce(message, owner);
        },
      };
    },
  };
});

const PROFILE_ID = "3f1c8f2e-6f2a-4a3f-9a5e-2f0a1b2c3d4e";
/** A different id, so a freshly learned draft is visibly not the active one. */
const LEARNED_ID = "7c4b1e90-3d55-4a1c-8e6b-91d0f2a3b5c7";
const SECOND_PROFILE_ID = "8bcb40da-03f4-494f-9a23-72ceee1fc248";

function semanticState(semanticOptIn = true): Record<string, unknown> {
  return {
    version: 14,
    settings: {
      llmProvider: "mock",
      openAiCredentialMode: "broker",
      autoScan: false,
      consistencyReviewConsent: false,
      semanticOptIn,
    },
    providerConnections: [],
    activeSemanticProfileId: PROFILE_ID,
    semanticProfileRecords: {
      [PROFILE_ID]: createRecord(
        PROFILE_ID,
        "Learned semantic style",
        "2026-10-01T09:00:00.000Z",
        createEmptyProfile("Learned semantic style", 1, "semantic"),
        "semantic",
      ),
    },
  };
}

function renderPage() {
  return render(
    <AnnouncementProvider>
      <SemanticStyle onBack={() => undefined} onOpenSettings={() => undefined} />
    </AnnouncementProvider>,
  );
}

/**
 * The same state, but with no profile at all.
 *
 * Importing has two branches — carry the identified voice into the record the
 * user is already working in, or mint one when there is none — and the second is
 * the only one that produces a new id. A test that asserts on that id or on the
 * publish action that follows it has to start from nothing.
 */
function noProfileState(): Record<string, unknown> {
  return { ...semanticState(), activeSemanticProfileId: null, semanticProfileRecords: {} };
}

/**
 * A sample of `count` words in two sentences.
 *
 * The eligibility gate is 40 words and 2 sentences; the quality bands start at
 * 100. 60 is therefore the case D7 is about — learnable, but thin enough that
 * the level has to be acknowledged — and 320 is the case where it does not.
 */
function sampleOf(count: number): string {
  const half = Math.floor(count / 2);
  const first = Array.from({ length: half }, (_unused, index) => `word${index}`).join(" ");
  const second = Array.from({ length: count - half }, (_unused, index) => `other${index}`).join(
    " ",
  );
  return `${first}. ${second}.`;
}

/**
 * What the page does with a passed sample, minus the real profiler's work.
 *
 * The draft carries an identified voice rather than an empty one, because the
 * identified-style actions are gated on `isDefaultSemanticStyle` — a test that
 * presses one has to start from something the model actually produced.
 */
function stubLearnedSample(source = "pasted_text" as const): void {
  const base = createEmptyProfile("Learned semantic style", 1, "semantic");
  mocks.learnStyleDraft.mockResolvedValue({
    draft: {
      ...base,
      semantic: { ...base.semantic, tone: { ...base.semantic.tone, primary: "forensic" } },
    },
    evidence: {
      sampleId: PROFILE_ID,
      source,
      wordCount: 60,
      sentenceCount: 2,
      level: "insufficient",
      pass: true,
      reasons: [],
      paragraphCount: 1,
      capturedAt: "2026-10-01T09:00:00.000Z",
      sampleHash: "abc",
      measured: base.measured,
      semanticIncluded: false,
    },
  });
  // Seeded, because importing an identified style with no record yet creates
  // one, and the page needs a real record back to render the editor.
  mocks.createSemanticProfileRecord.mockReturnValue(
    createRecord(
      LEARNED_ID,
      "Learned semantic style",
      "2026-10-01T09:00:00.000Z",
      createEmptyProfile("Learned semantic style", 1, "semantic"),
      "semantic",
    ),
  );
}

describe("the Semantic Style page", () => {
  beforeEach(() => {
    mocks.state = semanticState();
    mocks.learnStyleDraft.mockReset();
    mocks.saveSemanticProfileRecord.mockReset();
    mocks.saveSemanticSampleEvidence.mockReset();
    mocks.createSemanticProfileRecord.mockReset();
    mocks.syncSemanticRibbon.mockReset();
    mocks.setActiveSemanticProfile.mockReset();
    mocks.isRemoteProviderConfigured.mockReturnValue(true);
    mocks.announced.mockReset();
  });

  it("frames the page in the four profile stages and says where the record stands", () => {
    renderPage();

    const rail = screen.getByRole("navigation", { name: "Stages" });
    expect(
      within(rail)
        .getAllByRole("listitem")
        .map((item) => item.textContent?.trim() ?? ""),
    ).toEqual(["Create", "Draft", "Review", "Publish"]);
    expect(screen.getByText("Step 2 of 4: Draft")).toBeTruthy();
  });

  // "the measured block" tests removed — the "Sample diagnostics" section was
  // removed (R12). Measured metrics are available on the Deterministic Style
  // Profile tab.
  describe("consent", () => {
    it("does not let missing consent lock the user out of editing their own style", () => {
      mocks.state = semanticState(false);
      renderPage();

      // Consent governs sending prose to a provider; typing a tone sends
      // nothing. Conflating them locks out exactly the user who declined.
      // Level 2, because the page title and the editor's own section are both
      // called "Semantic style" and the editor is the one that has to be here.
      expect(
        screen.getByRole("heading", { level: 2, name: /^semantic style$/i }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: /no semantic profile is active/i })).toBeNull();
    });

    it("explains why learning is blocked when consent is missing, and names the control", () => {
      mocks.state = semanticState(false);
      renderPage();

      expect(screen.getByText(/needs its own consent in LLM Settings/i)).toBeInTheDocument();
      // ADR-0069: a disabled control with no visible reason is indistinguishable
      // from a broken one.
      expect(screen.getByRole("button", { name: /identify style/i })).toBeDisabled();
      expect(screen.getByRole("button", { name: /open llm settings/i })).toBeInTheDocument();
    });

    it("puts the learn blocker above Identify style and connects the disabled button to it", () => {
      mocks.state = semanticState(false);
      renderPage();

      const blocker = screen.getByText(/needs its own consent in LLM Settings/i);
      const identify = screen.getByRole("button", { name: /identify style/i });
      expect(identify).toBeDisabled();
      expect(
        blocker.compareDocumentPosition(identify) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      const describedBy = identify.getAttribute("aria-describedby");
      expect(describedBy).not.toBeNull();
      expect(document.getElementById(describedBy ?? "")).toBe(blocker);
    });
  });

  describe("learning", () => {
    it("learns from the pasted box without reading the document", async () => {
      stubLearnedSample();
      renderPage();

      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(320));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));
      await userEvent.click(await screen.findByRole("button", { name: /identify style/i }));

      await waitFor(() => expect(mocks.learnStyleDraft).toHaveBeenCalledTimes(1));
      expect(mocks.getDocumentSnapshot).not.toHaveBeenCalled();
      expect(mocks.getSelectionText).not.toHaveBeenCalled();
      expect(mocks.learnStyleDraft.mock.calls[0]![0]).toMatchObject({ source: "pasted_text" });
    });

    it("cannot fire with an empty box, rather than reporting a bad sample", () => {
      renderPage();

      expect(screen.getByRole("button", { name: /use this text/i })).toBeDisabled();
      expect(screen.getByRole("button", { name: /identify style/i })).toBeDisabled();
      expect(mocks.learnStyleDraft).not.toHaveBeenCalled();
    });

    it("records where the sample came from without keeping the sample", async () => {
      stubLearnedSample();
      renderPage();

      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(320));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));
      await userEvent.click(await screen.findByRole("button", { name: /identify style/i }));
      await userEvent.click(
        await screen.findByRole("button", { name: /import identified style/i }),
      );

      // Written at import, not at identification: the evidence describes a
      // sample that has now been committed to a profile.
      await waitFor(() => expect(mocks.saveSemanticSampleEvidence).toHaveBeenCalledTimes(1));
      const evidence = mocks.saveSemanticSampleEvidence.mock.calls[0]![0] as Record<
        string,
        unknown
      >;
      expect(evidence).toMatchObject({ source: "pasted_text", wordCount: 60, sampleHash: "abc" });
      // The evidence schema is metadata-only by construction, and this is the
      // test that would notice if a sample were ever added to it.
      expect(evidence["text"]).toBeUndefined();
    });

    it("refuses a document file with the reason, rather than reading it as prose", async () => {
      renderPage();

      const file = new File(["PK archive bytes"], "expert-report.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      await userEvent.upload(screen.getByLabelText(/choose a plain-text file/i), file);

      expect(await screen.findByText(/binary archive/i)).toBeInTheDocument();
      expect(mocks.learnStyleDraft).not.toHaveBeenCalled();
    });

    it("carries the quality level as a badge that outlives the acknowledgement", async () => {
      renderPage();

      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(60));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));

      // D7: a level is a statement of confidence, not a permission. A transient
      // warning trains users to dismiss the one signal that would matter at 40
      // words, so the badge stays and says what the sample is.
      const badge = await screen.findByTestId("sample-quality");
      expect(badge).toHaveTextContent("60 words");
      expect(badge).toHaveTextContent("insufficient");
    });

    it("says the level is not a block, on a sample it will learn from", async () => {
      renderPage();

      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(320));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));

      const badge = await screen.findByTestId("sample-quality");
      expect(badge).toHaveTextContent("good");
      // The only sentence that says "cannot be learned" is for an ineligible
      // sample. A level of confidence must never read as a refusal.
      expect(screen.queryByText(/cannot be identified from yet/i)).toBeNull();
    });

    it("asks for an explicit acknowledgement on a thin but eligible sample", async () => {
      stubLearnedSample();
      renderPage();

      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(60));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));

      const identify = await screen.findByRole("button", { name: /identify style/i });
      expect(identify).toBeDisabled();
      await userEvent.click(screen.getByLabelText(/identify from this sample anyway/i));
      expect(screen.getByRole("button", { name: /identify style/i })).toBeEnabled();
    });

    it("announces an assertive learn error once through role=alert, not the polite region", async () => {
      mocks.learnStyleDraft.mockRejectedValue(new Error("Learning failed."));
      renderPage();

      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(320));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));
      await userEvent.click(await screen.findByRole("button", { name: /identify style/i }));

      const alerts = await screen.findAllByRole("alert");
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toHaveTextContent("Learning failed.");
      /*
       * The polite controller writes through a 400 ms timer, so checking the
       * region immediately would pass even if the error were queued politely.
       * The spy observes `announce` at call time, before the debounce, and proves
       * the assertive error never enters the polite path at all.
       */
      expect(mocks.announced).not.toHaveBeenCalled();
      const region = document.querySelector('[data-shell-announcement="true"]');
      expect(region).toHaveTextContent("");
      expect(document.querySelectorAll('[data-shell-announcement="true"]')).toHaveLength(1);
    });
  });

  describe("the identification stage", () => {
    /** Identify a style, and stop. */
    async function identify(): Promise<void> {
      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(320));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));
      await userEvent.click(await screen.findByRole("button", { name: /identify style/i }));
      await waitFor(() => expect(mocks.learnStyleDraft).toHaveBeenCalled());
    }

    it("writes nothing: no record, no evidence, no active profile", async () => {
      stubLearnedSample();
      renderPage();

      await identify();

      // The whole point of the split. The old path created a record here, so a
      // user who identified a style they did not want had already made a
      // profile to hold it, and the only way back was to delete it.
      expect(mocks.createSemanticProfileRecord).not.toHaveBeenCalled();
      expect(mocks.saveSemanticProfileRecord).not.toHaveBeenCalled();
      expect(mocks.saveSemanticSampleEvidence).not.toHaveBeenCalled();
      expect(mocks.setActiveSemanticProfile).not.toHaveBeenCalled();
    });

    it("keeps the no-profile guidance concise and actionable", () => {
      mocks.state = noProfileState();
      renderPage();

      expect(screen.getByText("No semantic profiles yet.")).toBeInTheDocument();
      expect(
        screen.getByText(
          /Create an empty profile above or import an identified style to edit it\. Semantic Review needs an active profile\./,
        ),
      ).toBeInTheDocument();
    });

    it("names the semantic profile that will become active", async () => {
      const state = semanticState();
      (state["semanticProfileRecords"] as Record<string, unknown>)[SECOND_PROFILE_ID] =
        createRecord(
          SECOND_PROFILE_ID,
          "Second voice",
          "2026-10-02T09:00:00.000Z",
          createEmptyProfile("Second voice", 1, "semantic"),
          "semantic",
        );
      mocks.state = state;
      renderPage();

      await userEvent.click(screen.getByRole("button", { name: "Set active — Second voice" }));

      expect(mocks.setActiveSemanticProfile).toHaveBeenCalledWith(SECOND_PROFILE_ID);
    });

    it("shows what it identified, without a profile existing", async () => {
      stubLearnedSample();
      mocks.state = noProfileState();
      renderPage();

      await identify();

      // The section reads the identification stage's own state, so it appears
      // even though no profile was created — and the page still says there is
      // nothing to review against, because identification is not a profile.
      expect(
        await screen.findByRole("heading", { name: /selected text style/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /no semantic profile is active/i }),
      ).toBeInTheDocument();
    });

    it("does not put the identified voice into the editor", async () => {
      stubLearnedSample();
      renderPage();

      await identify();

      // Identification and editing are two stages. The identified voice is not
      // in the profile editor until the user imports it, so a user who changes
      // their mind has nothing to undo.
      expect(screen.queryByDisplayValue("Forensic")).toBeNull();
    });
  });

  // Importing and publishing remain separate: the imported profile is a draft
  // until the user publishes it through ProfileRecordSection.
  describe("the identified-style actions", () => {
    /** Identify a style, so the two actions have something to act on. */
    async function identify(): Promise<void> {
      await userEvent.click(screen.getByLabelText(/paste a sample of your writing/i));
      await userEvent.paste(sampleOf(320));
      await userEvent.click(screen.getByRole("button", { name: /use this text/i }));
      await userEvent.click(await screen.findByRole("button", { name: /identify style/i }));
      await waitFor(() => expect(mocks.learnStyleDraft).toHaveBeenCalled());
    }

    it("discards the identified style without writing anything", async () => {
      stubLearnedSample();
      renderPage();

      await identify();
      await userEvent.click(screen.getByRole("button", { name: /clear identified style/i }));

      // Nothing was written at identification, so there is nothing to unwind.
      // The old path emptied the semantic half of a record here, which meant a
      // user who identified a style they did not want had to have created a
      // profile first.
      expect(mocks.saveSemanticProfileRecord).not.toHaveBeenCalled();
      expect(screen.getByText(/discarded the identified style/i)).toBeInTheDocument();
      // The section goes with it, because there is nothing left to show.
      expect(screen.queryByRole("heading", { name: /selected text style/i })).toBeNull();
    });

    it("disables both actions once there is nothing identified", () => {
      renderPage();

      // Nothing has been identified, so both buttons act on nothing.
      expect(screen.queryByRole("button", { name: /clear identified style/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /import identified style/i })).toBeNull();
    });

    it("imports the identified voice into the profile, for editing", async () => {
      stubLearnedSample();
      renderPage();

      await identify();
      await userEvent.click(screen.getByRole("button", { name: /import identified style/i }));

      // The second stage. The identified voice is carried into a record through
      // the same write path the editor uses, so the import is auditable like any
      // other edit rather than landing beside the revision trail.
      await waitFor(() => expect(mocks.saveSemanticProfileRecord).toHaveBeenCalledTimes(1));
      const saved = mocks.saveSemanticProfileRecord.mock.calls[0]![0] as {
        draft: { semantic: { tone: { primary: string } } } | null;
      };
      expect(saved.draft?.semantic.tone.primary).toBe("forensic");
      expect(screen.getByText(/imported the identified style/i)).toBeInTheDocument();
    });

    it("records the sample's evidence against the record that now holds it", async () => {
      stubLearnedSample();
      mocks.state = noProfileState();
      renderPage();

      await identify();
      await userEvent.click(screen.getByRole("button", { name: /import identified style/i }));

      // Written at import rather than at identification, because it describes a
      // sample that has now been committed to a profile. Keyed by the record the
      // import minted, not by the sample — the sample has no record yet at
      // identification. Metadata only: no text, by construction of the schema.
      await waitFor(() => expect(mocks.saveSemanticSampleEvidence).toHaveBeenCalledTimes(1));
      const evidence = mocks.saveSemanticSampleEvidence.mock.calls[0]![0] as Record<
        string,
        unknown
      >;
      expect(evidence).toMatchObject({ id: LEARNED_ID, source: "pasted_text", wordCount: 60 });
      expect(evidence["text"]).toBeUndefined();
    });

    it("imports into the record the user is already working in", async () => {
      stubLearnedSample();
      renderPage();

      await identify();
      await userEvent.click(screen.getByRole("button", { name: /import identified style/i }));

      // A record already exists, so importing must not create a second one.
      await waitFor(() => expect(mocks.saveSemanticProfileRecord).toHaveBeenCalledTimes(1));
      expect(mocks.createSemanticProfileRecord).not.toHaveBeenCalled();
    });

    it("imports into a new record that stays inactive until it is published", async () => {
      stubLearnedSample();
      mocks.state = noProfileState();
      renderPage();

      await identify();
      await userEvent.click(screen.getByRole("button", { name: /import identified style/i }));

      // D10. Importing mints a record, and a record that starts steering every
      // review is a decision the user makes on purpose — importing a voice is
      // not that decision. Publishing is the second press that activates it, so
      // the record is created inactive and the active profile is left alone.
      await waitFor(() => expect(mocks.createSemanticProfileRecord).toHaveBeenCalledTimes(1));
      expect(mocks.createSemanticProfileRecord.mock.calls[0]![3]).toEqual({ activate: false });
      expect(mocks.setActiveSemanticProfile).not.toHaveBeenCalled();

      // And the page says so, rather than leaving the user to discover it by
      // noticing that their reviews still use the old voice.
      expect(
        screen.getByText(/this draft is not active yet, so semantic review still uses/i),
      ).toBeInTheDocument();
    });

    // Importing leaves the draft unpublished; the next state transition is
    // publishing it through ProfileRecordSection.
  });

  it("wires the semantic record's own revision history", () => {
    renderPage();

    // The shared record section owns publish, restore, and revision history on
    // both style pages. Match the heading exactly because it also renders a
    // "Revision audit trail" region below it.
    expect(screen.getByRole("heading", { name: "Profile revisions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /publish draft/i })).toBeInTheDocument();
  });

  it("places the publish action in the sticky bar beside its consequence", () => {
    renderPage();

    const publish = screen.getByRole("button", { name: /publish draft/i });
    const summary = screen.getByText("Draft r1 ready to publish.");
    expect(summary.parentElement?.contains(publish)).toBe(true);
    expect(
      summary.compareDocumentPosition(publish) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps exactly one live region, even with the record section mounted", () => {
    renderPage();

    // ADR-0062: one per pane. `ProfileRecordSection` never renders its own
    // region; its sentence is folded into this page's derived announcement and
    // announced through the shell controller.
    expect(document.querySelectorAll('[role="status"], [role="alert"]')).toHaveLength(1);
    expect(document.querySelector('[role="status"]')).toHaveAttribute(
      "data-shell-announcement",
      "true",
    );
  });

  it("speaks a record action through the shell's single region", async () => {
    renderPage();

    await userEvent.click(screen.getByRole("button", { name: /publish draft/i }));

    // The one region's content, not a second region's.
    await waitFor(() => {
      const region = document.querySelector('[role="status"]');
      expect(region?.textContent).toMatch(/draft published/i);
    });
  });
});
