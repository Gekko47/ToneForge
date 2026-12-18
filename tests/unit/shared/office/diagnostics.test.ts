import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatDiagnostics, probeOfficeRuntime } from "../../../../src/shared/office/diagnostics";
import { setCachedHostInfo } from "../../../../src/shared/office/hostInfo";

describe("probeOfficeRuntime outside Office", () => {
  const originalOffice = (globalThis as { Office?: unknown }).Office;
  const originalWord = (globalThis as { Word?: unknown }).Word;

  beforeEach(() => {
    (globalThis as { Office?: unknown }).Office = undefined;
    (globalThis as { Word?: unknown }).Word = undefined;
    setCachedHostInfo({ host: "Word", platform: "PC" });
  });

  afterEach(() => {
    (globalThis as { Office?: unknown }).Office = originalOffice;
    (globalThis as { Word?: unknown }).Word = originalWord;
    setCachedHostInfo(null);
  });

  it("reports the missing Office global without throwing", () => {
    const diagnostics = probeOfficeRuntime();
    expect(diagnostics.officeGlobal).toBe(false);
    expect(diagnostics.errors.join(" ")).toContain("Office global is undefined");
    expect(diagnostics.onReadyHost).toBe("Word");
    expect(diagnostics.onReadyPlatform).toBe("PC");
    // The deliberate Phase 2 change: Office.run is gone; Word.run stays reported.
    expect(diagnostics).not.toHaveProperty("run");
    expect(diagnostics.wordRun).toBe(false);
  });

  it("formats diagnostics into a readable report", () => {
    const text = formatDiagnostics(probeOfficeRuntime());
    expect(text).toContain("=== Office/Word runtime diagnostics ===");
    expect(text).toContain("Office global present: false");
    expect(text).toContain("onReady host: Word");
    expect(text).toContain("Word.run: false");
    expect(text).not.toContain("Office.run:");
    expect(text).toContain("=== End diagnostics ===");
  });

  it("reports Word.run availability and never an Office.run diagnostic", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const previousWord = (globalThis as { Word?: unknown }).Word;
    (globalThis as { Office?: unknown }).Office = {
      onReady: () => undefined,
      initialize: () => undefined,
      context: { host: { name: "Word", version: "16.0" } },
      roamingSettings: {},
      InsertBreakBehavior: { Paragraph: 0 },
      run: () => undefined,
    };
    (globalThis as { Word?: unknown }).Word = {
      run: () => undefined,
      InsertLocation: { After: 1 },
    };
    try {
      const diagnostics = probeOfficeRuntime();
      expect(diagnostics.wordGlobal).toBe(true);
      expect(diagnostics.wordRun).toBe(true);
      expect(diagnostics.wordInsertLocation).toBe(true);
      expect(diagnostics.host).toBe(true);
      expect(diagnostics.hostName).toBe("Word");
      expect(diagnostics.hostVersion).toBe("16.0");
      expect(diagnostics).not.toHaveProperty("run");
      const text = formatDiagnostics(diagnostics);
      expect(text).toContain("Word.run: true");
      expect(text).toContain("Word.InsertLocation: true");
      expect(text).toContain("Office.context.host present: true");
      expect(text).toContain("Host name: Word");
      expect(text).toContain("Host version: 16.0");
      expect(text).not.toContain("Office.run:");
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });

  it("reports the live Office.context.host string and diagnostics version", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const previousWord = (globalThis as { Word?: unknown }).Word;
    (globalThis as { Office?: unknown }).Office = {
      onReady: () => undefined,
      initialize: () => undefined,
      context: {
        host: "Word",
        diagnostics: { version: "16.0.20625.20232" },
      },
      roamingSettings: {},
      // Live Word Desktop omits Office.InsertBreakBehavior.
    };
    (globalThis as { Word?: unknown }).Word = {
      run: () => undefined,
      InsertLocation: { after: 1 },
    };
    try {
      const diagnostics = probeOfficeRuntime();
      expect(diagnostics.host).toBe(true);
      expect(diagnostics.hostName).toBe("Word");
      expect(diagnostics.hostVersion).toBe("16.0.20625.20232");
      const text = formatDiagnostics(diagnostics);
      expect(text).toContain("Office.context.host present: true");
      expect(text).toContain("Host name: Word");
      expect(text).toContain("Host version: 16.0.20625.20232");
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });

  it("falls back to diagnostics.version when an object host has no version", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const previousWord = (globalThis as { Word?: unknown }).Word;
    (globalThis as { Office?: unknown }).Office = {
      context: {
        host: { name: "Word" },
        diagnostics: { version: "16.0.20625.20232" },
      },
    };
    (globalThis as { Word?: unknown }).Word = { run: () => undefined };
    try {
      const diagnostics = probeOfficeRuntime();
      expect(diagnostics.host).toBe(true);
      expect(diagnostics.hostName).toBe("Word");
      expect(diagnostics.hostVersion).toBe("16.0.20625.20232");
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });

  it("does not fabricate a host version when host and diagnostics omit it", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const previousWord = (globalThis as { Word?: unknown }).Word;
    (globalThis as { Office?: unknown }).Office = {
      context: { host: "Word" },
    };
    (globalThis as { Word?: unknown }).Word = { run: () => undefined };
    try {
      const diagnostics = probeOfficeRuntime();
      expect(diagnostics.host).toBe(true);
      expect(diagnostics.hostName).toBe("Word");
      expect(diagnostics.hostVersion).toBeNull();
      expect(formatDiagnostics(diagnostics)).toContain("Host version: (null)");
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });

  it("normalizes empty-string cached and object host fields so diagnostics.version applies", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const previousWord = (globalThis as { Word?: unknown }).Word;
    setCachedHostInfo({ host: "", platform: "" });
    (globalThis as { Office?: unknown }).Office = {
      context: {
        host: { name: "", version: "" },
        diagnostics: { version: "16.0.20625.20232" },
      },
    };
    (globalThis as { Word?: unknown }).Word = { run: () => undefined };
    try {
      const diagnostics = probeOfficeRuntime();
      expect(diagnostics.onReadyHost).toBeNull();
      expect(diagnostics.onReadyPlatform).toBeNull();
      expect(diagnostics.host).toBe(true);
      expect(diagnostics.hostName).toBeNull();
      expect(diagnostics.hostVersion).toBe("16.0.20625.20232");
      const text = formatDiagnostics(diagnostics);
      expect(text).toContain("Host name: (null)");
      expect(text).toContain("Host version: 16.0.20625.20232");
      expect(text).toContain("onReady host: (null)");
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });

  it("normalizes an empty string Office.context.host and empty diagnostics version", () => {
    const previousOffice = (globalThis as { Office?: unknown }).Office;
    const previousWord = (globalThis as { Word?: unknown }).Word;
    (globalThis as { Office?: unknown }).Office = {
      context: { host: "", diagnostics: { version: "" } },
    };
    (globalThis as { Word?: unknown }).Word = { run: () => undefined };
    try {
      const diagnostics = probeOfficeRuntime();
      expect(diagnostics.host).toBe(true);
      expect(diagnostics.hostName).toBeNull();
      expect(diagnostics.hostVersion).toBeNull();
      const text = formatDiagnostics(diagnostics);
      expect(text).toContain("Host name: (null)");
      expect(text).toContain("Host version: (null)");
    } finally {
      (globalThis as { Office?: unknown }).Office = previousOffice;
      (globalThis as { Word?: unknown }).Word = previousWord;
    }
  });
});
