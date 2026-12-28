/** The Tone presenter (Batch 41 / W4.9): tone issues -> `ReviewItem`s. */
import type { StatementKind, ToneIssue } from "../../../analysis/tone/contracts/issue";
import type { ToneView, ToneViewIssue } from "../../../analysis/tone/presentation/viewModel";
import type { ReviewItem, ReviewPassage } from "../reviewItem";
import type { RecheckOutcome, ResolutionOption } from "../resolutions";

export const TONE_RESOLUTION_IDS = {
  fixMyself: "tone-fix-myself",
  replace: "tone-replace",
  skip: "tone-skip",
  notIssue: "tone-not-issue",
  updateStandard: "tone-update-standard",
  goTo: "tone-go-to",
} as const;

export interface ToneItemActions {
  /** Move to one of the quoted passages, by its place in `quotedIn`. */
  goTo?: (issue: ToneIssue, passage: number) => void;
  fixMyself?: (issue: ToneIssue) => void;
  replace?: (issue: ToneIssue) => void;
  skip?: (issue: ToneIssue) => void;
  notIssue?: (issue: ToneIssue) => void;
  updateStandard?: (issue: ToneIssue) => void;
  recheck?: (issue: ToneIssue) => Promise<RecheckOutcome>;
}

export interface ToneItemsResult {
  items: ReviewItem[];
  onResolution: (item: ReviewItem, resolution: ResolutionOption) => void;
}

const MAX_EXCERPT = 240;
const RECHECK_FALLBACK: RecheckOutcome = {
  status: "needsRecheck",
  note: "Run the tone review again to check this passage.",
};

function option(
  id: string,
  kind: ResolutionOption["kind"],
  label: string,
  description: string,
  available: boolean,
): ResolutionOption {
  return {
    id,
    kind,
    label,
    description,
    ...(available
      ? { enabled: true }
      : { enabled: false, disabledReason: `${label} is not available in this view.` }),
  };
}

const STATEMENTS: Readonly<Record<StatementKind, true>> = {
  opinionAsFact: true,
  certaintySwap: true,
};
const isAboutStatements = ({ subcategory }: ToneIssue): boolean =>
  Object.hasOwn(STATEMENTS, subcategory);

/** The quotes a finding shows, in order: this passage and the one it is compared with. */
export const quotedIn = (issue: ToneIssue): ToneIssue["evidence"] =>
  isAboutStatements(issue)
    ? issue.evidence
    : [...issue.evidence.slice(0, 1), ...issue.comparisonEvidence.slice(0, 1)];

/** The wording ladder: the author's own routes first (v2 §3.9). */
function resolutionsFor(issue: ToneIssue, actions: ToneItemActions): ResolutionOption[] {
  const excerpt = issue.evidence[0]?.excerpt ?? "";
  const goTo = (index: number): ResolutionOption => ({
    ...option(
      `${TONE_RESOLUTION_IDS.goTo}:${index}`,
      "edit",
      "Go to",
      "Move to this passage in the document.",
      actions.goTo !== undefined,
    ),
    placement: "passage",
    passage: index,
  });
  const shown = quotedIn(issue).length;
  const options: ResolutionOption[] = [
    option(
      TONE_RESOLUTION_IDS.fixMyself,
      "edit",
      "Fix it myself",
      "Go to the passage and edit it in the document.",
      actions.fixMyself !== undefined,
    ),
    {
      ...option(
        TONE_RESOLUTION_IDS.replace,
        "replace",
        "Write a replacement",
        "Type your own wording; it is checked here before it is applied.",
        actions.replace !== undefined,
      ),
      preview: () => Promise.resolve({ before: excerpt, after: excerpt }),
    },
    {
      ...option(
        TONE_RESOLUTION_IDS.skip,
        "acknowledge",
        "Acknowledge and skip",
        "Mark this as seen and leave the document unchanged.",
        actions.skip !== undefined,
      ),
      placement: "quiet",
    },
    {
      ...option(
        TONE_RESOLUTION_IDS.notIssue,
        "notIssue",
        "Not an issue",
        "Dismiss this difference as intended, for this session.",
        actions.notIssue !== undefined,
      ),
      placement: "quiet",
    },
    ...Array.from({ length: Math.max(1, shown) }, (_, index) => goTo(index)),
  ];
  // Offered only once it can run; a permanently disabled control is noise.
  if (issue.comparedWith === "profile" && actions.updateStandard !== undefined) {
    options.push({
      ...option(
        TONE_RESOLUTION_IDS.updateStandard,
        "updateStandard",
        "Update standard",
        "Change the expected tone in your profile.",
        true,
      ),
      placement: "about",
    });
  }
  return options;
}

function passage(
  role: ReviewPassage["role"],
  label: string,
  excerpt: string,
  span?: ToneIssue["evidence"][number],
): ReviewPassage {
  return {
    role,
    label,
    excerpt: excerpt.slice(0, MAX_EXCERPT),
    locator:
      span === undefined
        ? { label }
        : { label, startOffset: span.documentStart, endOffset: span.documentEnd },
  };
}

function passagesFor(entry: ToneViewIssue): ReviewPassage[] {
  const { issue, section } = entry;
  if (isAboutStatements(issue)) {
    const label = section.trim() || "This passage";
    return quotedIn(issue).map((span) => passage("this", label, span.excerpt, span));
  }
  const [first] = issue.evidence;
  const [compared] = issue.comparisonEvidence;
  return [
    passage("this", section.trim() || "This passage", first?.excerpt ?? "", first),
    compared === undefined
      ? passage(
          "compared",
          issue.comparedWith === "profile" ? "Your profile" : "The rest of the document",
          `Expected: ${issue.baseline.label}.`,
        )
      : passage("compared", "Elsewhere in the document", compared.excerpt, compared),
  ];
}

function itemFor(entry: ToneViewIssue, actions: ToneItemActions): ReviewItem {
  const { issue } = entry;
  const view = issue.presentation;
  const rows = [
    {
      label: "Compared with",
      value: issue.comparedWith === "profile" ? "your profile" : "the rest of the document",
    },
    ...(isAboutStatements(issue)
      ? []
      : [
          { label: "This passage reads", value: issue.observed.label },
          { label: "Expected", value: issue.baseline.label },
        ]),
    { label: "Section purpose", value: issue.observed.sectionFunction.replace(/_/g, " ") },
  ];
  if (issue.adjudication.reason !== undefined) {
    rows.push({ label: "Second check", value: issue.adjudication.reason });
  }
  issue.caveats.forEach((caveat) => rows.push({ label: "Note", value: caveat }));
  return {
    key: issue.id,
    engine: "tone",
    itemClass: issue.dimension,
    priority: issue.severity === "informational" ? "info" : issue.severity,
    confidence: issue.confidence,
    headline: view.headline,
    summary: view.description,
    whyItMatters: view.whyItMatters,
    passages: passagesFor(entry),
    location: entry.section.trim() || "In the text",
    resolutions: resolutionsFor(issue, actions),
    recheck: {
      mode: "local",
      run: (): Promise<RecheckOutcome> =>
        actions.recheck?.(issue) ?? Promise.resolve({ ...RECHECK_FALLBACK }),
    },
    related: [],
    details: { title: "What was checked", rows },
  };
}

/** Build Tone review items, priorities first, and the resolution dispatcher. */
export function buildToneItems(view: ToneView, actions: ToneItemActions = {}): ToneItemsResult {
  const entries = [...view.priorities, ...view.minor];
  const byKey = new Map(entries.map((entry) => [entry.issue.id, entry.issue]));
  const handlers: Readonly<Record<string, ((issue: ToneIssue) => void) | undefined>> = {
    [TONE_RESOLUTION_IDS.fixMyself]: actions.fixMyself,
    [TONE_RESOLUTION_IDS.replace]: actions.replace,
    [TONE_RESOLUTION_IDS.skip]: actions.skip,
    [TONE_RESOLUTION_IDS.notIssue]: actions.notIssue,
    [TONE_RESOLUTION_IDS.updateStandard]: actions.updateStandard,
  };
  return {
    items: entries.map((entry) => itemFor(entry, actions)),
    onResolution: (item, resolution): void => {
      const issue = byKey.get(item.key);
      if (issue === undefined) return;
      if (resolution.id.startsWith(TONE_RESOLUTION_IDS.goTo)) {
        actions.goTo?.(issue, resolution.passage ?? 0);
        return;
      }
      handlers[resolution.id]?.(issue);
    },
  };
}
