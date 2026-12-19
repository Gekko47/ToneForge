/**
 * Journey action counter (Batch 3 / W0.3).
 *
 * Journey tests assert that a user reaches a result in no more actions than
 * the plan's target (J1 ≤ 1, J2 ≤ 4 first time, …). `countUserEvents` wraps a
 * real `@testing-library/user-event` instance so every user API call made
 * through the wrapper is counted, while the DOM interaction stays real.
 */

import userEvent from "@testing-library/user-event";

export type JourneyUser = ReturnType<typeof userEvent.setup>;

export interface UserEventCounter {
  /** The wrapped user-event API; use this for interactions. */
  readonly user: JourneyUser;
  /** Number of user API calls made through `user` since creation or reset. */
  readonly count: number;
  /** Clear the counter without changing the input-device state. */
  reset(): void;
}

/**
 * Wrap a `userEvent` instance and count its API calls.
 *
 * Nested APIs (`keyboard`, `pointer`, `selectOptions`, …) are wrapped as well,
 * so one reported action is one `user.<api>(...)` call rather than each
 * internal event it dispatches. A new `userEvent.setup()` instance is created
 * when none is supplied.
 */
export function countUserEvents(user: JourneyUser = userEvent.setup()): UserEventCounter {
  let count = 0;

  const wrap = (target: object): JourneyUser =>
    new Proxy(target, {
      get(object, property, receiver) {
        const value: unknown = Reflect.get(object, property, receiver);
        if (typeof value === "function") {
          return (...args: unknown[]): unknown => {
            count += 1;
            return (value as (...callArgs: unknown[]) => unknown).apply(object, args);
          };
        }
        if (value !== null && typeof value === "object") {
          return wrap(value);
        }
        return value;
      },
    }) as JourneyUser;

  return {
    user: wrap(user),
    get count(): number {
      return count;
    },
    reset(): void {
      count = 0;
    },
  };
}
