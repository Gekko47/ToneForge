import { fixture } from "./types";

/** T1 overall tone, T2 voice, T3 formality, T4 audience level. */
export const VOICE_FIXTURES = [
  fixture("T1", "tone.stance", "neutral_objective", "persuasive_advocacy", "recommendations"),
  fixture("T2", "voice.person", "third", "first", "opinion"),
  fixture("T3", "formality.label", "formal", "informal"),
  fixture("T4", "register.primary", "expert", "plain"),
];
