/**
 * Who made a model, so that a model never confirms its own maker's answer.
 *
 * OpenRouter names a model `maker/model`. A provider reached directly makes its own.
 */
export function makerOf(provider: string, model: string): string | undefined {
  const name = model.trim().toLowerCase();
  const slash = name.indexOf("/");
  if (slash > 0) {
    const maker = name.slice(0, slash).replace(/^~/, "");
    // A name such as `openrouter/auto` hides which model will answer.
    return maker === "" || maker === "openrouter" ? undefined : maker;
  }
  return provider === "openrouter" ? undefined : provider;
}

/** Only two known and different makers may confirm each other. */
export function differentMakers(
  one: { readonly provider: string; readonly model: string },
  other: { readonly provider: string; readonly model: string },
): boolean {
  const first = makerOf(one.provider, one.model);
  const second = makerOf(other.provider, other.model);
  return first !== undefined && second !== undefined && first !== second;
}
