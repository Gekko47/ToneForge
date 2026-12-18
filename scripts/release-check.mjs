import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { extractHostMatrix, HOST_MATRIX_CHECKS } from "./host-matrix.mjs";

/**
 * The statuses each required checkpoint may hold without blocking a release.
 *
 * Stages 01 and 18 are recorded as PASS WITH DOCUMENTED LIMITATION: their
 * implementation and tests exist, and the live host limits are named in the
 * roadmap. Stages 26–28 are release gates and therefore require PASS.
 */
export const REQUIRED_STAGE_STATUSES = Object.freeze([
  { stage: "01", accepted: ["PASS", "PASS WITH DOCUMENTED LIMITATION"] },
  { stage: "18", accepted: ["PASS", "PASS WITH DOCUMENTED LIMITATION"] },
  { stage: "26", accepted: ["PASS"] },
  { stage: "27", accepted: ["PASS"] },
  { stage: "28", accepted: ["PASS"] },
]);

const REQUIRED_HOSTS = ["Word on Windows", "Word on the web (Chrome)", "Word on the web (Edge)"];

const MANIFEST_LABELS = Object.freeze({
  "add-in-only": "Add-in only (manifest.xml)",
  unified: "Unified (manifest.json)",
});

const MANIFEST_ALIASES = Object.freeze({
  "add-in-only": Object.freeze([
    "add-in only (manifest.xml)",
    "add-in only",
    "addin only",
    "addin-only",
    "manifest.xml",
    "xml",
    "xml fallback",
  ]),
  unified: Object.freeze(["unified (manifest.json)", "unified", "manifest.json", "json"]),
});

const MANIFEST_ALIAS_TO_VARIANT = new Map(
  Object.entries(MANIFEST_ALIASES).flatMap(([variant, aliases]) =>
    aliases.map((alias) => [alias, variant]),
  ),
);

const ACCEPTED_MANIFEST_VARIANTS = Object.freeze([
  MANIFEST_LABELS["add-in-only"],
  MANIFEST_LABELS.unified,
]);

export const REQUIRED_HOST_MANIFEST_PAIRS = Object.freeze(
  REQUIRED_HOSTS.flatMap((host) => [
    { host, manifest: "add-in-only", label: MANIFEST_LABELS["add-in-only"] },
    { host, manifest: "unified", label: MANIFEST_LABELS.unified },
  ]),
);

export function parseMarkdownRow(line) {
  return line
    .replace(/^\s*\|/, "")
    .replace(/\|\s*$/, "")
    .split("|")
    .map((cell) => cell.replace(/\s+/g, " ").trim());
}

function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function normalizeStatus(value) {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

function normalizeHost(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeManifestCell(value) {
  return (value ?? "").trim().replace(/`/g, "").replace(/\s+/g, " ").toLowerCase();
}

function hasConflictingManifestMarkers(normalized) {
  const unifiedMarkers = /\bunified\b/.test(normalized) || /\bmanifest\.json\b/.test(normalized);
  const addinOnlyMarkers =
    /\badd-in only\b/.test(normalized) ||
    /\badd-in-only\b/.test(normalized) ||
    /\baddin only\b/.test(normalized) ||
    /\baddin-only\b/.test(normalized) ||
    /\bmanifest\.xml\b/.test(normalized) ||
    /\bxml fallback\b/.test(normalized);
  return unifiedMarkers && addinOnlyMarkers;
}

function manifestVariantError(host, raw, reason) {
  const hostName = host || "(missing host)";
  return `Manual host evidence has an invalid Manifest value for ${hostName}: ${JSON.stringify(raw)} (${reason}); accepted variants: ${ACCEPTED_MANIFEST_VARIANTS.join(" and ")} (aliases: ${[...MANIFEST_ALIAS_TO_VARIANT.keys()].join(", ")})`;
}

/**
 * Map one manifest cell to its canonical variant, rejecting anything else.
 *
 * Exact label/alias matching keeps a contradictory string from matching the
 * first marker it happens to contain: `Unified (manifest.xml)` names both
 * variants and must fail, not pass as whichever branch was tested first.
 */
export function normalizeManifestVariant(value, host = "") {
  const raw = typeof value === "string" ? value : value == null ? "" : String(value);
  const normalized = normalizeManifestCell(raw);
  if (normalized.length === 0) {
    throw new Error(manifestVariantError(host, raw, "empty value"));
  }
  const variant = MANIFEST_ALIAS_TO_VARIANT.get(normalized);
  if (variant) return variant;
  const reason = hasConflictingManifestMarkers(normalized)
    ? "conflicting manifest variant markers"
    : "unknown manifest variant label";
  throw new Error(manifestVariantError(host, raw, reason));
}

/** Read the Stage/Status columns of the canonical roadmap table. */
export function extractRoadmapStatuses(roadmap) {
  const statuses = new Map();
  let statusIndex = -1;
  for (const line of roadmap.split(/\r?\n/)) {
    if (!line.trim().startsWith("|")) {
      statusIndex = -1;
      continue;
    }
    const cells = parseMarkdownRow(line);
    if (isSeparatorRow(cells)) continue;
    if (cells[0] === "Stage" && cells.includes("Status")) {
      statusIndex = cells.indexOf("Status");
      continue;
    }
    if (statusIndex === -1) continue;
    const stage = cells[0];
    if (stage) statuses.set(stage, normalizeStatus(cells[statusIndex] ?? ""));
  }
  return statuses;
}

/** Return every reason the repository cannot be released, empty when ready. */
export function checkReleaseReadiness({ roadmap, manual }) {
  const errors = [];
  const statuses = extractRoadmapStatuses(roadmap);
  for (const { stage, accepted } of REQUIRED_STAGE_STATUSES) {
    const actual = statuses.get(stage) ?? "(missing)";
    if (!accepted.includes(actual)) {
      errors.push(`Stage ${stage} must be ${accepted.join(" or ")} in the canonical roadmap`);
    }
  }

  let matrix;
  try {
    matrix = extractHostMatrix(manual);
  } catch (error) {
    errors.push(`Manual host evidence could not be read: ${error.message}`);
    return errors;
  }
  const hostColumn = matrix.header.indexOf("Host");
  if (hostColumn === -1) {
    errors.push("Manual host evidence is missing the required column: Host");
  }
  const manifestColumn = matrix.header.indexOf("Manifest");
  if (manifestColumn === -1) {
    errors.push("Manual host evidence is missing the required column: Manifest");
  }
  const requiredPairByKey = new Map(
    REQUIRED_HOST_MANIFEST_PAIRS.map((pair) => [
      `${normalizeHost(pair.host)}\u0000${pair.manifest}`,
      pair,
    ]),
  );
  const rowsByPair = new Map();
  const reportedDuplicates = new Set();
  if (hostColumn !== -1 && manifestColumn !== -1) {
    for (const cells of matrix.dataRows) {
      const rawHost = (cells[hostColumn] ?? "").trim();
      const rawManifest = cells[manifestColumn] ?? "";
      const host = normalizeHost(rawHost);
      if (!host && rawManifest.trim().length === 0) continue;
      if (!host) {
        errors.push(
          `Manual host evidence row has a Manifest value without a valid Host: ${JSON.stringify(rawManifest)}`,
        );
        continue;
      }
      let manifest;
      try {
        manifest = normalizeManifestVariant(rawManifest, rawHost);
      } catch (error) {
        errors.push(error.message);
        continue;
      }
      const key = `${host}\u0000${manifest}`;
      const rows = rowsByPair.get(key) ?? [];
      rows.push(cells);
      rowsByPair.set(key, rows);
      const pair = requiredPairByKey.get(key);
      if (pair && rows.length > 1 && !reportedDuplicates.has(key)) {
        reportedDuplicates.add(key);
        errors.push(
          `Manual host evidence has duplicate or conflicting rows for ${pair.host} [${pair.label}]; each required host + manifest pair must appear exactly once and cannot be resolved by row order`,
        );
      }
    }
  }
  const checkColumns = HOST_MATRIX_CHECKS.map((name) => ({
    name,
    index: matrix.header.indexOf(name),
  }));
  for (const check of checkColumns) {
    if (check.index === -1) {
      errors.push(`Manual host evidence is missing the required column: ${check.name}`);
    }
  }
  const foundCheckColumns = checkColumns.filter((check) => check.index !== -1);

  for (const { host, manifest, label } of REQUIRED_HOST_MANIFEST_PAIRS) {
    const rows = rowsByPair.get(`${normalizeHost(host)}\u0000${manifest}`) ?? [];
    if (rows.length === 0) {
      errors.push(`Manual host evidence is missing: ${host} [${label}]`);
      continue;
    }
    if (rows.length > 1) continue;
    const cells = rows[0];
    for (const check of foundCheckColumns) {
      const status = normalizeStatus(cells[check.index] ?? "");
      if (status !== "PASS") {
        errors.push(
          `Manual host evidence is incomplete: ${host} [${label}] (${check.name}: ${status || "not recorded"})`,
        );
      }
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const roadmap = readFileSync(new URL("../ROADMAP.md", import.meta.url), "utf8");
  const manual = readFileSync(new URL("../docs/manual-verification.md", import.meta.url), "utf8");
  const errors = checkReleaseReadiness({ roadmap, manual });
  if (errors.length > 0) {
    console.error("Release check failed:");
    errors.forEach((error) => console.error(`  - ${error}`));
    process.exit(1);
  }
  console.log("Release check passed.");
}
