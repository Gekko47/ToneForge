/**
 * System One compiler (R5, original §20).
 *
 * Compiles a DecisionPlan into a model request:
 * - binary → yes/no probability
 * - choice → bounded choice distribution
 * - score → ordered score
 *
 * The C1–C10 engine must not contain model-specific request logic.
 *
 * Like every prompt builder, compilation requires `includeRawText === true`:
 * raw document text must not leave the add-in without the run's explicit
 * opt-in, so the gate throws before a prompt string exists. Exact evidence is
 * additionally gated on the plan's `allowUnredacted` flag (D13): when the run
 * did not opt out of redaction, the evidence text is redacted before it is
 * placed in the prompt.
 */

import type { DecisionPlan, ProjectedClaimState } from "@/analysis/consistency/contracts/plan";
import { redactSensitiveText } from "@/shared/utils/redaction";

/** Compile options. Raw text requires an explicit boolean opt-in. */
export interface CompileOptions {
  readonly includeRawText: boolean;
}

/** Compiled model request. */
export interface CompiledRequest {
  readonly prompt: string;
  readonly systemPrompt: string;
  readonly temperature: number;
  readonly maxTokens: number;
}

/** System One compiler. */
export class SystemOneCompiler {
  /** Compile a DecisionPlan into a model request. */
  compile(
    plan: DecisionPlan,
    options: CompileOptions = { includeRawText: false },
  ): CompiledRequest {
    if (options.includeRawText !== true) {
      throw new Error(
        "SystemOneCompiler.compile requires includeRawText: true — raw document text must not leave the add-in without explicit user opt-in",
      );
    }
    const systemPrompt = this.buildSystemPrompt();
    const prompt = this.buildPrompt(plan);

    return {
      prompt,
      systemPrompt,
      temperature: 0.1, // Low temperature for consistent decisions
      maxTokens: 4096,
    };
  }

  /** Build the system prompt. */
  private buildSystemPrompt(): string {
    return `You are a consistency decision model for construction delay expert reports.
Your task is to answer typed questions about claim comparisons.
Each question is one of: binary (yes/no), choice (from options), or score (numeric range).
Answer only the questions asked. Do not add explanations unless requested.
Output format: JSON array of answers matching the question order.`;
  }

  /** Build the user prompt from the plan. */
  private buildPrompt(plan: DecisionPlan): string {
    const parts: string[] = [];

    parts.push(`Revision: ${plan.revision}`);
    parts.push(`Questions: ${plan.questions.length}`);
    parts.push(
      `Budget: maxQuestions=${plan.budget.maxQuestions}, maxExpansions=${plan.budget.maxExpansions}`,
    );
    parts.push(`Allow unredacted: ${plan.allowUnredacted}`);
    parts.push("");

    // Build a map from candidateId to projected state for context lookup
    const stateByCandidate = new Map(plan.projectedStates.map((s) => [s.candidateId, s]));

    // Expanded context, keyed by candidate, from the single expansion pass.
    const expandedByCandidate = new Map<string, string[]>();
    plan.expandedContext.forEach((entry) => {
      const list = expandedByCandidate.get(entry.candidateId) ?? [];
      list.push(`    [${entry.kind}] ${this.evidence(entry.content, plan)}`);
      expandedByCandidate.set(entry.candidateId, list);
    });

    plan.questions.forEach((question) => {
      parts.push(`Question ${question.id} (${question.kind}):`);
      parts.push(`  Subject: ${question.subjectId}`);
      parts.push(`  Prompt: ${question.prompt}`);

      if (question.kind === "choice") {
        parts.push(`  Options: ${question.options.join(", ")}`);
      } else if (question.kind === "score") {
        parts.push(`  Range: ${question.min} to ${question.max}`);
      }

      // Include the full projected state, deterministic answers, and diff
      // contents for this question's candidate.
      const state = stateByCandidate.get(question.subjectId);
      if (state !== undefined) {
        parts.push("  Context:");
        parts.push(`    Check: ${state.checkId}`);
        if (state.promise !== undefined) {
          parts.push(`    Section promises: ${this.evidence(state.promise, plan)}`);
        }
        parts.push("    Left state:");
        this.formatClaimState(state.left, plan).forEach((line) => parts.push(`      ${line}`));
        parts.push("    Right state:");
        this.formatClaimState(state.right, plan).forEach((line) => parts.push(`      ${line}`));

        parts.push("    Deterministic answers:");
        if (state.deterministicAnswers.length === 0) {
          parts.push("      (none)");
        } else {
          state.deterministicAnswers.forEach((answer) => {
            parts.push(
              `      ${answer.question}=${answer.holds} (${this.evidence(answer.reason, plan)})`,
            );
          });
        }

        parts.push("    Unresolved questions:");
        if (state.unresolvedQuestions.length === 0) {
          parts.push("      (none)");
        } else {
          state.unresolvedQuestions.forEach((unresolved) => {
            parts.push(`      ${unresolved.question}: ${this.evidence(unresolved.reason, plan)}`);
          });
        }

        parts.push("    Diff matches:");
        if (state.diff.matches.length === 0) {
          parts.push("      (none)");
        } else {
          state.diff.matches.forEach((match) => {
            parts.push(`      ${match.field}: ${this.evidence(match.value, plan)}`);
          });
        }

        parts.push("    Diff differences:");
        if (state.diff.differences.length === 0) {
          parts.push("      (none)");
        } else {
          state.diff.differences.forEach((difference) => {
            parts.push(
              `      ${difference.field}: ${this.evidence(difference.left, plan)} vs ${this.evidence(difference.right, plan)}`,
            );
          });
        }

        parts.push("    Diff unknowns:");
        if (state.diff.unknowns.length === 0) {
          parts.push("      (none)");
        } else {
          state.diff.unknowns.forEach((unknown) => {
            parts.push(`      ${unknown.field}: ${this.evidence(unknown.reason, plan)}`);
          });
        }
      }

      // Expanded context retrieved for this candidate, if any.
      const expanded = expandedByCandidate.get(question.subjectId);
      if (expanded !== undefined && expanded.length > 0) {
        parts.push("  Expanded context:");
        expanded.forEach((line) => parts.push(line));
      }

      parts.push("");
    });

    parts.push("Answer as JSON array: [{questionId, answer, confidence, reasoning?}]");

    return parts.join("\n");
  }

  /** Serialize the projected claim state the model needs for this question. */
  private formatClaimState(claim: ProjectedClaimState, plan: DecisionPlan): string[] {
    const lines: string[] = [];
    const add = (label: string, value: string | number | undefined): void => {
      if (value === undefined) return;
      const text = String(value);
      if (text.length === 0) return;
      lines.push(`${label}: ${this.evidence(text, plan)}`);
    };

    add("Claim", claim.claimId);
    add("Predicate", claim.predicate);
    if (claim.subjectIds.length > 0) add("Entities", claim.subjectIds.join(", "));
    if (claim.eventIds.length > 0) add("Events", claim.eventIds.join(", "));
    if (claim.programmeIds.length > 0) add("Programme IDs", claim.programmeIds.join(", "));
    if (claim.objectIds.length > 0) add("Objects", claim.objectIds.join(", "));
    if (claim.workItemIds.length > 0) add("Work items", claim.workItemIds.join(", "));
    if (claim.documentRefIds.length > 0) add("Document refs", claim.documentRefIds.join(", "));

    if (claim.programme !== undefined) {
      const programme = claim.programme;
      const details = [`type=${programme.type}`];
      if (programme.identifier !== undefined) details.push(`identifier=${programme.identifier}`);
      if (programme.title !== undefined) details.push(`title=${programme.title}`);
      if (programme.revision !== undefined) details.push(`revision=${programme.revision}`);
      if (programme.statusDate !== undefined) {
        details.push(`statusDate=${this.formatDate(programme.statusDate)}`);
      }
      if (programme.dataDate !== undefined) {
        details.push(`dataDate=${this.formatDate(programme.dataDate)}`);
      }
      if (programme.source !== undefined) details.push(`source=${programme.source}`);
      add("Programme", details.join(" "));
    }

    if (claim.values.length > 0) {
      const values = claim.values.map((value) => {
        const details = [`raw=${value.raw}`];
        if (value.normalized !== undefined) details.push(`normalized=${value.normalized}`);
        if (value.unit !== undefined) details.push(`unit=${value.unit}`);
        if (value.currency !== undefined) details.push(`currency=${value.currency}`);
        return details.join(" ");
      });
      add("Values", values.join("; "));
    }

    if (claim.dates.length > 0) {
      const dates = claim.dates.map((entry) => `${entry.role}=${this.formatDate(entry.date)}`);
      add("Dates", dates.join("; "));
    }

    const scopeDetails = [`kind=${claim.scope.kind}`];
    if (claim.scope.description !== undefined) {
      scopeDetails.push(`description=${claim.scope.description}`);
    }
    add("Scope", scopeDetails.join(" "));

    if (claim.scenario !== undefined) {
      const scenario = claim.scenario;
      const details = [`type=${scenario.type}`];
      if (scenario.description !== undefined) details.push(`description=${scenario.description}`);
      if (scenario.owner !== undefined) {
        details.push(`owner=${this.formatParty(scenario.owner)}`);
      }
      add("Scenario", details.join(" "));
    }

    add("Attribution", claim.attribution);

    if (claim.qualifiers.length > 0) add("Qualifiers", claim.qualifiers.join("; "));

    if (claim.contractualBasis.length > 0) {
      const basis = claim.contractualBasis.map((entry) => {
        const details = [`reference=${entry.reference}`];
        if (entry.clause !== undefined) details.push(`clause=${entry.clause}`);
        if (entry.text !== undefined) details.push(`text=${entry.text}`);
        return details.join(" ");
      });
      add("Contractual basis", basis.join("; "));
    }

    if (claim.evidence !== undefined) {
      const evidence = claim.evidence;
      const details = [`exactText=${evidence.exactText}`, `paragraphId=${evidence.paragraphId}`];
      if (evidence.sectionId !== undefined) details.push(`sectionId=${evidence.sectionId}`);
      if (evidence.sectionPath.length > 0) {
        details.push(`sectionPath=${evidence.sectionPath.join(" > ")}`);
      }
      add("Evidence", details.join(" | "));
    }

    if (claim.evidenceBasis.length > 0) {
      add(
        "Evidence basis",
        claim.evidenceBasis.map((entry) => `${entry.anchorId}:${entry.role}`).join(", "),
      );
    }

    if (claim.delay !== undefined) {
      const delay = claim.delay;
      const details: string[] = [];
      const pushOptional = (label: string, value: string | number | undefined): void => {
        if (value !== undefined) details.push(`${label}=${value}`);
      };
      pushOptional("criticality", delay.criticality);
      pushOptional("excusability", delay.excusability);
      pushOptional("compensability", delay.compensability);
      pushOptional("concurrency", delay.concurrency);
      pushOptional("prolongation", delay.prolongation);
      pushOptional("disruption", delay.disruption);
      pushOptional("durationText", delay.durationText);
      pushOptional("durationDays", delay.durationDays);
      pushOptional("durationBasis", delay.durationBasis);
      pushOptional("analysisMethod", delay.analysisMethod);
      pushOptional("criticalPath", delay.criticalPath);
      if (delay.affectedActivities !== undefined && delay.affectedActivities.length > 0) {
        pushOptional("affectedActivities", delay.affectedActivities.join(", "));
      }
      pushOptional("cause", delay.cause);
      pushOptional("effect", delay.effect);
      pushOptional("programmeBasis", delay.programmeBasis);
      if (delay.analysisWindow !== undefined) {
        details.push(`analysisWindow=${this.formatRange(delay.analysisWindow)}`);
      }
      pushOptional("floatDays", delay.floatDays);
      pushOptional("completionImpact", delay.completionImpact);
      if (details.length > 0) add("Delay", details.join(" "));
    }

    if (claim.quantum !== undefined) {
      const quantum = claim.quantum;
      const details: string[] = [];
      const pushOptional = (label: string, value: string | number | undefined): void => {
        if (value !== undefined) details.push(`${label}=${value}`);
      };
      pushOptional("headType", quantum.headType);
      pushOptional("costType", quantum.costType);
      pushOptional("amount", quantum.amount);
      pushOptional("currency", quantum.currency);
      if (quantum.baseDate !== undefined) {
        details.push(`baseDate=${this.formatDate(quantum.baseDate)}`);
      }
      pushOptional("basis", quantum.basis);
      pushOptional("escalation", quantum.escalation);
      if (quantum.valuationPeriod !== undefined) {
        details.push(`valuationPeriod=${this.formatRange(quantum.valuationPeriod)}`);
      }
      pushOptional("quantity", quantum.quantity);
      pushOptional("unit", quantum.unit);
      pushOptional("rate", quantum.rate);
      pushOptional("valuationMethod", quantum.valuationMethod);
      pushOptional("gross", quantum.gross);
      pushOptional("net", quantum.net);
      pushOptional("tax", quantum.tax);
      pushOptional("overhead", quantum.overhead);
      pushOptional("profit", quantum.profit);
      if (quantum.calculationSources !== undefined && quantum.calculationSources.length > 0) {
        pushOptional("calculationSources", quantum.calculationSources.join(", "));
      }
      if (details.length > 0) add("Quantum", details.join(" "));
    }

    if (claim.causation !== undefined) {
      const causation = claim.causation;
      const details: string[] = [];
      if (causation.assertedCause !== undefined) {
        details.push(`assertedCause=${causation.assertedCause}`);
      }
      if (causation.assertedEffect !== undefined) {
        details.push(`assertedEffect=${causation.assertedEffect}`);
      }
      if (causation.basis !== undefined) details.push(`basis=${causation.basis}`);
      if (details.length > 0) add("Causation", details.join(" "));
    }

    if (claim.responsibility !== undefined) {
      const responsibility = claim.responsibility;
      const details: string[] = [];
      if (responsibility.party !== undefined) {
        details.push(`party=${this.formatParty(responsibility.party)}`);
      }
      if (responsibility.allocation !== undefined) {
        details.push(`allocation=${responsibility.allocation}`);
      }
      if (responsibility.basis !== undefined) details.push(`basis=${responsibility.basis}`);
      if (details.length > 0) add("Responsibility", details.join(" "));
    }

    return lines;
  }

  private formatDate(date: {
    readonly iso: string;
    readonly raw: string;
    readonly coarse: boolean;
  }): string {
    const dateText = date.iso.length > 0 ? date.iso : date.raw;
    return date.coarse ? `${dateText} (coarse)` : dateText;
  }

  private formatRange(range: {
    readonly start?:
      { readonly iso: string; readonly raw: string; readonly coarse: boolean } | undefined;
    readonly end?:
      { readonly iso: string; readonly raw: string; readonly coarse: boolean } | undefined;
  }): string {
    const start = range.start === undefined ? "unknown" : this.formatDate(range.start);
    const end = range.end === undefined ? "unknown" : this.formatDate(range.end);
    return `${start} to ${end}`;
  }

  private formatParty(party: {
    readonly id: string;
    readonly name: string;
    readonly role?: string | undefined;
  }): string {
    const role = party.role === undefined ? "" : ` role=${party.role}`;
    return `${party.name} (${party.id})${role}`;
  }

  /** Exact evidence when unredacted is allowed, redacted text otherwise. */
  private evidence(text: string, plan: DecisionPlan): string {
    return plan.allowUnredacted ? text : redactSensitiveText(text);
  }
}
