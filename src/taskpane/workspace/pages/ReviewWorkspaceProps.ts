/** What the workspace page is given by its route. */
import type { ConsistencyReport } from "../../../analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../../analysis/structure";
import type { ProfileAdoptionPatch } from "../presenters/styleGroupOptions";
import type { WorkspaceStore } from "../queueStore";
import type { StyleScanStore } from "../useDocumentOnlyReview";
import type { AiRunRecord, ToneResult, WorkspaceSummary } from "../useWorkspaceShellState";
import type { Lens } from "../components/LensTabs";

export interface ReviewWorkspaceProps {
  store: WorkspaceStore;
  consistencyResult: ConsistencyReport | null;
  onConsistencyResult: (report: ConsistencyReport | null) => void;
  lens?: Lens | undefined;
  /** Choosing a tab; the router keeps the active route in step. */
  onLensChange?: ((lens: Lens) => void) | undefined;
  /** The shared Tone result; the page keeps its own where none is lifted. */
  toneResult?: ToneResult | null | undefined;
  onToneResult?: ((result: ToneResult | null) => void) | undefined;
  hasProfile: boolean;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  /** Test seam: the stale check reads the document structure through this. */
  readStructure?: (() => Promise<DocumentStructure>) | undefined;
  /** Adopts a style-group profile patch through the active profile record. */
  onUpdateProfile?: (patch: ProfileAdoptionPatch) => void | Promise<void>;
  styleScan?: StyleScanStore | undefined;
  contentSignal?: number | undefined;
  aiRun?: AiRunRecord | null | undefined;
  onAiRun?: ((record: AiRunRecord) => void) | undefined;
  /** What the pane header and Home show about this workspace. */
  onSummary?: ((summary: WorkspaceSummary) => void) | undefined;
}
