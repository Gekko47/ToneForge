/**
 * One difference is listed once (EN-1).
 *
 * A house rule reports each place, and a variant group counts the forms the document
 * mixes. Where both speak of the same difference, one of them goes: the group stays when
 * one press on it makes the profile's change in every place;
 * otherwise the house rule's findings stay, because they carry the change.
 */
import { VARIANT_ADAPTERS, type VariantOccurrence } from "../../../rules/variants";
import { renderOccurrence } from "../../../rules/variants/adapter";
import type {
  DeterministicFinding,
  DeterministicReviewReport,
} from "../../../analysis/deterministic/contracts";

/** The occurrence as it would read once the house rule's findings inside it are applied. */
function corrected(
  occurrence: VariantOccurrence,
  inside: readonly DeterministicFinding[],
): string | null {
  let text = occurrence.text;
  const fromLast = [...inside].sort((left, right) => right.range.start - left.range.start);
  for (const finding of fromLast) {
    const { expected } = finding;
    if (expected === undefined || finding.deterministic?.correctionAvailable !== true) return null;
    const start = finding.range.start - occurrence.documentStart;
    const end = finding.range.end - occurrence.documentStart;
    text = text.slice(0, start) + expected + text.slice(end);
  }
  return text;
}

export function giveOneOwner(report: DeterministicReviewReport): DeterministicReviewReport {
  const { findings, variantGroups: groups, variantOccurrences: occurrences = [] } = report;
  const houseFindings = findings
    .filter(
      (finding) =>
        finding.range.unit === "character" && finding.deterministic?.groupKey === undefined,
    )
    .sort((left, right) => left.range.start - right.range.start);
  const dropped = new Set<DeterministicFinding>();
  const droppedGroups = new Set<string>();
  const byGroup = new Map<string, VariantOccurrence[]>();
  occurrences.forEach((occurrence) => {
    if (occurrence.exempt !== undefined) return;
    const known = byGroup.get(occurrence.groupKey);
    if (known === undefined) byGroup.set(occurrence.groupKey, [occurrence]);
    else known.push(occurrence);
  });

  groups.forEach((group) => {
    const adapter = VARIANT_ADAPTERS.find(({ family }) => family === group.family);
    const places = byGroup.get(group.groupKey) ?? [];
    if (group.status === "consistent" || places.length === 0) return;
    const expected =
      group.profileExpectation.mode === "single" ? group.profileExpectation.formId : null;
    const settled = places.map((occurrence) => {
      const inside = houseFindings.filter(
        ({ range }) =>
          range.start >= occurrence.documentStart && range.end <= occurrence.documentEnd,
      );
      return { occurrence, inside, text: corrected(occurrence, inside) };
    });
    if (settled.every(({ inside }) => inside.length === 0)) return;

    const renders = (occurrence: VariantOccurrence, form: string): string | null => {
      if (occurrence.formId === form) return occurrence.text;
      const rendered = adapter === undefined ? null : renderOccurrence(adapter, occurrence, form);
      return rendered !== null && "exact" in rendered ? rendered.text : null;
    };
    if (group.safeOneClick && expected !== null) {
      settled.forEach(({ occurrence, inside, text }) => {
        if (text === renders(occurrence, expected)) inside.forEach((each) => dropped.add(each));
      });
      return;
    }
    // Every place ends in one form: either the texts agree, or the form itself does. A form
    // the group cannot write is taken on the house rule's word.
    const forms = [...new Set(places.map(({ formId }) => formId))];
    if (expected !== null) forms.push(expected);
    const oneText =
      new Set(settled.map(({ text }) => text)).size === 1 && settled[0]?.text !== null;
    const oneForm = forms.some((form) =>
      settled.every(({ occurrence, inside, text }) => {
        if (inside.length === 0) return occurrence.formId === form;
        const written = renders(occurrence, form);
        return text !== null && occurrence.formId !== form && (written ?? text) === text;
      }),
    );
    if (oneText || oneForm) droppedGroups.add(group.groupKey);
  });

  return {
    ...report,
    findings: findings.filter(
      (finding) =>
        !dropped.has(finding) && !droppedGroups.has(finding.deterministic?.groupKey ?? ""),
    ),
    variantGroups: groups.filter(({ groupKey }) => !droppedGroups.has(groupKey)),
  };
}
