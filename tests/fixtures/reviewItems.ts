/**
 * Shared review-item fixtures for the workspace tests (v2 §3.2).
 *
 * Every fixture is schema-valid: resolutions carry the previews and reasons
 * the invariant requires, and a re-check spec is always present.
 */
import type {
  ReviewItem,
  ReviewPassage,
  ReviewPriority,
  Confidence,
} from "../../src/taskpane/workspace/reviewItem";
import type { ChangePreview, ResolutionOption } from "../../src/taskpane/workspace/resolutions";

export async function previewChange(): Promise<ChangePreview> {
  return { before: "This is important.", after: "This may be important." };
}

export function samplePassages(): ReviewPassage[] {
  return [
    {
      role: "this",
      label: "Section 5.2, paragraph 1",
      excerpt: "The summary states this more firmly than section 5.2.",
      locator: { section: "5.2", label: "Section 5.2" },
    },
    {
      role: "compared",
      label: "Section 5.1, paragraph 2",
      excerpt: "Most claims in this section use qualifying words.",
      locator: { section: "5.1", sectionPath: ["5", "5.1"] },
    },
  ];
}

const DEFAULT_LABELS: Readonly<Record<ResolutionOption["kind"], string>> = {
  apply: "Fix",
  replace: "Write a replacement",
  suggest: "Ask for a suggested rewrite",
  edit: "Go to",
  decide: "Next",
  acknowledge: "Acknowledge and skip",
  notIssue: "Not an issue",
  updateStandard: "Update standard",
};

export function makeResolution(
  id: string,
  kind: ResolutionOption["kind"],
  overrides: Partial<ResolutionOption> = {},
): ResolutionOption {
  const needsPreview = kind === "apply" || kind === "replace" || kind === "suggest";
  const base: ResolutionOption = {
    id,
    kind,
    label: DEFAULT_LABELS[kind],
    description: `Plain outcome for ${id}.`,
    enabled: true,
    ...(needsPreview ? { preview: previewChange } : {}),
    ...(kind === "suggest" ? { parent: "replace" as const } : {}),
    ...overrides,
  };
  return base;
}

export function sampleResolutions(): ResolutionOption[] {
  return [
    makeResolution("fix", "apply"),
    makeResolution("go", "edit", { placement: "passage", passage: 0 }),
    makeResolution("ack", "acknowledge", { placement: "quiet" }),
    makeResolution("not-issue", "notIssue", { placement: "quiet" }),
  ];
}

export interface SampleItemOptions {
  key?: string | undefined;
  engine?: ReviewItem["engine"] | undefined;
  itemClass?: string | undefined;
  priority?: ReviewPriority | undefined;
  confidence?: Confidence | undefined;
  headline?: string | undefined;
  summary?: string | undefined;
  whyItMatters?: string | undefined;
}

export function sampleReviewItem(overrides: Partial<ReviewItem> = {}): ReviewItem {
  return {
    key: "item-1",
    engine: "tone",
    itemClass: "tone-issue",
    priority: "high",
    confidence: "moderate",
    headline: "Summary states this more firmly than section 5.2",
    summary: "This passage reads more firmly than the rest of the section.",
    whyItMatters: "Readers may take the claim as stronger than the document supports.",
    passages: samplePassages(),
    resolutions: sampleResolutions(),
    recheck: { mode: "live" },
    related: [],
    ...overrides,
  };
}

export function sampleReviewItems(): ReviewItem[] {
  return [
    sampleReviewItem({
      key: "style-1",
      engine: "style",
      itemClass: "variant-group",
      priority: "high",
      confidence: "high",
      headline: "14 uses of -ise against 1 -ize",
      summary: "One spelling variant appears once against a consistent rest.",
      whyItMatters: "Readers see an inconsistent house style in the same document.",
      passages: [
        {
          role: "this",
          label: "Section 2, paragraph 3",
          excerpt: "organize",
          locator: { section: "2" },
        },
      ],
    }),
    sampleReviewItem({
      key: "tone-1",
      engine: "tone",
      itemClass: "tone-issue",
      priority: "medium",
      confidence: "moderate",
      headline: "Summary states this more firmly than section 5.2",
      summary: "This passage reads more firmly than the rest of the section.",
    }),
    sampleReviewItem({
      key: "substance-1",
      engine: "substance",
      itemClass: "conflict",
      priority: "low",
      confidence: "low",
      headline: "Completion date differs",
      summary: "One statement gives a different completion date from the other.",
      whyItMatters: "Readers cannot tell which date is current.",
      passages: [
        {
          role: "this",
          label: "Section 4, paragraph 1",
          excerpt: "The work completes on 12 March.",
          locator: { section: "4" },
        },
        {
          role: "compared",
          label: "Section 6, paragraph 2",
          excerpt: "The work completes on 19 March.",
          locator: { section: "6" },
        },
      ],
    }),
  ];
}
