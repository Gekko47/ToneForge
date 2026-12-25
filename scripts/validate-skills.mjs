/**
 * Validate agent skills for ToneForge.
 * Checks Agent Skills spec compliance:
 * - <root>/skills/<skill-name>/SKILL.md exists for each configured root
 * - YAML frontmatter with name + description
 * - name matches directory (lowercase alphanumeric + hyphens, 1-64 chars)
 * - description 1-1024 chars and states when to use the skill
 * - referenced local files exist
 * - no legacy flat skills/*.md files remain
 *
 * `.claude/` is the source of the skills and rules. `.roo/` (Roo Code) is an exact
 * copy of it, and a copy that differs fails (ADR-0171).
 */
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

/**
 * The skills each tool is meant to have. A directory that is not listed fails,
 * so a skill is added deliberately.
 */
const SKILLS = [
  "toneforge-implement",
  "toneforge-fix",
  "toneforge-review",
  "toneforge-close",
  "toneforge-architecture",
  "toneforge-consistency",
  "toneforge-domain-state",
  "toneforge-findings-pipeline",
  "toneforge-fluent9-ux",
  "toneforge-llm",
  "toneforge-officejs",
  "toneforge-style-profile",
  "toneforge-testing",
  "toneforge-tone-review",
];

/** A loaded skill stays in context, so its size is a running cost. */
const MAX_SKILL_CHARS = 10_000;

const SKILL_ROOTS = [".claude/skills", ".roo/skills"].map((label) => ({
  label,
  dir: join(root, label),
  expected: SKILLS,
}));

const RULE_ROOTS = [".claude/rules", ".roo/rules"].map((label) => ({
  label,
  dir: join(root, label),
}));

/** Each `copy` must match its `source`. `rename` maps a source file name to the copy's. */
const MIRRORS = [
  { source: join(root, ".claude", "skills"), copy: join(root, ".roo", "skills") },
  {
    source: join(root, ".claude", "rules"),
    copy: join(root, ".roo", "rules"),
    rename: (name) => `zoo-rules-${name}`,
  },
  {
    source: join(root, "CLAUDE.md"),
    copy: join(root, ".roo", "rules", "zoo-rules-toneforge.md"),
  },
];

const NAME_RE = /^[a-z0-9-]+$/;
let failures = 0;

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  failures += 1;
}
function pass(msg) {
  console.log(`PASS: ${msg}`);
}

/**
 * A YAML block-scalar indicator (`>`, `>-`, `|`, `|-`, `|+`) opens a multi-line
 * value whose text lives on the following, more-indented lines. Reading only the
 * indicator line silently truncates the value to `>-`, which is how a folded
 * description once parsed as two characters and failed the "use when" check.
 */
const BLOCK_SCALAR_RE = /^[>|][+-]?$/;

export function parseFrontmatter(text, file) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!m) {
    fail(`${file}: missing YAML frontmatter (--- name/description ---)`);
    return null;
  }
  const body = m[1];
  const data = {};
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (BLOCK_SCALAR_RE.test(value)) {
      // Fold the continuation lines into one value. A blank line is a paragraph
      // break, not the end of the value, so it is retained rather than skipped.
      // The indicator decides how lines join: `|` keeps newlines, `>` folds them
      // to spaces (a blank line still becomes a newline). Retaining the breaks
      // matters because the description length check counts them.
      const literal = value.startsWith("|");
      const parts = [];
      while (i + 1 < lines.length) {
        const next = lines[i + 1];
        if (/^\s+\S/.test(next)) {
          parts.push(next.trim());
          i += 1;
          continue;
        }
        if (next.trim() === "") {
          parts.push("");
          i += 1;
          continue;
        }
        break;
      }
      while (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
      data[key] = literal
        ? parts.join("\n")
        : parts
            .map((p) => (p === "" ? "\n" : p))
            .join(" ")
            .replace(/ ?\n ?/g, "\n");
      continue;
    }
    data[key] = value;
  }
  return { data, content: text.slice(m[0].length) };
}

function extractRefs(markdown) {
  const refs = new Set();
  const re = /(?:`|\]\()([A-Za-z0-9_.\-$/]+\.[A-Za-z0-9]+)(?::\d+)?(?:`|\))/g;
  let m;
  while ((m = re.exec(markdown)) !== null) {
    const p = m[1];
    if (p.includes("://") || p.includes("<") || p.includes(">")) continue;
    if (!p.includes("/")) continue;
    refs.add(p);
  }
  return [...refs];
}

function listFiles(path) {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return [""];
  return readdirSync(path).flatMap((name) =>
    listFiles(join(path, name)).map((rest) => (rest ? `${name}/${rest}` : name)),
  );
}

const readNormalized = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

function checkMirrors(mirrors, rules, repositoryRoot) {
  const show = (path) => relative(repositoryRoot, path).replaceAll("\\", "/");
  for (const { source, copy, rename = (name) => name } of mirrors) {
    const pairs = new Map(
      listFiles(source).map((file) => [file ? rename(file) : "", join(source, file)]),
    );
    for (const [file, original] of pairs) {
      const target = join(copy, file);
      if (!existsSync(target)) fail(`${show(target)} is missing; copy it from ${show(original)}`);
      else if (readNormalized(target) !== readNormalized(original))
        fail(`${show(target)} differs from ${show(original)}; edit the source and copy it over`);
    }
    // A file only in the copy is stale. Another mirror may own it, as with CLAUDE.md.
    for (const file of listFiles(copy)) {
      const target = join(copy, file);
      const owned = pairs.has(file) || rules.some((other) => other.copy === target);
      if (!owned) fail(`${show(target)} has no source; remove it`);
    }
  }
}

export function validateSkills({
  skillRoots = SKILL_ROOTS,
  ruleRoots = RULE_ROOTS,
  mirrors = MIRRORS,
  repositoryRoot = root,
} = {}) {
  failures = 0;
  const MISSING_DIRS = new Set();

  for (const skillRoot of skillRoots) {
    const { label: rootLabel, dir: skillsDir, expected } = skillRoot;
    if (!existsSync(skillsDir)) {
      fail(`skills directory missing: ${rootLabel}/`);
      MISSING_DIRS.add(rootLabel);
      continue;
    }

    const entries = readdirSync(skillsDir);
    const dirs = entries.filter((e) => {
      try {
        return statSync(join(skillsDir, e)).isDirectory();
      } catch {
        return false;
      }
    });

    /*
     * An unlisted directory is still a skill the agent can load, so it is not
     * enough to validate whatever happens to be on disk: the canonical list is
     * the manifest, and a new skill has to be added to it deliberately.
     */
    const unexpected = dirs.filter((dir) => !expected.includes(dir));
    if (unexpected.length > 0)
      fail(
        `unexpected skill directory (add it to the root's skill list or remove it): ${rootLabel}/${unexpected.join(", ")}`,
      );

    const legacyFlat = entries.filter((e) => e.endsWith(".md"));

    if (legacyFlat.length > 0) {
      fail(
        `legacy flat skill files present (migrate to <name>/SKILL.md and delete): ${legacyFlat.join(", ")}`,
      );
    } else {
      pass(`no legacy flat ${rootLabel}/*.md files`);
    }

    if (dirs.length === 0) {
      fail(`no skill directories found under ${rootLabel}/`);
    }

    for (const name of expected) {
      if (!dirs.includes(name)) fail(`expected skill directory missing: ${rootLabel}/${name}/`);
      else pass(`skill directory exists: ${rootLabel}/${name}/`);
    }

    for (const dir of dirs) {
      const skillFile = join(skillsDir, dir, "SKILL.md");
      const label = `${rootLabel}/${dir}/SKILL.md`;
      if (!existsSync(skillFile)) {
        fail(`${label}: SKILL.md missing`);
        continue;
      }
      const text = readFileSync(skillFile, "utf8");
      const parsed = parseFrontmatter(text, label);
      if (!parsed) continue;
      const { data, content } = parsed;

      // name checks
      if (!data.name) fail(`${label}: frontmatter 'name' missing`);
      else {
        if (data.name !== dir)
          fail(`${label}: frontmatter name '${data.name}' must match directory '${dir}'`);
        else pass(`${label}: name matches directory`);
        if (!NAME_RE.test(data.name))
          fail(`${label}: name '${data.name}' must be lowercase alphanumeric + hyphens`);
        if (data.name.length < 1 || data.name.length > 64)
          fail(`${label}: name length must be 1-64 chars`);
      }

      // description checks
      if (!data.description) fail(`${label}: frontmatter 'description' missing`);
      else {
        const len = data.description.length;
        if (len < 1 || len > 1024) fail(`${label}: description length ${len} must be 1-1024 chars`);
        else pass(`${label}: description present (${len} chars)`);
        // A tool picks a skill from its description alone.
        if (!/use when/i.test(data.description))
          fail(`${label}: description should state when to use the skill ("Use when ...")`);
      }

      if (content.trim().length < 200)
        fail(`${label}: body too short — add instructions, triggers, and resources`);
      else pass(`${label}: body length ok (${content.trim().length} chars)`);

      if (text.length > MAX_SKILL_CHARS)
        fail(
          `${label}: ${text.length} chars exceeds ${MAX_SKILL_CHARS}; move detail to references/ or link to it`,
        );

      // Referenced file existence. A reference must resolve relative to the skill
      // or to the repository root, so a skill that names a file has to name a file
      // that exists. No planned-path allowance remains: every module these skills
      // reference is implemented, and a skill pointing at a directory that was
      // never built is a documentation defect, not a forward-looking note.
      const refs = extractRefs(content);
      const contentDirectory = dirname(skillFile);
      for (const ref of refs) {
        const abs = resolve(contentDirectory, ref);
        if (existsSync(abs)) continue;
        const repositoryRelative = resolve(repositoryRoot, ref);
        if (existsSync(repositoryRelative)) continue;
        fail(`${label}: referenced path missing: ${ref}`);
      }
      pass(`${label}: referenced paths checked (${refs.length} refs)`);
    }
  }

  for (const { label, dir } of ruleRoots) {
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      fail(`rules directory missing: ${label}/`);
      continue;
    }
    const rules = readdirSync(dir).filter((name) => name.toLowerCase().endsWith(".md"));
    if (rules.length === 0) {
      fail(`no rule files found under ${label}/`);
      continue;
    }
    const empty = rules.filter((name) => readFileSync(join(dir, name), "utf8").trim().length === 0);
    if (empty.length > 0) {
      fail(`empty rule files under ${label}/: ${empty.join(", ")}`);
    } else {
      pass(`${label}: ${rules.length} non-empty rule file(s)`);
    }
  }

  checkMirrors(mirrors, mirrors, repositoryRoot);

  if (failures > 0) {
    console.error(`\n${failures} skill validation failure(s).`);
    return failures;
  }
  const validated =
    MISSING_DIRS.size === 0 ? skillRoots.length : skillRoots.length - MISSING_DIRS.size;
  console.log(
    `\nAll skill checks passed — ${validated} skill root(s) validated: skills are discoverable (SKILL.md + frontmatter) and references resolve.`,
  );
  return 0;
}

// Guarded so the validator can be imported by tests without running the whole
// validation, matching check-release-package.mjs and verify-bundle-secrets.mjs.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (validateSkills() > 0) process.exit(1);
}
