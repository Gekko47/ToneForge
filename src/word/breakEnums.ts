/**
 * Shared resolution of the host's break enums.
 *
 * Both the capability probe and the revision adapter must ask the same
 * question. The probe previously accepted any key from a broad union, while the
 * adapter read PascalCase keys only; on live Desktop Word the enums use
 * lowercase keys, so the probe reported support and `range.insertBreak` then
 * received `undefined`. Resolving both shapes through one helper keeps the
 * probe's answer and the adapter's capability identical, and makes a missing
 * member a named refusal instead of an undefined argument.
 *
 * Pure: reads only the enum sources passed in (defaulting to the host globals).
 */

export type BreakTypeName = "line" | "page" | "nextParagraph";

export interface ResolvedBreakEnums {
  breakTypes: Record<BreakTypeName, Office.BreakType>;
  insertLocation: { after: Office.InsertLocation };
}

export type BreakEnumResolution =
  { ok: true; enums: ResolvedBreakEnums } | { ok: false; missing: string[]; reason: string };

export interface BreakEnumSource {
  BreakType?: unknown;
  InsertLocation?: unknown;
}

export interface BreakEnumSources {
  word?: BreakEnumSource | undefined;
  office?: BreakEnumSource | undefined;
}

type EnumRecord = Record<string, unknown>;

const REQUIRED_BREAK_MEMBERS: ReadonlyArray<{
  name: BreakTypeName;
  candidates: readonly string[];
  label: string;
}> = [
  {
    name: "nextParagraph",
    candidates: ["next", "NextParagraph"],
    label: "BreakType.next/NextParagraph",
  },
  { name: "line", candidates: ["line", "LineBreak"], label: "BreakType.line/LineBreak" },
  { name: "page", candidates: ["page", "PageBreak"], label: "BreakType.page/PageBreak" },
];

const REQUIRED_LOCATION_MEMBERS = [
  { name: "after", candidates: ["after", "After"], label: "InsertLocation.after/After" },
] as const;

function enumRecord(value: unknown): EnumRecord | null {
  return value !== null && typeof value === "object" ? (value as EnumRecord) : null;
}

function definedOwnValue(record: EnumRecord, key: string): unknown {
  if (!Object.prototype.hasOwnProperty.call(record, key)) return undefined;
  const value = record[key];
  return value === undefined || value === null ? undefined : value;
}

function resolveFromRecords<T>(
  records: readonly (EnumRecord | null)[],
  candidates: readonly string[],
): T | undefined {
  for (const record of records) {
    if (record === null) continue;
    for (const candidate of candidates) {
      const value = definedOwnValue(record, candidate);
      if (value !== undefined) return value as T;
    }
  }
  return undefined;
}

function readGlobalEnumSource(key: "Word" | "Office"): BreakEnumSource | undefined {
  const source = (globalThis as unknown as Record<string, unknown>)[key];
  return source !== null && typeof source === "object" ? (source as BreakEnumSource) : undefined;
}

/** Read the current host enum sources without mutating anything. */
export function readBreakEnumSources(): BreakEnumSources {
  return {
    word: readGlobalEnumSource("Word"),
    office: readGlobalEnumSource("Office"),
  };
}

/**
 * Resolve every member the adapter needs to insert the supported break types.
 *
 * Required: next/NextParagraph, line/LineBreak, page/PageBreak in `BreakType`,
 * and after/After in `InsertLocation`. Lowercase live keys are read alongside
 * PascalCase legacy/test-double keys; any member that is absent, `undefined`, or
 * `null` is reported in `missing` and no partial enum object is returned.
 */
export function resolveBreakEnums(sources?: BreakEnumSources): BreakEnumResolution {
  const resolvedSources = sources ?? readBreakEnumSources();
  const breakRecords = [
    enumRecord(resolvedSources.word?.BreakType),
    enumRecord(resolvedSources.office?.BreakType),
  ];
  const locationRecords = [
    enumRecord(resolvedSources.word?.InsertLocation),
    enumRecord(resolvedSources.office?.InsertLocation),
  ];

  const breakValues = new Map<BreakTypeName, Office.BreakType>();
  const missing: string[] = [];
  for (const member of REQUIRED_BREAK_MEMBERS) {
    const value = resolveFromRecords<Office.BreakType>(breakRecords, member.candidates);
    if (value === undefined) {
      missing.push(member.label);
    } else {
      breakValues.set(member.name, value);
    }
  }

  const locationValues = new Map<"after", Office.InsertLocation>();
  for (const member of REQUIRED_LOCATION_MEMBERS) {
    const value = resolveFromRecords<Office.InsertLocation>(locationRecords, member.candidates);
    if (value === undefined) {
      missing.push(member.label);
    } else {
      locationValues.set(member.name, value);
    }
  }

  if (missing.length > 0) {
    return {
      ok: false,
      missing,
      reason: `missing required enum member(s): ${missing.join(", ")}`,
    };
  }

  return {
    ok: true,
    enums: {
      breakTypes: {
        nextParagraph: breakValues.get("nextParagraph") as Office.BreakType,
        line: breakValues.get("line") as Office.BreakType,
        page: breakValues.get("page") as Office.BreakType,
      },
      insertLocation: { after: locationValues.get("after") as Office.InsertLocation },
    },
  };
}
