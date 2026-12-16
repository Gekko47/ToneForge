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
  const rowsByHost = new Map(
    matrix.dataRows.map((cells) => [
      hostColumn === -1 ? "" : (cells[hostColumn]?.trim() ?? ""),
      cells,
    ]),
  );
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

  for (const host of REQUIRED_HOSTS) {
    const cells = rowsByHost.get(host);
    if (!cells) {
      errors.push(`Manual host evidence is missing: ${host}`);
      continue;
    }
    for (const check of foundCheckColumns) {
      const status = normalizeStatus(cells[check.index] ?? "");
      if (status !== "PASS") {
        errors.push(
          `Manual host evidence is incomplete: ${host} (${check.name}: ${status || "not recorded"})`,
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
