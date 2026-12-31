import { to } from "../lib/links.js";
import * as bag from "../lib/bag.js";
import { photoFile } from "../lib/photos.js";
import { formatPrice } from "../lib/format.js";
import { startCheckout } from "../lib/checkout/index.js";
import { $, el, icon, readJson, say, withFillIns } from "./dom.js";
import { openMessagePanel } from "./message-panel.js";
import { setUpStepper } from "./stepper.js";

const { catalogue, site, photoBase, photoColors } = readJson("bag-data");
const list = $("[data-lines]");
const full = $("[data-full]");
const empty = $("[data-empty]");
const status = $("[data-status]");
const notes = $("[data-notes]");
const subtotal = $("[data-subtotal]");
const order = $("[data-order]");
const nothing = $("[data-nothing]");

const price = (cents) => formatPrice(cents, site.currency);
const canOrder = (line) => catalogue[line.slug].status !== "sold-out";
const orderable = () => bag.getLines().filter(canOrder);

function subtotalCents() {
  const lines = orderable();
  if (!lines.length || lines.some((l) => catalogue[l.slug].priceCents === null)) return null;
  return lines.reduce((sum, l) => sum + catalogue[l.slug].priceCents * l.quantity, 0);
}

function lineView(line) {
  const product = catalogue[line.slug];
  const id = bag.lineId(line);
  const soldOut = !canOrder(line);
  const chosen = Object.entries(line.options).map(([n, v]) => `${n}: ${v}`).join(", ");
  const label = chosen ? `${product.name}, ${chosen}` : product.name;

  // Show the print in the color they picked, when there is a picture of it.
  const color = Object.values(line.options).find((v) => photoColors.includes(v));
  const picture = product.view && color ? photoBase + photoFile(product.view, color) : product.thumb;
  const photo = picture
    ? el("img", { src: picture, alt: color ? `${color} ${product.name.charAt(0).toLowerCase()}${product.name.slice(1)}` : product.alt, width: 240, height: 240, class: "bag-photo" })
    : el("span", { class: "no-photo bag-photo", "aria-hidden": "true" });

  let quantity = null;
  if (!soldOut) {
    quantity = el("div", { class: "stepper", role: "group", "aria-label": `Quantity of ${label}` },
      el("button", { type: "button", "aria-label": "One less", "data-key": `${id}-` }, icon("minus")),
      el("input", { type: "number", min: 1, max: bag.MAX, step: 1, inputmode: "numeric", value: line.quantity, "aria-label": "Quantity", "data-key": `${id}=` }),
      el("button", { type: "button", "aria-label": "One more", "data-key": `${id}+` }, icon("plus")));
    setUpStepper(quantity, (n) => bag.setQuantity(id, n));
  }

  const total = product.priceCents === null ? withFillIns(price(null)) : [price(product.priceCents * line.quantity)];
  return el("li", { class: "bag-line" },
    photo,
    el("div", { class: "bag-info" },
      el("h2", { class: "bag-name" }, el("a", { href: to(`/shop/${line.slug}/`) }, product.name)),
      chosen && el("p", { class: "muted" }, chosen),
      soldOut && el("p", { class: "flag" }, icon("alert"), el("span", {}, "Sold out, so it won't be in your message.")),
      el("p", { class: "bag-price" }, ...total,
        product.priceCents !== null && line.quantity > 1 && el("span", { class: "muted" }, ` (${price(product.priceCents)} each)`))),
    el("div", { class: "bag-controls" },
      quantity,
      el("button", { type: "button", class: "link", "aria-label": `Remove ${label}`, onclick: () => removeLine(id, product.name) }, "Remove")));
}

function removeLine(id, name) {
  const gone = bag.remove(id);
  if (!gone) return;
  const undo = el("button", { type: "button", class: "link", onclick: () => {
    bag.restore(gone);
    say(status, icon("check"), el("span", {}, `${name} is back in your bag.`));
    status.focus();
  } }, "Undo");
  status.replaceChildren(el("span", {}, `${name} removed.`), undo);
  undo.focus();
}

function render() {
  const key = document.activeElement?.dataset?.key;
  const lines = bag.getLines().filter((l) => catalogue[l.slug]);
  list.replaceChildren(...lines.map(lineView));
  full.hidden = lines.length === 0;
  empty.hidden = lines.length > 0;

  const cents = subtotalCents();
  const ready = orderable().length > 0;
  subtotal.hidden = !ready;
  subtotal.textContent = cents === null ? "I'll confirm the total when you message me." : `Subtotal: ${price(cents)}`;
  order.disabled = !ready;
  nothing.hidden = ready;
  if (key) [...list.querySelectorAll("[data-key]")].find((n) => n.dataset.key === key)?.focus();
}

order.addEventListener("click", async () => {
  order.setAttribute("aria-busy", "true");
  try {
    const lines = orderable().map((l) => ({ ...l, name: catalogue[l.slug].name, priceCents: catalogue[l.slug].priceCents }));
    const result = await startCheckout({ kind: "bag", lines, fields: [], subtotalCents: subtotalCents() }, site);
    if (result.type === "redirect") { location.assign(result.url); return; }
    openMessagePanel({
      text: result.text,
      subject: "Order for Bowtique Prints",
      onSent: () => {
        bag.clear();
        status.replaceChildren();
        $("h1").focus();
      },
    });
  } finally {
    order.removeAttribute("aria-busy");
  }
});

const dropped = bag.dropMissing(catalogue);
if (dropped) {
  const words = dropped === 1
    ? "One item in your bag isn't in the shop anymore, so I took it out."
    : `${dropped} items in your bag aren't in the shop anymore, so I took them out.`;
  notes.append(el("p", { class: "note" }, words));
}
if (!bag.isSaved()) notes.append(el("p", { class: "note" }, "Your browser is blocking storage, so your bag won't be saved between pages."));
render();
bag.onChange(render);
