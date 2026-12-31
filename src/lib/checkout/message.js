// "Message me to order": turns the bag or the custom form into a message the customer sends.
import { formatPrice } from "../format.js";

const optionText = (options) => {
  const parts = Object.entries(options ?? {}).map(([name, value]) => `${name}: ${value}`);
  return parts.length ? ` (${parts.join(", ")})` : "";
};

export default {
  id: "message",
  label: "Message me to order",
  isReady(site) {
    return Boolean(site.contact.facebookChatUrl || site.contact.facebookPageUrl || site.contact.email);
  },
  async start(order, site) {
    if (order.kind === "custom") {
      const rows = order.fields.filter((f) => f.value).map((f) => `${f.label}: ${f.value}`);
      return { type: "message", text: ["Hi Shyla! I'd like to ask about a custom print:", ...rows].join("\n") };
    }
    const rows = order.lines.map((l) => `- ${l.quantity} x ${l.name}${optionText(l.options)}`);
    const subtotal = order.subtotalCents === null ? "to be confirmed" : formatPrice(order.subtotalCents, site.currency);
    return {
      type: "message",
      text: ["Hi Shyla! I'd like to order:", ...rows, `Subtotal shown on the site: ${subtotal}`, "My name: "].join("\n"),
    };
  },
};
