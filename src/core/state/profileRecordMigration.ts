/**
 * v17 profile-record shape normalisation.
 *
 * State v17 stores every retained snapshot as a delta against the record's base
 * profile. These helpers read both the current shape and whole-snapshot v16
 * records, so earlier migrations keep landing in the shared reader, and fold a
 * legacy v0-v6 record into the current shape before it reaches the schema.
 */
import { z } from "zod";
import {
  convertProfileRecordToV17,
  ProfileRecordSchema,
  ProfileRecordV16Schema,
  type ProfileRecord,
} from "../domain/ProfileRecord";

/** Convert a whole-snapshot legacy record built by an earlier migration step. */
export function convertLegacyProfileRecord(raw: unknown): ProfileRecord {
  return convertProfileRecordToV17(ProfileRecordV16Schema.parse(raw));
}

function parseRecord(raw: unknown): ProfileRecord | null {
  const current = ProfileRecordSchema.safeParse(raw);
  if (current.success) return current.data;
  try {
    return convertLegacyProfileRecord(raw);
  } catch {
    return null;
  }
}

export function normalizeRecords(raw: unknown): Record<string, ProfileRecord> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, ProfileRecord> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([id, record]) => {
    if (!z.string().uuid().safeParse(id).success) return;
    const parsed = parseRecord(record);
    if (parsed !== null && parsed.id === id) {
      result[id] = parsed;
    }
  });
  return result;
}

/**
 * The semantic namespace, read the same way as the deterministic one.
 *
 * Same rule, same reason: a record that fails to parse is dropped individually so
 * one malformed profile cannot cost the rest, and it stops being reachable
 * through the active id. The namespace is separate because semantic review is a
 * separate product — but a namespace the user can write to and never read back
 * is not a namespace.
 */
export function normalizeSemanticRecords(raw: unknown): Record<string, ProfileRecord> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: Record<string, ProfileRecord> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([id, record]) => {
    if (!z.string().uuid().safeParse(id).success) return;
    const parsed = parseRecord(record);
    if (parsed !== null && parsed.id === id && parsed.kind === "semantic") {
      result[id] = parsed;
    }
  });
  return result;
}
