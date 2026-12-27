/**
 * The two halves of a profile: its style and its tone (ADR-0194).
 *
 * One profile holds both, but either can be "not set". `kind` records which, in
 * every saved version, so an unset half is never mistaken for a set of defaults
 * the author chose.
 */
import type { SemanticStyleProfile } from "./SemanticStyleProfile";
import type { StyleProfile } from "./StyleProfile";

/** The half a review reads. */
export type ProfileHalf = "deterministic" | "semantic";

export function hasStyle(profile: StyleProfile): boolean {
  return profile.kind !== "semantic";
}

export function hasTone(profile: StyleProfile): boolean {
  return profile.kind !== "deterministic";
}

export function hasHalf(profile: StyleProfile, half: ProfileHalf): boolean {
  return half === "semantic" ? hasTone(profile) : hasStyle(profile);
}

/** Set the tone and leave the style, set or not, as it is. */
export function withTone(profile: StyleProfile, semantic: SemanticStyleProfile): StyleProfile {
  return { ...profile, semantic, kind: hasStyle(profile) ? "combined" : "semantic" };
}

/** Set the style from `source` and keep the tone of `current`, set or not. */
export function withStyleOf(source: StyleProfile, current: StyleProfile): StyleProfile {
  return {
    ...source,
    semantic: current.semantic,
    kind: hasTone(current) ? "combined" : "deterministic",
  };
}
