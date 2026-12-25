import React from "react";
import type { LlmProvider, LlmRequest } from "../../../src/ai/providers/LlmProvider";
import { loadState, saveState } from "../../../src/core/state/persistence";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import WorkspaceRoute from "../../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../../src/taskpane/workspace/WorkspaceStoreProvider";
import { answerFor, scripted, sent } from "../analysis/tone/model/scripted";
import { prose } from "../analysis/tone/segment/segmentFixture";

export const ODD = "The delay was unquestionably caused by the contractor alone.";

/** A snapshot the pane can read: six headed sections, one of them firmer. */
export function toneSnapshot(hash = "hash-tone") {
  const titles = ["Background", "Methodology", "Analysis", "Findings", "Opinion", "Discussion"];
  const nodes = titles.flatMap((title, index) => [
    { nodeId: `h${index}`, type: "heading", text: title },
    {
      nodeId: `p${index}`,
      type: "paragraph",
      text: index === 4 ? `${ODD} ${prose(150, "odd")}` : prose(150, `w${index}`),
    },
  ]);
  let offset = 0;
  const placed = nodes.map((node) => {
    const startOffset = offset;
    offset += node.text.length + 2;
    const endOffset = startOffset + node.text.length;
    return { ...node, sourceRange: { nodeId: node.nodeId, startOffset, endOffset } };
  });
  return {
    documentId: "doc",
    contentHash: hash,
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: nodes.map((node) => node.text).join("\n\n"),
    nodes: placed,
  };
}

export function toneProvider(): LlmProvider & { requests: LlmRequest[] } {
  return scripted((call) => {
    if (call.systemPrompt?.startsWith("You check") === true) {
      return JSON.stringify({ results: [{ id: "c1", verdict: "confirmed" }] });
    }
    return answerFor(sent(call), (segment) => ({
      T5: segment.text.startsWith(ODD)
        ? { strength: "categorical", c: "high", q: [ODD] }
        : { strength: "qualified", c: "high", q: [segment.text.slice(0, 40)] },
    }));
  });
}

export function setToneConsent(granted: boolean): void {
  const current = loadState();
  saveState({
    ...current,
    settings: { ...current.settings, toneReviewConsent: granted, aiConsentRecord: {} },
  });
}

export function ToneHost(): React.ReactNode {
  return (
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        <WorkspaceRoute
          page="tone"
          hasProfile={false}
          onNavigate={() => undefined}
          onOpenProfile={() => undefined}
          onOpenSettings={() => undefined}
        />
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}
