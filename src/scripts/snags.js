// What the filament can catch on, and how each of those things moves when it's pulled.
// The strand (filament.js) asks for things() and reports its pulls with tug() and snap(). While its loop runs it calls
// frame() every time, so things let go of can swing home, and it keeps the loop running while active().
// Nothing here runs until things() is first asked for, so phones and reduced motion never pay for it.

const TOP = "[data-sign], .sticky-bar, .skip, .sr, dialog, [aria-hidden=true]"; // never a thing, nor anything in it
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// How hard each kind grips, and how it moves. far: most pixels it shifts. turn: most degrees it tilts.
// speed: swings per second. damp: how fast the swing dies (1 = no swing at all).
const KINDS = {
  photo: { hold: 0.95, far: 5, turn: 2, speed: 1.9, damp: 0.2 },
  button: { hold: 0.75, far: 3, turn: 2.2, speed: 3, damp: 0.22 },
  logo: { hold: 0.65, far: 3, turn: 3, speed: 2.2, damp: 0.2 },
  heading: { hold: 0.4, far: 4, turn: 2, speed: 3.2, damp: 0.2 },
  link: { hold: 0.25, far: 2, turn: 0, speed: 3.6, damp: 0.35 },
  text: { hold: 0.18, far: 1.6, turn: 0, speed: 3.6, damp: 0.45 },
};

let list = null; // the things, in page pixels. A new array each time they're measured again.
let byId = new Map();
const names = new WeakMap(); // element to a short name that stays the same between measurements
let named = 0;
const name = (el) => names.get(el) ?? (names.set(el, `t${++named}`), names.get(el));

/* ---------- Finding and measuring ---------- */

const pen = document.createElement("canvas").getContext("2d");
let inks = new Map();
// Where the ink of some letters really is, measured from the baseline. A font's own line box is much taller.
function ink(css, letters) {
  const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const key = `${font}|${css.letterSpacing}|${letters}`;
  if (!inks.has(key)) {
    pen.font = font;
    if ("letterSpacing" in pen) pen.letterSpacing = css.letterSpacing === "normal" ? "0px" : css.letterSpacing;
    const m = pen.measureText(letters);
    inks.set(key, { line: Math.round(m.fontBoundingBoxAscent), up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent, left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight });
  }
  return inks.get(key);
}

const range = document.createRange();
function textNodes(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const found = [];
  while (walk.nextNode()) if (walk.currentNode.data.trim() && !walk.currentNode.parentElement.closest(".sr")) found.push(walk.currentNode);
  return found;
}

// One box per word, hugging the letters.
function words(el) {
  return textNodes(el).flatMap((node) => [...node.data.matchAll(/\S+/g)].map(({ 0: word, index }) => {
    range.setStart(node, index);
    range.setEnd(node, index + word.length);
    const r = range.getClientRects()[0];
    if (!r) return null;
    const i = ink(getComputedStyle(node.parentElement), word);
    const base = r.top + i.line;
    return { base, x: r.left - i.left, y: base - i.up, w: i.left + i.right, h: i.up + i.down };
  })).filter(Boolean);
}

// One box per line of text, hugging the letters.
function lines(el) {
  const rows = [];
  for (const node of textNodes(el)) {
    const i = ink(getComputedStyle(node.parentElement), node.data.length < 12 ? node.data.trim() : "dxp"); // short ones by their own letters
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 2) continue;
      const base = r.top + i.line;
      const row = rows.find((o) => Math.abs(o.base - base) < 8);
      if (!row) rows.push({ base, x: r.left, y: base - i.up, right: r.right, bottom: base + i.down });
      else { row.x = Math.min(row.x, r.left); row.right = Math.max(row.right, r.right); row.y = Math.min(row.y, base - i.up); row.bottom = Math.max(row.bottom, base + i.down); }
    }
  }
  return rows.map(({ x, y, right, bottom }) => ({ x, y, w: right - x, h: bottom - y }));
}

const union = (a, b) => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

// An element's box as it sits without any hover lean or swing.
function box(el) {
  const css = getComputedStyle(el);
  if (css.transform === "none" && css.rotate === "none" && css.translate === "none") {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  let x = -scrollX;
  let y = -scrollY;
  for (let o = el; o; o = o.offsetParent) { x += o.offsetLeft + (o === el ? 0 : o.clientLeft); y += o.offsetTop + (o === el ? 0 : o.clientTop); }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

// Anything that stays put while the page scrolls would drag the strand along, so it's left out.
const pinned = (el) => { for (let o = el; o; o = o.parentElement) if (/fixed|sticky/.test(getComputedStyle(o).position)) return true; return false; };

function measure() {
  // Any pull that's on right now is taken off for the measuring, then put straight back. Nothing is drawn in between.
  const pulled = [...moving.values()];
  pulled.forEach((m) => { m.el.style.translate = m.el.style.rotate = ""; });
  const found = [];
  byId = new Map();
  const add = (el, kind, boxes, corner) => boxes.forEach((b, n) => {
    if (b.w < 10 || b.h < 6 || b.x + b.w < 0 || b.y + scrollY + b.h < 0) return;
    // A thing that's mostly inside one already found is the same thing.
    if (found.some((f) => {
      const w = Math.min(f.x + f.w, b.x + scrollX + b.w) - Math.max(f.x, b.x + scrollX);
      const h = Math.min(f.y + f.h, b.y + scrollY + b.h) - Math.max(f.y, b.y + scrollY);
      return w > 0 && h > 0 && w * h > 0.5 * b.w * b.h;
    })) return;
    const id = `${name(el)}-${n}`;
    const thing = { id, el, kind, x: b.x + scrollX, y: b.y + scrollY, w: b.w, h: b.h, r: Math.min(corner ?? b.h * 0.35, b.w / 2, b.h / 2), hold: KINDS[kind].hold };
    byId.set(id, { thing, n });
    found.push(thing);
  });
  const each = (selector, run) => document.querySelectorAll(selector).forEach((el) => {
    if (!el.closest(TOP) && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !pinned(el)) run(el);
  });
  const lip = (el, h) => { const b = box(el); return [{ ...b, h: b.h + h }]; };

  each(".frame, .photo:not(.frame .photo)", (el) => add(el, "photo", [box(el)], parseFloat(getComputedStyle(el).borderTopWidth) || 20));
  // The gift box's bow: just its loops. The tails are too thin to catch on. Its transform is what puts it in place.
  each(".bow", (el) => { const b = el.getBoundingClientRect(); add(el, "photo", [{ x: b.left + b.width * 0.16, y: b.top, w: b.width * 0.69, h: b.height * 0.7 }], 36); });
  each(".button", (el) => add(el, "button", lip(el, 6), 99)); // 6: its raised edge
  each(".faq details", (el) => add(el, "button", lip(el, 4), 24));
  each(".logo-link", (el) => add(el, "logo", [box(el)], 999));
  each("h1, h2, h3", (el) => add(el, "heading", words(el)));
  each("a:not(.button, .logo-link, :has(h1, h2, h3, p, .frame))", (el) => {
    const icon = el.querySelector(".icon");
    add(el, "link", icon ? [lines(el).reduce(union, box(icon))] : lines(el));
  });
  each("p, .card-price, .tag", (el) => add(el, "text", lines(el)));

  pulled.forEach(paint);
  // Headings at rest may wrap differently now, so they're split afresh next time.
  for (const [heading, s] of split) if (!s?.on) split.delete(heading);
  list = found;
}

let waiting = 0;
const again = () => { waiting ||= requestAnimationFrame(() => { waiting = 0; measure(); }); };
function watch() {
  addEventListener("load", again);
  addEventListener("resize", again, { passive: true });
  document.fonts.ready.then(() => { inks = new Map(); again(); });
  new ResizeObserver(again).observe(document.body);
  document.addEventListener("load", (e) => { if (e.target.localName === "img") (window.requestIdleCallback ?? setTimeout)(again); }, true); // photos load mid-scroll, so this waits for a quiet moment
}

/** Everything the strand can catch on, in page pixels. The same array until something changes, then a new one. */
export function things() {
  if (!list) { measure(); watch(); }
  return list;
}

/* ---------- Moving ---------- */

const moving = new Map(); // element to its little spring
const AXES = ["x", "y", "a"]; // across, down, angle

// While a script heading is being pulled, each of its words sits in its own span, so one can move alone. Once they're
// all home it's plain text again. If the spans would shift any letter, the heading moves in one piece instead.
const split = new Map(); // heading to { old: its own text, spans, parts, on }, or null when it can't be split
function wordsOf(heading) {
  let s = split.get(heading);
  if (s === undefined) {
    const old = [...heading.childNodes];
    if (old.some((n) => n.nodeType !== 3)) { split.set(heading, null); return null; }
    const before = words(heading);
    const spans = [];
    const parts = heading.textContent.split(/(\s+)/).filter(Boolean).map((part) => {
      if (!part.trim()) return document.createTextNode(part);
      const span = Object.assign(document.createElement("span"), { textContent: part });
      span.style.display = "inline-block";
      spans.push(span);
      return span;
    });
    heading.replaceChildren(...parts);
    // The font tucks some letters closer to a following space, which a span loses. A tiny margin puts that back.
    let after = words(heading);
    spans.forEach((span, i) => {
      if (before[i + 1]?.base !== before[i].base) return;
      const off = before[i + 1].x - before[i].x - (after[i + 1].x - after[i].x);
      if (off) span.style.marginRight = `${off}px`;
    });
    after = words(heading);
    s = { old, parts, spans, on: true };
    if (after.some((b, i) => Math.abs(b.x - before[i].x) + Math.abs(b.y - before[i].y) > 0.1)) { heading.replaceChildren(...old); s = null; }
    split.set(heading, s);
  }
  if (s && !s.on) { heading.replaceChildren(...s.parts); s.on = true; }
  return s?.spans;
}
function join() {
  for (const [heading, s] of split) if (s?.on && !s.spans.some((el) => moving.has(el))) { heading.replaceChildren(...s.old); s.on = false; }
}

function spring(id) {
  const { thing, n } = byId.get(id) ?? {};
  if (!thing) return null;
  // Links and small headings move whole: their underline has to stay in one piece.
  const el = (thing.kind === "heading" && thing.el.matches("h1, h2") && wordsOf(thing.el)?.[n]) || thing.el;
  let m = moving.get(el);
  if (!m) {
    const kind = KINDS[thing.kind];
    const half = Math.max(el.offsetWidth, thing.w) / 2;
    m = {
      el, kind, half, link: el.closest("a, button, details") ?? el,
      turn: Math.min(kind.turn, (kind.far / half) * 57), // wide things tilt less, so their ends don't swing far
      x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, // where it is, and how fast it's going
      fx: 0, fy: 0, fa: 0, gx: 0, gy: 0, ga: 0, // this frame's pulls, and where they're taking it
      near: 0, busy: true, // near: 1 when the pointer is on it
    };
    moving.set(el, m);
    if (thing.kind === "photo") el.style.willChange = "translate, rotate";
    // The button's own swing (global.css) adds to this one instead of replacing it.
    if (thing.kind === "button") { el.style.animationComposition = "add"; el.style.transformOrigin = "50% 0"; }
  }
  return { m, thing };
}

function paint(m) {
  // With the pointer on it, no part of it moves more than about 3 pixels, so what you're about to click stays put.
  const most = Math.hypot(m.x, m.y) + (Math.abs(m.a) / 57) * m.half;
  const s = 1 - m.near * (1 - Math.min(1, 2.7 / (most || 1)));
  // Text that's held still sits on whole pixels, so it stays sharp.
  const at = (n) => (m.busy || m.turn ? (n * s).toFixed(2) : Math.round(n * s * devicePixelRatio) / devicePixelRatio);
  m.el.style.translate = `${at(m.x)}px ${at(m.y)}px`;
  if (m.turn) m.el.style.rotate = `${(m.a * s).toFixed(3)}deg`;
}

function rest(m) {
  for (const p of ["translate", "rotate", "will-change", "animation-composition", "transform-origin"]) m.el.style.removeProperty(p);
  if (!m.el.getAttribute("style")) m.el.removeAttribute("style");
  moving.delete(m.el);
  join();
}

/** Call every frame a thing is pulled. fx, fy: which way and how hard, 0 to 1. x, y: where, in page pixels. */
export function tug(id, fx, fy, x, y) {
  const { m, thing: t } = spring(id) ?? {};
  if (!m || !Number.isFinite(fx + fy + x + y)) return;
  m.fx += fx; m.fy += fy;
  // Pulling down on the right end tilts it that way, like a sign on a nail.
  m.fa += clamp(((x - t.x) / t.w) * 2 - 1, -1, 1) * fy - clamp(((y - t.y) / t.h) * 2 - 1, -1, 1) * fx * 0.6;
}

/** The strand just slipped off: a small bounce, away from where it was touching. */
export function snap(id, x, y) {
  const { m, thing: t } = spring(id) ?? {};
  if (!m || !Number.isFinite(x + y)) return;
  const across = clamp(((x - t.x) / t.w) * 2 - 1, -1, 1);
  const down = clamp(((y - t.y) / t.h) * 2 - 1, -1, 1);
  const kick = m.kind.speed * 2 * Math.PI * 0.8;
  m.vx -= across * m.kind.far * kick * 0.5;
  m.vy -= (Math.sign(down) || 1) * m.kind.far * kick;
  m.va += (Math.abs(across) > 0.1 ? -across * Math.sign(down || 1) : 0.4) * m.turn * kick;
  m.busy = true;
}

// Where this frame's pulls would take it.
function goal(m) {
  const size = Math.max(1, Math.hypot(m.fx, m.fy));
  return { x: (m.fx / size) * m.kind.far, y: (m.fy / size) * m.kind.far, a: clamp(m.fa, -1, 1) * m.turn };
}

/** Is anything still moving? A thing that's held steady doesn't count. */
export function active() {
  for (const m of moving.values()) {
    if (m.busy) return true;
    if (m.fx || m.fy) { const g = goal(m); if (AXES.some((k) => Math.abs(g[k] - m[`g${k}`]) > 0.15)) return true; }
  }
  return false;
}

/** Moves everything on by dt seconds. */
export function frame(dt) {
  const time = clamp(dt || 0, 0, 0.05);
  const steps = Math.ceil(time * 240);
  const h = time / (steps || 1);
  for (const m of moving.values()) {
    const g = goal(m);
    m.fx = m.fy = m.fa = 0;
    const w = m.kind.speed * 2 * Math.PI;
    for (let i = 0; i < steps; i++) for (const k of AXES) {
      m[`g${k}`] += (g[k] - m[`g${k}`]) * Math.min(1, h * 30); // evens out a nervous pull
      m[`v${k}`] += ((m[`g${k}`] - m[k]) * w * w - 2 * m.kind.damp * w * m[`v${k}`]) * h;
      m[k] += m[`v${k}`] * h;
    }
    const on = m.link.matches(":hover") ? 1 : 0;
    m.near += (on - m.near) * Math.min(1, time * 14);
    const drift = AXES.reduce((sum, k) => sum + Math.abs(g[k] - m[k]) + Math.abs(m[`v${k}`]) / w, 0);
    m.busy = drift > 0.12 || Math.abs(on - m.near) > 0.05;
    if (!m.busy && !g.x && !g.y && !g.a) rest(m); else paint(m);
  }
}
