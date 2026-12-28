/** Whether an amount carries a symbol or a code: "£125,000" beside "GBP 125,000". */
import type { Finding } from "../core/domain/Finding";
import { ONE_CURRENCY } from "../shared/utils/preservation";
import { makeFinding } from "./languageFinding";

/** The others have no symbol to write instead. */
const SYMBOL_OF: Readonly<Record<string, string>> = {
  USD: "$",
  GBP: "£",
  EUR: "€",
  JPY: "¥",
  CNY: "¥",
  INR: "₹",
  KRW: "₩",
  BRL: "R$",
  ZAR: "R",
};
const CODES = Object.keys(SYMBOL_OF).join("|");
const AMOUNT = "\\d+(?:[.,]\\d+|[ \\u00a0]\\d{3}(?!\\d))*";
const BY_CODE = new RegExp(
  `(?<![\\p{L}\\p{N}.,$£€¥₹₩])(?:(${CODES})[ \\u00a0]?(${AMOUNT})(?![\\p{L}\\p{N}])|(${AMOUNT})[ \\u00a0]?(${CODES})\\b(?![ \\u00a0]*\\d))`,
  "gu",
);
const BY_SYMBOL =
  /(?<!\p{L})(?:(\d[\d.,\s]*)\s?([$£€¥₹₩]|R\$)|([$£€¥₹₩]|R\$)\s?(\d[\d.,\s]*))(?!\p{L})/gu;

function finding(
  start: number,
  actual: string,
  expected: string | undefined,
  message: string,
  key: string,
): Finding {
  return makeFinding({
    category: "language.currency.representation",
    ruleId: "language/currency",
    profilePath: "language.currency.representation",
    range: { start, end: start + actual.length, unit: "character" },
    message,
    severity: "warning",
    actual,
    expected: expected ?? "",
    ...(expected === undefined
      ? {
          correctionAvailable: false,
          correctionReason:
            "This symbol stands for more than one currency. Write the code in Word.",
        }
      : { correctionAvailable: true, safeBatchKey: `currencyForm:${key}` }),
  });
}

/** Only the marker is written again; no digit of the amount is touched. */
export function findCurrencyForm(text: string, representation: string): Finding[] {
  if (representation === "symbol") {
    return [...text.matchAll(BY_CODE)].map((match) => {
      const code = match[1] ?? match[4] ?? "";
      const amount = match[2] ?? match[3] ?? "";
      const message = "This style writes currency as a symbol, not a code";
      return finding(match.index, match[0], `${SYMBOL_OF[code] ?? ""}${amount}`, message, code);
    });
  }
  if (representation !== "code") return [];
  return [...text.matchAll(BY_SYMBOL)].map((match) => {
    const actual = match[0].replace(/[\s.,]+$/u, "");
    const symbol = match[2] ?? match[3] ?? "";
    const amount = (match[1] ?? match[4] ?? "").replace(/[\s.,]+$/u, "");
    const code = ONE_CURRENCY[symbol];
    const expected = code === undefined ? undefined : `${code} ${amount}`;
    const message = "This style writes currency as a code, not a symbol";
    return finding(match.index, actual, expected, message, symbol);
  });
}
