/** What differs between two versions of a profile, row by row, and taking some rows from one. */
import { hasStyle, hasTone } from "../../core/domain/profileHalves";
import type { StyleProfile } from "../../core/domain/StyleProfile";
import { isUnset, UNSETTABLE_SETTINGS } from "../../core/domain/unsetSettings";
import { NOT_SET, PROFILE_ROWS, type ProfileRow } from "./rows";

function read(profile: StyleProfile, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (value, key) =>
        typeof value === "object" && value !== null
          ? (value as Record<string, unknown>)[key]
          : undefined,
      profile,
    );
}

/** Key order and unset keys are not a difference. */
function canonical(value: unknown): string {
  return (
    JSON.stringify(value, (_key, inner: unknown) =>
      typeof inner === "object" && inner !== null && !Array.isArray(inner)
        ? Object.fromEntries(
            Object.entries(inner).sort(([left], [right]) => left.localeCompare(right)),
          )
        : inner,
    ) ?? "undefined"
  );
}

function rowDiffers(row: ProfileRow, from: StyleProfile, to: StyleProfile): boolean {
  const belongs = (setting: string): boolean =>
    row.paths.some((path) => setting === path || setting.startsWith(`${path}.`));
  return (
    row.paths.some((path) => canonical(read(from, path)) !== canonical(read(to, path))) ||
    UNSETTABLE_SETTINGS.some(
      (setting) => belongs(setting) && isUnset(from, setting) !== isUnset(to, setting),
    )
  );
}

export interface RowChange {
  readonly id: string;
  readonly title: string;
  readonly from: string;
  readonly to: string;
}

/** What differs between two versions, one entry for each row. A half set or cleared is one. */
export function changedRows(from: StyleProfile, to: StyleProfile): RowChange[] {
  const changes: RowChange[] = [];
  const halves = [
    { half: "deterministic", title: "Style", has: hasStyle },
    { half: "semantic", title: "Tone", has: hasTone },
  ] as const;
  halves.forEach(({ half, title, has }) => {
    if (has(from) !== has(to)) {
      changes.push({
        id: half,
        title,
        from: has(from) ? "Set" : NOT_SET,
        to: has(to) ? "Set" : NOT_SET,
      });
      return;
    }
    if (!has(to)) return;
    PROFILE_ROWS.forEach((row) => {
      if (row.half !== half || !rowDiffers(row, from, to)) return;
      changes.push({ id: row.id, title: row.title, from: row.value(from), to: row.value(to) });
    });
  });
  return changes;
}

/** `base` with the settings of the named rows taken from `source`. */
export function takeRows(
  base: StyleProfile,
  source: StyleProfile,
  ids: ReadonlySet<string>,
): StyleProfile {
  const next = structuredClone(base) as unknown as Record<string, unknown>;
  PROFILE_ROWS.filter(({ id }) => ids.has(id)).forEach(({ paths }) => {
    paths.forEach((path) => {
      const keys = path.split(".");
      const last = keys.pop() ?? "";
      const parent = keys.reduce<Record<string, unknown>>((at, key) => {
        at[key] ??= {};
        return at[key] as Record<string, unknown>;
      }, next);
      const value = read(source, path);
      if (value === undefined) Reflect.deleteProperty(parent, last);
      else parent[last] = structuredClone(value);
    });
  });
  return next as unknown as StyleProfile;
}
