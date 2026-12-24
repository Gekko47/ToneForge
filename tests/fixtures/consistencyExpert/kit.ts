/** Shared shape of the X1-X8 expert-report fixtures. Every sentence is invented. */
export type CoverageStatus = "supported" | "partial" | "gap" | "out_of_scope";

export interface ExpertStatement {
  /** Verbatim sentence; it becomes one paragraph and its own evidence. */
  readonly text: string;
  readonly claim: Readonly<Record<string, unknown>>;
}

export interface ExpertCase {
  readonly name: string;
  readonly inconsistent: boolean;
  readonly statements: readonly ExpertStatement[];
}

export interface ExpertCategory {
  readonly id: string;
  readonly status: CoverageStatus;
  readonly cases: readonly ExpertCase[];
}

export function statement(text: string, claim: Record<string, unknown>): ExpertStatement {
  return {
    text,
    claim: {
      claimClass: "FACT_ASSERTION",
      speaker: { id: "party-author", name: "The Author" },
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scope: { kind: "universal" },
      ...claim,
    },
  };
}

/** A contradicting pair and its consistent control. */
export function pair(
  name: string,
  inconsistent: readonly ExpertStatement[],
  consistent: readonly ExpertStatement[],
): ExpertCase[] {
  return [
    { name, inconsistent: true, statements: inconsistent },
    { name: `${name} (control)`, inconsistent: false, statements: consistent },
  ];
}
