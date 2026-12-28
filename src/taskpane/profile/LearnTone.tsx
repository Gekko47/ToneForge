/**
 * Learn a tone from a sample. An AI provider reads it, so it needs permission,
 * and what is sent is said beside the button that sends it.
 */
import React from "react";
import { Button, Checkbox } from "@fluentui/react-components";
import { loadState } from "../../core/state";
import { type SemanticStyleProfile } from "../../core/domain/SemanticStyleProfile";
import { createEmptyProfile, type StyleProfile } from "../../core/domain/StyleProfile";
import { withTone } from "../../core/domain/profileHalves";
import { learnStyleDraft, type LearnStyleEvidence } from "../../style/learnStyle";
import type { CapturedSample } from "../../style/sampleCapture";
import { evaluateSampleQuality } from "../../style/sampleQuality";
import { Notice } from "../components/common/Notice";
import { semanticGate } from "../semantic/gates";
import { grantFeatureConsent } from "../settings/aiConsentActions";
import { generalRegistryFromState, isGeneralRoleConfigured } from "../settings/providerComposition";
import { usePersistedState } from "../state/usePersistedState";
import { useSheetStyles } from "../workspace/components/sheetStyles";
import { LearnedChoices } from "./LearnedChoices";
import { takeRows } from "./rowChanges";
import { PROFILE_ROWS } from "./rows";
import { SampleChooser } from "./SampleChooser";

const TONE_ROWS = PROFILE_ROWS.filter(({ half }) => half === "semantic");

const SOURCE_WORDS: Record<CapturedSample["source"], string> = {
  pasted_text: "pasted text",
  text_file: "a .txt file",
  word_selection: "your selection",
  word_document: "this document",
};

export interface LearnToneProps {
  onOpenSettings: () => void;
  onKeep: (
    merge: (tone: SemanticStyleProfile) => SemanticStyleProfile,
    evidence: LearnStyleEvidence,
  ) => void;
}

export function LearnTone({ onOpenSettings, onKeep }: LearnToneProps): React.ReactNode {
  const shared = useSheetStyles();
  const state = usePersistedState();
  const [sample, setSample] = React.useState<CapturedSample | null>(null);
  const [accepted, setAccepted] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [learned, setLearned] = React.useState<{
    profile: StyleProfile;
    evidence: LearnStyleEvidence;
  } | null>(null);
  // An answer that arrives after the sheet is closed belongs to nobody.
  const open = React.useRef(true);
  React.useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const gate = semanticGate(
    {
      consent: state.settings.semanticOptIn === true,
      providerConfigured: isGeneralRoleConfigured(state),
      hasProfile: false,
      hasSelection: false,
      reviewing: false,
      applying: false,
      hasProposal: false,
      preservationPassed: false,
      warningsAcknowledged: false,
      selectionChars: 0,
    },
    "learn",
  );
  const quality = sample === null ? null : evaluateSampleQuality(sample);
  const thin =
    quality !== null &&
    quality.eligible &&
    (quality.level === "insufficient" || quality.level === "limited");

  async function learn(from: CapturedSample): Promise<void> {
    // Read at the press: permission may have been withdrawn since this was drawn.
    const present = loadState();
    if (present.settings.semanticOptIn !== true || !isGeneralRoleConfigured(present)) return;
    setBusy(true);
    setError(null);
    try {
      const { draft, evidence } = await learnStyleDraft(from, {
        name: "Learned tone",
        includeSemantic: true,
        registry: generalRegistryFromState(present),
      });
      if (open.current) setLearned({ profile: draft, evidence });
    } catch (caught: unknown) {
      if (open.current) setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      if (open.current) setBusy(false);
    }
  }

  if (learned !== null) {
    const { profile, evidence } = learned;
    return (
      <LearnedChoices
        choices={TONE_ROWS.map(({ id, title, value }) => ({ id, title, value: value(profile) }))}
        action={(kept) => `Keep ${kept}`}
        onDiscard={() => {
          setLearned(null);
          setSample(null);
        }}
        onKeep={(ids) => {
          onKeep((tone) => {
            const base = withTone(createEmptyProfile("tone", 1, "semantic"), tone);
            return takeRows(base, profile, ids).semantic;
          }, evidence);
        }}
      />
    );
  }

  return (
    <div className={shared.stack}>
      <SampleChooser
        document="selection-first"
        busy={busy}
        onSample={(next) => {
          setSample(next);
          setAccepted(false);
          setError(null);
        }}
      />
      {sample === null || quality === null ? null : (
        <div className={shared.tight}>
          <p className={shared.text} data-testid="sample-quality">
            {`${quality.wordCount} ${quality.wordCount === 1 ? "word" : "words"} from ${
              sample.filename ?? SOURCE_WORDS[sample.source]
            }`}
          </p>
          {quality.eligible ? null : (
            <Notice intent="warning">
              This sample is too short to learn from. {quality.reasons.join(" ")}
            </Notice>
          )}
          {thin ? (
            <Checkbox
              checked={accepted}
              onChange={(_event, data) => setAccepted(data.checked === true)}
              label="This is a short sample. Learn from it anyway."
            />
          ) : null}
        </div>
      )}
      {gate.allowed ? (
        <p className={shared.text}>Your sample is sent to your AI provider and is not stored.</p>
      ) : (
        <Notice
          intent="info"
          id="learn-tone-blocker"
          {...(gate.remedy === null
            ? {}
            : {
                actions: (
                  <Button
                    onClick={
                      gate.remedy.destination === "allow"
                        ? () => void grantFeatureConsent("semanticReview", "run-panel")
                        : onOpenSettings
                    }
                  >
                    {gate.remedy.label}
                  </Button>
                ),
              })}
        >
          {gate.blocker}
        </Notice>
      )}
      {error === null ? null : (
        <Notice intent="error" role="alert">
          {error}
        </Notice>
      )}
      <div>
        <Button
          appearance="primary"
          disabled={
            !gate.allowed ||
            sample === null ||
            quality?.eligible !== true ||
            (thin && !accepted) ||
            busy
          }
          aria-describedby={gate.allowed ? undefined : "learn-tone-blocker"}
          onClick={() => {
            if (sample !== null) void learn(sample);
          }}
        >
          {busy ? "Learning…" : "Send and learn"}
        </Button>
      </div>
    </div>
  );
}
