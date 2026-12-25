/**
 * Write the chosen value the way the other statement writes its own
 * (Batch 51): separators, unit symbol or name, date style. Where that is not
 * unambiguous the chosen statement's text is used unchanged.
 */
import { variantKey } from "../../../shared/utils/variantKey";
import { compatibleUnits } from "../normalisation/quantities";
import type { Quoted } from "../verification/valueReparse";

const MONTH_NAMES =
  "January February March April May June July August September October November December".split(
    " ",
  );
const NUMBER = /\d[\d,]*(?:\.\d+)?/;

export function singularUnit(unit: string): string {
  return unit.length > 2 && unit.endsWith("s") ? unit.slice(0, -1) : unit;
}

const sameForm = (a: string, b: string): boolean => {
  const key = variantKey(a, ["units"]);
  return key !== null && key === variantKey(b, ["units"]);
};

/** Whether two quoted values are the same kind of thing. */
export function sameValueKind(a: Quoted, b: Quoted): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "date") return true;
  if (singularUnit(a.unit) === singularUnit(b.unit) || sameForm(a.unit, b.unit)) return true;
  return a.unit !== "" && b.unit !== "" && compatibleUnits(a.unit, b.unit);
}

function renderDate(chosen: Quoted, other: Quoted): string {
  const iso = (raw: string): boolean => raw.includes("-");
  if (iso(chosen.raw) === iso(other.raw)) return chosen.raw;
  const date = new Date(chosen.value);
  if (iso(other.raw)) return date.toISOString().slice(0, 10);
  return `${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function renderValue(chosen: Quoted, other: Quoted): string {
  if (chosen.kind === "date") return renderDate(chosen, other);
  // A multiplier or a change of sign cannot be carried into the other's figure.
  if ((chosen.scale ?? 1) !== 1 || (other.scale ?? 1) !== 1) return chosen.raw;
  if (chosen.value < 0 !== other.value < 0) return chosen.raw;
  const sameWord = singularUnit(chosen.unit) === singularUnit(other.unit);
  if (!sameWord && !sameForm(chosen.unit, other.unit)) return chosen.raw;
  const chosenNumber = NUMBER.exec(chosen.raw)?.[0] ?? "";
  const otherNumber = NUMBER.exec(other.raw)?.[0] ?? "";
  const [whole = "", fraction] = chosenNumber.replace(/,/g, "").split(".");
  const grouped =
    otherNumber.includes(",") || (Math.abs(other.value) < 1000 && chosenNumber.includes(","));
  const digits = grouped ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole;
  const written = other.raw.replace(
    otherNumber,
    fraction === undefined ? digits : `${digits}.${fraction}`,
  );
  // Same word apart from the plural: the chosen value's number agreement wins.
  if (!sameWord || other.unit === "" || chosen.unit === other.unit) return written;
  return written.replace(new RegExp(`${other.unit}$`, "i"), chosen.unit);
}
