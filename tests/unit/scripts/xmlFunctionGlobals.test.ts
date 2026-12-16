import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findUnexposedXmlFunctions } from "../../../scripts/check-build-artifacts.mjs";

const xml = readFileSync("manifest.xml", "utf8");
const commentedXml = `${xml}\n<!-- <Control><Action xsi:type="ExecuteFunction"><FunctionName>ToneForgeRetired</FunctionName></Action></Control> -->`;

const ALL_XML_NAMES = [
  "ToneForgeFindings",
  "ToneForgeGovernancePolicy",
  "ToneForgeProfile",
  "ToneForgeReview",
  "ToneForgeScan",
  "ToneForgeSemantic",
  "ToneForgeTroubleshooting",
];

describe("emitted commands bundle XML function globals", () => {
  it("ignores FunctionName elements inside XML comments", () => {
    const source = `Object.assign(globalThis,{${ALL_XML_NAMES.map(
      (name) => `${name}: () => undefined`,
    ).join(",")}});`;

    expect(findUnexposedXmlFunctions(source, commentedXml)).toEqual([]);
  });

  it("reports each XML function name that is not exposed as a global", () => {
    const missing = findUnexposedXmlFunctions(
      "globalThis.ToneForgeScan = handler; const aliases = { ToneForgeFindings: handler };",
      xml,
    );

    expect(missing).toEqual(
      expect.arrayContaining(["ToneForgeSemantic", "ToneForgeReview", "ToneForgeProfile"]),
    );
    expect(missing).not.toContain("ToneForgeScan");
    expect(missing).toContain("ToneForgeFindings");
  });

  it("does not accept a plain handler map as global exposure", () => {
    const source = `const m={${ALL_XML_NAMES.map((name) => `${name}:handler`).join(",")}};`;
    expect(findUnexposedXmlFunctions(source, xml)).toEqual(
      expect.arrayContaining(ALL_XML_NAMES.filter((name) => xml.includes(name))),
    );
  });

  it("accepts the exact object-literal exposure the commands entry emits", () => {
    const source = `Object.assign(globalThis,{${ALL_XML_NAMES.map(
      (name) => `${name}:e.${name}`,
    ).join(",")}});`;

    expect(findUnexposedXmlFunctions(source, xml)).toEqual([]);
  });

  it("accepts direct window/globalThis property assignments, including bracket form", () => {
    const source =
      "globalThis.ToneForgeScan = h; window['ToneForgeFindings'] = h; self.ToneForgeSemantic = h; Object.assign(window, { ToneForgeReview: h, 'ToneForgeProfile': h, ToneForgeGovernancePolicy: h, ToneForgeTroubleshooting: h });";

    expect(findUnexposedXmlFunctions(source, xml)).toEqual([]);
  });

  it("does not treat object-assign values containing the names as exposure", () => {
    const source =
      "Object.assign(globalThis, { other: { ToneForgeScan: h, ToneForgeFindings: h } });";
    expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
  });

  it("ignores commented-out assignments and string literals", () => {
    const all = ALL_XML_NAMES.map((name) => `${name}: h`).join(",");
    const commented = `// Object.assign(globalThis, { ${all} });`;
    const boxed = `const note = "globalThis.ToneForgeScan = h";`;
    const block = `/* Object.assign(globalThis, { ${all} }); */`;

    expect(findUnexposedXmlFunctions(commented, xml)).toEqual(
      expect.arrayContaining(["ToneForgeScan", "ToneForgeFindings"]),
    );
    expect(findUnexposedXmlFunctions(`${commented}\n${block}\n${boxed}`, xml)).toContain(
      "ToneForgeScan",
    );
  });

  it("accepts inline comments in keys and shorthand properties", () => {
    const commented = `Object.assign(globalThis, { ${ALL_XML_NAMES.map(
      (name) => `${name} /* exposed */ : h`,
    ).join(",")} });`;
    const shorthand = `Object.assign(globalThis, { ${ALL_XML_NAMES.join(",")} });`;

    expect(findUnexposedXmlFunctions(commented, xml)).toEqual([]);
    expect(findUnexposedXmlFunctions(shorthand, xml)).toEqual([]);
  });

  it("ignores quote characters inside regex literals before a real exposure", () => {
    const source = `const re=/["']/g; Object.assign(globalThis,{ToneForgeScan:h});`;

    expect(findUnexposedXmlFunctions(source, xml)).not.toContain("ToneForgeScan");
  });

  it("does not let a quote inside a regex literal hide a following commented exposure", () => {
    const source = `const re=/"/; // " Object.assign(globalThis,{ToneForgeScan:h})`;

    expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
  });

  it("ignores regex character classes containing quotes and slashes before a full exposure", () => {
    const source = `const re=/["'\\/]/g; Object.assign(globalThis,{${ALL_XML_NAMES.map(
      (name) => `${name}:h`,
    ).join(",")}});`;

    expect(findUnexposedXmlFunctions(source, xml)).toEqual([]);
  });

  it("does not let a regex containing a quote and comment marker hide a commented exposure", () => {
    const source = `const re=/["']/g; // Object.assign(globalThis,{ToneForgeScan:h})`;

    expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
  });

  describe("regex versus division context", () => {
    function expectParsesAsJs(source: string): void {
      expect(() => new Function(source)).not.toThrow();
    }

    it("reads a regex after a control-statement header and detects the exposure", () => {
      const source = `if(x)/["']/.test(y); Object.assign(globalThis,{ToneForgeScan:h});`;
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).not.toContain("ToneForgeScan");
    });

    it("does not let a regex after a control-statement header hide a commented exposure", () => {
      const source = `if(x)/["']/.test(y); // " Object.assign(globalThis,{ToneForgeScan:h})`;
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
    });

    it("treats a slash after an object-literal brace as division and detects the exposure", () => {
      const source = `x={}/"a"; Object.assign(globalThis,{ToneForgeScan:h});`;
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).not.toContain("ToneForgeScan");
    });

    it("keeps regex after a do/while header and division after an arrow expression or call", () => {
      const snippets = [
        `do{}while(x)/["']/.test(y); Object.assign(globalThis,{ToneForgeScan:h});`,
        `const re = (() => {}) / 2; x=/["']/; Object.assign(globalThis,{ToneForgeScan:h});`,
        `foo() / 2; Object.assign(globalThis,{ToneForgeScan:h});`,
      ];
      snippets.forEach((source) => {
        expectParsesAsJs(source);
        expect(findUnexposedXmlFunctions(source, xml)).not.toContain("ToneForgeScan");
      });
    });
  });

  describe("documented tokenizer ceilings", () => {
    function expectParsesAsJs(source: string): void {
      expect(() => new Function(source)).not.toThrow();
    }

    it("does not tokenise template literal interpolations", () => {
      const source = "const label = `${globalThis.ToneForgeScan = h ? 'a' : 'b'}`;";
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
    });

    it("reads a regex after a class declaration as division", () => {
      const source = `class A {} /["']/.test(y); Object.assign(globalThis,{ToneForgeScan:h});`;
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
    });

    it("reads division after a function-expression body as a regex", () => {
      const source = "const f = function(){} / 2 // Object.assign(globalThis,{ToneForgeScan:h})";
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).not.toContain("ToneForgeScan");
    });

    it("reads a regex after a keyword outside the regex-preceding set as division", () => {
      const source = `class A extends /["']/.constructor {}; Object.assign(globalThis,{ToneForgeScan:h});`;
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
    });

    it("reads a regex after export default as division", () => {
      /*
       * `export default` is valid module JavaScript but not a script body, so
       * `new Function` cannot parse it; this is the read-only review repro.
       */
      const source = `export default /["']/; Object.assign(globalThis,{ToneForgeScan:h});`;
      expect(findUnexposedXmlFunctions(source, xml)).toContain("ToneForgeScan");
    });

    it("reads a reserved-word method name as a control header", () => {
      const source = `obj.if(x) / 2 // Object.assign(globalThis,{ToneForgeScan:h})`;
      expectParsesAsJs(source);
      expect(findUnexposedXmlFunctions(source, xml)).not.toContain("ToneForgeScan");
    });
  });
});
