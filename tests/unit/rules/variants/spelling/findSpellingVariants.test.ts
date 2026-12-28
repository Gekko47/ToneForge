import { describe, expect, it } from "vitest";
import { SPELLING_ADAPTER } from "../../../../../src/rules/variants";
import { COMPOUND_PAIRS } from "../../../../../src/rules/variants/spelling/compounds";
import { createEmptyProfile } from "../../../../../src/core/domain/StyleProfile";
import {
  resolveVariants,
  type SpellingFamily,
} from "../../../../../src/core/domain/StyleProfileVariants";
import { buildRuleContext, run } from "./fixtures";

const FAMILY_FORMS: readonly { readonly family: string; readonly forms: readonly string[][] }[] = [
  {
    family: "our",
    forms: [
      ["colour", "color"],
      ["colours", "colors"],
      ["coloured", "colored"],
      ["colouring", "coloring"],
    ],
  },
  {
    family: "re",
    forms: [
      ["centre", "center"],
      ["centres", "centers"],
      ["centred", "centered"],
      ["centring", "centering"],
    ],
  },
  {
    family: "ise",
    forms: [
      ["organise", "organize"],
      ["organised", "organized"],
      ["organises", "organizes"],
      ["organising", "organizing"],
      ["organisation", "organization"],
      ["organisations", "organizations"],
      ["organiser", "organizer"],
      ["organisers", "organizers"],
    ],
  },
  {
    family: "yse",
    forms: [
      ["analyse", "analyze"],
      ["analysed", "analyzed"],
      ["analyses", "analyzes"],
      ["analysing", "analyzing"],
      ["analyser", "analyzer"],
      ["analysers", "analyzers"],
    ],
  },
  {
    family: "ll",
    forms: [
      ["travelled", "traveled"],
      ["travelling", "traveling"],
      ["traveller", "traveler"],
      ["travellers", "travelers"],
    ],
  },
  {
    family: "ogue",
    forms: [
      ["catalogue", "catalog"],
      ["catalogues", "catalogs"],
    ],
  },
  {
    family: "ence",
    forms: [
      ["defence", "defense"],
      ["defences", "defenses"],
    ],
  },
  {
    family: "aeoe",
    forms: [
      ["anaemia", "anemia"],
      ["anaesthetic", "anesthetic"],
      ["archaeology", "archeology"],
      ["caesarean", "cesarean"],
      ["diarrhoea", "diarrhea"],
      ["oesophagus", "esophagus"],
      ["paediatric", "pediatric"],
    ],
  },
];

const ALL_PREFERRED: Partial<Record<SpellingFamily, "a" | "b">> = {
  our: "a",
  re: "a",
  ise: "a",
  yse: "a",
  ll: "a",
  ogue: "a",
  ence: "a",
  aeoe: "a",
  compound: "a",
};

describe("spelling internal consistency", () => {
  it("reports a minority form for every ending of every family", () => {
    FAMILY_FORMS.forEach(({ family, forms }) => {
      forms.forEach((pair) => {
        const [a, b] = pair;
        // "Analyses" is also a plural noun, so it is never counted as a spelling.
        if (a === undefined || b === undefined || a.endsWith("yses")) return;
        const findings = run(`${a} and ${a} and ${b}.`);
        expect(findings, `${family}: ${b}`).toHaveLength(1);
        expect(findings[0]).toMatchObject({
          category: "language.variant.spelling",
          ruleId: "language/variantSpelling",
          actual: b,
          expected: a,
        });
        expect(findings[0]?.message).toContain(`("${b}")`);
        expect(findings[0]?.message).toContain(`("${a}")`);
        expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
        expect(findings[0]?.deterministic?.groupKey).toMatch(new RegExp(`^spelling:${family}:`));
        expect(findings[0]?.deterministic?.profilePath).toBe(
          "variants.spelling.internalConsistency",
        );
        expect(findings[0]?.deterministic?.correctionAvailable).toBe(false);
        expect(findings[0]?.deterministic?.correctionReason?.length ?? 0).toBeGreaterThan(0);
      });
    });
  });

  it("leaves the plural noun “analyses” alone in American spelling", () => {
    expect(run("We analyze it, and analyzed both analyses.")).toEqual([]);
  });

  it("preserves lower, Capitalised and UPPER case in the expected counterpart", () => {
    const lower = run("colour and colour and color.");
    expect(lower[0]?.actual).toBe("color");
    expect(lower[0]?.expected).toBe("colour");

    const capitalised = run("Colour and colour. Color is different.");
    expect(capitalised).toHaveLength(1);
    expect(capitalised[0]?.actual).toBe("Color");
    expect(capitalised[0]?.expected).toBe("Colour");

    const upper = run("COLOUR and colour. COLOR is different.");
    expect(upper).toHaveLength(1);
    expect(upper[0]?.actual).toBe("COLOR");
    expect(upper[0]?.expected).toBe("COLOUR");
  });

  it("has no finding for a tie and reports only the strict minority", () => {
    expect(run("colour and color.")).toEqual([]);
    const findings = run("colour and colour and colour and color.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("color");
  });

  it("exempts sentence-initial organisation names ending in a company suffix", () => {
    expect(run("Color Matters Ltd supplied the paint. The colour and colour match.")).toEqual([]);
    const genuine = run("The color and colour and colour match.");
    expect(genuine).toHaveLength(1);
    expect(genuine[0]?.actual).toBe("color");
    expect(genuine[0]?.deterministic?.safeBatchKey).toBeDefined();
  });

  it("exempts quoted text, configured exceptions, proper names and protected nodes", () => {
    expect(run('The author wrote "e-mail" but email and email are standard.')).toEqual([]);
    expect(run("colour and colour and color.", { spelling: { exceptions: ["Color"] } })).toEqual(
      [],
    );
    expect(run("The color and color match Color House.", { spelling: { exceptions: [] } })).toEqual(
      [],
    );
    expect(
      run([
        { text: "colour and colour and colour." },
        { text: "color.", includedInGovernance: false },
      ]),
    ).toEqual([]);
    expect(
      run([
        { text: "colour and colour and color." },
        { text: "one more.", includedInGovernance: false },
      ]),
    ).toHaveLength(1);
  });

  it("resolves absent spelling fields to the normative defaults", () => {
    expect(resolveVariants(createEmptyProfile("Defaults")).spelling).toEqual({
      internalConsistency: true,
      enforceLocale: false,
      exceptions: [],
      preferred: {},
    });
    const findings = run("colour and colour and color.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(
      run("organise and organise and organize.", { language: { locale: "en-US" } })[0]
        ?.deterministic?.classification,
    ).toBe("internal_inconsistency");
  });
});

describe("spelling policies", () => {
  it("reports en-US -ize violations only when enforceLocale is true", () => {
    const findings = run("organise and organise and organize.", {
      spelling: { enforceLocale: true },
      language: { locale: "en-US" },
    });
    expect(findings).toHaveLength(2);
    findings.forEach((finding) => {
      expect(finding).toMatchObject({
        actual: "organise",
        expected: "organize",
        category: "language.variant.spelling",
      });
      expect(finding.deterministic?.classification).toBe("policy_violation");
      expect(finding.deterministic?.profilePath).toBe("variants.spelling.enforceLocale");
      expect(finding.message).toContain("preferred spelling");
    });
  });

  it("applies policy to the document majority rather than inferring from it", () => {
    const findings = run("organise and organise and organise.", {
      spelling: { enforceLocale: true },
      language: { locale: "en-US" },
    });
    expect(findings).toHaveLength(3);
    expect(
      findings.every((finding) => finding.deterministic?.classification === "policy_violation"),
    ).toBe(true);
  });

  it("applies British policy to our, re, yse, ll and ogue in qualifying locales", () => {
    const cases: readonly { readonly text: string; readonly expected: string }[] = [
      { text: "color and color and colour.", expected: "colour" },
      { text: "center and center and centre.", expected: "centre" },
      { text: "analyze and analyze and analyse.", expected: "analyse" },
      { text: "traveled and traveled and travelled.", expected: "travelled" },
      { text: "catalog and catalog and catalogue.", expected: "catalogue" },
    ];
    ["en-GB", "en-AU", "en-NZ", "en-IE"].forEach((locale) => {
      cases.forEach(({ text, expected }) => {
        const findings = run(text, {
          spelling: { enforceLocale: true },
          language: { locale },
        });
        expect(findings, `${locale}: ${text}`).toHaveLength(2);
        expect(findings.every((finding) => finding.expected === expected)).toBe(true);
        expect(
          findings.every(
            (finding) =>
              finding.deterministic?.classification === "policy_violation" &&
              finding.deterministic?.profilePath === "variants.spelling.enforceLocale",
          ),
        ).toBe(true);
      });
    });
  });

  it("keeps -ise/-ize internal-only outside en-US and en-CA internal-only", () => {
    const britishIse = run("organise and organise and organize.", {
      spelling: { enforceLocale: true },
      language: { locale: "en-GB" },
    });
    expect(britishIse).toHaveLength(1);
    expect(britishIse[0]?.actual).toBe("organize");
    expect(britishIse[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(britishIse[0]?.deterministic?.profilePath).toBe("variants.spelling.internalConsistency");

    const canadian = run("color and color and colour.", {
      spelling: { enforceLocale: true },
      language: { locale: "en-CA" },
    });
    expect(canadian).toHaveLength(1);
    expect(canadian[0]?.actual).toBe("colour");
    expect(canadian[0]?.deterministic?.classification).toBe("internal_inconsistency");

    expect(
      run("color and color and colour.", {
        spelling: { enforceLocale: true },
        language: { locale: "en-US" },
      })[0]?.deterministic?.classification,
    ).toBe("internal_inconsistency");

    expect(
      run("defence and defence and defense.", {
        spelling: { enforceLocale: true },
        language: { locale: "en-GB" },
      })[0]?.deterministic?.classification,
    ).toBe("internal_inconsistency");
  });

  it("treats explicit preferred families as policy and lets them override locale", () => {
    const preferred = run("color and color and colour.", {
      spelling: { preferred: { our: "a" } },
    });
    expect(preferred).toHaveLength(2);
    expect(preferred.every((finding) => finding.expected === "colour")).toBe(true);
    expect(
      preferred.every(
        (finding) =>
          finding.deterministic?.classification === "policy_violation" &&
          finding.deterministic?.profilePath === "variants.spelling.preferred.our",
      ),
    ).toBe(true);

    const override = run("organize and organize and organise.", {
      spelling: { enforceLocale: true, preferred: { ise: "a" } },
      language: { locale: "en-US" },
    });
    expect(override).toHaveLength(2);
    expect(override.every((finding) => finding.expected === "organise")).toBe(true);
    expect(override[0]?.deterministic?.profilePath).toBe("variants.spelling.preferred.ise");
  });

  it("keeps policy active when internal consistency is off and stays silent otherwise", () => {
    expect(run("colour and color.", { spelling: { internalConsistency: false } })).toEqual([]);
    expect(
      run("color and color.", {
        spelling: { internalConsistency: false, preferred: { our: "a" } },
      }),
    ).toHaveLength(2);
    expect(
      run("colour and color.", {
        spelling: { internalConsistency: false, enforceLocale: true },
        language: { locale: "en-CA" },
      }),
    ).toEqual([]);
  });

  it("keeps irregular pairs internal-only even with locale policy and preferences", () => {
    const findings = run("judgement and judgement and judgment.", {
      spelling: { enforceLocale: true, preferred: ALL_PREFERRED },
      language: { locale: "en-GB" },
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("judgment");
    expect(findings[0]?.expected).toBe("judgement");
    expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(findings[0]?.deterministic?.groupKey).toBe("spelling:irregular:judgement");
    expect(findings[0]?.deterministic?.profilePath).toBe("variants.spelling.internalConsistency");

    const ruleContext = buildRuleContext("judgement and judgment.", {
      spelling: { enforceLocale: true, preferred: ALL_PREFERRED },
      language: { locale: "en-GB" },
    });
    expect(
      SPELLING_ADAPTER.profileExpectation(ruleContext.policy, "spelling:irregular:judgement"),
    ).toEqual({ mode: "silent" });
  });
});

describe("hyphenation and compounds", () => {
  it("reports a minority form in both directions for every closed compound pair", () => {
    COMPOUND_PAIRS.forEach((pair) => {
      const forward = run(`${pair.a} and ${pair.a} and ${pair.b}.`);
      expect(forward, `${pair.a}/${pair.b}`).toHaveLength(1);
      expect(forward[0]).toMatchObject({ actual: pair.b, expected: pair.a });
      expect(forward[0]?.deterministic?.groupKey).toBe(`spelling:compound:${pair.key}`);

      const reverse = run(`${pair.b} and ${pair.b} and ${pair.a}.`);
      expect(reverse, `${pair.b}/${pair.a}`).toHaveLength(1);
      expect(reverse[0]).toMatchObject({ actual: pair.a, expected: pair.b });
      expect(reverse[0]?.deterministic?.groupKey).toBe(`spelling:compound:${pair.key}`);
    });
  });

  it("does not report uniform compounds or meaning-changing hyphenated pairs", () => {
    expect(run("email and email and website website.")).toEqual([]);
    expect(
      run("resign and resign and re-sign; recover recover re-cover; coop coop co-op."),
    ).toEqual([]);
    expect(run("policymaker and policymaker and policy maker.")).toHaveLength(1);
  });

  it("preserves compound case and keeps compounds internal without a preference", () => {
    const findings = run("Email and email. E-mail is different.");
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ actual: "E-mail", expected: "Email" });

    const internal = run("email and email and e-mail.", {
      spelling: { enforceLocale: true },
      language: { locale: "en-US" },
    });
    expect(internal).toHaveLength(1);
    expect(internal[0]?.deterministic?.classification).toBe("internal_inconsistency");

    const policy = run("email and email.", {
      spelling: { preferred: { compound: "b" } },
    });
    expect(policy).toHaveLength(2);
    expect(policy.every((finding) => finding.expected === "e-mail")).toBe(true);
    expect(policy[0]?.deterministic?.profilePath).toBe("variants.spelling.preferred.compound");
  });
});
