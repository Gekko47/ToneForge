/**
 * Requirement-set support queries, shared by the probe and the paths that
 * consume a requirement-gated member.
 *
 * Live Desktop Word omits `requirements` from the `Word.run` request context
 * but exposes the requirement set on global `Office.context.requirements`.
 * Asking only the request context made the probe report support while write
 * paths refused, so both sides ask this one helper: request context first,
 * global `Office.context.requirements` when the context cannot answer, and
 * `false` when neither answers positively.
 *
 * Asked of the requirement set rather than of a method's presence, because
 * desktop Word exposes `Range.set` on hosts whose requirement set does not
 * include WordApiDesktop 1.4.
 */

export interface RequirementContext {
  requirements?: unknown;
}

interface RequirementSetSource {
  isSetSupported?: unknown;
}

/** Query one requirements object, or `null` when it cannot answer. */
export function readRequirementSetSupport(
  requirements: unknown,
  requirementSet: string,
  version: string,
): boolean | null {
  if (requirements === null || typeof requirements !== "object") return null;
  try {
    const isSetSupported = (requirements as RequirementSetSource).isSetSupported;
    if (typeof isSetSupported !== "function") return null;
    return (
      (isSetSupported as (set: string, askedVersion: string) => unknown).call(
        requirements,
        requirementSet,
        version,
      ) === true
    );
  } catch {
    return null;
  }
}

function readGlobalOfficeRequirements(): unknown {
  try {
    const office = (
      globalThis as unknown as {
        Office?: { context?: { requirements?: unknown } };
      }
    ).Office;
    return office?.context?.requirements;
  } catch {
    return undefined;
  }
}

/**
 * Whether the host serves a requirement set: request context first, then the
 * global Office context, and `false` when neither signal answers positively.
 */
export function supportsRequirementSet(
  requestContext: RequirementContext | null | undefined,
  requirementSet: string,
  version: string,
): boolean {
  let requestRequirements: unknown;
  try {
    requestRequirements = requestContext?.requirements;
  } catch {
    requestRequirements = undefined;
  }
  const inContext = readRequirementSetSupport(requestRequirements, requirementSet, version);
  if (inContext !== null) return inContext;
  return (
    readRequirementSetSupport(readGlobalOfficeRequirements(), requirementSet, version) === true
  );
}

/** Whether the host serves WordApiDesktop 1.4 (`Range.set` and range offsets). */
export function supportsWordApiDesktop14(
  requestContext: RequirementContext | null | undefined,
): boolean {
  return supportsRequirementSet(requestContext, "WordApiDesktop", "1.4");
}
