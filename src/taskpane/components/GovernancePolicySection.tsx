import React from "react";
import { Button, Checkbox, Dropdown, Field, Input, Option } from "@fluentui/react-components";
import { v4 as uuidv4 } from "uuid";
import {
  GOVERNANCE_RULE_SOURCES,
  scopeForSource,
  type GovernanceProfile,
  type GovernanceRule,
  type ProtectionPolicy,
  type ScopePolicy,
} from "../../core/domain/GovernanceProfile";
import { updateGovernancePolicy } from "../../core/state/persistence";
import { useConfirmDialog } from "./common/ConfirmDialog";
import { NoteCheckSwitch } from "./NoteCheckSwitch";
import { Notice } from "./common/Notice";
import { ChangesBar } from "../profile/ChangesBar";
import {
  PROTECTION_FLAGS,
  SCOPE_FLAGS,
  scopeIsIncluded,
  scopeLabelFor,
  MANDATORY_SCOPE_FLAGS,
  SOURCE_LABEL,
  SEVERITY_OPTIONS,
} from "./protectionOptions";
import { ProfileRowsContext, ProfileSetting } from "../profile/ProfileRows";

/**
 * Authoring for the normative half of the policy contract.
 *
 * `rules`, `terminology`, `scope`, `protection`, and `editorial` were modelled,
 * given precedence over learned evidence by `resolveResolvedPolicy`, and
 * written by nobody. Every one of them was permanently the schema default, and
 * `ChangePlan` cited a `governancePolicyRevision` for a policy that could not
 * differ from any other. This is the surface that closes that gap.
 *
 * Two asymmetries are deliberate and are the reason this is not a generic
 * settings form:
 *
 * 1. **Protection may be loosened only deliberately.** Every flag protects by
 *    default, and turning one off is stated in the control's own label rather
 *    than inferred from a checkbox. A safety default that can be cleared by
 *    accident is not a default.
 * 2. **Scope cannot exclude everything.** A policy that analyses nothing would
 *    report a clean document over a document nothing looked at, so an
 *    all-excluded policy is refused with an explanation rather than saved.
 */

interface RuleDraft {
  id: string;
  source: (typeof GOVERNANCE_RULE_SOURCES)[number];
  description: string;
  severity: GovernanceRule["severity"];
  autoFix: boolean;
}

/**
 * What this page edits.
 *
 * No terminology. Preferred terms, banned terms and required terms were removed
 * from the governance profile: this page governs *protection and editability* —
 * what may be scanned, what may be changed, what must be left alone — while house
 * wording is a deterministic-review standard authored on the style profile.
 *
 * They are not merely moved off this page. Two of the three were read by nothing
 * here or anywhere else, so a user could fill them in and watch nothing happen;
 * the third governed wording from a record whose stated job was safety. The
 * deterministic editor now owns all three.
 */
interface PolicyDraft {
  rules: RuleDraft[];
  protection: ProtectionPolicy;
  scope: ScopePolicy;
}

function ruleToDraft(rule: GovernanceRule): RuleDraft {
  return {
    id: rule.id,
    source: rule.source,
    description: rule.description,
    severity: rule.severity,
    autoFix: rule.autoFix,
  };
}

function toDraft(policy: GovernanceProfile): PolicyDraft {
  return {
    rules: policy.rules.map(ruleToDraft),
    protection: policy.protection,
    scope: policy.scope,
  };
}

/**
 * Why this policy cannot be saved, or null when it can.
 *
 * Exported for the unit test rather than tested through the DOM, because the
 * case that matters — a policy that analyses nothing — is one a test should be
 * able to state directly rather than assemble from twelve checkboxes.
 */
export function policyProblem(draft: PolicyDraft): string | null {
  const excluded = SCOPE_FLAGS.filter((flag) => !draft.scope[flag.key]);
  if (excluded.length === SCOPE_FLAGS.length) {
    return "A scan would report clean over a document nothing looked at; keep one category.";
  }
  if (!draft.scope.includeBody && excluded.length >= SCOPE_FLAGS.length - 1) {
    return "Keep body text or at least one other content category in scope.";
  }

  const unnamed = draft.rules.find((rule) => rule.description.trim().length === 0);
  if (unnamed) {
    return "Every rule needs a description; an unnamed rule cannot be cited in a change plan.";
  }
  const duplicate = draft.rules.find((rule, index) =>
    draft.rules.slice(0, index).some((previous) => previous.source === rule.source),
  );
  if (duplicate) {
    return `Two rules are bound to "${SOURCE_LABEL[duplicate.source]}". Only one rule governs a category.`;
  }
  return null;
}

export interface GovernancePolicySectionProps {
  policy: GovernanceProfile;
  /** Called with the newly persisted version, once it is in use. */
  onPolicySaved: (policy: GovernanceProfile) => void;
  onUndone?: () => void;
  /** Drawn above the rows, and not beside an open one. */
  header?: React.ReactNode;
}

/**
 * Changes not in use yet, for as long as the pane is open. A change of protection
 * is not a version of the profile, so there is no stored draft to hold it.
 */
const waiting = new Map<string, PolicyDraft>();

function waitingKey(policy: GovernanceProfile): string {
  return `${policy.id}:${policy.version}`;
}

type ProtectionRow = "protection" | "scope" | "rules";

const ROW_TITLES: Record<ProtectionRow, string> = {
  protection: "Never change",
  scope: "What is checked",
  rules: "Rules",
};

function rowValue(row: ProtectionRow, draft: PolicyDraft): string {
  if (row === "rules") {
    return draft.rules.length === 0 ? "Not set" : String(draft.rules.length);
  }
  const on =
    row === "protection"
      ? PROTECTION_FLAGS.filter(({ key }) => draft.protection[key]).length
      : SCOPE_FLAGS.filter(({ key }) => draft.scope[key]).length;
  const all = row === "protection" ? PROTECTION_FLAGS.length : SCOPE_FLAGS.length;
  return `${on} of ${all} kinds`;
}

export default function GovernancePolicySection({
  policy,
  onPolicySaved,
  onUndone,
  header = null,
}: GovernancePolicySectionProps): React.ReactNode {
  const { confirm, dialog } = useConfirmDialog();
  const key = waitingKey(policy);
  const saved = React.useMemo(() => toDraft(policy), [key]);
  const [draft, setDraft] = React.useState<PolicyDraft>(() => waiting.get(key) ?? saved);
  const [open, setOpen] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  // A protection flag switched off is held until confirmed, so the act of
  // exploring a looser policy cannot itself change what Apply will write.
  const [pendingProtection, setPendingProtection] = React.useState<keyof ProtectionPolicy | null>(
    null,
  );

  const seeded = React.useRef(key);
  React.useEffect(() => {
    // The same content under a new version, or another profile's policy.
    if (seeded.current === key) return;
    seeded.current = key;
    setDraft(waiting.get(key) ?? saved);
    setError(null);
  }, [key, saved]);

  const problem = policyProblem(draft);
  const changed = (["protection", "scope", "rules"] as const).filter(
    (row) => JSON.stringify(draft[row]) !== JSON.stringify(saved[row]),
  );
  React.useEffect(() => {
    if (changed.length > 0) waiting.set(key, draft);
    else waiting.delete(key);
  }, [draft, key, changed.length]);

  const left = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (open !== null || left.current === null) return;
    root.current?.querySelector<HTMLElement>(`[data-profile-row="${left.current}"]`)?.focus();
    left.current = null;
  }, [open]);

  function patch(partial: Partial<PolicyDraft>): void {
    setError(null);
    setDraft((previous) => ({ ...previous, ...partial }));
  }

  function patchRule(id: string, partial: Partial<RuleDraft>): void {
    patch({ rules: draft.rules.map((rule) => (rule.id === id ? { ...rule, ...partial } : rule)) });
  }

  function addRule(): void {
    // Bound to the first category no rule governs yet, so a new rule is never
    // created in a state where it would be rejected on save.
    const taken = new Set(draft.rules.map((rule) => rule.source));
    const free = GOVERNANCE_RULE_SOURCES.find((source) => !taken.has(source));
    if (free === undefined) {
      setError("Every finding category already has a rule. Edit one instead of adding another.");
      return;
    }
    patch({
      rules: [
        ...draft.rules,
        {
          id: uuidv4(),
          source: free,
          description: "",
          severity: "advisory",
          autoFix: false,
        },
      ],
    });
  }

  /*
   * Removing a rule is destructive: it drops a category's severity and
   * auto-fix behaviour, and the only way back is to author it again. It
   * confirms first (spec §19, ADR-0133) rather than firing on one click.
   */
  async function removeRule(id: string): Promise<void> {
    const rule = draft.rules.find((entry) => entry.id === id);
    const confirmed = await confirm({
      title: "Remove this rule?",
      message: rule
        ? `The rule for "${SOURCE_LABEL[rule.source]}" will be removed. Findings in that category fall back to the learned profile.`
        : "This rule will be removed.",
      confirmLabel: "Remove rule",
      danger: true,
    });
    if (confirmed) {
      // Filter from the latest draft, not the one captured before awaiting the
      // dialog, so changes made while the dialog was open are preserved.
      setDraft((previous) => ({
        ...previous,
        rules: previous.rules.filter((entry) => entry.id !== id),
      }));
    }
  }

  function toggleProtection(key: keyof ProtectionPolicy, checked: boolean): void {
    const flag = PROTECTION_FLAGS.find((entry) => entry.key === key);
    if (flag?.safetyCritical === true && !checked) {
      setPendingProtection(key);
      return;
    }
    patch({ protection: { ...draft.protection, [key]: checked } });
  }

  function confirmProtection(): void {
    if (pendingProtection === null) return;
    patch({ protection: { ...draft.protection, [pendingProtection]: false } });
    setPendingProtection(null);
  }

  function save(): void {
    const issue = policyProblem(draft);
    if (issue !== null) {
      setError(issue);
      return;
    }
    try {
      const next = updateGovernancePolicy(policy.id, {
        ...policy,
        rules: draft.rules.map((rule) => ({
          id: rule.id,
          source: rule.source,
          description: rule.description.trim(),
          scope: scopeForSource(rule.source),
          severity: rule.severity,
          autoFix: rule.autoFix,
          protectedBehavior: "flag" as const,
          remediation: "",
        })),
        protection: draft.protection,
        scope: draft.scope,
      });
      onPolicySaved(next);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  return (
    <ProfileRowsContext.Provider
      value={{
        open,
        onOpen: setOpen,
        onBack: () => {
          left.current = open;
          setOpen(null);
        },
        valueOf: (row) => rowValue(row as ProtectionRow, draft),
        changed: new Set<string>(changed),
      }}
    >
      <div ref={root} aria-label="Protection settings">
        {dialog}
        {open === null ? header : null}
        {error !== null && (
          // Assertive: a refused policy save needs immediate attention.
          <Notice intent="error" role="alert">
            {error}
          </Notice>
        )}

        {/*
        No terminology section.

        Preferred terms, banned terms and required terms were here and are gone.
        They are house *wording*, not protection: this page governs what may be
        scanned, what may be changed and what must be left alone, and all three of
        those settings edited the words ToneForge would enforce.

        Two of the three were also read by nothing at all, so the controls could be
        filled in and nothing would happen. They are authored on the deterministic
        style profile now, where the rules that consume them live.
      */}

        <ProfileSetting id="protection" title={ROW_TITLES.protection}>
          {/*
          The explanation is visible text, not a `title`: a tooltip is invisible until
          hovered and absent on touch. The checkbox points `aria-describedby` at it.
        */}
          {PROTECTION_FLAGS.map((flag) => (
            <div key={flag.key}>
              <Checkbox
                label={flag.label}
                aria-describedby={`policy-protection-detail-${flag.key}`}
                checked={draft.protection[flag.key]}
                onChange={(_event, data) => toggleProtection(flag.key, data.checked === true)}
              />
              <p id={`policy-protection-detail-${flag.key}`} className="tf-sub">
                {flag.safetyCritical ? <strong>Important. </strong> : null}
                {flag.detail}
              </p>
            </div>
          ))}
          {pendingProtection !== null && (
            <div>
              <Notice intent="warning">
                {PROTECTION_FLAGS.find((flag) => flag.key === pendingProtection)?.label} will be
                turned off. ToneForge may then offer to change text of this kind.
              </Notice>
              <Button onClick={confirmProtection}>Yes, turn it off</Button>
              <Button onClick={() => setPendingProtection(null)}>Keep it protected</Button>
            </div>
          )}
        </ProfileSetting>
        <ProfileSetting id="scope" title={ROW_TITLES.scope}>
          <NoteCheckSwitch
            checked={draft.scope.checkNotesAgainstText}
            onChange={(checked) =>
              patch({ scope: { ...draft.scope, checkNotesAgainstText: checked } })
            }
          />
          {SCOPE_FLAGS.filter((flag) => !flag.widens).map((flag) => (
            <Checkbox
              key={flag.key}
              label={flag.label}
              checked={draft.scope[flag.key]}
              onChange={(_event, data) =>
                patch({ scope: { ...draft.scope, [flag.key]: data.checked === true } })
              }
            />
          ))}
          <h3 className="tf-subheading">Always included</h3>
          {SCOPE_FLAGS.filter((flag) => flag.widens).map((flag) => (
            <Checkbox
              key={flag.key}
              label={flag.label}
              checked={draft.scope[flag.key]}
              onChange={(_event, data) =>
                patch({ scope: { ...draft.scope, [flag.key]: data.checked === true } })
              }
            />
          ))}
          <h3 className="tf-subheading">Must be read before any change</h3>
          {/*
          A row whose scope is excluded carries a *disabled* checkbox, and a
          disabled control can be neither hovered nor focused — so the `title`
          this used to carry could never be read at all. The reason is visible
          text instead, and it names the control that turns the scope back on
          (ADR-0069). An enabled row needs no repeat: the paragraph above the
          list already says what a required scope does.
        */}
          {MANDATORY_SCOPE_FLAGS.map((entry) => {
            const inScope = scopeIsIncluded(draft.scope, entry.scope);
            const checked = draft.scope.mandatoryScopes.includes(entry.scope);
            const reasonId = `mandatory-scope-reason-${entry.scope}`;
            return (
              <div key={entry.scope}>
                <Checkbox
                  label={entry.label}
                  aria-describedby={inScope ? undefined : reasonId}
                  disabled={!inScope}
                  checked={checked}
                  onChange={(_event, data) =>
                    patch({
                      scope: {
                        ...draft.scope,
                        mandatoryScopes:
                          data.checked === true
                            ? [...draft.scope.mandatoryScopes, entry.scope]
                            : draft.scope.mandatoryScopes.filter((scope) => scope !== entry.scope),
                      },
                    })
                  }
                />
                {inScope ? null : (
                  <p id={reasonId} className="tf-sub">
                    Not checked. Turn on <strong>{scopeLabelFor(entry.scope)}</strong> above.
                  </p>
                )}
              </div>
            );
          })}
        </ProfileSetting>
        <ProfileSetting id="rules" title={ROW_TITLES.rules}>
          {draft.rules.length === 0 && <p className="tf-sub">No rules yet.</p>}
          {draft.rules.map((rule) => (
            <div
              key={rule.id}
              className="tf-settings-section"
              aria-label={`Rule for ${rule.source}`}
            >
              <Field label="Applies to">
                <Dropdown
                  value={SOURCE_LABEL[rule.source]}
                  selectedOptions={[rule.source]}
                  onOptionSelect={(_event, data) => {
                    if (data.optionValue) {
                      patchRule(rule.id, {
                        source: data.optionValue as (typeof GOVERNANCE_RULE_SOURCES)[number],
                      });
                    }
                  }}
                >
                  {GOVERNANCE_RULE_SOURCES.map((source) => (
                    <Option
                      key={source}
                      value={source}
                      disabled={draft.rules.some(
                        (other) => other.id !== rule.id && other.source === source,
                      )}
                    >
                      {SOURCE_LABEL[source]}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
              <Field label="Description">
                <Input
                  value={rule.description}
                  placeholder="House terminology is mandatory"
                  onChange={(_event, data) => patchRule(rule.id, { description: data.value })}
                />
              </Field>
              <Field label="Severity">
                <Dropdown
                  value={
                    SEVERITY_OPTIONS.find((option) => option.key === rule.severity)?.text ?? ""
                  }
                  selectedOptions={[rule.severity]}
                  onOptionSelect={(_event, data) => {
                    if (data.optionValue) {
                      patchRule(rule.id, {
                        severity: data.optionValue as GovernanceRule["severity"],
                      });
                    }
                  }}
                >
                  {SEVERITY_OPTIONS.map((option) => (
                    <Option key={option.key} value={option.key}>
                      {option.text}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
              <Checkbox
                label="Offer a fix"
                checked={rule.autoFix}
                onChange={(_event, data) => patchRule(rule.id, { autoFix: data.checked === true })}
              />
              <Button onClick={() => void removeRule(rule.id)}>Remove rule</Button>
            </div>
          ))}
          <Button onClick={addRule} disabled={draft.rules.length >= GOVERNANCE_RULE_SOURCES.length}>
            Add rule
          </Button>
        </ProfileSetting>

        <ChangesBar
          count={changed.length}
          blocked={problem}
          onUse={save}
          onUndo={() => {
            setDraft(saved);
            setError(null);
            setPendingProtection(null);
            onUndone?.();
          }}
        />
      </div>
    </ProfileRowsContext.Provider>
  );
}

/** Re-exported so a test can build a draft without rendering the whole form. */
export type { PolicyDraft };
export { PROTECTION_FLAGS, SCOPE_FLAGS };
