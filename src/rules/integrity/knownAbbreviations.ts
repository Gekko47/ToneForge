/**
 * Abbreviations a reader of an expert report is taken to know (ST-5).
 *
 * The author's own exceptions are in the profile. Nothing here is a trade term whose
 * meaning a tribunal would have to guess, such as EOT or LAD.
 */
const words = (list: string): string[] => list.trim().split(/\s+/u);

export const KNOWN_ABBREVIATIONS: ReadonlySet<string> = new Set([
  // Places and bodies
  ...words("UK US USA UAE EU UN NATO BBC NHS HMRC HM GB NI"),
  // Courts, posts and qualifications
  ...words("QC KC SC JP MP BA BSC MA MSC MBA PHD LLB LLM BENG MENG CENG DR CV"),
  ...words(
    "RICS MRICS FRICS CIOB MCIOB FCIOB ICE MICE FICE CIARB MCIARB FCIARB RIBA ARB ACA FCA ACCA",
  ),
  // Companies, money and tax
  ...words("LTD PLC LLP LLC INC PTY PTE GMBH VAT PAYE GBP USD EUR AUD HKD SGD AED QAR SAR"),
  // Standards and standard forms known by their initials
  ...words("BS EN ISO IEC ASTM DIN BSI JCT NEC FIDIC ICC LCIA DIAC SIAC HKIAC"),
  // Time, office and general
  ...words(
    "AM PM GMT BST UTC AD BC ID IT PC TV PDF CD DVD USB CAD GPS URL FAQ OK PO HR CEO CFO MD PA NB PS RE CC TBC TBA TBD TODO",
  ),
]);
