/**
 * Whole-section diff for the sparse `StyleProfile.variants` root (Batch 19 / D18).
 *
 * Equality is default-normalised through `resolveVariants`, so an absent root
 * and an all-default sparse root compare equal. When they differ, added and
 * removed sections are named and changed sections list their differing child
 * fields once — never an array of up to 200 `spelling.exceptions` entries.
 */
import { resolveVariants, type StyleProfileVariants } from "../core/domain/StyleProfileVariants";

export interface VariantFieldChange {
  readonly field: "Style variants";
  readonly from: string;
  readonly to: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asVariants(value: unknown): StyleProfileVariants | undefined {
  return isRecord(value) ? (value as unknown as StyleProfileVariants) : undefined;
}

function resolvedRecord(value: unknown): Record<string, unknown> {
  const resolved = resolveVariants({ variants: asVariants(value) });
  return isRecord(resolved) ? resolved : {};
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function describeValue(value: unknown): string {
  if (value === null || value === undefined) return "None";
  if (Array.isArray(value)) return plural(value.length, "item");
  if (isRecord(value)) return plural(Object.keys(value).length, "field");
  return String(value);
}

function describeSide(record: Record<string, unknown>): string {
  const parts: string[] = [];
  Object.keys(record)
    .sort()
    .forEach((section) => {
      const value = record[section];
      if (isRecord(value)) {
        const keys = Object.keys(value).sort();
        if (keys.length === 0) parts.push(`${section}: None`);
        keys.forEach((key) => parts.push(`${section}.${key}: ${describeValue(value[key])}`));
        return;
      }
      parts.push(`${section}: ${describeValue(value)}`);
    });
  return parts.length === 0 ? "None" : parts.join("; ");
}

function changedPaths(section: string, left: unknown, right: unknown): string[] {
  if (!isRecord(left) || !isRecord(right)) return [section];
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys]
    .sort()
    .filter((key) => stable(left[key]) !== stable(right[key]))
    .map((key) => `${section}.${key}`);
}

/** Diff two sparse variant values; `undefined` when default-normalised equal. */
export function diffVariantValues(
  fromValue: unknown,
  toValue: unknown,
): VariantFieldChange | undefined {
  const left = resolvedRecord(fromValue);
  const right = resolvedRecord(toValue);
  if (stable(left) === stable(right)) return undefined;

  const leftSparse = asVariants(fromValue) ?? {};
  const rightSparse = asVariants(toValue) ?? {};
  const leftSections = new Set(Object.keys(leftSparse));
  const rightSections = new Set(Object.keys(rightSparse));
  const added = Object.keys(rightSparse)
    .filter((section) => !leftSections.has(section))
    .sort();
  const removed = Object.keys(leftSparse)
    .filter((section) => !rightSections.has(section))
    .sort();
  const changed = Object.keys(leftSparse)
    .filter((section) => rightSections.has(section))
    .sort()
    .flatMap((section) => changedPaths(section, left[section], right[section]));

  const parts: string[] = [];
  if (added.length > 0) parts.push(`Added: ${added.join(", ")}`);
  if (changed.length > 0) parts.push(`Changed: ${changed.join(", ")}`);
  if (removed.length > 0) parts.push(`Removed: ${removed.join(", ")}`);
  return {
    field: "Style variants",
    from: describeSide(left),
    to: `${describeSide(right)} (${parts.join("; ")})`,
  };
}
