/**
 * Reject an `OfficeTab` that is not one of Word's own tabs.
 *
 * Word drops an unknown one without a word, so its buttons never appear. The
 * ToneForge tab was declared that way and was missing until it was looked at in
 * Word (ADR-0193). An add-in's own tab is a `CustomTab`.
 */
export function validateOfficeTabs(xml, errors) {
  for (const match of xml.matchAll(/<OfficeTab\b[^>]*\bid="([^"]*)"/g)) {
    if (/^Tab[A-Z]/.test(match[1])) continue;
    errors.push(
      `manifest.xml OfficeTab "${match[1]}" is not a built-in Word tab, so Word would drop its buttons; use CustomTab for the add-in's own tab`,
    );
  }
}
