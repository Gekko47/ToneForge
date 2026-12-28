/**
 * What the author says a section is for, where the heading was read wrongly (TN-2).
 *
 * Held for the session only: it belongs to one document, and its headings are the
 * document's own words. Tone on this computer and Tone with AI both read it.
 */
import { useSyncExternalStore } from "react";
import type { SectionPurposes } from "../../analysis/tone/engine/sections";
import type { SectionFunction } from "../../analysis/structure";

let purposes: SectionPurposes = {};
const listeners = new Set<() => void>();

export const sectionPurposes = (): SectionPurposes => purposes;

export function correctPurpose(key: string, purpose: SectionFunction): void {
  purposes = { ...purposes, [key]: purpose };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useSectionPurposes = (): SectionPurposes =>
  useSyncExternalStore(subscribe, sectionPurposes, sectionPurposes);
