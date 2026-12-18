import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findForbiddenTestArtifacts } from "./check-build-artifacts.mjs";
import {
  buildProductionManifest,
  buildProductionXml,
  validateProductionOrigin,
} from "./production-manifest.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function optionValue(args, name) {
  const inline = args.find((arg) => arg.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

export function resolveReleasePackaging({ args = process.argv.slice(2), env = process.env } = {}) {
  const releaseMode = args.includes("--release");
  const productionOrigin =
    optionValue(args, "--production-origin") ?? env.TONEFORGE_PRODUCTION_ORIGIN;
  if (releaseMode && (!productionOrigin || productionOrigin.trim().length === 0)) {
    throw new Error(
      "Production origin is required for release packaging (--production-origin or TONEFORGE_PRODUCTION_ORIGIN).",
    );
  }
  return { releaseMode, productionOrigin: productionOrigin?.trim() };
}

export function stageReleasePackage({
  rootDir = root,
  releaseMode = false,
  productionOrigin,
} = {}) {
  if (releaseMode && (!productionOrigin || productionOrigin.trim().length === 0)) {
    throw new Error(
      "Production origin is required for release packaging (--production-origin or TONEFORGE_PRODUCTION_ORIGIN).",
    );
  }
  const dist = resolve(rootDir, "dist");
  const staging = resolve(rootDir, "build/release");
  if (!existsSync(dist)) {
    throw new Error("dist/ is missing; run npm run build first");
  }
  const forbiddenTestArtifacts = findForbiddenTestArtifacts(
    readdirSync(dist, { recursive: true }).map(String),
  );
  if (forbiddenTestArtifacts.length > 0) {
    throw new Error(
      `Refusing to stage release package: dist/ contains test-only artifact(s): ${forbiddenTestArtifacts.join(", ")}. Run npm run build first.`,
    );
  }

  const sourceManifestPath = resolve(rootDir, "manifest.json");
  const sourceXmlPath = resolve(rootDir, "manifest.xml");
  const normalizedOrigin = productionOrigin?.trim();
  let productionManifestJson;
  let productionXml;
  if (normalizedOrigin) {
    // Derive and validate every generated file before touching the staging
    // directory, so an invalid origin cannot leave a half-populated package.
    const problems = validateProductionOrigin(normalizedOrigin);
    if (problems.length > 0) {
      throw new Error(`Production origin is not acceptable: ${problems.join(" ")}`);
    }
    const sourceManifest = JSON.parse(readFileSync(sourceManifestPath, "utf8"));
    const sourceXml = readFileSync(sourceXmlPath, "utf8");
    productionManifestJson = `${JSON.stringify(buildProductionManifest(sourceManifest, normalizedOrigin), null, 2)}\n`;
    productionXml = buildProductionXml(sourceXml, sourceManifest, normalizedOrigin);
  }

  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  cpSync(dist, staging, { recursive: true });
  cpSync(resolve(rootDir, "assets"), resolve(staging, "assets"), { recursive: true });

  if (normalizedOrigin) {
    writeFileSync(resolve(staging, "manifest.json"), productionManifestJson, "utf8");
    writeFileSync(resolve(staging, "manifest.xml"), productionXml, "utf8");
  } else {
    cpSync(sourceManifestPath, resolve(staging, "manifest.json"));
    cpSync(sourceXmlPath, resolve(staging, "manifest.xml"));
  }
  return staging;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = resolveReleasePackaging();
  stageReleasePackage({ ...options });
  console.log(
    options.productionOrigin
      ? "Release staging created at build/release with production manifests."
      : "Release staging created at build/release with local manifests.",
  );
}
