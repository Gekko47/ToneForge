/**
 * One validation rule for a gateway/broker origin, shared by env loading and the
 * browser gateway client so the two cannot drift.
 *
 * A same-origin path is fine. A loopback HTTP(S) URL is the local development
 * broker. Anything else must be a production origin supplied by deployment
 * configuration — a user-entered production URL is never accepted here.
 */

const SAME_ORIGIN_BASE = "https://toneforge.invalid";
const LOOPBACK_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]", "::1"];

export function isAllowedGatewayOrigin(value: string): boolean {
  if (value.length === 0) return false;
  // WHATWG URL parsing treats a backslash as a slash, so `/\evil.example`
  // would resolve as a protocol-relative URL to another origin.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return false;
  // Reject a raw query or fragment marker as well as parsed search/hash. A bare
  // trailing `?` or `#` leaves `url.search`/`url.hash` empty, yet is still not
  // an origin form the broker accepts.
  if (/[?#]/.test(value)) return false;
  if (value.startsWith("/")) {
    if (value.startsWith("//")) return false;
    try {
      return new URL(value, SAME_ORIGIN_BASE).origin === SAME_ORIGIN_BASE;
    } catch {
      return false;
    }
  }
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      LOOPBACK_HOSTNAMES.includes(url.hostname) &&
      url.username === "" &&
      url.password === "" &&
      url.hash === "" &&
      url.search === ""
    );
  } catch {
    return false;
  }
}
