/** The Style presenter (Batch 13 / W2.4): deterministic findings -> `ReviewItem`s. */
import type {
  DeterministicFinding,
  DeterministicFindingGroup,
  DeterministicReviewReport,
} from "../../../analysis/deterministic/contracts";
import { ignoreIdentity, occurrenceKey } from "../../occurrenceIdentity";
import type { Place } from "../place";
import type { ReviewItem } from "../reviewItem";
import type { ResolutionOption } from "../resolutions";
import {
  buildStyleGroupItems,
  STYLE_GROUP_ITEM_CLASS,
  type StyleGroupItemActions,
} from "./styleGroupItems";
import { giveOneOwner } from "./oneOwner";
import { comparedNote } from "./comparedNote";
import { spanPassage } from "./passages";

export const STYLE_RESOLUTION_IDS = {
  accept: "style-accept",
  acceptAll: "style-accept-all",
  goTo: "style-go-to",
  goToNote: "style-go-to-note",
  skip: "style-skip",
  ignore: "style-ignore",
} as const;

export interface StyleItemActions extends StyleGroupItemActions {
  accept?: (finding: DeterministicFinding) => void;
  acceptAllOfType?: (group: DeterministicFindingGroup) => void;
  goTo?: (finding: DeterministicFinding) => void;
  /** Go to the footnote the passage was compared with. */
  goToNote?: (finding: DeterministicFinding) => void;
  skip?: (finding: DeterministicFinding) => void;
  ignore?: (finding: DeterministicFinding) => void;
  /** Section and surrounding words for a span, when the structure is known. */
  place?: Place;
}

export interface StyleItemsResult {
  items: ReviewItem[];
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

type Classification = "policy_violation" | "internal_inconsistency" | "possible_inconsistency";

const MAX_EXCERPT = 240;

const CLASSIFICATION_SUMMARY: Readonly<Record<Classification, string>> = {
  policy_violation: "This passage differs from the active style profile.",
  internal_inconsistency: "This passage is inconsistent with the rest of the document.",
  possible_inconsistency: "This passage may be inconsistent; check which reading is intended.",
};

const CLASSIFICATION_LABEL: Readonly<Record<Classification, string>> = {
  policy_violation: "Style profile difference",
  internal_inconsistency: "Internal inconsistency",
  possible_inconsistency: "Possible inconsistency",
};

const FIGURE_SUMMARY = "The working and the figure given do not agree.";
const DATE_SUMMARY = "The date, day or time given here cannot be right as written.";
const FIGURE_REASON = "A reader who checks one sum and finds it wrong will doubt the rest.";

const SEVERITY_PRIORITY: Readonly<
  Record<DeterministicFinding["severity"], ReviewItem["priority"]>
> = {
  error: "high",
  warning: "medium",
  info: "low",
};

function classificationOf(finding: DeterministicFinding): Classification {
  return finding.deterministic?.classification ?? "policy_violation";
}
function locationLabel(finding: DeterministicFinding): string {
  const range = finding.range;
  if (range.unit === "character") return "This passage";
  if (range.unit === "paragraph") return `Paragraph ${range.start + 1}`;
  return `${range.unit} ${range.start + 1}`;
}
function excerptOf(finding: DeterministicFinding): string {
  const evidence = finding.evidence.trim();
  if (evidence.length > 0) return evidence.slice(0, MAX_EXCERPT);
  const actual = typeof finding.actual === "string" ? finding.actual.trim() : "";
  if (actual.length > 0) return actual.slice(0, MAX_EXCERPT);
  return finding.message.slice(0, MAX_EXCERPT);
}
function nodeIdOf(finding: DeterministicFinding): string | undefined {
  const targetNodeId =
    finding.target !== undefined && "nodeId" in finding.target ? finding.target.nodeId : undefined;
  return finding.nodeIds[0] ?? targetNodeId;
}
function passageOf(
  finding: DeterministicFinding,
  place: Place | undefined,
): ReviewItem["passages"][number] {
  const isSpan = finding.range.unit === "character";
  const passage = spanPassage({
    role: "this",
    text: excerptOf(finding),
    quoted: finding.actual ?? stringValue(finding.deterministic?.actual),
    nodeId: nodeIdOf(finding),
    start: isSpan ? finding.range.start : undefined,
    end: isSpan ? finding.range.end : undefined,
    fallbackLabel: locationLabel(finding),
    place,
  });
  if (finding.range.unit === "paragraph") passage.locator.paragraphIndex = finding.range.start;
  return passage;
}
function isCorrectable(finding: DeterministicFinding): boolean {
  const metadata = finding.deterministic;
  if (metadata?.correctionAvailable !== undefined) return metadata.correctionAvailable;
  return finding.actionable !== false;
}
function previewFor(finding: DeterministicFinding): () => Promise<{
  before: string;
  after: string;
  note?: string;
}> {
  return async () => {
    const before = finding.actual ?? stringValue(finding.deterministic?.actual);
    const after = finding.expected ?? stringValue(finding.deterministic?.expected);
    return {
      before,
      after,
      ...(finding.deterministic?.correctionReason === undefined
        ? {}
        : { note: finding.deterministic.correctionReason }),
    };
  };
}
function stringValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : String(value);
}

function groupFor(
  finding: DeterministicFinding,
  report: DeterministicReviewReport,
): DeterministicFindingGroup | undefined {
  return report.groups.find(
    (group) =>
      group.safeBatchApproval &&
      group.occurrenceIds.length > 1 &&
      group.occurrenceIds.includes(finding.id),
  );
}

function disabled(reason: string): Pick<ResolutionOption, "enabled" | "disabledReason"> {
  return { enabled: false, disabledReason: reason };
}

function changeOf(finding: DeterministicFinding): { before: string; after: string } {
  return {
    before: finding.actual ?? stringValue(finding.deterministic?.actual),
    after: finding.expected ?? stringValue(finding.deterministic?.expected),
  };
}

const SHORT_FORM = 20;
const AROUND = 12;

/** The change, named on the button that makes it. */
function fixLabel(finding: DeterministicFinding): string {
  const { before, after } = changeOf(finding);
  if (before.trim() === "" && after.trim() === "") {
    if (after.length === before.length) return "Fix";
    return after.length < before.length ? "Remove extra space" : "Add space";
  }
  const short = before.length <= SHORT_FORM && after.length <= SHORT_FORM;
  // A lone mark between quote marks cannot be read: Change to ““”.
  return short && /[\p{L}\p{N}]/u.test(after) ? `Change to \u201c${after.trim()}\u201d` : "Fix";
}

/** Section and the words around the mark, so like findings can be told apart. */
function locationOfPassage(passage: ReviewItem["passages"][number]): string {
  const mark = passage.marks?.[0];
  const section = passage.label === "This passage" ? "" : passage.label;
  if (mark === undefined || mark[1] - mark[0] >= passage.excerpt.length) {
    return section === "" ? "In the text" : section;
  }
  const words = passage.excerpt
    .slice(Math.max(0, mark[0] - AROUND), mark[1] + AROUND)
    .replace(/ {2,}/g, (run) => "\u2423".repeat(run.length))
    .trim();
  const quote = `\u201c\u2026${words}\u2026\u201d`;
  return section === "" ? quote : `${section} \u00b7 ${quote}`;
}

function resolutionsFor(
  finding: DeterministicFinding,
  report: DeterministicReviewReport,
  actions: StyleItemActions,
): ResolutionOption[] {
  const canAccept = isCorrectable(finding) && actions.accept !== undefined;
  const group = canAccept ? groupFor(finding, report) : undefined;
  const fix: ResolutionOption[] = canAccept
    ? [
        {
          id: STYLE_RESOLUTION_IDS.accept,
          kind: "apply",
          label: fixLabel(finding),
          description: "Apply the suggested correction as a tracked change.",
          preview: previewFor(finding),
          enabled: true,
          preselected: true,
          oneClick: true,
          changeCount: 1,
          changes: [{ ...changeOf(finding), passage: 0 }],
        },
      ]
    : [];
  const fixAll: ResolutionOption[] =
    group === undefined || actions.acceptAllOfType === undefined
      ? []
      : [
          {
            id: STYLE_RESOLUTION_IDS.acceptAll,
            kind: "apply",
            label: `Fix all ${group.occurrenceIds.length}`,
            description: "Apply the same correction to every occurrence of this type.",
            preview: previewFor(finding),
            enabled: true,
            changeCount: group.occurrenceIds.length,
          },
        ];
  // With nothing to apply, going to the passage is the one thing that can be done.
  const goTo: ResolutionOption = {
    id: STYLE_RESOLUTION_IDS.goTo,
    kind: "edit",
    label: "Go to",
    description: "Move to this passage in the document.",
    placement: canAccept ? "passage" : "decision",
    passage: 0,
    ...(actions.goTo === undefined
      ? disabled("Going to the passage is not available in this view.")
      : { enabled: true }),
  };
  const skip: ResolutionOption = {
    id: STYLE_RESOLUTION_IDS.skip,
    kind: "acknowledge",
    label: "Acknowledge and skip",
    description: "Mark this as seen and leave it unchanged.",
    placement: "quiet",
    ...(actions.skip === undefined
      ? disabled("Acknowledging is not available in this view.")
      : { enabled: true }),
  };
  const ignore: ResolutionOption = {
    id: STYLE_RESOLUTION_IDS.ignore,
    kind: "notIssue",
    label: "Not an issue",
    description: "Dismiss this finding for this session.",
    placement: "quiet",
    ...(actions.ignore === undefined
      ? disabled("Dismissing is not available in this view.")
      : { enabled: true }),
  };
  return [...fix, ...fixAll, goTo, skip, ignore];
}

function noFixReason(finding: DeterministicFinding): string | undefined {
  if (isCorrectable(finding)) return undefined;
  return (
    finding.deterministic?.correctionReason ??
    "This check is report-only and has no automatic correction."
  );
}

function itemFor(
  finding: DeterministicFinding,
  report: DeterministicReviewReport,
  actions: StyleItemActions,
): ReviewItem {
  const classification = classificationOf(finding);
  // Dates and sums concern what the report says, so they are listed under Substance.
  const isFigure = finding.category.startsWith("figures.");
  const figureSummary =
    finding.category === "figures.date" ? DATE_SUMMARY : isFigure ? FIGURE_SUMMARY : undefined;
  const passage = passageOf(finding, actions.place);
  const beside = comparedNote(finding, STYLE_RESOLUTION_IDS.goToNote);
  const label = passage.label;
  const reason = noFixReason(finding);
  const rows = [
    { label: "Rule", value: finding.ruleId ?? finding.category },
    { label: "Category", value: finding.category },
    { label: "Classification", value: CLASSIFICATION_LABEL[classification] },
    { label: "Location", value: label },
    ...(finding.deterministic?.correctionReason === undefined
      ? []
      : [{ label: "Correction", value: finding.deterministic.correctionReason }]),
  ];
  return {
    key: occurrenceKey(finding),
    engine: isFigure ? "substance" : "style",
    itemClass: finding.category,
    priority: SEVERITY_PRIORITY[finding.severity],
    confidence: classification === "possible_inconsistency" ? "moderate" : "high",
    headline: finding.message,
    ...(isFigure ? { confidenceLabel: "Worked out on this computer" } : {}),
    summary: figureSummary ?? CLASSIFICATION_SUMMARY[classification],
    ...(reason === undefined ? {} : { notice: reason }),
    whyItMatters: isFigure ? FIGURE_REASON : "Consistent wording helps readers trust the document.",
    passages: [passage, ...beside.passages],
    location: locationOfPassage(passage),
    ...(finding.range.unit === "character"
      ? {
          anchor: {
            identity: `${ignoreIdentity(finding)}@${excerptOf(finding)}`,
            offset: finding.range.start,
          },
        }
      : {}),
    resolutions: [...resolutionsFor(finding, report, actions), ...beside.resolutions],
    recheck: { mode: "live" },
    related: [],
    details: { title: "Technical details", rows },
  };
}

/** Build Style review items and the resolution dispatcher for one report. */
export function buildStyleItems(
  fullReport: DeterministicReviewReport,
  actions: StyleItemActions = {},
): StyleItemsResult {
  const report = giveOneOwner(fullReport);
  const groupPresenter = buildStyleGroupItems(report, actions);
  const groupKeys = new Set(groupPresenter.items.map((item) => item.key));
  const findings = new Map<string, DeterministicFinding>();
  const groups = new Map<string, DeterministicFindingGroup>();
  const findingItems = report.findings
    .filter((finding) => {
      const groupKey = finding.deterministic?.groupKey;
      return groupKey === undefined || !groupKeys.has(groupKey);
    })
    .map((finding) => {
      const key = occurrenceKey(finding);
      findings.set(key, finding);
      const group = groupFor(finding, report);
      if (group !== undefined) groups.set(key, group);
      return itemFor(finding, report, actions);
    });
  const items = [...groupPresenter.items, ...findingItems];

  function onResolution(item: ReviewItem, resolution: ResolutionOption): void {
    if (item.itemClass === STYLE_GROUP_ITEM_CLASS) {
      groupPresenter.onResolution(item, resolution);
      return;
    }
    const finding = findings.get(item.key);
    if (finding === undefined) return;
    switch (resolution.id) {
      case STYLE_RESOLUTION_IDS.accept:
        actions.accept?.(finding);
        return;
      case STYLE_RESOLUTION_IDS.acceptAll: {
        const group = groups.get(item.key);
        if (group !== undefined) actions.acceptAllOfType?.(group);
        return;
      }
      case STYLE_RESOLUTION_IDS.goTo:
        actions.goTo?.(finding);
        return;
      case STYLE_RESOLUTION_IDS.goToNote:
        actions.goToNote?.(finding);
        return;
      case STYLE_RESOLUTION_IDS.skip:
        actions.skip?.(finding);
        return;
      case STYLE_RESOLUTION_IDS.ignore:
        actions.ignore?.(finding);
        return;
      default:
        return;
    }
  }

  return { items, onResolution };
}
