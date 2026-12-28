/** How dates, periods and parties are written for the model. */

export function formatDate(date: {
  readonly iso: string;
  readonly raw: string;
  readonly coarse: boolean;
}): string {
  const dateText = date.iso.length > 0 ? date.iso : date.raw;
  return date.coarse ? `${dateText} (coarse)` : dateText;
}

export function formatRange(range: {
  readonly start?:
    { readonly iso: string; readonly raw: string; readonly coarse: boolean } | undefined;
  readonly end?:
    { readonly iso: string; readonly raw: string; readonly coarse: boolean } | undefined;
}): string {
  const start = range.start === undefined ? "unknown" : formatDate(range.start);
  const end = range.end === undefined ? "unknown" : formatDate(range.end);
  return `${start} to ${end}`;
}

export function formatParty(party: {
  readonly id: string;
  readonly name: string;
  readonly role?: string | undefined;
}): string {
  const role = party.role === undefined ? "" : ` role=${party.role}`;
  return `${party.name} (${party.id})${role}`;
}
