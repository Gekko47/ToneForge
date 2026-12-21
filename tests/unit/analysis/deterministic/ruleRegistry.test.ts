import { describe, expect, it } from "vitest";

import {
  DETERMINISTIC_RULES,
  METADATA_ONLY_PROFILE_PATHS,
  PROFILE_FIELD_PATHS,
  RULE_GROUPS,
  allRules,
  registrySummary,
  ruleByCategory,
  ruleById,
  rulesInGroup,
  unwiredProfilePaths,
  validateRuleMetadata,
} from "../../../../src/analysis/deterministic/ruleRegistry";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";

/**
 * Spec §11's audit.
 *
 * The claim being tested is the one the project has been bitten by before: a
 * setting the user can change that changes nothing. The assertion is that
 * every declared profile field is either read by a registered rule or listed as
 * metadata-only, and that the metadata list is itself reviewable — a field
 * excused by a list nobody reads is the same defect one level up.
 */
describe("deterministic rule registry", () => {
  it("leaves no profile field unwired", () => {
    expect(unwiredProfilePaths()).toEqual([]);
  });

  it("accounts for every declared profile field exactly once", () => {
    // A field listed twice is not an error — two rules may both read it — but a
    // field in the profile list that no rule and no metadata entry mentions is
    // the failure, and `unwiredProfilePaths` is what reports it. This asserts
    // the inputs are the ones the audit assumes: no duplicates, no blanks.
    expect(new Set(PROFILE_FIELD_PATHS).size).toBe(PROFILE_FIELD_PATHS.length);
    PROFILE_FIELD_PATHS.forEach((path) => {
      expect(path.trim()).toBe(path);
      expect(path.length).toBeGreaterThan(0);
    });
  });

  it("only excuses fields that exist in the profile", () => {
    METADATA_ONLY_PROFILE_PATHS.forEach((path) => {
      expect(PROFILE_FIELD_PATHS).toContain(path);
    });
  });

  /*
   * A rule with no body must not make a setting look wired.
   *
   * The audit previously counted every declared `profilePaths` entry, including
   * those of rules with no `analyze`. `formatting/tables`, `formatting/page` and
   * `formatting/headersFooters` are declared and body-less, so all three passed
   * the §11 audit while nothing read them — the exact "setting the user can
   * change that changes nothing" the audit exists to prevent. They are excused
   * explicitly instead, which is a claim someone can review.
   */
  it("does not count a rule with no body as covering a profile field", () => {
    const bodyless = allRules().filter((rule) => rule.analyze === undefined);
    /*
     * Every rule has a body today, so this loop currently has nothing to
     * iterate. The precondition that used to assert `bodyless.length > 0` was
     * removed rather than kept: it asserted that an *incomplete* registry still
     * existed, which is the opposite of what this audit is for. It passed only
     * because the tables, page-setup and header/footer rules were declared
     * without bodies, so it would have started failing the moment the work it
     * was standing in for actually landed — a test that breaks on success.
     *
     * The invariant is still checked, over whatever rules exist: a bodyless
     * rule's profile fields must be excused rather than credited. If a future
     * rule is declared before its body is written, this catches it.
     */
    bodyless.forEach((rule) => {
      rule.profilePaths.forEach((path) => {
        /*
         * Excused, not covered. `unwiredProfilePaths` subtracts the excuse list,
         * so the honest statement is that the path is not *credited to a rule
         * that cannot run* — which is what makes the exception reviewable. The
         * earlier audit credited it, and that is how three settings nobody read
         * passed a check whose whole purpose is catching them.
         */
        expect(METADATA_ONLY_PROFILE_PATHS).toContain(path);
      });
    });
  });

  it("gives every rule a body, so no profile field rests on a declared-but-dead rule", () => {
    // The positive form of the audit above, and the assertion that actually
    // holds. Every rule in `DETERMINISTIC_RULES` must be able to run: a rule
    // with a category the user can see but no `analyze` is a setting that looks
    // configurable and changes nothing.
    const bodyless = DETERMINISTIC_RULES.filter((rule) => rule.analyze === undefined).map(
      (rule) => rule.id,
    );
    expect(bodyless).toEqual([]);
  });

  it("gives every rule a unique id and category", () => {
    const ids = allRules().map((rule) => rule.id);
    const categories = allRules().map((rule) => rule.category);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(categories).size).toBe(categories.length);
  });

  it("gives every profile-requiring rule a profile path and a known group", () => {
    allRules().forEach((rule) => {
      expect(validateRuleMetadata(rule)).toEqual([]);
      if (rule.requiresProfile !== false) {
        expect(rule.profilePaths.length).toBeGreaterThan(0);
      }
      expect(RULE_GROUPS).toContain(rule.group);
      rule.profilePaths.forEach((path) => {
        expect(
          PROFILE_FIELD_PATHS.some(
            (declared) => declared === path || path.startsWith(`${declared}.`),
          ),
        ).toBe(true);
      });
    });
  });

  it("rejects an empty profile path list unless the rule declares it needs no profile", () => {
    const profileRequiring = {
      id: "synthetic/profileRequiring",
      profilePaths: [],
    };
    const explicitlyProfileRequiring = {
      ...profileRequiring,
      requiresProfile: true,
    };
    const profileFree = {
      id: "synthetic/profileFree",
      profilePaths: [],
      requiresProfile: false,
    };

    expect(validateRuleMetadata(profileRequiring)).not.toEqual([]);
    expect(validateRuleMetadata(explicitlyProfileRequiring)).not.toEqual([]);
    expect(validateRuleMetadata(profileFree)).toEqual([]);
  });

  it("looks a rule up by id and by the category its findings carry", () => {
    const typography = ruleByCategory("typography.emDash");
    expect(typography).toBeDefined();
    expect(ruleById(typography?.id ?? "")).toBe(typography);
    expect(ruleById("no-such-rule")).toBeUndefined();
    expect(ruleByCategory("no.such.category")).toBeUndefined();
  });

  it("resolves secondary emitted categories to their owning rule", () => {
    expect(ruleByCategory("typography.enDashSpacing")?.id).toBe("typography/dashes");
    expect(ruleByCategory("language.terminology.missing")?.id).toBe("language/terminology");
    expect(ruleByCategory("formatting.listStyle")?.id).toBe("formatting/lists");
  });

  it("rejects a category no rule owns", () => {
    expect(ruleByCategory("typography.notARealCategory")).toBeUndefined();
  });

  it("partitions every rule into exactly one group", () => {
    const total = RULE_GROUPS.reduce((sum, group) => sum + rulesInGroup(group).length, 0);
    expect(total).toBe(DETERMINISTIC_RULES.length);
  });

  it("reports a summary a UI can read without executing a rule", () => {
    const summary = registrySummary();
    expect(summary.length).toBe(DETERMINISTIC_RULES.length);
    summary.forEach((entry) => {
      expect(entry.id).toBeTruthy();
      expect(entry.category).toBeTruthy();
      expect(typeof entry.requiresProfile).toBe("boolean");
      if (entry.requiresProfile) {
        expect(entry.reads).toBeGreaterThan(0);
      }
      expect(typeof entry.correctable).toBe("boolean");
    });
  });

  it("declares a rule for each of the five registry groups", () => {
    RULE_GROUPS.forEach((group) => {
      expect(rulesInGroup(group).length).toBeGreaterThan(0);
    });
  });

  /*
   * The audit above reads DETERMINISTIC_RULES. These two assertions are what
   * make it an audit of the *running engine* rather than of a declaration.
   *
   * `emits` is the filter each rule applies to a shared scanner's output, and
   * every category the engine can produce has to belong to exactly one rule. An
   * overlap means the same finding is reported twice; a category belonging to
   * no rule means a real finding is silently dropped, and nothing else in the
   * suite would notice — the report would simply be shorter.
   */
  it("gives every emitted category exactly one owning rule", () => {
    const owners = new Map<string, string[]>();
    allRules().forEach((rule) => {
      (rule.emits ?? [rule.category]).forEach((category) => {
        const existing = owners.get(category) ?? [];
        existing.push(rule.id);
        owners.set(category, existing);
      });
    });
    const contested = Array.from(owners.entries()).filter(([, ids]) => ids.length > 1);
    expect(contested).toEqual([]);
  });

  it("includes the headline category in what a rule emits", () => {
    allRules().forEach((rule) => {
      expect(rule.emits ?? [rule.category]).toContain(rule.category);
    });
  });

  /*
   * The assertion the registry's own comment claims exists.
   *
   * `emits` is what the engine filters a shared scanner's output by, and
   * `filterCategories` is the same list the rule passes to that scanner. They
   * are two declarations of one fact, and they drifted: `language/currency`'s
   * filter named `language.currency.separator`, a category no rule emits, and
   * `typography/numbers` claimed `typography.percentageSpacing` in `emits`
   * while its filter discarded it. Neither was visible because the filter lived
   * inside the `analyze` closure. This is the guard that makes the two agree.
   */
  it("emits exactly the categories its analyze filter selects", () => {
    allRules().forEach((rule) => {
      const declared = new Set(rule.emits ?? [rule.category]);
      const filtered = new Set([rule.category, ...rule.filterCategories]);
      expect({ rule: rule.id, categories: [...declared].sort() }).toEqual({
        rule: rule.id,
        categories: [...filtered].sort(),
      });
    });
  });

  it("emits only real finding categories, not UI group names", () => {
    /*
     * A UI group name like `language.abbreviation` is not a finding category —
     * no finding ever carries it as a `category`. Including it in `emits` means
     * the registry claims to emit something it never does.
     */
    const uiGroupNames = new Set([
      "language.abbreviation",
      "language.currency",
      "language.unit",
      "language.date",
    ]);

    allRules().forEach((rule) => {
      const declared = rule.emits ?? [rule.category];
      declared.forEach((category) => {
        expect(uiGroupNames.has(category)).toBe(false);
      });
    });
  });

  it("spreads the variant rule registry into the one registry", () => {
    expect(VARIANT_RULES.every((rule) => DETERMINISTIC_RULES.includes(rule))).toBe(true);
    expect(DETERMINISTIC_RULES.length).toBe(allRules().length);
  });

  it("attaches a body to every rule the profile can reach a finding through", () => {
    /*
     * A rule with no `analyze` produces nothing. That is the correct state for
     * a rule whose stage has not landed, and the registrySummary test above
     * reports how many. What must not happen is one quietly reporting findings
     * through a neighbouring scanner that shares its categories, so the count
     * of unimplemented rules is asserted to be the count the summary reports —
     * they are the same list, so a future stage that attaches a body has to
     * move both.
     */
    const unimplemented = allRules()
      .filter((rule) => rule.analyze === undefined)
      .map((r) => r.id);
    expect(unimplemented).toEqual(
      registrySummary()
        .filter((r) => !r.implemented)
        .map((r) => r.id),
    );
  });
});
