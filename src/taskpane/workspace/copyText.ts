/** Best-effort clipboard copy; without clipboard access the text stays on screen. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard?.writeText(text);
  } catch {
    // Nothing to recover: the visible summary is still there.
  }
}
