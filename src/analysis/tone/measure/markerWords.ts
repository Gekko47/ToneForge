/**
 * Single-word marker lexicons for measured tone features (Batch 34 / W4.2).
 *
 * Closed, plain data, lower-cased once at module load. Template sources keep
 * the data compact and stable under Prettier; `markers.ts` turns each list
 * into a `Set<string>` and never builds a regex per token or sentence.
 */
import type { MarkerClassId } from "./markers";

const WORD_SEPARATOR = /\s+/;

function words(source: string): readonly string[] {
  return source
    .trim()
    .toLowerCase()
    .split(WORD_SEPARATOR)
    .filter((word) => word.length > 0);
}

export const MARKER_WORDS: Readonly<Record<MarkerClassId, readonly string[]>> = {
  hedges: words(`
    about above almost apparently arguably around fairly generally largely
    mainly mostly nearly often partly relatively roughly seemingly sometimes
    somewhat tend tends appear appears seem seems suggest suggests indicate
    indicates approximately virtually
  `),
  boosters: words(`
    clearly obviously certainly definitely undoubtedly undeniably unquestionably
    surely indisputably always never prove proves proven proved indeed
  `),
  modalStrong: words("must shall will cannot"),
  modalMedium: words("should would ought"),
  modalWeak: words("may might could can"),
  probabilityPhrases: words("probably likely unlikely possibly perhaps maybe presumably probable"),
  confidencePhrases: words(""),
  limitationMarkers: words("limitation limitations"),
  conditionals: words("if unless otherwise whenever"),
  contractions: words(`
    don't doesn't didn't isn't aren't wasn't weren't won't wouldn't couldn't
    shouldn't mustn't hasn't haven't hadn't can't it's that's there's here's what's
    who's let's i'm i've i'll i'd you're you've you'll you'd we're we've we'll
    we'd they're they've they'll they'd he's she's he'd she'd he'll she'll
  `),
  colloquialisms: words(`
    basically actually pretty stuff things got gets getting okay ok awesome
    huge practically anyway folks guys kids
  `),
  legalistic: words(`
    hereby herein hereunder hereof thereof therein thereunder whereas whereby
    aforesaid forthwith notwithstanding pursuant said thereinafter hereinafter
    witnesseth indemnify indemnity covenant clause subclause statute jurisdiction
    liability
  `),
  firstPersonSingular: words("i me my mine myself"),
  firstPersonPlural: words("we us our ours ourselves"),
  secondPerson: words("you your yours yourself yourselves"),
  thirdPersonAuthor: words(""),
  reportingVerbs: words(`
    say says said state states stated report reports reported note notes noted
    observe observes observed find finds found conclude concludes concluded
    argue argues argued claim claims claimed suggest suggests suggested indicate
    indicates indicated show shows showed demonstrate demonstrates demonstrated
    confirm confirms confirmed explain explains explained describe describes
    described mention mentions mentioned acknowledge acknowledges acknowledged
    identify identifies identified recommend recommends recommended estimate
    estimates estimated assess assesses assessed review reviews reviewed examine
    examines examined consider considers considered believe believes believed
    assert asserts asserted contend contends contended maintain maintains
    maintained propose proposes proposed
  `),
  passiveAuxiliaries: words("am is are was were be been being"),
  connectiveAdditive: words(
    "and also furthermore moreover additionally besides likewise similarly",
  ),
  connectiveContrastive: words("but however nevertheless nonetheless yet conversely instead still"),
  connectiveCausal: words("because since so"),
  connectiveInferential: words("therefore thus hence consequently accordingly"),
  connectiveConcessive: words("although though albeit despite regardless granted"),
  connectiveSequencing: words(`
    first firstly second secondly third thirdly next then finally subsequently
    previously meanwhile afterwards later initially
  `),
  connectiveSummary: words("overall ultimately"),
  evaluative: words(`
    good bad excellent poor strong weak significant important critical essential
    vital crucial major minor serious severe remarkable notable unacceptable
    inadequate adequate appropriate inappropriate reasonable unreasonable
    effective ineffective successful unsuccessful robust fragile compelling
    persuasive convincing questionable doubtful alarming concerning positive
    negative beneficial harmful optimal suboptimal exceptional outstanding
    superior inferior flawed sound valid invalid reliable unreliable credible
    implausible plausible unfortunately fortunately surprisingly significantly
    importantly critically essentially crucially notably
  `),
  intensifiers: words(`
    very really extremely highly quite so too truly utterly absolutely
    completely totally entirely particularly especially exceptionally incredibly
    genuinely deeply wholly thoroughly remarkably
  `),
  stockPhrases: words(""),
};

/**
 * Labels that can introduce a Roman numeral. An `I` directly after one of
 * these is a label (`Part I`, `Appendix I`), not a first-person pronoun.
 */
export const ROMAN_NUMERAL_LABELS: readonly string[] = words(`
  part appendix section chapter clause article schedule annex exhibit table
  figure volume phase stage step level class type grade rank division title
  book page plate item question option scenario case trial module component
  zone area form policy standard regulation rule act war series
`);
