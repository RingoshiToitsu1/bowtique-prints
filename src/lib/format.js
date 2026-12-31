// Shared by the pages and the browser scripts.
export const PRICE_MISSING = "[FILL IN: price]";
export const CONTACT_MISSING = "[FILL IN: Facebook chat link or email]";

export function formatPrice(cents, currency = "USD") {
  if (cents === null || cents === undefined) return PRICE_MISSING;
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

// Splits text into plain parts and [FILL IN: …] parts, so the gaps can be shown in place.
export function splitFillIns(text) {
  return String(text)
    .split(/(\[FILL IN[^\]]*\])/g)
    .filter(Boolean)
    .map((part) => ({ text: part, missing: part.startsWith("[FILL IN") }));
}
