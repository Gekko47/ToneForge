/** `base`, or `base 2`, `base 3` and so on when the name is already used. */
export function freeName(base: string, taken: readonly string[]): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let count = 2;
  while (used.has(`${base} ${count}`)) count += 1;
  return `${base} ${count}`;
}
