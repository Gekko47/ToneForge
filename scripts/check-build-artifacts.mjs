import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function isMainModule() {
  try {
    return (
      process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
    );
  } catch {
    return false;
  }
}

const GLOBAL_NAMES = new Set(["globalThis", "window", "self", "global"]);

/** Keywords after which a `/` starts a regex literal rather than division. */
const REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await",
]);

/** Keywords whose parenthesised header can be followed by a regex statement. */
const CONTROL_HEADER_KEYWORDS = new Set(["if", "while", "for", "with"]);

const BLOCK_PRECEDING_KEYWORDS = new Set(["else", "do", "try", "finally", "catch"]);

function isControlHeaderParen(previous) {
  return previous?.type === "identifier" && CONTROL_HEADER_KEYWORDS.has(previous.value);
}

function startsBlockBrace(previous) {
  if (previous === undefined) return true;
  if (previous.type === "punctuation") {
    return (
      previous.value === ")" ||
      previous.value === ";" ||
      previous.value === "{" ||
      previous.value === "}"
    );
  }
  return previous.type === "identifier" && BLOCK_PRECEDING_KEYWORDS.has(previous.value);
}

function canStartRegex(tokens) {
  const previous = tokens[tokens.length - 1];
  if (previous === undefined) return true;
  if (previous.type === "identifier") return REGEX_PRECEDING_KEYWORDS.has(previous.value);
  if (previous.type === "number" || previous.type === "string" || previous.type === "regex") {
    return false;
  }
  if (previous.value === ")" || previous.value === "}") return previous.regexAfter === true;
  return !(previous.value === "]" || previous.value === "++" || previous.value === "--");
}

/**
 * Tokenize enough JavaScript to ignore comments, string contents, and regex
 * literal contents.
 *
 * A regex scan over the raw bundle could not tell an assignment from a comment
 * mentioning one, a string literal containing one, or a regex literal whose
 * character class contains a quote — and the last one desynchronises string and
 * comment tracking for the rest of the file. Tokens keep quoted property keys
 * and bracket names as string values while never treating comment text, string
 * contents, or regex contents as code.
 *
 * ponytail: the regex/division choice is a token heuristic, not a parser.
 * Recorded ceilings (each pinned by tests in `xmlFunctionGlobals.test.ts`):
 * - Template literals are one string token, so `${...}` interpolations are not
 *   tokenised.
 * - Parentheses are tracked only by whether the token before `(` is `if`,
 *   `while`, `for`, or `with`; a keyword used as a method name (`obj.if(...)`)
 *   still reads as a control header.
 * - Braces are block braces only when the token before `{` is `)`, `;`, `{`,
 *   `}`, one of `else`, `do`, `try`, `finally`, `catch`, or there is no
 *   preceding token (start of input); arrow (`=>`) and object-literal braces
 *   stay expression braces. Function-expression bodies are block-side (a
 *   preceding `)`), so division after a function expression can be misread as
 *   a regex. Class body braces are expression-side (a preceding identifier),
 *   so a regex after a class declaration is misread as division.
 * - A `/` after a keyword that is not in `REGEX_PRECEDING_KEYWORDS` (for
 *   example `extends` or `export default`) reads as division.
 * A misread slash can swallow a following `//` comment marker (turning a
 * commented-out exposure into tokens) or make a quote start a string that
 * swallows the exposure. Upgrade this to a full parser if the emitted bundle
 * depends on those shapes.
 */
function tokenize(source) {
  const tokens = [];
  const parenStack = [];
  const braceStack = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === "/" && next === "/") {
      index += 2;
      while (index < source.length && source[index] !== "\n" && source[index] !== "\r") {
        index += 1;
      }
      continue;
    }
    if (char === "/" && next === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
        index += 1;
      }
      index += 2;
      continue;
    }
    if (char === "/" && canStartRegex(tokens)) {
      index += 1;
      let inClass = false;
      while (index < source.length) {
        const current = source[index];
        if (current === "\\") {
          index += 2;
          continue;
        }
        if (current === "[") {
          inClass = true;
          index += 1;
          continue;
        }
        if (current === "]") {
          inClass = false;
          index += 1;
          continue;
        }
        if (current === "/" && !inClass) {
          index += 1;
          break;
        }
        if (current === "\n" || current === "\r") break;
        index += 1;
      }
      while (index < source.length && /[A-Za-z]/.test(source[index])) index += 1;
      tokens.push({ type: "regex", value: "" });
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      index += 1;
      let value = "";
      while (index < source.length) {
        const current = source[index];
        if (current === "\\") {
          value += source[index + 1] ?? "";
          index += 2;
          continue;
        }
        if (current === char) {
          index += 1;
          break;
        }
        value += current;
        index += 1;
      }
      tokens.push({ type: "string", value });
      continue;
    }
    if (/[0-9]/.test(char) || (char === "." && next !== undefined && /[0-9]/.test(next))) {
      let end = index + 1;
      while (end < source.length && /[0-9A-Za-z_.]/.test(source[end])) end += 1;
      tokens.push({ type: "number", value: source.slice(index, end) });
      index = end;
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      let end = index + 1;
      while (end < source.length && /[A-Za-z0-9_$]/.test(source[end])) end += 1;
      tokens.push({ type: "identifier", value: source.slice(index, end) });
      index = end;
      continue;
    }
    const two = source.slice(index, index + 2);
    if (
      two === "==" ||
      two === "!=" ||
      two === "<=" ||
      two === ">=" ||
      two === "=>" ||
      two === "&&" ||
      two === "||" ||
      two === "??" ||
      two === "++" ||
      two === "--"
    ) {
      tokens.push({ type: "punctuation", value: two });
      index += 2;
      continue;
    }
    const token = { type: "punctuation", value: char };
    if (char === "(") {
      parenStack.push(isControlHeaderParen(tokens[tokens.length - 1]));
    } else if (char === ")") {
      token.regexAfter = parenStack.pop() === true;
    } else if (char === "{") {
      braceStack.push(startsBlockBrace(tokens[tokens.length - 1]));
    } else if (char === "}") {
      token.regexAfter = braceStack.pop() === true;
    }
    tokens.push(token);
    index += 1;
  }
  return tokens;
}

function matchingBraceIndex(tokens, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < tokens.length; index += 1) {
    const value = tokens[index]?.value;
    if (value === "{") depth += 1;
    else if (value === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function skipToNextTopLevelComma(tokens, start, closeIndex) {
  let depth = 0;
  let index = start;
  while (index < closeIndex) {
    const value = tokens[index]?.value;
    if (value === "{" || value === "[" || value === "(") depth += 1;
    else if (value === "}" || value === "]" || value === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0 && value === ",") return index + 1;
    index += 1;
  }
  return closeIndex;
}

/** Top-level keys and shorthand properties of an object literal token range. */
function collectTopLevelKeys(tokens, openIndex, closeIndex, target) {
  let index = openIndex + 1;
  while (index < closeIndex) {
    const token = tokens[index];
    if (token?.value === ",") {
      index += 1;
      continue;
    }
    if (token === undefined) break;
    if (token.type !== "identifier" && token.type !== "string") {
      index = skipToNextTopLevelComma(tokens, index, closeIndex);
      continue;
    }
    const next = tokens[index + 1];
    if (next?.value === ":") {
      target.add(token.value);
      index = skipToNextTopLevelComma(tokens, index + 2, closeIndex);
      continue;
    }
    if (index + 1 >= closeIndex || next?.value === ",") {
      // Shorthand `{ ToneForgeScan }` exposes the identifier under its own name.
      if (token.type === "identifier") target.add(token.value);
      index += 1;
      continue;
    }
    index = skipToNextTopLevelComma(tokens, index + 1, closeIndex);
  }
}

/** Keys exposed as own properties of a real global target. */
function globallyExposedNames(source) {
  const tokens = tokenize(source);
  const exposed = new Set();
  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index]?.type !== "identifier" || tokens[index]?.value !== "Object") continue;
    if (
      tokens[index + 1]?.value !== "." ||
      tokens[index + 2]?.value !== "assign" ||
      tokens[index + 3]?.value !== "("
    ) {
      continue;
    }
    let cursor = index + 4;
    const target = tokens[cursor];
    if (target?.type !== "identifier" || !GLOBAL_NAMES.has(target.value)) continue;
    cursor += 1;
    while (tokens[cursor]?.value === ",") {
      cursor += 1;
      if (tokens[cursor]?.value !== "{") break;
      const close = matchingBraceIndex(tokens, cursor);
      if (close === -1) break;
      collectTopLevelKeys(tokens, cursor, close, exposed);
      cursor = close + 1;
    }
  }
  return exposed;
}

function hasDirectGlobalAssignment(source, name) {
  const tokens = tokenize(source);
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.type !== "identifier" || !GLOBAL_NAMES.has(token.value)) continue;
    const next = tokens[index + 1];
    if (
      next?.value === "." &&
      tokens[index + 2]?.type === "identifier" &&
      tokens[index + 2]?.value === name &&
      tokens[index + 3]?.value === "="
    ) {
      return true;
    }
    if (
      next?.value === "[" &&
      tokens[index + 2]?.type === "string" &&
      tokens[index + 2]?.value === name &&
      tokens[index + 3]?.value === "]" &&
      tokens[index + 4]?.value === "="
    ) {
      return true;
    }
  }
  return false;
}

/**
 * XML ExecuteFunction names the emitted commands bundle does not expose globally.
 *
 * Office resolves the XML manifest's `<FunctionName>` on the window global, while
 * the commands entry is a webpack module bundle whose exports are not globals.
 * A handler map key is not a global: only a direct `globalThis`/`window`
 * property assignment or an `Object.assign(globalThis, { ... })` key exposes
 * the name where Office looks.
 */
/**
 * List every file under a directory recursively, relative to that directory.
 *
 * Mirrors the recursive scan used by release packaging so a nested artifact
 * (for example `assets/smoke-commands.html`) cannot slip past the build check.
 */
export function listFilesRecursive(directory) {
  return readdirSync(directory, { recursive: true })
    .map(String)
    .filter((name) => statSync(join(directory, name)).isFile());
}

/**
 * Test-only host smoke artifacts that must never appear in a production build
 * or release package.
 *
 * `webpack.dev.js` emits `host-smoke.html`, `host-smoke.*` bundles, and the
 * inert `smoke-commands.html` FunctionFile stub for the opt-in `npm run
 * host:smoke` harness (ADR-0159 Phase 4). The production config does not declare
 * those entries, and this check lets the build artifact check, release package
 * staging, and release package check share one guard rather than drifting.
 */
export function findForbiddenTestArtifacts(fileNames) {
  return fileNames.filter((name) => {
    const base = String(name).split(/[\\/]/).pop() ?? "";
    return /^(?:host-smoke|smoke-commands)(?:\.|$)/.test(base);
  });
}

export function findUnexposedXmlFunctions(commandsSource, xml) {
  const stripped = xml.replace(/<!--[\s\S]*?-->/g, "");
  const names = [
    ...new Set(
      [...stripped.matchAll(/<FunctionName>([^<]+)<\/FunctionName>/g)]
        .map((match) => (match[1] ?? "").trim())
        .filter((name) => name.length > 0),
    ),
  ];
  const assigned = globallyExposedNames(commandsSource);
  return names.filter(
    (name) => !assigned.has(name) && !hasDirectGlobalAssignment(commandsSource, name),
  );
}
/*
 * Enforced JavaScript asset / initial-page budget: 720 KiB.
 *
 * The Fluent v8 -> v9 migration raised this from 620 KiB because the v9
 * components and barrel import are heavier, and ADR-0153 kept the ceiling at
 * 720 KiB while moving shared application code to async chunks. The `fluent`
 * cache group is async and does not count toward this budget. This is the one
 * enforced figure; the old 600/620 KiB documentation claims are aligned to it.
 * ponytail: if this needs to go lower, split the vendors chunk further or
 * reduce the Fluent v9 barrel import.
 */
const maxJavaScriptBytes = 720 * 1024;
/*
 * The pages and entries the build must emit are read from the manifest, not
 * restated here.
 *
 * Both lists were literals naming the two pages this add-in had when it was
 * first packaged. Adding the semantic deep-link page (ADR-0109) then produced a
 * build that was correct in every respect and a check that either ignored the new
 * page or failed on it, depending on which list it consulted. A check that
 * restates its subject can only ever be wrong in one direction.
 */
const allowedExternalScripts = new Set([
  "https://officeapis.public.onecdn.static.microsoft/1/office.js",
  "https://appsforoffice.microsoft.com/lib/1/hosted/office.js",
]);
const secretPatterns = [
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{12,}\b/,
  /\bwhsec[_-][A-Za-z0-9_-]{12,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi,
  new RegExp(`${["TONE", "FORGE", "SENTINEL"].join("_")}_[A-Za-z0-9_-]{12,}`),
];

function runBuildArtifactCheck() {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const dist = join(root, "dist");
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
  const expectedPages = [
    ...new Set(
      (manifest.extensions ?? [])
        .flatMap((extension) => extension.runtimes ?? [])
        .map((runtime) => runtime?.code?.page)
        .filter((page) => typeof page === "string" && /^https?:\/\//.test(page))
        .map((page) => new URL(page).pathname.replace(/^\//, "")),
    ),
  ];
  if (expectedPages.length === 0)
    throw new Error("manifest.json declares no runtime page to build");
  /** A page `taskpane.html` is emitted by the `taskpane` entry; `commands.html` by `commands`. */
  const expectedEntries = ["runtime", ...expectedPages.map((page) => page.replace(/\.html$/, ""))];
  if (!existsSync(dist)) {
    throw new Error("dist/ is missing; run npm run build first");
  }

  const files = listFilesRecursive(dist).map((name) => ({ name, path: join(dist, name) }));
  const leakedTestArtifacts = findForbiddenTestArtifacts(files.map(({ name }) => name));
  if (leakedTestArtifacts.length > 0) {
    throw new Error(
      `Test-only host smoke artifact(s) must not be emitted by the production build: ${leakedTestArtifacts.join(", ")}`,
    );
  }
  const javascript = files.filter(({ name }) => name.endsWith(".js"));
  const secretLeaks = files.filter(({ path }) =>
    secretPatterns.some((pattern) => pattern.test(readFileSync(path, "utf8"))),
  );
  if (secretLeaks.length > 0) {
    throw new Error(
      `Secret-shaped value found in generated artifact(s): ${secretLeaks
        .map(({ name }) => name)
        .join(", ")}`,
    );
  }
  const oversized = javascript.filter(({ path }) => statSync(path).size > maxJavaScriptBytes);
  if (oversized.length > 0) {
    throw new Error(
      `JavaScript asset budget exceeded (${maxJavaScriptBytes} bytes): ${oversized
        .map(({ name, path }) => `${name} (${statSync(path).size})`)
        .join(", ")}`,
    );
  }

  for (const entry of expectedEntries) {
    const entryFile = javascript.find(
      ({ name }) => name.startsWith(`${entry}.`) && name.includes("."),
    );
    if (!entryFile) throw new Error(`Missing production entry chunk for ${entry}`);
  }

  const commandsEntry = javascript.find(
    ({ name }) => name.startsWith("commands.") && name.includes("."),
  );
  if (!commandsEntry) throw new Error("Missing production entry chunk for commands");
  const xmlManifest = readFileSync(join(root, "manifest.xml"), "utf8");
  const unexposedFunctions = findUnexposedXmlFunctions(
    readFileSync(commandsEntry.path, "utf8"),
    xmlManifest,
  );
  if (unexposedFunctions.length > 0) {
    throw new Error(
      `commands bundle does not expose XML ExecuteFunction global(s): ${unexposedFunctions.join(", ")}`,
    );
  }

  for (const page of expectedPages) {
    const pagePath = join(dist, page);
    if (!existsSync(pagePath)) throw new Error(`Missing production page: ${page}`);
    const html = readFileSync(pagePath, "utf8");
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((match) => match[1]);
    if (scripts.length === 0) throw new Error(`${page} has no production script tags`);
    for (const script of scripts) {
      if (script.startsWith("http://") || script.startsWith("https://")) {
        if (!allowedExternalScripts.has(script)) {
          throw new Error(`${page} must not depend on an external JavaScript bundle: ${script}`);
        }
        continue;
      }
      if (!existsSync(resolve(dist, script))) {
        throw new Error(`${page} references missing bundle: ${script}`);
      }
    }
    const initialBytes = scripts.reduce(
      (total, script) =>
        script.startsWith("http://") || script.startsWith("https://")
          ? total
          : total + statSync(resolve(dist, script)).size,
      0,
    );
    if (initialBytes > maxJavaScriptBytes) {
      throw new Error(
        `${page} initial JavaScript budget exceeded (${maxJavaScriptBytes} bytes): ${initialBytes}`,
      );
    }
  }

  const hashedJavaScript = javascript.every(({ name }) => /\.[a-f0-9]{8,}\.js$/.test(name));
  if (!hashedJavaScript) throw new Error("All production JavaScript assets must be content-hashed");

  console.log(
    `Build artifact check passed: ${javascript.length} hashed JavaScript assets; ` +
      `max JavaScript budget ${maxJavaScriptBytes} bytes.`,
  );
}

if (isMainModule()) runBuildArtifactCheck();
