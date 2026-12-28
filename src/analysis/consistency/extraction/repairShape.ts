/**
 * Put right a value whose meaning is plain and whose form is not what the schema asks.
 *
 * A model writes `"12000"` for 12000, `"Positive"` for `"positive"`, or one item where a list
 * belongs. The schema itself says what was expected at each place, so nothing is guessed: a
 * value that could mean more than one thing is left as it is, and the claim is refused.
 */
import { z } from "zod";

/** Mending one place can show another beneath it. */
const MOST_PASSES = 4;
const PLAIN_NUMBER = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;

type Path = readonly (string | number)[];
const NOTHING = Symbol("nothing plain to write");

function valueAt(root: unknown, path: Path): unknown {
  return path.reduce<unknown>(
    (value, key) =>
      value !== null && typeof value === "object"
        ? (value as Record<string | number, unknown>)[key]
        : undefined,
    root,
  );
}

function withValue(root: unknown, path: Path, next: unknown): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return next;
  if (Array.isArray(root)) {
    return root.map((item, index) => (index === key ? withValue(item, rest, next) : item));
  }
  const record = root as Record<string | number, unknown>;
  return { ...record, [key]: withValue(record[key], rest, next) };
}

const spelling = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");

function mended(issue: z.ZodIssue, value: unknown): unknown {
  if (issue.code === z.ZodIssueCode.invalid_enum_value) {
    if (typeof value !== "string") return NOTHING;
    const same = issue.options.filter((option) => spelling(String(option)) === spelling(value));
    return same.length === 1 ? same[0] : NOTHING;
  }
  if (issue.code !== z.ZodIssueCode.invalid_type || value === undefined) return NOTHING;
  if (issue.expected === "number" && typeof value === "string") {
    const text = value.trim();
    return PLAIN_NUMBER.test(text) ? Number(text.replaceAll(",", "")) : NOTHING;
  }
  if (issue.expected === "string" && typeof value === "number") return String(value);
  if (issue.expected === "array") return [value];
  if (issue.expected === "object" && Array.isArray(value) && value.length === 1) return value[0];
  return NOTHING;
}

/** The value read against the schema, with any plain slip of form put right first. */
export function readForgivingly<Schema extends z.ZodTypeAny>(
  schema: Schema,
  value: unknown,
): z.SafeParseReturnType<z.input<Schema>, z.output<Schema>> {
  const read = (current: unknown, passes: number): ReturnType<Schema["safeParse"]> => {
    const parsed = schema.safeParse(current) as ReturnType<Schema["safeParse"]>;
    if (parsed.success || passes === 0) return parsed;
    const next = parsed.error.issues.reduce<unknown>((soFar, issue) => {
      const mend = mended(issue, valueAt(soFar, issue.path));
      return mend === NOTHING ? soFar : withValue(soFar, issue.path, mend);
    }, current);
    return next === current ? parsed : read(next, passes - 1);
  };
  return read(value, MOST_PASSES);
}
