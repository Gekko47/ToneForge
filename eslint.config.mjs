import tseslint from "@typescript-eslint/eslint-plugin";
import tseslintParser from "@typescript-eslint/parser";
import prettierConfig from "eslint-config-prettier";

/** Bare directory and subpath forms of each restricted layer. */
const forbiddenDirectories = (...directories) =>
  directories.flatMap((directory) => [
    `**/${directory}`,
    `**/${directory}/*`,
    `**/${directory}/**`,
  ]);

/**
 * Rejects non-canonical module specifiers in boundary-restricted scopes:
 * backslash separators, empty or leading/trailing slash segments, and any
 * dot segment beyond a canonical leading relative prefix (`./`, `../`,
 * `../../`). ESLint matches `no-restricted-imports` patterns against the
 * literal specifier, so a non-canonical path such as
 * `../word/./revisionAdapter`, `../word//revisionAdapter`, or
 * `../analysis/semantic/..` can resolve to a restricted module while bypassing
 * every pattern. Rejecting non-canonical spellings
 * outright keeps the boundary independent of how a bundler normalizes paths.
 */
function nonCanonicalSpecifierReason(specifier) {
  if (specifier.length === 0) return "empty specifiers are not canonical";
  if (specifier.includes("\\")) return "backslash separators are not canonical";
  if (specifier.startsWith("/")) return "a leading slash is not canonical";
  if (specifier.includes("//")) return "empty path segments are not canonical";
  if (specifier.endsWith("/")) return "a trailing slash is not canonical";
  if (/[?#]/.test(specifier)) return "query or hash suffixes are not canonical";

  // `@/` is the tsconfig alias for `src/`; validate the path after the alias.
  const isAlias = specifier.startsWith("@/");
  const path = isAlias ? specifier.slice(2) : specifier;
  const segments = path.split("/");
  if (isAlias && (segments[0] === "." || segments[0] === "..")) {
    return `a dot segment "${segments[0]}" immediately after "@/" is not canonical`;
  }
  let index = 0;
  if (segments[0] === ".") {
    index = 1;
  } else {
    while (segments[index] === "..") index += 1;
  }
  if (index === segments.length) {
    return "a path made only of dot segments is not canonical";
  }
  for (const segment of segments.slice(index)) {
    if (segment === "." || segment === "..") {
      return `dot segment "${segment}" after the leading relative prefix is not canonical`;
    }
  }
  return null;
}

/**
 * Minimal glob matcher for the boundary `group` patterns in this config.
 * `no-restricted-imports` already evaluates those globs for static imports,
 * but it does not inspect `import()`, so the canonical rule needs the same
 * patterns for static dynamic imports. Only `*`, `**`, and `?` are used.
 */
function globToRegExp(glob) {
  let source = "^";
  for (let index = 0; index < glob.length; index += 1) {
    const character = glob[index];
    if (character === "*") {
      if (glob[index + 1] === "*") {
        index += 1;
        if (glob[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else if (character === "?") {
      source += "[^/]";
    } else {
      source += character.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`${source}$`);
}

const canonicalImportSpecifierRule = {
  meta: {
    type: "problem",
    docs: {
      description: "Reject non-canonical, non-static, or boundary-bypassing import specifiers",
    },
    schema: [
      {
        type: "object",
        properties: {
          message: { type: "string" },
          patterns: { type: "array" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      nonCanonical: 'Non-canonical import specifier "{{specifier}}" ({{reason}}). {{scopeMessage}}',
      requireNotAllowed:
        "CommonJS require()/module.require() is not allowed in boundary-restricted scopes; use a static ES import so module boundaries can be enforced. {{scopeMessage}}",
      dynamicImportNotStatic:
        "Dynamic import() must use a static string literal in boundary-restricted scopes so module boundaries can be enforced. {{scopeMessage}}",
      restrictedImport: 'Restricted import "{{specifier}}". {{message}}',
    },
  },
  create(context) {
    const scopeMessage =
      context.options[0]?.message ??
      "Non-canonical import specifiers are not allowed in boundary-restricted scopes (architecture.md).";
    const restrictedPatterns = (context.options[0]?.patterns ?? []).map((pattern) => {
      if (typeof pattern.regex === "string") {
        const regex = new RegExp(pattern.regex);
        return { matches: (specifier) => regex.test(specifier), message: pattern.message };
      }
      const globs = (pattern.group ?? []).map(globToRegExp);
      return {
        matches: (specifier) => globs.some((glob) => glob.test(specifier)),
        message: pattern.message,
      };
    });
    const staticSpecifier = (source) => {
      if (!source) return null;
      if (source.type === "Literal" && typeof source.value === "string") {
        return source.value;
      }
      if (
        source.type === "TemplateLiteral" &&
        source.expressions.length === 0 &&
        source.quasis.length === 1
      ) {
        const quasi = source.quasis[0];
        return quasi ? (quasi.value.cooked ?? quasi.value.raw) : null;
      }
      return null;
    };
    const reportNonCanonical = (node, specifier) => {
      const reason = nonCanonicalSpecifierReason(specifier);
      if (!reason) return false;
      context.report({
        node,
        messageId: "nonCanonical",
        data: { specifier, reason, scopeMessage },
      });
      return true;
    };
    const reportRestricted = (node, specifier) => {
      for (const pattern of restrictedPatterns) {
        if (pattern.matches(specifier)) {
          context.report({
            node,
            messageId: "restrictedImport",
            data: { specifier, message: pattern.message ?? scopeMessage },
          });
          return;
        }
      }
    };
    const checkStaticSource = (node, source) => {
      const specifier = staticSpecifier(source);
      if (specifier === null) return;
      reportNonCanonical(source ?? node, specifier);
    };
    const isRequireCallee = (callee) => {
      if (callee.type === "Identifier" && callee.name === "require") return true;
      if (callee.type !== "MemberExpression") return false;
      if (callee.object.type !== "Identifier" || callee.object.name !== "module") return false;
      if (callee.computed) {
        // Static templates such as module[`require`](...) are the same callee as
        // module["require"](...) and must not bypass the ban. Deliberately
        // syntactic: aliasing (`const m = module`) or computed concatenation
        // (`module["re" + "quire"]`) is outside this check's ceiling.
        return staticSpecifier(callee.property) === "require";
      }
      return callee.property.type === "Identifier" && callee.property.name === "require";
    };
    return {
      ImportDeclaration(node) {
        checkStaticSource(node, node.source);
      },
      ExportNamedDeclaration(node) {
        checkStaticSource(node, node.source);
      },
      ExportAllDeclaration(node) {
        checkStaticSource(node, node.source);
      },
      TSImportEqualsDeclaration(node) {
        if (node.moduleReference.type === "TSExternalModuleReference") {
          checkStaticSource(node, node.moduleReference.expression);
        }
      },
      ImportExpression(node) {
        const specifier = staticSpecifier(node.source);
        if (specifier === null) {
          context.report({
            node,
            messageId: "dynamicImportNotStatic",
            data: { scopeMessage },
          });
          return;
        }
        if (reportNonCanonical(node.source ?? node, specifier)) return;
        reportRestricted(node, specifier);
      },
      CallExpression(node) {
        if (isRequireCallee(node.callee)) {
          context.report({
            node,
            messageId: "requireNotAllowed",
            data: { scopeMessage },
          });
        }
      },
    };
  },
};

/** Deterministic modules are Office-free as well as free of hosted UI globals. */
const deterministicGlobals = [
  "error",
  {
    name: "Office",
    message:
      "Deterministic modules must not use Office.js; pass DTOs as parameters (architecture.md).",
  },
  { name: "confirm", message: "Use the shared ConfirmDialog (ADR-0133)." },
  { name: "alert", message: "Use the shared useToaster (ADR-0133)." },
  { name: "prompt", message: "Use a Fluent field, not a native prompt (ADR-0133)." },
];

/**
 * Syntax guards repeated wherever a narrower scope overrides
 * `no-restricted-syntax` (per-file workspace service allowlists). Flat config
 * is last-match-wins, so omitting these would silently drop them.
 */
const FOR_STATEMENT_SELECTOR = {
  selector: "ForStatement",
  message: "Use array methods or forEach instead of for loops",
};
const uiColourAndSizeSelectors = [
  {
    selector: "Literal[value=/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]",
    message:
      "Use a theme token such as var(--tf-border) instead of a colour literal; tokens are defined in src/taskpane/taskpane.css and flip with the theme.",
  },
  {
    selector: "Literal[value=/^rgba?\\(/]",
    message:
      "Use a theme token such as var(--tf-surface) instead of a colour literal; tokens are defined in src/taskpane/taskpane.css and flip with the theme.",
  },
  {
    selector:
      "Property[key.name=/^(fontSize|font-size)$/] > Literal[value=/^\\d+(\\.\\d+)?(px|rem|em)?$/]",
    message:
      "Use a type token from src/taskpane/taskpane.css instead of a hard-coded font size; the ramp is --tf-font-title / subtitle / body / caption / annotation.",
  },
  {
    selector:
      "JSXAttribute[name.name='style'] > JSXExpressionContainer > ObjectExpression > Property[key.name=/^(fontSize|font-weight|lineHeight)$/]",
    message:
      "Style in the stylesheet rather than an inline style object: an inline size cannot be re-themed or moved onto the type ramp.",
  },
];
const taskpaneSyntaxSelectors = [FOR_STATEMENT_SELECTOR, ...uiColourAndSizeSelectors];

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Build the paired import-boundary rules. `withBoundaryPatterns` copies the
 * `no-restricted-imports` patterns into `toneforge/canonical-import-specifier`,
 * so every block that defines one must define both (D14).
 */
function importBoundaryRules(message, patterns) {
  return {
    "no-restricted-imports": [
      "error",
      {
        patterns: patterns.map((pattern) => ({ ...pattern, message: pattern.message ?? message })),
      },
    ],
    "toneforge/canonical-import-specifier": ["error", { message }],
  };
}

function analysisBarrelGuards() {
  return [
    { regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$" },
    { regex: "^\\.(?:/index)?/?$" },
    { regex: "(?:^|/)analysis(?:/index)?/?$" },
  ];
}

function serviceImportSelector(allowedModules) {
  const allowed = allowedModules.map(escapeRegExp).sort().join("|");
  const pattern = `^(?!(?:.*/)?(?:${allowed})(?:$|/))(?:.*/)?(?:analysis|reformat|word)(?:$|/).*$`;
  const selectorPattern = pattern.replace(/\//g, "\\/");
  return {
    selector: `:matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression) > Literal[value=/${selectorPattern}/]`,
    message:
      "workspace services may import only the analysis, reformat and word modules allowlisted for that file (D14, architecture.md).",
  };
}

const WORKSPACE_SERVICE_COMMON_READERS = [
  "word/analysisAcquisition",
  "word/capabilityProbe",
  "word/selectionScope",
  "word/documentReader",
];
const WORKSPACE_SERVICE_ALLOWLISTS = [
  {
    file: "documentOnlyReview.ts",
    modules: [
      "analysis/deterministic/documentOnlyPolicy",
      "analysis/deterministic/deterministicReviewEngine",
    ],
  },
  {
    file: "styleResolutionService.ts",
    modules: ["reformat/styleResolutionApply"],
  },
  {
    file: "findingApplyService.ts",
    modules: ["reformat/findingApply"],
  },
  {
    file: "semanticService.ts",
    modules: [
      "analysis/semantic/semanticReviewEngine",
      "analysis/semantic/preservationValidator",
      "analysis/semantic/contracts",
      "analysis/tone/checkReplacement",
      "analysis/tone/contracts/issue",
      "reformat/semanticApply",
    ],
  },
  {
    file: "recheckService.ts",
    modules: [
      "analysis/consistency/recheck/localRecheck",
      "analysis/consistency/recheck/decisionCache",
      "analysis/consistency/indexedEngine",
      "analysis/consistency/contracts/report",
      "analysis/tone/recheck",
    ],
  },
  {
    file: "valueAlignmentService.ts",
    modules: [
      "analysis/consistency/alignment/valueAlignment",
      "analysis/consistency/alignment/renderValue",
      "analysis/consistency/alignment/locateValueSpan",
      "analysis/consistency/contracts/report",
      "reformat/valueAlignmentApply",
    ],
  },
];
const workspaceServiceSyntaxBlocks = WORKSPACE_SERVICE_ALLOWLISTS.map(({ file, modules }) => ({
  files: [`src/taskpane/workspace/services/${file}`],
  rules: {
    "no-restricted-syntax": [
      "error",
      ...taskpaneSyntaxSelectors,
      serviceImportSelector([...WORKSPACE_SERVICE_COMMON_READERS, ...modules]),
    ],
  },
}));

const config = [
  prettierConfig,
  {
    files: ["src/**/*.ts", "src/**/*.tsx", "tests/**/*.ts", "tests/**/*.tsx"],
    languageOptions: {
      parser: tseslintParser,
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: "module",
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: {
        Office: "readable",
        window: "readable",
        document: "readable",
        navigator: "readable",
        console: "readable",
        setTimeout: "readable",
        clearTimeout: "readable",
        setInterval: "readable",
        clearInterval: "readable",
        fetch: "readable",
        AbortController: "readable",
        Blob: "readable",
        // Read by `LearnSemanticStyle` for a `.txt` import. The validator is
        // DOM-free by design (D8), so the only place a `File` may be named is
        // the component that owns the `<input type="file">`.
        File: "readable",
        URL: "readable",
        btoa: "readable",
        atob: "readable",
      },
    },
    plugins: {
      "@typescript-eslint": tseslint,
      toneforge: {
        rules: {
          "canonical-import-specifier": canonicalImportSpecifierRule,
        },
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
      "prefer-const": "error",
      /*
       * No native browser dialogs (ADR-0133, spec §19/§46).
       *
       * `window.confirm`/`alert`/`prompt` are unthemed, untranslatable, and
       * block the whole host. Destructive actions confirm through the shared
       * `ConfirmDialog` and transient outcomes announce through `useToaster`.
       * The ban is enforced rather than documented so the gate cannot regress:
       * a search found zero calls when this was written, and this keeps it that
       * way.
       */
      "no-alert": "error",
      "no-restricted-globals": [
        "error",
        { name: "confirm", message: "Use the shared ConfirmDialog (ADR-0133)." },
        { name: "alert", message: "Use the shared useToaster (ADR-0133)." },
        { name: "prompt", message: "Use a Fluent field, not a native prompt (ADR-0133)." },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "ForStatement",
          message: "Use array methods or forEach instead of for loops",
        },
      ],
    },
  },
  {
    /*
     * No colour literals in components.
     *
     * `taskpane.css` owns the palette, in tokens that flip with the theme. A
     * hex or rgb() pasted into a component bypasses that entirely: it cannot
     * follow the theme, and it is invisible to anyone changing the palette.
     * Two of the three that had accumulated were in components with no
     * production caller, which is how they survived — nothing rendered them,
     * so nothing looked wrong.
     *
     * `src/taskpane/theme/toneForgeTheme.ts` is exempt because it *is* the
     * palette: it defines the brand ramp and builds the two themes, so a
     * literal there is the definition rather than a bypass. The CSS file is
     * not linted by this rule at all, since tokens are written there by design.
     */
    files: ["src/taskpane/**/*.tsx", "src/taskpane/**/*.ts"],
    ignores: ["src/taskpane/theme/toneForgeTheme.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...taskpaneSyntaxSelectors],
    },
  },
  {
    // Enforces docs/architecture.md: core/domain may only import zod and
    // shared/utils — never word, ai, ui, or Office (see ADR-0013).
    files: ["src/core/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // Every bare form is listed alongside its subpath form. A directory
              // import such as "../../word" resolves through the directory's
              // index.ts to the same module, and a subpath-only glob would not
              // match it — so a scope listing only subpaths has a hole in it
              // exactly where a boundary is easiest to cross.
              group: forbiddenDirectories(
                "word",
                "ai",
                "taskpane",
                "commands",
                "analysis",
                "reformat",
                "changes",
                "style",
                "rules",
                "formatting",
                "shared/office",
                "core/state",
              ),
              message:
                "core/domain must stay Office-free: allowed imports are zod and shared/utils only (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "core/domain must stay Office-free: allowed imports are zod and shared/utils only (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: word/ must not depend on ai or ui.
    files: ["src/word/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories("ai", "taskpane", "commands"),
              message: "word/ must not depend on ai or ui (architecture.md).",
            },
            {
              // The bare form is listed as well as the subpath form: a directory
              // import such as `../../analysis/consistency` carries no trailing
              // segment, so `**/analysis/consistency/*` alone would not match it.
              group: [
                "**/analysis/consistency",
                "**/analysis/consistency/*",
                "**/analysis/consistency/index",
              ],
              message:
                "word/ and the observer must not call the consistency engine: it runs on a whole-document snapshot the user chose to review, never on an incremental or typing path (ADR-0052).",
            },
            {
              group: ["**/analysis/semantic", "**/analysis/semantic/*"],
              message:
                "word/ must not call the semantic review engine; it runs only on an explicitly selected passage (ADR-0096).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message: "word/ must not depend on ai or ui (architecture.md).",
        },
      ],
    },
  },
  {
    // Enforces docs/architecture.md: rules/ must stay deterministic — no
    // Office, AI, or UI dependencies (see ADR-0006 and ADR-0013).
    files: ["src/rules/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "ai",
                "word",
                "taskpane",
                "commands",
                "analysis",
                "reformat",
                "changes",
                "style",
                "formatting",
                "shared/office",
                "core/state",
              ),
              message:
                "rules/ must stay deterministic: allowed imports are core/domain and shared/utils only (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "rules/ must stay deterministic: allowed imports are core/domain and shared/utils only (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: formatting/ must stay deterministic —
    // no Office, AI, or UI dependencies. Live Word reads live in src/word/
    // (see ADR-0006 and ADR-0013).
    files: ["src/formatting/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "ai",
                "word",
                "taskpane",
                "commands",
                "analysis",
                "reformat",
                "changes",
                "style",
                "rules",
                "shared/office",
                "core/state",
              ),
              message:
                "formatting/ must stay deterministic: allowed imports are core/domain and shared/utils only (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "formatting/ must stay deterministic: allowed imports are core/domain and shared/utils only (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: style/ is deterministic except for the
    // narrow semantic profiler exception recorded in ADR-0158. The base scope
    // allows only core/domain and shared/utils; the exception blocks below sit
    // after it so they win for the two semantic files only.
    files: ["src/style/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "ai",
                "word",
                "taskpane",
                "commands",
                "analysis",
                "reformat",
                "changes",
                "rules",
                "formatting",
                "shared/office",
                "core/state",
              ),
              message:
                "style/ must stay deterministic: allowed imports are core/domain and shared/utils only; the semantic profiler is the narrow ADR-0158 exception (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "style/ must stay deterministic: allowed imports are core/domain and shared/utils only; the semantic profiler is the narrow ADR-0158 exception (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // ADR-0158: the semantic style profiler and the learn-style entry point
    // legitimately call the model, but they still cannot reach Word, the UI,
    // the orchestrator, the planner, or the Office runtime.
    files: ["src/style/profiler.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                ...forbiddenDirectories(
                  "word",
                  "taskpane",
                  "commands",
                  "reformat",
                  "changes",
                  "shared/office",
                  "rules",
                  "formatting",
                  "core/state",
                  "ai/gateway",
                ),
                ...forbiddenDirectories("analysis/consistency", "analysis/deterministic"),
                "**/analysis/analysisContext",
                "**/analysis/coverage",
                "**/analysis/incrementalCoordinator",
                "**/analysis/unifiedFindings",
              ],
              message:
                "the semantic profiler may reach ai/prompts, ai/providers, and analysis/semantic only; it must not reach Word, UI, the orchestrator, the planner, or other analysis engines (ADR-0158).",
            },
            {
              // `../analysis`, `../analysis/`, and `../analysis/index` all
              // resolve to the analysis barrel, which re-exports non-semantic
              // engines. Subpaths such as
              // `../analysis/semantic/semanticStyleExtraction` stay allowed.
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message:
                "the semantic profiler may reach ai/prompts, ai/providers, and analysis/semantic only; it must not reach Word, UI, the orchestrator, the planner, or other analysis engines (ADR-0158).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "the semantic profiler may reach ai/prompts, ai/providers, and analysis/semantic only; it must not reach Word, UI, the orchestrator, the planner, or other analysis engines (ADR-0158).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    files: ["src/style/learnStyle.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "word",
                "taskpane",
                "commands",
                "analysis",
                "reformat",
                "changes",
                "shared/office",
                "rules",
                "formatting",
                "core/state",
                "ai/gateway",
              ),
              message:
                "learnStyle may import the AI provider types and its own profiler only; it must not reach Word, UI, the orchestrator, the planner, or analysis (ADR-0158).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "learnStyle may import the AI provider types and its own profiler only; it must not reach Word, UI, the orchestrator, the planner, or analysis (ADR-0158).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: analysis/ may import core/domain, rules,
    // formatting, ai/providers, and shared/utils — never ui, the Office runtime,
    // or word/revisionAdapter (see ADR-0006 and ADR-0013).
    files: ["src/analysis/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                ...forbiddenDirectories("taskpane", "commands", "core/state"),
                "**/word/revisionAdapter*",
                "**/word/index",
              ],
              message: "analysis/ must not import ui or word/revisionAdapter (architecture.md).",
            },
            {
              // A bare directory import (`../word`) resolves through `word/index`
              // and must be restricted too. A glob `**/word` also matches every
              // allowed `word/` reader subpath, so match only the bare directory,
              // with or without a trailing slash.
              regex: "(?:^|/)word/?$",
              message: "analysis/ must not import ui or word/revisionAdapter (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message: "analysis/ must not import ui or word/revisionAdapter (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Explicit scope for the coverage engines — pure, no Office/AI/UI imports.
    //
    // Both files are listed rather than one: deterministic review has its own
    // coverage projection beside the shared one, and omitting it would mean the
    // rule that makes coverage honest applies to half of it.
    files: ["src/analysis/coverage.ts", "src/analysis/deterministic/coverage.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "word",
                "ai",
                "taskpane",
                "commands",
                "reformat",
                "changes",
                "rules",
                "formatting",
                "shared/office",
                "core/state",
              ),
              message:
                "coverage must stay pure: allowed imports are core/domain and shared/utils only.",
            },
            {
              group: forbiddenDirectories("consistency", "semantic"),
              message:
                "coverage must stay pure and must not reach a sibling analysis engine; allowed imports are core/domain and shared/utils only.",
            },
            {
              regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$",
              message:
                "coverage must stay pure and must not reach the analysis barrel through a relative directory.",
            },
            {
              regex: "^\\.(?:/index)?/?$",
              message: "coverage must stay pure and must not reach the analysis barrel directory.",
            },
            {
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message:
                "coverage must stay pure and must not reach the analysis barrel or directory.",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "coverage must stay pure: allowed imports are core/domain and shared/utils only.",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // The incremental coordinator is a pure helper on the typing-adjacent path:
    // it must not reach the consistency or semantic engines (ADR-0063).
    files: ["src/analysis/incrementalCoordinator.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories("consistency", "semantic"),
              message:
                "incremental coordinator must not reach the consistency or semantic analysis engine (ADR-0063).",
            },
            {
              regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$",
              message:
                "incremental coordinator must not reach the analysis barrel through a relative directory.",
            },
            {
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message: "incremental coordinator must not reach the analysis barrel or directory.",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "incremental coordinator must not reach the consistency or semantic analysis engine (ADR-0063).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // The deterministic review engine is deterministic by definition.
    //
    // Deterministic Review makes zero LLM calls and takes its evidence from the
    // AnalysisContext the Word boundary hands it, so it may reach neither `ai/`
    // nor `word/`. The general `src/analysis/**` block above permits both, which
    // is right for the rest of the directory and wrong here, so this narrower
    // block is declared after it. In flat config the last matching block wins,
    // which is the same ordering the consistency engine's exception relies on.
    files: ["src/analysis/deterministic/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // Each bare form is listed alongside its subpath form, for the
              // same reason the consistency block lists both: a directory import
              // resolves through its index and would otherwise pass straight
              // through this restriction.
              group: [
                ...forbiddenDirectories(
                  "ai",
                  "word",
                  "taskpane",
                  "commands",
                  "reformat",
                  "changes",
                  "shared/office",
                  "core/state",
                ),
                /*
                 * The orchestrator and the planner, for the same reason the
                 * consistency scope lists them (ADR-0052). A rule that could
                 * import `reformat/` could reach `word/revisionAdapter` through
                 * it, and one that could import `changes/` could build a plan
                 * and hand it to something that writes. The deterministic
                 * engine's claim is that it produces findings from an
                 * AnalysisContext and nothing else; these two are how that claim
                 * would stop being true without any local change looking wrong.
                 */
              ],
              message:
                "analysis/deterministic/ must stay deterministic: no provider, no Word, no UI, no orchestrator, no planner. It consumes an AnalysisContext and emits findings (architecture.md, ADR-0052).",
            },
            {
              group: forbiddenDirectories("consistency", "semantic"),
              message:
                "analysis/deterministic/ must stay deterministic and must not reach a sibling analysis engine; it consumes an AnalysisContext and emits findings (architecture.md, ADR-0052).",
            },
            {
              regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$",
              message:
                "analysis/deterministic/ must stay deterministic and must not reach the analysis barrel through a relative directory.",
            },
            {
              regex: "^\\.(?:/index)?/?$",
              message:
                "analysis/deterministic/ must stay deterministic and must not reach the analysis barrel directory.",
            },
            {
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message:
                "analysis/deterministic/ must stay deterministic and must not reach the analysis barrel or directory.",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "analysis/deterministic/ must stay deterministic: no provider, no Word, no UI, no orchestrator, no planner. It consumes an AnalysisContext and emits findings (architecture.md, ADR-0052).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // The cross-report consistency engine is the ONE sanctioned exception to
    // deterministic-first (ADR-0052). It may reach `ai/providers` to reuse the
    // already-configured model for adjudication; it may NOT reach Word, the
    // task pane, commands, the orchestrator, or the planner. Those restrictions
    // are what keep the exception from becoming a general one: the engine
    // consumes a plain-text snapshot the caller supplies, so it cannot read or
    // mutate a live document even by accident.
    //
    // This block is deliberately placed after the general `src/analysis/**` block
    // above. In flat config the last matching block wins, so a narrower rule
    // declared earlier would be silently replaced by the broader one and the
    // engine's own exception would stop being enforced at all.
    files: ["src/analysis/consistency/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // Each bare form is listed alongside its subpath form. `**/word/*`
              // matches `../../word/revisionAdapter` but not the directory import
              // `../../word`, which resolves to the same module through its index
              // and would otherwise pass straight through this restriction.
              group: forbiddenDirectories(
                "word",
                "taskpane",
                "commands",
                "reformat",
                "changes",
                "shared/office",
                "core/state",
                "rules",
              ),
              message:
                "analysis/consistency/ must not reach Word, the task pane, commands, the orchestrator, or the planner. It consumes a text snapshot and emits findings (ADR-0052).",
            },
            {
              group: forbiddenDirectories("semantic", "deterministic"),
              message:
                "analysis/consistency/ must not reach a sibling analysis engine; it may import only its own subpaths and the sanctioned shared layers (architecture.md).",
            },
            {
              // Bare parent-directory and relative index imports resolve through
              // `src/analysis/index.ts`, which would escape this scope's
              // restrictions. Subpath imports such as `../contracts/report`
              // stay allowed.
              regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$",
              message:
                "analysis/consistency/ must not reach the analysis barrel through a relative directory; use a subpath inside the engine (ADR-0052).",
            },
            {
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message:
                "analysis/consistency/ must not reach the analysis barrel or directory; use a subpath inside the engine (ADR-0052).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "analysis/consistency/ must not reach Word, the task pane, commands, the orchestrator, or the planner. It consumes a text snapshot and emits findings (ADR-0052).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // The semantic review engine is the second member of the sanctioned
    // non-deterministic set (ADR-0096). It may reach ai/providers, but it may
    // not reach Word, UI, the orchestrator, or the planner: it runs on a
    // supplied passage and returns a value, never a ChangePlan.
    files: ["src/analysis/semantic/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "word",
                "taskpane",
                "commands",
                "reformat",
                "changes",
                "shared/office",
                "core/state",
                "rules",
              ),
              message:
                "analysis/semantic/ must not reach Word, the task pane, commands, the orchestrator, or the planner. It runs on a supplied passage and emits review results (ADR-0096).",
            },
            {
              group: forbiddenDirectories("consistency", "deterministic"),
              message:
                "analysis/semantic/ must not reach a sibling analysis engine; it may import only its own subpaths and the sanctioned shared layers (architecture.md).",
            },
            {
              regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$",
              message:
                "analysis/semantic/ must not reach the analysis barrel through a relative directory; use a subpath inside the engine (ADR-0096).",
            },
            {
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message:
                "analysis/semantic/ must not reach the analysis barrel or directory; use a subpath inside the engine (ADR-0096).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "analysis/semantic/ must not reach Word, the task pane, commands, the orchestrator, or the planner. It runs on a supplied passage and emits review results (ADR-0096).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // The local preservation validator is offline by definition, not by habit.
    //
    // It is the gate between a model's prose and a user's document, and it has
    // to be able to run when no provider is configured, when the provider call
    // has already failed, and when the user is offline. A validator that could
    // reach `ai/` would be a validator whose verdict depended on a network
    // round-trip; one that could reach `word/` would be a validator that could
    // read the document it is supposed to be judging a change to.
    //
    // The general `src/analysis/**` block above permits both `ai/providers` and
    // `word/`, which is right for `deviationEngine.ts` and `rewriteEngine.ts`
    // and wrong here. In flat config the last matching block wins, so this
    // narrower block is declared after it — the same ordering the consistency
    // engine's exception depends on.
    files: [
      "src/analysis/semantic/protectedFacts.ts",
      "src/analysis/semantic/qualifiers.ts",
      "src/analysis/semantic/preservationValidator.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              // Each bare form is listed alongside its subpath form, for the
              // reason the consistency block gives: a directory import resolves
              // through its index and would pass straight through.
              group: [
                ...forbiddenDirectories(
                  "ai",
                  "word",
                  "taskpane",
                  "commands",
                  "reformat",
                  "changes",
                  "rules",
                  "shared/office",
                  "core/state",
                  "consistency",
                  "deterministic",
                ),
              ],
              message:
                "the preservation validator must stay local and offline: it may import only its own modules and shared/utils. It runs before any provider is consulted, and it must keep working when none is configured.",
            },
            {
              // The preservation scope is declared after the semantic scope, so
              // it must repeat the relative-barrel guards the semantic scope
              // carries; otherwise this block would silently drop them.
              regex: "^\\.\\.(?:/\\.\\.)*(?:/index)?/?$",
              message:
                "the preservation validator must stay local and offline: it may import only its own modules and shared/utils. It runs before any provider is consulted, and it must keep working when none is configured.",
            },
            {
              regex: "(?:^|/)analysis(?:/index)?/?$",
              message:
                "the preservation validator must stay local and offline: it may import only its own modules and shared/utils. It runs before any provider is consulted, and it must keep working when none is configured.",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "the preservation validator must stay local and offline: it may import only its own modules and shared/utils. It runs before any provider is consulted, and it must keep working when none is configured.",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: changes/ is pure and may import only
    // core/domain and shared/utils. It must never read Word, call AI, or touch UI.
    files: ["src/changes/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "analysis",
                "rules",
                "formatting",
                "style",
                "ai",
                "word",
                "taskpane",
                "commands",
                "reformat",
                "shared/office",
                "core/state",
              ),
              message:
                "changes/ must stay pure: allowed imports are core/domain and shared/utils only (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "changes/ must stay pure: allowed imports are core/domain and shared/utils only (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: reformat/ is the orchestrator and may
    // compose analysis, changes, word/documentReader, word/formattingReader,
    // word/revisionAdapter, ai/providers, and shared/utils. It must never
    // import taskpane or commands (Stage 22 UI confirmation is out of scope).
    files: ["src/reformat/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories("taskpane", "commands"),
              message:
                "reformat/ must not import ui or commands; mutations go through word/revisionAdapter (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "reformat/ must not import ui or commands; mutations go through word/revisionAdapter (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: ai/providers must not depend on word or ui.
    files: ["src/ai/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: forbiddenDirectories(
                "word",
                "taskpane",
                "commands",
                "analysis",
                "reformat",
                "changes",
                "rules",
                "formatting",
                "style",
                "shared/office",
                "core/state",
              ),
              message: "ai/ must not depend on word or ui (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message: "ai/ must not depend on word or ui (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Enforces docs/architecture.md: ui/* must not import revisionAdapter
    // directly — all mutations go through the orchestrator. The barrel and
    // directory forms are blocked as well so an index re-export cannot be used
    // to sidestep the file-level restriction.
    files: ["src/taskpane/**/*.{ts,tsx}", "src/commands/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/word/revisionAdapter*", "**/word/index"],
              message:
                "ui/* must not import revisionAdapter directly; mutations go through the orchestrator (architecture.md).",
            },
            {
              // A glob `**/word` also matches allowed `word/` reader subpaths,
              // so the bare directory import is matched by regex instead, with
              // or without a trailing slash.
              regex: "(?:^|/)word/?$",
              message:
                "ui/* must not import revisionAdapter directly; mutations go through the orchestrator (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "ui/* imports must use canonical, static specifiers so module boundaries can be enforced (architecture.md).",
        },
      ],
    },
  },
  {
    // taskpane/troubleshooting is pure diagnostics: state in, notes out. It
    // may use core/domain types and pure shared constants, but it must not
    // reach the store, Word, AI, analysis, UI, React, or a sibling taskpane
    // module. Declared after the UI block so the narrower scope wins.
    files: ["src/taskpane/troubleshooting/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                ...forbiddenDirectories(
                  "word",
                  "ai",
                  "analysis",
                  "reformat",
                  "changes",
                  "rules",
                  "formatting",
                  "style",
                  "core/state",
                  "core/config",
                  "shared/office",
                  "commands",
                  "taskpane",
                ),
                "../App",
                "../bootstrap",
                "../index",
                "../usePageNavigation",
                "../components",
                "../components/*",
                "../copy",
                "../copy/*",
                "../pages",
                "../pages/*",
                "../semantic",
                "../semantic/*",
                "../settings",
                "../settings/*",
                "../shell",
                "../shell/*",
                "../state",
                "../state/*",
                "../theme",
                "../theme/*",
                "../workflow",
                "../workflow/*",
                "../routes",
                "../activeGovernance",
                "../approvalControls",
                "../autoPreview",
                "../batchApproval",
                "../coverageVerdict",
                "../findingFingerprint",
                "../findingGroups",
                "../findingLabels",
                "../findingLocation",
                "../findingNavigation",
                "../findingsByType",
                "../findingsSummary",
                "../isIgnoredFinding",
                "../occurrenceIdentity",
                "../officeInit",
                "../pendingChangeCards",
                "../reviewGate",
                "../setupStatus",
                "../terminologyRows",
                "react",
                "react-dom",
                "react/*",
                "@fluentui/*",
              ],
              message:
                "taskpane/troubleshooting must stay pure: allowed imports are core/domain types and pure shared constants (architecture.md).",
            },
          ],
        },
      ],
      "toneforge/canonical-import-specifier": [
        "error",
        {
          message:
            "taskpane/troubleshooting must stay pure: allowed imports are core/domain types and pure shared constants (architecture.md).",
        },
      ],
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Pure shared document structure (ADR-0161). It may reach core/domain,
    // shared/utils, rules/protection and formatting/formattingSnapshot types;
    // it never reaches AI, Word, UI, the orchestrator, the planner or a sibling
    // analysis engine.
    files: ["src/analysis/structure/**/*.ts"],
    rules: {
      ...importBoundaryRules(
        "analysis/structure must stay pure: allowed imports are core/domain, shared/utils, rules/protection and formatting/formattingSnapshot types (architecture.md).",
        [
          {
            group: forbiddenDirectories(
              "ai",
              "word",
              "taskpane",
              "commands",
              "reformat",
              "changes",
              "shared/office",
              "core/state",
              "consistency",
              "semantic",
              "deterministic",
              "tone",
              "combined",
            ),
          },
          { regex: "(?:^|/)rules(?:$|/(?!protection(?:$|/)))" },
          { regex: "(?:^|/)formatting(?:$|/(?!formattingSnapshot(?:$|/)))" },
          { regex: "(?:^|/)structure(?:/index)?/?$" },
          ...analysisBarrelGuards(),
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Tone is the third sanctioned non-deterministic engine (ADR-0160) and
    // stays advisory: bounded provider access through ai/providers only, plus
    // pure structure. No Word, UI, orchestrator, planner, rules, formatting,
    // sibling engine or analysis barrel.
    files: ["src/analysis/tone/**/*.ts"],
    rules: {
      ...importBoundaryRules(
        "analysis/tone/ must not reach Word, the task pane, commands, the orchestrator, the planner, rules, formatting, sibling engines, or ai beyond providers (ADR-0160).",
        [
          {
            group: forbiddenDirectories(
              "word",
              "taskpane",
              "commands",
              "reformat",
              "changes",
              "shared/office",
              "core/state",
              "rules",
              "formatting",
              "consistency",
              "semantic",
              "deterministic",
              "combined",
            ),
          },
          { regex: "(?:^|/)ai(?:$|/(?!providers(?:$|/)))" },
          { regex: "(?:^|/)tone(?:/index)?/?$" },
          ...analysisBarrelGuards(),
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Combined review is a pure coordinator (D17): only allowlisted type-only
    // contract files plus core/domain and shared/utils. Every engine
    // implementation and barrel is forbidden; the architecture source scan
    // treats the explicit allowlist as authoritative.
    files: ["src/analysis/combined/**/*.ts"],
    rules: {
      ...importBoundaryRules(
        "analysis/combined/ may import only allowlisted type-only contract files and no engine implementation or barrel (D17, architecture.md).",
        [
          {
            group: forbiddenDirectories(
              "ai",
              "word",
              "taskpane",
              "commands",
              "reformat",
              "changes",
              "shared/office",
              "core/state",
            ),
          },
          {
            group: [
              ...forbiddenDirectories(
                "tone/model",
                "tone/measure",
                "tone/compare",
                "tone/segment",
                "tone/baseline",
                "tone/presentation",
                "consistency/extraction",
                "consistency/candidates",
                "consistency/comparison",
                "consistency/decision",
                "consistency/verification",
                "consistency/presentation",
                "consistency/recheck",
              ),
              ...[
                "tone/index",
                "tone/contracts/index",
                "tone/toneEngine",
                "tone/recheck",
                "tone/checkReplacement",
                "tone/bridge",
                "tone/preflight",
                "consistency/index",
                "consistency/contracts/index",
                "consistency/indexedEngine",
                "consistency/issues",
                "consistency/bridge",
                "structure/index",
                "structure/buildStructure",
                "structure/buildConsistencyDocument",
                "structure/exclusions",
                "structure/sentences",
                "deterministic/deterministicReviewEngine",
              ].map((path) => `**/${path}*`),
              "**/analysis/**/index*",
            ],
          },
          { regex: "(?:^|/)tone/?$" },
          { regex: "(?:^|/)tone/contracts/?$" },
          { regex: "(?:^|/)consistency/?$" },
          { regex: "(?:^|/)consistency/contracts/?$" },
          { regex: "(?:^|/)structure/?$" },
          { regex: "(?:^|/)deterministic/?$" },
          ...analysisBarrelGuards(),
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Presenters take analysis report types and injected callbacks only; their
    // imports of analysis are type-only and checked by the architecture tests.
    files: ["src/taskpane/workspace/presenters/**/*.{ts,tsx}"],
    rules: {
      ...importBoundaryRules(
        "workspace presenters must not import ai, word, reformat, changes, shared/office or core/state; analysis is type-only and actions are injected callbacks (D14, architecture.md).",
        [
          {
            group: forbiddenDirectories(
              "ai",
              "word",
              "reformat",
              "changes",
              "shared/office",
              "core/state",
            ),
          },
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Workspace components receive injected callbacks and never reach analysis
    // engines, AI, Word, the orchestrator, the planner or the store.
    files: ["src/taskpane/workspace/components/**/*.{ts,tsx}"],
    rules: {
      ...importBoundaryRules(
        "workspace components must not import analysis, ai, word, reformat, changes, core/state or shared/office; actions arrive as injected callbacks (D14, architecture.md).",
        [
          {
            group: forbiddenDirectories(
              "analysis",
              "ai",
              "word",
              "reformat",
              "changes",
              "core/state",
              "shared/office",
              "rules",
              "formatting",
              "style",
              "commands",
            ),
          },
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Re-check logic is pure changed-block/session-grant coordination: only
    // core/domain, shared/utils, pure analysis/structure and injected service
    // callbacks. No provider, orchestrator, planner, revision adapter or Store.
    files: ["src/taskpane/workspace/recheck/**/*.{ts,tsx}"],
    rules: {
      ...importBoundaryRules(
        "workspace recheck may reach only core/domain, shared/utils, pure analysis/structure and injected service callbacks; it must not reach ai, reformat, changes, the revision adapter or the Word barrel (architecture.md).",
        [
          {
            group: forbiddenDirectories(
              "ai",
              "reformat",
              "changes",
              "shared/office",
              "core/state",
              "rules",
              "formatting",
              "style",
              "commands",
            ),
          },
          { regex: "(?:^|/)word(?:$|/(?!documentReader(?:$|/)))" },
          { regex: "(?:^|/)analysis(?:$|/(?!structure(?:$|/)))" },
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  {
    // Workspace action services (D14): broad layers are forbidden with
    // no-restricted-imports; analysis and reformat are deliberately NOT here
    // because per-file no-restricted-syntax allowlists relax them.
    files: ["src/taskpane/workspace/services/**/*.{ts,tsx}"],
    rules: {
      ...importBoundaryRules(
        "workspace services must not reach changes, core/state, ai, rules, formatting, style, commands, shared/office or non-allowlisted word modules (D14, architecture.md).",
        [
          {
            group: forbiddenDirectories(
              "changes",
              "core/state",
              "ai",
              "rules",
              "formatting",
              "style",
              "commands",
              "shared/office",
            ),
          },
          {
            regex:
              "(?:^|/)word(?:$|/(?!(?:analysisAcquisition|capabilityProbe|selectionScope|documentReader)(?:$|/)))",
          },
        ],
      ),
      "no-restricted-globals": deterministicGlobals,
    },
  },
  ...workspaceServiceSyntaxBlocks,
];

/**
 * `no-restricted-imports` inspects static declarations, exports, and
 * `import x = require(...)`, but it does not inspect `import()`. The canonical
 * rule also enforces dynamic-import restrictions, so copy each scope's pattern
 * list into it from the same block. Later scopes override earlier flat-config
 * rules, and this transform preserves that ordering.
 */
function withBoundaryPatterns(entries) {
  return entries.map((entry) => {
    const restricted = entry.rules?.["no-restricted-imports"];
    const canonical = entry.rules?.["toneforge/canonical-import-specifier"];
    if (!Array.isArray(restricted) || !Array.isArray(canonical)) return entry;
    const patterns = restricted[1]?.patterns ?? [];
    return {
      ...entry,
      rules: {
        ...entry.rules,
        "toneforge/canonical-import-specifier": [
          canonical[0],
          { ...(canonical[1] ?? {}), patterns },
        ],
      },
    };
  });
}

export default withBoundaryPatterns(config);
