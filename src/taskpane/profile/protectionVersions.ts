/** The versions of a profile's protection, and what going back to one would allow. */
import type { GovernanceProfile } from "../../core/domain/GovernanceProfile";
import { PROTECTION_FLAGS, SCOPE_FLAGS } from "../components/protectionOptions";
import type { HistoryEntry } from "./history";
import type { RowChange } from "./rowChanges";

const NOTES = { key: "checkNotesAgainstText", label: "Check footnotes against the text" } as const;

function onOff(value: boolean): string {
  return value ? "On" : "Off";
}

/** What differs between two versions, one entry for each switch, and one for the rules. */
export function protectionChanges(from: GovernanceProfile, to: GovernanceProfile): RowChange[] {
  const changes: RowChange[] = [];
  const compare = (id: string, title: string, before: boolean, after: boolean): void => {
    if (before !== after) changes.push({ id, title, from: onOff(before), to: onOff(after) });
  };
  PROTECTION_FLAGS.forEach(({ key, label }) =>
    compare(key, label, from.protection[key], to.protection[key]),
  );
  [NOTES, ...SCOPE_FLAGS].forEach(({ key, label }) =>
    compare(key, `Checked: ${label}`, from.scope[key], to.scope[key]),
  );
  if (JSON.stringify(from.rules) !== JSON.stringify(to.rules)) {
    changes.push({
      id: "rules",
      title: "Rules",
      from: String(from.rules.length),
      to: String(to.rules.length),
    });
  }
  return changes;
}

/** Newest first. The last version is the one in use. */
export function protectionHistory(versions: readonly GovernanceProfile[]): HistoryEntry[] {
  return versions
    .map((policy, index) => {
      const before = versions[index - 1];
      return {
        revision: policy.version,
        at: policy.savedAt ?? null,
        inUse: index === versions.length - 1,
        used: true,
        changes: before === undefined ? [] : protectionChanges(before, policy),
        note: null,
      };
    })
    .reverse();
}

/** The protections that matter most and that this change would switch off, by label. */
export function switchedOff(from: GovernanceProfile, to: GovernanceProfile): string[] {
  return PROTECTION_FLAGS.filter(
    ({ key, safetyCritical }) => safetyCritical && from.protection[key] && !to.protection[key],
  ).map(({ label }) => label);
}
