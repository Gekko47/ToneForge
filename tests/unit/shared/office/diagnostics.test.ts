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
  });

  it("formats diagnostics into a readable report", () => {
    const text = formatDiagnostics(probeOfficeRuntime());
    expect(text).toContain("=== Office/Word runtime diagnostics ===");
    expect(text).toContain("Office global present: false");
    expect(text).toContain("onReady host: Word");
    expect(text).toContain("=== End diagnostics ===");
  });
});
