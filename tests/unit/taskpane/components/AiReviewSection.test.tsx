import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AiReviewSection, {
  aiReviewBlocker,
} from "../../../../src/taskpane/components/AiReviewSection";

function renderSection(overrides: Partial<React.ComponentProps<typeof AiReviewSection>> = {}) {
  const props: React.ComponentProps<typeof AiReviewSection> = {
    stage: "idle",
    providerConfigured: true,
    hasConsent: true,
    providerName: "mock",
    preflight: null,
    progress: null,
    cancelled: false,
    result: null,
    message: null,
    onOpenSettings: vi.fn(),
    onStart: vi.fn(),
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    onCancelRun: vi.fn(),
    onDismiss: vi.fn(),
    onAllowUnredactedChange: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<AiReviewSection {...props} />) };
}

describe("AiReviewSection", () => {
  it("presents one review with one labelled section and one action", () => {
    renderSection();
    // The section is labelled for what it does, matching the consent it is gated
    // on (`consistencyReviewConsent`). The h2 was removed per ADR-0138 (one h1
    // per pane); the aria-label carries the name instead.
    const section = screen.getByRole("region", { name: "Consistency Review" });
    expect(section).toBeInTheDocument();
    // Exactly one trigger. The page used to offer three buttons, each carrying
    // its own copy of the same consent sentence.
    expect(screen.getAllByRole("button", { name: "Check Consistency" })).toHaveLength(1);
  });

  it("distinguishes its whole-document scope from Semantic Review selection scope", () => {
    renderSection();

    expect(
      screen.getByText(/Whole-document review, not selection; separate consent, on request\./),
    ).toBeInTheDocument();
  });

  it("states the missing consent once and links to LLM Settings", () => {
    const onOpenSettings = vi.fn();
    renderSection({ hasConsent: false, onOpenSettings });
    const blocker = screen.getByTestId("ai-review-blocker");
    expect(blocker).toHaveTextContent(/needs its own consent/i);
    expect(
      screen.getAllByText(
        /needs its own consent in LLM Settings before sending document text; other permissions do not cover it/,
      ),
    ).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Open LLM Settings" })).toBeInTheDocument();
  });

  it("disables the action while a prerequisite is missing", () => {
    renderSection({ providerConfigured: false });
    expect(screen.getByRole("button", { name: "Check Consistency" })).toBeDisabled();
  });

  it("describes the disabled trigger with the reason it can resolve", () => {
    /*
     * The reason is visible text, but a screen reader meets the disabled
     * control before the paragraph above it — so the control's own accessible
     * description is what tells the reader why it is disabled and what to press.
     * The describedby target must exist for that to work: pointing at an id
     * that is not in the DOM describes nothing at all.
     */
    renderSection({ hasConsent: false });

    const trigger = screen.getByRole("button", { name: "Check Consistency" });
    const describedBy = trigger.getAttribute("aria-describedby");
    expect(describedBy).toBe("ai-review-blocker");

    const reason = document.getElementById(describedBy ?? "");
    expect(reason).not.toBeNull();
    expect(reason).toHaveTextContent(/needs its own consent/i);
  });

  it("prefers the consent prerequisite over the provider prerequisite", () => {
    expect(
      aiReviewBlocker({ hasConsent: false, providerConfigured: false, onOpenSettings: vi.fn() })
        ?.message,
    ).toMatch(/consent/i);
    expect(
      aiReviewBlocker({ hasConsent: true, providerConfigured: false, onOpenSettings: vi.fn() })
        ?.message,
    ).toMatch(/provider/i);
    expect(
      aiReviewBlocker({ hasConsent: true, providerConfigured: true, onOpenSettings: vi.fn() }),
    ).toBeNull();
  });

  it("shows the preflight instead of the trigger once a review is being started", () => {
    renderSection({
      stage: "preflight",
      preflight: {
        wordCount: 900,
        statementCount: 12,
        allowUnredacted: false,
      },
    });
    expect(screen.queryByRole("button", { name: /review this document/i })).not.toBeInTheDocument();
    expect(screen.getByText(/900/)).toBeInTheDocument();
  });

  it("renders a settled notice as plain text with no alert role", () => {
    renderSection({ notice: "Consistency run cancelled." });
    const notice = screen.getByTestId("ai-review-notice");
    expect(notice).toHaveTextContent("Consistency run cancelled.");
    expect(notice.closest('[role="alert"]')).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
