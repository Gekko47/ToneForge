import { relative, resolve } from "node:path";
import ts from "typescript";

/** One import/export/re-export/dynamic import found in a source file. */
export interface ModuleImport {
  specifier: string;
  /** Repo-relative resolved path, or null when it cannot be resolved. */
  resolved: string | null;
  /** True only for declaration-level `import type` / `export type`. */
  typeOnly: boolean;
  dynamic: boolean;
}

function resolveSpecifier(filePath: string, specifier: string): string | null {
  if (specifier.startsWith("@/")) {
    const candidate = resolve(process.cwd(), "src", specifier.slice(2));
    return relative(process.cwd(), candidate).replace(/\\/g, "/");
  }
  const resolved = ts.resolveModuleName(
    specifier,
    resolve(process.cwd(), filePath),
    { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler },
    ts.sys,
  ).resolvedModule?.resolvedFileName;
  return resolved ? relative(process.cwd(), resolved).replace(/\\/g, "/") : null;
}

function specifierText(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : null;
}

function targetsAnalysis(specifier: string, resolved: string | null): boolean {
  return (
    (resolved !== null && resolved.startsWith("src/analysis/")) ||
    /(?:^|\/)analysis(?:\/|$)/.test(specifier)
  );
}

/** Every module import in `source` that targets an analysis module. */
export function analysisImports(filePath: string, source: string): ModuleImport[] {
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true);
  const found: ModuleImport[] = [];

  function record(specifier: string | null, typeOnly: boolean, dynamic: boolean): void {
    if (specifier === null) return;
    const resolved = resolveSpecifier(filePath, specifier);
    if (!targetsAnalysis(specifier, resolved)) return;
    found.push({ specifier, resolved, typeOnly, dynamic });
  }

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node)) {
      record(specifierText(node.moduleSpecifier), node.importClause?.isTypeOnly === true, false);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      record(specifierText(node.moduleSpecifier), node.isTypeOnly === true, false);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      record(specifierText(node.moduleReference.expression), false, true);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      record(specifierText(node.arguments[0]), false, true);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return found;
}
