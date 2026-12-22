/**
 * Compact retained-profile snapshots (state v17, D18).
 *
 * A record keeps one full base profile; every published version and audit
 * snapshot stores a content hash, the base hash it applies to, and a
 * deterministic JSON delta. `materialiseSnapshotProfile` reverses the delta and
 * refuses a base or content hash mismatch. State v16 and earlier stored whole
 * profiles on every snapshot and are converted before parsing.
 */
import { z } from "zod";
import { hashText } from "../../shared/utils/text";
import { StyleProfileSchema, type StyleProfile } from "./StyleProfile";

const SnapshotPathSegmentSchema = z.union([z.string(), z.number().int().nonnegative()]);

const ProfileSnapshotOperationSchema = z
  .object({
    op: z.enum(["add", "replace", "remove"]),
    path: z.array(SnapshotPathSegmentSchema).min(1),
    value: z.unknown().optional(),
  })
  .strict();

export const ProfileSnapshotRefSchema = z
  .object({
    baseHash: z.string().min(1),
    profileHash: z.string().min(1),
    delta: z.array(ProfileSnapshotOperationSchema),
  })
  .strict();

export type ProfileSnapshotRef = z.infer<typeof ProfileSnapshotRefSchema>;
export type ProfileSnapshotOperation = z.infer<typeof ProfileSnapshotOperationSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (!isRecord(value)) return value;
  const sorted: Record<string, unknown> = {};
  Object.keys(value)
    .sort()
    .forEach((key) => {
      const entry = value[key];
      if (entry !== undefined) sorted[key] = canonicalise(entry);
    });
  return sorted;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalise(value));
}

/** Stable content identity for a profile snapshot. */
export function profileContentHash(profile: StyleProfile): string {
  const canonical = canonicalJson(profile);
  return `${hashText(canonical)}${hashText(`profile-v17:${canonical}`)}`;
}

function deepEquals(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length !== right.length) return false;
    return left.every((item, index) => deepEquals(item, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(right, key) && deepEquals(left[key], right[key]),
    );
  }
  return false;
}

function appendDelta(
  base: unknown,
  target: unknown,
  path: readonly (string | number)[],
  operations: ProfileSnapshotOperation[],
): void {
  if (deepEquals(base, target)) return;
  if (Array.isArray(base) && Array.isArray(target)) {
    const shared = Math.min(base.length, target.length);
    Array.from({ length: shared }, (_unused, index) => index).forEach((index) => {
      appendDelta(base[index], target[index], [...path, index], operations);
    });
    if (target.length > base.length) {
      Array.from({ length: target.length - shared }, (_unused, offset) => shared + offset).forEach(
        (index) => {
          operations.push({ op: "add", path: [...path, index], value: target[index] });
        },
      );
    } else if (base.length > target.length) {
      Array.from(
        { length: base.length - shared },
        (_unused, offset) => base.length - 1 - offset,
      ).forEach((index) => {
        operations.push({ op: "remove", path: [...path, index] });
      });
    }
    return;
  }
  if (isRecord(base) && isRecord(target)) {
    const keys = Array.from(new Set([...Object.keys(base), ...Object.keys(target)])).sort();
    keys.forEach((key) => {
      const inBase = Object.prototype.hasOwnProperty.call(base, key);
      const inTarget = Object.prototype.hasOwnProperty.call(target, key);
      if (inBase && !inTarget) {
        operations.push({ op: "remove", path: [...path, key] });
      } else if (!inBase && inTarget) {
        operations.push({ op: "add", path: [...path, key], value: target[key] });
      } else {
        appendDelta(base[key], target[key], [...path, key], operations);
      }
    });
    return;
  }
  operations.push({ op: "replace", path: [...path], value: target });
}

function resolveParent(root: unknown, segments: readonly (string | number)[]): unknown {
  let current = root;
  segments.slice(0, -1).forEach((segment) => {
    if (Array.isArray(current) && typeof segment === "number") {
      current = current[segment];
    } else if (isRecord(current) && typeof segment === "string") {
      current = current[segment];
    } else {
      throw new Error("Profile snapshot delta path does not exist in the base profile.");
    }
    if (current === undefined || current === null) {
      throw new Error("Profile snapshot delta path does not exist in the base profile.");
    }
  });
  return current;
}

function applyOperation(root: unknown, operation: ProfileSnapshotOperation): unknown {
  const last = operation.path[operation.path.length - 1];
  if (last === undefined) throw new Error("Profile snapshot delta path is empty.");
  const parent = resolveParent(root, operation.path);
  if (Array.isArray(parent)) {
    if (typeof last !== "number")
      throw new Error("Profile snapshot delta has a non-numeric index.");
    if (operation.op === "remove") parent.splice(last, 1);
    else if (operation.op === "add") parent.splice(last, 0, operation.value);
    else parent[last] = operation.value;
    return root;
  }
  if (isRecord(parent)) {
    if (typeof last !== "string") throw new Error("Profile snapshot delta has a non-string key.");
    if (operation.op === "remove") delete parent[last];
    else parent[last] = operation.value;
    return root;
  }
  throw new Error("Profile snapshot delta target is not an object or array.");
}

/** Encode one snapshot as a delta against the record's full base profile. */
export function createProfileSnapshotRef(
  base: StyleProfile,
  profile: StyleProfile,
): ProfileSnapshotRef {
  const delta: ProfileSnapshotOperation[] = [];
  appendDelta(base, profile, [], delta);
  return {
    baseHash: profileContentHash(base),
    profileHash: profileContentHash(profile),
    delta,
  };
}

/** Rebuild a stored snapshot from the record base and verify both hashes. */
export function materialiseSnapshotProfile(
  base: StyleProfile,
  ref: ProfileSnapshotRef,
): StyleProfile {
  if (profileContentHash(base) !== ref.baseHash) {
    throw new Error("Profile snapshot base does not match the record base profile.");
  }
  const working: unknown = JSON.parse(JSON.stringify(base));
  const materialised = ref.delta.reduce<unknown>(
    (current, operation) => applyOperation(current, operation),
    working,
  );
  const parsed = StyleProfileSchema.parse(materialised);
  if (profileContentHash(parsed) !== ref.profileHash) {
    throw new Error("Profile snapshot content hash does not match its delta.");
  }
  return parsed;
}
