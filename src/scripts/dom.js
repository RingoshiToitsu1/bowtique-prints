import { splitFillIns } from "../lib/format.js";

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const readJson = (id) => JSON.parse(document.getElementById(id).textContent);

// el("p", { class: "x" }, "text", child)
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const withFillIns = (text) =>
  splitFillIns(text).map((part) => (part.missing ? el("span", { class: "fill-in" }, part.text) : part.text));

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

// Shows a message in a role="status" box, so screen readers hear it too.
export function say(box, ...content) {
  box.replaceChildren();
  // A short pause makes repeat messages get announced again.
  requestAnimationFrame(() => box.replaceChildren(...content));
}

// Shows or clears an error for a field or a group of radio buttons.
export function setError(box, inputs, message) {
  box.replaceChildren(...(message ? [icon("alert"), el("span", {}, message)] : []));
  box.hidden = !message;
  for (const input of inputs) {
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
}
