// The bag. Saves only { slug, options, quantity } in this browser. Prices are never stored.
import { PACK, isFullPack } from "./pack.js";

const KEY = "bowtique-bag-v1";
export const MAX = 20;

let lines = [];
let saved = true; // false when the browser blocks storage
const listeners = new Set();

export const lineId = (line) =>
  `${line.slug}|${JSON.stringify(Object.entries(line.options ?? {}).sort(([a], [b]) => a.localeCompare(b)))}`;

const clamp = (n) => Math.min(MAX, Math.max(1, Math.round(Number(n)) || 1));

function clean(value) {
  if (!Array.isArray(value)) return [];
  const merged = new Map();
  for (const item of value) {
    if (!item || typeof item.slug !== "string") continue;
    const options = item.options && typeof item.options === "object" && !Array.isArray(item.options) ? item.options : {};
    const line = { slug: item.slug, options, quantity: clamp(item.quantity) };
    const same = merged.get(lineId(line));
    if (same) same.quantity = clamp(same.quantity + line.quantity);
    else merged.set(lineId(line), line);
  }
  return [...merged.values()];
}

function read() {
  try {
    const text = localStorage.getItem(KEY);
    try { lines = clean(JSON.parse(text ?? "[]")); } catch { lines = []; }
  } catch {
    saved = false; // keep whatever is in memory
  }
}

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
    saved = true;
  } catch {
    saved = false;
  }
  listeners.forEach((fn) => fn());
}

read();
if (typeof window !== "undefined") {
  const refresh = () => { read(); listeners.forEach((fn) => fn()); };
  window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) refresh(); });
  // The back button can bring back an old copy of the page.
  window.addEventListener("pageshow", (e) => { if (e.persisted) refresh(); });
}

export const getLines = () => lines.map((l) => ({ ...l, options: { ...l.options } }));
export const isSaved = () => saved;
export const onChange = (fn) => { listeners.add(fn); };

// Counts only products that still exist and can be ordered.
export const count = (statuses) =>
  lines.reduce((n, l) => (statuses[l.slug] && statuses[l.slug] !== "sold-out" ? n + l.quantity : n), 0);

// Returns true if the 20-per-item limit cut the amount down.
export function add(slug, options, quantity) {
  read();
  const line = { slug, options, quantity: clamp(quantity) };
  const same = lines.find((l) => lineId(l) === lineId(line));
  const wanted = (same?.quantity ?? 0) + line.quantity;
  if (same) same.quantity = clamp(wanted);
  else lines.push(line);
  write();
  return wanted > MAX;
}

export function setQuantity(id, quantity) {
  const line = lines.find((l) => lineId(l) === id);
  if (line) { line.quantity = clamp(quantity); write(); }
}

export function remove(id) {
  const index = lines.findIndex((l) => lineId(l) === id);
  if (index < 0) return null;
  const [line] = lines.splice(index, 1);
  write();
  return { line, index };
}

export function restore({ line, index }) {
  const same = lines.find((l) => lineId(l) === lineId(line));
  if (same) same.quantity = clamp(same.quantity + line.quantity);
  else lines.splice(index, 0, line);
  write();
}

export function clear() { lines = []; write(); }

// Drops lines whose product, or chosen option, is gone. Returns how many went.
export function dropMissing(catalogue) {
  const before = lines.length;
  lines = lines.filter((l) => {
    const product = catalogue[l.slug];
    if (!product) return false;
    if (product.pack) return Object.keys(l.options).length === 1 && isFullPack(l.options[PACK], product.pack);
    return product.options.length === Object.keys(l.options).length &&
      product.options.every((o) => o.values.includes(l.options[o.name]));
  });
  if (lines.length !== before) write();
  return before - lines.length;
}
