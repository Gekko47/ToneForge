import { waitFor } from "@testing-library/react";
import { expect } from "vitest";

/**
 * Waiting for the Home command centre to render.
 *
 * The page is loaded lazily, so the pane header — and with it the `<h1>` — is
 * already on screen before the page body arrives. Waiting for the heading
 * would therefore wait for nothing, and waiting for a heading that the page
 * may reword would fail on the wording rather than on the page.
 *
 * `data-page="home"` is the page's own hook, and the same hook
 * `shellPrimitives.test.tsx` asserts, so these helpers track the page itself
 * rather than any string inside it.
 */

/**
 * How long to wait for the Home page.
 *
 * The same budget the lazily imported pages get elsewhere in these suites: the
 * first paint is a "Loading…" fallback and the page arrives on a later tick.
 * A case that passes only in isolation is a flaky case, not a passing one.
 */
const HOME_TIMEOUT = 5000;

/** Wait until the Home command centre is on screen. */
export async function findHome(): Promise<void> {
  await waitFor(
    () => {
      expect(document.querySelector('[data-page="home"]')).not.toBeNull();
    },
    { timeout: HOME_TIMEOUT },
  );
}

/**
 * Assert that the Home command centre is no longer on screen.
 *
 * The counterpart to `findHome`: the page hook is gone, not merely a heading
 * that happened to be inside it.
 */
export function expectNoHome(): void {
  expect(document.querySelector('[data-page="home"]')).toBeNull();
}
