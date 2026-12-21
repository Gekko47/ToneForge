import { describe, expect, it } from "vitest";
import { deriveRunPanelState } from "../../../src/taskpane/workspace/runPanelModel";

const BASE = {
  consentGranted: false,
  providerConfigured: true,
  running: false,
  providerName: "openrouter",
  modelName: "gpt-test",
  wordCount: 12_400,
  allowedAt: "2026-12-19T10:00:00.000Z",
} as const;

describe("deriveRunPanelState", () => {
  it("offers the inline Allow switch as the next real step when consent is off", () => {
    const state = deriveRunPanelState(BASE);

    expect(state.phase).toBe("consent-off");
    expect(state.showAllow).toBe(true);
    expect(state.allowLabel).toBe("Allow");
    expect(state.primary).toEqual({ kind: "allow", label: "Allow", disabled: false });
    expect(state.consentStatus).toBeNull();
    expect(state.destinationLine).toBeNull();
  });

  it("offers Connect when no provider is configured, with or without consent", () => {
    const withoutConsent = deriveRunPanelState({ ...BASE, providerConfigured: false });
    expect(withoutConsent.phase).toBe("no-provider");
    expect(withoutConsent.primary.kind).toBe("connect");
    expect(withoutConsent.primary.label).toBe("Connect an AI provider");
    expect(withoutConsent.showAllow).toBe(true);

    const withConsent = deriveRunPanelState({
      ...BASE,
      consentGranted: true,
      providerConfigured: false,
    });
    expect(withConsent.phase).toBe("no-provider");
    expect(withConsent.primary.kind).toBe("connect");
    expect(withConsent.showAllow).toBe(false);
    expect(withConsent.consentStatus).toBe("Allowed on 19 Dec 2026");
  });

  it("is ready to Send with destination, size, disclosure and the recorded date", () => {
    const state = deriveRunPanelState({ ...BASE, consentGranted: true });

    expect(state.phase).toBe("ready");
    expect(state.showAllow).toBe(false);
    expect(state.consentStatus).toBe("Allowed on 19 Dec 2026");
    expect(state.consentLine).toBe("Allowed on 19 Dec 2026 · Manage in Settings");
    expect(state.primary).toEqual({
      kind: "send",
      label: "Send 12,400 words and review",
      disabled: false,
    });
    expect(state.destinationLine).toBe("To: openrouter · gpt-test · 12,400 words");
    expect(state.disclosure).toBe("Exact text is sent, nothing is stored.");
    expect(state.exclusions).toBe(
      "Body text only: headers, footers, notes and comments are left out.",
    );
    expect(state.durationLine).toBe("Duration depends on the provider.");
  });

  it("states an unrecorded prior grant and singular word counts", () => {
    const state = deriveRunPanelState({
      ...BASE,
      consentGranted: true,
      modelName: "",
      wordCount: 1,
      allowedAt: undefined,
    });

    expect(state.consentStatus).toBe("Allowed (date not recorded)");
    expect(state.consentLine).toBe("Allowed (date not recorded) · Manage in Settings");
    expect(state.primary.label).toBe("Send 1 word and review");
    expect(state.destinationLine).toBe("To: openrouter · 1 word");
  });

  it("disables Send only while the local document size is not yet measured", () => {
    const state = deriveRunPanelState({
      ...BASE,
      consentGranted: true,
      wordCount: null,
    });

    expect(state.phase).toBe("ready");
    expect(state.primary.kind).toBe("send");
    expect(state.primary.label).toBe("Send and review");
    expect(state.primary.disabled).toBe(true);
    expect(state.primary.disabledReason).toBe("Measuring the document…");
    expect(state.destinationLine).toBe("To: openrouter · gpt-test");
  });

  it("shows Cancel while running only when both gates are still present", () => {
    const running = deriveRunPanelState({ ...BASE, consentGranted: true, running: true });
    expect(running.phase).toBe("running");
    expect(running.primary).toEqual({ kind: "cancel", label: "Cancel review", disabled: false });

    const revokedMidRun = deriveRunPanelState({ ...BASE, consentGranted: false, running: true });
    expect(revokedMidRun.phase).toBe("consent-off");
    expect(revokedMidRun.primary.kind).toBe("allow");
    expect(revokedMidRun.showAllow).toBe(true);
  });
});
