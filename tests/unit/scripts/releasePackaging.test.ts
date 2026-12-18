import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildProductionManifest,
  buildProductionXml,
} from "../../../scripts/production-manifest.mjs";
import { checkReleasePackage } from "../../../scripts/check-release-package.mjs";
import { resolveReleasePackaging, stageReleasePackage } from "../../../scripts/package-release.mjs";

const PROD = "https://addins.toneforge.example";

function manifestPages(manifest: {
  extensions?: Array<{ runtimes?: Array<{ code?: { page?: string } }> }>;
}): string[] {
  const pages = new Set<string>();
  for (const extension of manifest.extensions ?? []) {
    for (const runtime of extension.runtimes ?? []) {
      const page = runtime.code?.page;
      if (typeof page === "string" && /^https?:\/\//.test(page)) {
        pages.add(new URL(page).pathname.replace(/^\//, ""));
      }
    }
  }
  return [...pages];
}

function writeStaging(
  directory: string,
  manifest: unknown,
  xml: string,
  pages: readonly string[],
): void {
  writeFileSync(join(directory, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  writeFileSync(join(directory, "manifest.xml"), xml, "utf8");
  for (const page of pages) {
    const pagePath = join(directory, page);
    mkdirSync(dirname(pagePath), { recursive: true });
    writeFileSync(pagePath, '<script src="bundle.12345678.js"></script>', "utf8");
  }
  writeFileSync(join(directory, "bundle.12345678.js"), "console.log('ok');\n", "utf8");
  mkdirSync(join(directory, "assets"), { recursive: true });
  for (const icon of ["icon-16.png", "icon-32.png", "icon-80.png"]) {
    writeFileSync(join(directory, "assets", icon), "", "utf8");
  }
}

function withTempStaging(run: (staging: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), "toneforge-release-"));
  try {
    writeFileSync(join(directory, "placeholder.txt"), "", "utf8");
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const sourceManifest = JSON.parse(readFileSync(resolve("manifest.json"), "utf8"));
const sourceXml = readFileSync(resolve("manifest.xml"), "utf8");
const productionManifest = buildProductionManifest(sourceManifest, PROD);
const productionXml = buildProductionXml(sourceXml, sourceManifest, PROD);
const pages = manifestPages(productionManifest);

describe("production release packaging", () => {
  it("accepts a staging directory whose manifests carry the production origin", () => {
    withTempStaging((staging) => {
      writeStaging(staging, productionManifest, productionXml, pages);
      const result = checkReleasePackage(staging, {
        releaseMode: true,
        productionOrigin: PROD,
      });
      expect(result.pages.length).toBeGreaterThan(0);
      expect(result.javascriptCount).toBe(1);
    });
  });

  it("fails closed when release mode has no production origin", () => {
    withTempStaging((staging) => {
      writeStaging(staging, productionManifest, productionXml, pages);
      const original = process.env.TONEFORGE_PRODUCTION_ORIGIN;
      delete process.env.TONEFORGE_PRODUCTION_ORIGIN;
      try {
        expect(() => checkReleasePackage(staging, { releaseMode: true })).toThrow(
          /Production origin is required/,
        );
      } finally {
        if (original !== undefined) process.env.TONEFORGE_PRODUCTION_ORIGIN = original;
      }
    });
  });

  it("rejects a release package that stages the localhost manifests", () => {
    withTempStaging((staging) => {
      writeStaging(staging, sourceManifest, sourceXml, manifestPages(sourceManifest));
      expect(() =>
        checkReleasePackage(staging, { releaseMode: true, productionOrigin: PROD }),
      ).toThrow(/differs from the expected production manifest/);
    });
  });

  it("derives XML without the development origin", () => {
    expect(productionXml).not.toContain("localhost:3000");
    expect(productionXml).toContain(PROD);
    expect(manifestPages(productionManifest).every((page) => productionXml.includes(page))).toBe(
      true,
    );
  });

  it("rejects a staged package containing test-only host-smoke or smoke-commands artifacts", () => {
    for (const artifact of ["host-smoke.html", "smoke-commands.html", "host-smoke.1234.js"]) {
      withTempStaging((staging) => {
        writeStaging(staging, productionManifest, productionXml, pages);
        writeFileSync(join(staging, artifact), "<html></html>", "utf8");
        expect(() =>
          checkReleasePackage(staging, { releaseMode: true, productionOrigin: PROD }),
        ).toThrow(/test-only artifact/);
      });
    }
  });
});

function withTempRoot(run: (root: string) => void): void {
  const directory = mkdtempSync(join(tmpdir(), "toneforge-stage-"));
  try {
    mkdirSync(join(directory, "dist", "assets"), { recursive: true });
    writeFileSync(join(directory, "dist", "taskpane.html"), "<html></html>", "utf8");
    writeFileSync(join(directory, "dist", "assets", "icon-16.png"), "", "utf8");
    mkdirSync(join(directory, "assets"), { recursive: true });
    writeFileSync(join(directory, "assets", "icon-16.png"), "", "utf8");
    writeFileSync(
      join(directory, "manifest.json"),
      JSON.stringify({ validDomains: ["https://localhost:3000"], extensions: [] }),
      "utf8",
    );
    writeFileSync(
      join(directory, "manifest.xml"),
      '<OfficeApp><IconUrl DefaultValue="https://localhost:3000/assets/icon-32.png" /></OfficeApp>',
      "utf8",
    );
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("release packaging options", () => {
  it("requires a production origin in release mode", () => {
    expect(() => resolveReleasePackaging({ args: ["--release"], env: {} })).toThrow(
      /Production origin is required/,
    );
  });

  it("reads the origin from --production-origin or the environment and trims it", () => {
    expect(
      resolveReleasePackaging({ args: ["--release", "--production-origin", ` ${PROD} `], env: {} }),
    ).toEqual({ releaseMode: true, productionOrigin: PROD });
    expect(
      resolveReleasePackaging({ args: ["--release"], env: { TONEFORGE_PRODUCTION_ORIGIN: PROD } }),
    ).toEqual({ releaseMode: true, productionOrigin: PROD });
  });
});

describe("staging a release package", () => {
  it("fails before touching staging when release mode has no production origin", () => {
    withTempRoot((rootDir) => {
      mkdirSync(join(rootDir, "build", "release"), { recursive: true });
      writeFileSync(join(rootDir, "build", "release", "existing.txt"), "keep", "utf8");
      expect(() => stageReleasePackage({ rootDir, releaseMode: true })).toThrow(
        /Production origin is required/,
      );
      expect(readFileSync(join(rootDir, "build", "release", "existing.txt"), "utf8")).toBe("keep");
    });
  });

  it("rejects an invalid origin before deleting existing staging", () => {
    withTempRoot((rootDir) => {
      mkdirSync(join(rootDir, "build", "release"), { recursive: true });
      writeFileSync(join(rootDir, "build", "release", "existing.txt"), "keep", "utf8");
      expect(() =>
        stageReleasePackage({
          rootDir,
          releaseMode: true,
          productionOrigin: "http://insecure.example",
        }),
      ).toThrow(/Production origin is not acceptable/);
      expect(readFileSync(join(rootDir, "build", "release", "existing.txt"), "utf8")).toBe("keep");
    });
  });

  it("stages a production manifest and XML when the origin is valid", () => {
    withTempRoot((rootDir) => {
      const staging = stageReleasePackage({
        rootDir,
        releaseMode: true,
        productionOrigin: PROD,
      });
      expect(staging).toBe(join(rootDir, "build", "release"));
      expect(existsSync(join(staging, "taskpane.html"))).toBe(true);
      expect(existsSync(join(staging, "assets", "icon-16.png"))).toBe(true);
      const manifest = JSON.parse(readFileSync(join(staging, "manifest.json"), "utf8")) as {
        validDomains: string[];
      };
      expect(manifest.validDomains[0]).toContain(PROD);
      expect(readFileSync(join(staging, "manifest.json"), "utf8")).not.toContain("localhost");
      expect(readFileSync(join(staging, "manifest.xml"), "utf8")).toContain(PROD);
    });
  });

  it("refuses to stage a dist/ that contains test-only artifacts", () => {
    withTempRoot((rootDir) => {
      writeFileSync(join(rootDir, "dist", "smoke-commands.html"), "<html></html>", "utf8");
      expect(() => stageReleasePackage({ rootDir })).toThrow(/test-only artifact/);
      expect(existsSync(join(rootDir, "build", "release"))).toBe(false);
    });
  });
});
