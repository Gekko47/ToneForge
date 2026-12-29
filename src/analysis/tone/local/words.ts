/** Word lists for the expert's own voice (TN-11 and TN-15). Uncalibrated. */

/** One entry per line; every form after the first is the same word. */
const table = (source: string): readonly (readonly string[])[] =>
  source
    .trim()
    .split("\n")
    .map((line) => line.split("|").map((form) => form.trim()));

/** Words that argue or condemn, where an expert should state and explain. */
export const LOADED_WORDS = table(`
  egregious | egregiously
  blatant | blatantly
  flagrant | flagrantly
  outrageous | outrageously
  disgraceful | disgracefully | a disgrace
  scandalous | scandalously
  shocking | shockingly
  appalling | appallingly
  shameful | shamefully
  woeful | woefully
  hopeless | hopelessly
  farcical | a farce
  ludicrous | ludicrously
  absurd | absurdly
  ridiculous | ridiculously
  preposterous
  nonsense | nonsensical
  fanciful
  spurious
  bogus
  disingenuous | disingenuously
  cynical | cynically
  shoddy
  slapdash
  cavalier
  lamentable | lamentably
  deplorable | deplorably
  inexcusable | inexcusably
  indefensible
  unconscionable
  laughable
  abysmal | abysmally
  dreadful | dreadfully
  atrocious | atrociously
  incredible | incredibly
  grossly
  self-serving
  sham | a sham | charade
  travesty | a mockery
  astonishing | astonishingly | astounding | staggering
  disastrous | disastrously
  unforgivable | unpardonable
  pathetic
  inept | ineptly | ineptitude
  botched | bungled
  sloppy | slipshod
  wildly
  utterly
  untenable | unarguable
  misconceived | fatally flawed
  opportunistic | opportunistically
  vexatious
  contrived | concocted
  conveniently
  tellingly
  frankly | quite frankly
  risible | laughably | derisory | pitiful | pitifully
  reprehensible | contemptible | monstrous | wretched | dismal | abject
  brazen | brazenly | duplicitous | evasive | obstructive | belligerent
  foolish | foolhardy | stupid | idiotic | crazy | insane
  glaring | glaringly
  incontrovertible | incontestable | unanswerable | unassailable | inescapable
  overwhelmingly | demonstrably
  desperate | desperately
  fantasy | pure fantasy | fiction | pure fiction | wishful thinking
  window dressing | smoke and mirrors | red herring | clutching at straws | house of cards
  have it both ways | fishing expedition | at every turn | time and again
  only itself to blame | only themselves to blame | only himself to blame | only herself to blame
  no question that | without any doubt | beyond any question
  beggars belief | defies belief | beyond belief
  defies logic | defies common sense
  flies in the face of | makes no sense
  seriously suggest | seriously argue | seriously dispute | seriously be suggested
  no sensible person | no reasonable person
  simply wrong | simply untrue | simply not true | simply false
  the truth is | the reality is | make no mistake
  far-fetched
  baseless
  reckless | recklessly
  deeply troubling
  wholly unacceptable | entirely unacceptable | totally unacceptable | completely unacceptable
  wholly unreasonable | entirely unreasonable | totally unreasonable | completely unreasonable
  wholly unjustified | entirely unjustified | totally unjustified | completely unjustified
  manifest breach | patent breach | manifest disregard | patent disregard
  manifest failure | patent failure | manifest neglect | patent neglect
  clearly
  obviously | it is obvious | it was obvious
  plainly
  manifestly
  patently
  undoubtedly | without doubt | no doubt | beyond doubt | beyond any doubt
  undeniably | undeniable
  unquestionably | without question | beyond question
  indisputably | indisputable
  irrefutable | irrefutably
  needless to say
  of course
  it is clear that | it was clear that | it is plain that | it was plain that
  self-evident | self-evidently
`);

/** Words that argue only about conduct; "an unacceptable risk" is a standard's own term. */
export const CONDUCT_WORDS = table(`
  unacceptable
  careless
`);

/** Phrases an advocate uses. */
export const ADVOCACY_PHRASES = table(`
  it is submitted | it is respectfully submitted | I submit | we submit | I respectfully submit
  my client | my client’s | my clients | our client | our client’s | our clients
  it is averred
  we say that | our case is
  with respect | with great respect | with the greatest respect | with the greatest of respect | with all due respect
  without merit | wholly without merit | devoid of merit
  bound to fail | doomed to fail
  must fail | should be dismissed | must be dismissed | must be rejected | should be rejected
  I urge | we urge
  the court is invited | the tribunal is invited | I invite the court | I invite the tribunal
`);

/** Telling the court what to do. */
export const COURT_ADDRESSED =
  /\bthe (?:court|tribunal|judge|arbitrator|adjudicator)\s+(?:will|should|must|can|cannot|ought to|is bound to)\s+(?:\w+ly\s+|not\s+|therefore\s+)?(?:see|find|accept|reject|prefer|conclude|agree|hold|award|dismiss|disregard|appreciate|give)\b|\bany (?:competent|sensible|reasonable|fair-minded|right-minded)\s+\w+\s+(?:can|could|would|will|must|should)\b/gi;

/** "Clearly marked" describes a mark; "clearly wrong" argues. */
export const PLAIN_MANNER =
  /^\s+(?:and\s+\w+\s+)?(?:demonstrat\w+|detail\w*|known|acknowledg\w+|communicat\w+|explain\w*|understood|document\w*|articulat\w+|allocat\w+|assign\w*|specif\w+|marked|labelled|visible|legible|identif\w+|defined|stated|states|set out|sets out|show\w*|written|drawn|numbered|distinguish\w*|separat\w+|recorded|records|audible|readable|signed|seen|see|described|expressed|displayed|indicated|heard)\b/i;
export const COMPARED_MANNER = /\b(?:more|less|not|so|how|too|very|less than|most)\s+$/i;
/** "Of course" and "with respect" have plain uses. */
export const PLAIN_USES: Readonly<Record<string, RegExp>> = {
  "with respect": /^\s+to\b/i,
  "i submit": /^\s+(?:this|the|my|a|an|these)\s+(?:\w+\s+)?(?:report|invoice|document|statement)/i,
  "of course": /^\s+(?:of|correction|work|\d)\b/i,
  incredibly: /^$/,
  // A document put in, not a point argued: "it is submitted to the regulator".
  "it is submitted": /^\s+(?:to|for|by|with|in|on|at|before|after|and|as|electronically|online)\b/i,
  "must fail": /^\s+(?:safe|before|at)\b/i,
};

/** Findings of law, which are for the court unless the expert is asked. */
export const LEGAL_CONCLUSIONS: readonly RegExp[] = [
  /\b(?:was|were|is|are|been|be|being|grossly|acted|behaved|described as)\s+(?:\w+ly\s+)?negligent(?:ly)?\b/gi,
  /\bnegligently\b/gi,
  /\bnegligence\s+(?:of|by|on the part of)\b|(?:[’']s|s[’']|\bits|\btheir|\bhis|\bher)\s+(?:own\s+)?negligence\b|\b(?:was|is|amounts? to|amounted to|constitutes?|constituted)\s+(?:gross\s+|professional\s+)?negligence\b/gi,
  /\bin\s+(?:clear\s+|serious\s+|material\s+|fundamental\s+|repudiatory\s+)?breach\b/gi,
  /\bbreach(?:ed|es|ing)\s+(?:\w+\s+){0,5}?(?:contract|agreement|clause|sub-clause|duty|duties|obligations?|warranty|regulations?|terms?|act)\b/gi,
  /\b(?:was|is|were|are|amounts? to|amounted to|constitutes?|constituted|committed)\s+an?\s+(?:\w+\s+)?breach\b/gi,
  /\bbreach of (?:contract|duty|warranty|statutory duty)\b/gi,
  /\b(?:is|are|was|were|be|held|remains?)\s+(?:\w+ly\s+|therefore\s+|not\s+)?liable\b/gi,
  /\brepudiat(?:ed|es|ory|ion)\b/gi,
  /\b(?:un|)lawfully?\s+terminat\w+|\bwrongful(?:ly)?\s+terminat\w+|\bunlawful(?:ly)?\b/gi,
  /\b(?:did|does|do|has|have) not (?:comply|complied) with\s+(?:its|their|his|her|the|any)\s+(?:\w+\s+)?(?:obligations?|dut(?:y|ies)|contract|agreement)\b/gi,
  /\bow(?:ed|es)\s+(?:[^.,;]{1,40}\s+)?(?:a|the|no)\s+(?:\w+\s+)?duty\b/gi,
  /\blegally\s+(?:liable|responsible|obliged|bound|entitled|culpable|at fault)\b/gi,
  /\b(?:was|were|is|are|acted)\s+(?:not\s+)?lawful(?:ly)?\b|\blawfully\s+\w+ed\b/gi,
  /\bfail(?:ed|s|ure)\s+(?:in|to (?:meet|discharge|comply with|perform))\s+(?:its|their|his|her|the|a)\s+(?:\w+\s+)?(?:duty|duties|obligations?)\b/gi,
  /\b(?:broke|broken|breaks)\s+(?:the\s+)?(?:terms?|contract|agreement|law)\b/gi,
  /\b(?:must|should|has to|have to|is bound to|ought to)\s+(?:\w+\s+)?(?:pay(?! (?:\w+ )?(?:attention|regard|heed)\b)|compensate(?! for\b)|indemnify|reimburse)\b/gi,
  /\bliability\s+(?:for\s+[^.,;]{1,40}\s+)?(?:rests|lies|falls|is with|attaches)\b/gi,
  /\bfraudulent(?:ly)?\b|\bdishonest(?:ly)?\b/gi,
  /\bentitled to (?:damages|terminate|rescind|repudiate|reject|cancel|withhold|suspend|recover|refuse|claim)\b/gi,
  /\b(?:is|was|are|were)\s+(?:void|unenforceable)\b/gi,
];

/** The sentence leaves the point to the court, or puts it as a condition. */
export const LEAVES_TO_COURT =
  /\b(?:matter|question|issue)s?\b[^.]{0,40}\bfor the (?:court|tribunal|judge|arbitrator|adjudicator|parties|lawyers)\b|\bnot for me\b|\bI (?:express|offer|give|have) no (?:view|opinion|comment)\b|\bI (?:do|am) not (?:comment|express|asked)\b|\bnot an? (?:finding|decision|ruling) that\b|\bif\b|\balleged(?:ly)?\b|\bwould (?:not )?have been\b|\b(?:would|could|might|may)\s+(?:not\s+)?(?:be|constitute|amount to)\b|\bliability period\b|\blimited liability\b/i;

/**
 * Idioms of speech plain enough that one turns a paragraph informal. A closed list from
 * ordinary usage: it finds only what is listed. "Up in the air" must be a state, so a
 * cable left up in the air duct is not one.
 */
export const STRONG_IDIOMS =
  /\bquick off the mark\b|\bdrag(?:s|ged|ging)? (?:its|their|his|her) feet\b|\bdrop(?:s|ped|ping)? the ball\b|(?<=\b(?:is|are|was|were|be|been|left|remains?|remained|still) )up in the air(?=\s*(?:[.,;:!?)]|$)|\s+(?:about|as to|until|over)\b)|\bon the back foot\b|\bin a muddle\b|\bmess(?:es|ed|ing)? up\b|\b(?:leaves?|leaving|left) (?:[\w’'-]+ ){0,3}?in the lurch\b|\ba shot in the dark\b/gi;
