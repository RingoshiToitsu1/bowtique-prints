// The one place that picks how people check out. Pages only ever talk to this file.
// To add a payment provider: write a new adapter file, import it, and add it to this list.
import message from "./message.js";

const adapters = { [message.id]: message };

// Custom requests always go by message, whatever the bag uses.
export function getAdapter(site, kind = "bag") {
  if (kind === "custom") return message;
  const adapter = adapters[site.checkout];
  if (!adapter) throw new Error(`site.json: "checkout" is "${site.checkout}". Use one of: ${Object.keys(adapters).join(", ")}.`);
  return adapter;
}

export const startCheckout = (order, site) => getAdapter(site, order.kind).start(order, site);
