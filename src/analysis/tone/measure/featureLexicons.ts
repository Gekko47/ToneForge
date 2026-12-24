/**
 * Closed support lexicons for measured tone features (Batch 34 / W4.2).
 *
 * These are plain word sets used by sentence architecture and passive-candidate
 * detection; they are separate from the named marker classes in `markers.ts`.
 * Compiled once at module load; no regex runs per token or sentence.
 */
import { MARKER_CLASSES, type MarkerClassId } from "./markers";

const WORD_SEPARATOR = /\s+/;

function wordSet(source: string): ReadonlySet<string> {
  const words = new Set<string>();
  source
    .trim()
    .toLowerCase()
    .split(WORD_SEPARATOR)
    .forEach((word) => {
      if (word.length > 0) words.add(word);
    });
  return words;
}

export const SUBORDINATION_MARKERS: ReadonlySet<string> = wordSet(`
  although though because since unless while whereas if when whenever where
  which who whom whose after before until whether
`);

export const PASSIVE_AUXILIARIES: ReadonlySet<string> = MARKER_CLASSES.passiveAuxiliaries.words;

export const PASSIVE_INTERVENING: ReadonlySet<string> = wordSet(`
  not never also often usually generally clearly commonly widely frequently
  sometimes always already still
`);

export const IRREGULAR_PARTICIPLES: ReadonlySet<string> = wordSet(`
  done made given taken seen known found held written shown told sent built kept
  left set put brought bought thought caught taught understood sold paid led met
  run begun broken chosen driven forgotten hidden lost meant read said worn won
  drawn grown thrown flown blown torn sworn struck bound dealt dug felt fought
  heard hung laid lent lit ridden risen shaken shot shut slept spent split spread
  stood stolen stuck swept swung wept wound fed bred
`);

export const NON_PARTICIPLE_ED: ReadonlySet<string> = wordSet(`
  bed bleed breed bred creed deed exceed feed fed greed hatred hundred indeed
  instead jagged kindred led need proceed ragged red reed rugged sacred seed shed
  sled speed steed succeed weed wicked
  tired interested bored worried surprised confused pleased delighted disappointed
  frightened scared amazed shocked embarrassed annoyed frustrated married acquainted
  accustomed deceased retired
`);

export const CONNECTIVE_CLASS_IDS: readonly MarkerClassId[] = [
  "connectiveAdditive",
  "connectiveContrastive",
  "connectiveCausal",
  "connectiveInferential",
  "connectiveConcessive",
  "connectiveSequencing",
  "connectiveSummary",
];
