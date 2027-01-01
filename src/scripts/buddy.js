// The can holder's show, homepage only: he pushes the logo in, jumps down, swings from the shop button and lands on
// his spot on the banner. His pictures and moves are made in Blender and packed by scripts/pack-buddy.py. The jump and
// the swing are worked out live by stunt.js, because the button and the banner sit in other places on every screen.
// BuddyHead.astro decides whether it may run at all (the class buddy-wait). Every way out of here ends the same:
// the logo home, him on the banner, nothing left over. All of that is also exactly how the page looks without this file.
import { $, $$, el } from "./dom.js";
import { createStunt } from "./stunt.js";
import seat from "../assets/buddy/seat.json";

const files = import.meta.glob("../assets/buddy/*.{webp,json}", { query: "?url&no-inline", import: "default", eager: true });
const file = (name) => files[`../assets/buddy/${name}`];
const REST = Object.keys(files).filter((f) => /\/rest-\d+\.webp$/.test(f)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).map((f) => files[f]);

const PATIENCE = 1200; // ms his first pictures may take. After that the logo just slides in.
const ON_ITS_OWN = 2400; // ms after which the page's own CSS slides the logo in (global.css)
const STUCK = 2500; // ms he may keep running on the spot while the rest of his pictures arrive

const HOP = 0.04; // how much he rises at takeoff, in units. He's at the very top of the page, so more would cut off his head.
const HURRY = 1.28; // on wide screens the long push plays this much faster

const root = document.documentElement;
const logo = $(".site-header .logo-image");
const header = $("[data-header]");
const button = $("[data-hero-button]");
const sign = $("[data-sign]");
const banner = sign && $(".banner", sign);
const spots = sign ? $$("[data-seat]", sign) : []; // the banner's layers without him
const empty = spots.find((node) => node.dataset.seat === "empty");
const LEAN = (seat.lean * Math.PI) / 180;
const mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let settled;
/** Resolves once it's known whether he starts on the banner. print-banner.js waits for it before it shows the sign. */
export const decided = new Promise((done) => { settled = done; });

const load = async (url, signal) => {
  const reply = await fetch(url, { signal });
  if (!reply.ok) throw new Error(`${reply.status} ${url}`);
  return reply;
};
const picture = async (url, signal) => createImageBitmap(await (await load(url, signal)).blob());
const ready = async (src) => { const img = Object.assign(new Image(), { src }); await img.decode(); return img; };
// The layers are <image>s in a drawing, except the one under the printing, which is an ordinary picture.
const fill = async (node) => { const { src } = await ready(node.dataset.src); node.setAttribute(node.localName === "img" ? "src" : "href", src); await node.decode?.(); };
const wait = (ms) => new Promise((done) => { setTimeout(done, Math.max(0, ms)); });
const late = (ms) => wait(ms).then(() => { throw new Error("too late"); });

/* ---------- Where everything is ---------- */

const pageBox = (node) => {
  const r = node.getBoundingClientRect();
  return { left: r.left + scrollX, top: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY, width: r.width, height: r.height };
};
/** Everything he needs to know about the page, in page pixels. The logo's link stays put while the logo itself moves. */
function stage() {
  const home = pageBox(logo.parentElement);
  const art = pageBox(banner);
  const k = art.width / seat.banner[0]; // page pixels per banner pixel
  return { width: root.clientWidth, home, H: home.height, art, button: pageBox(button), spot: { x: art.left + seat.seat[0] * k, y: art.top + seat.seat[1] * k }, seatScale: seat.unit * k };
}
/** The whole jump, from where he stands at the end of "finale" to his saucer. */
function planJump(data, { width, home, H, button: b, spot, seatScale }) {
  const from = { x: home.right + (data.root + data.clips.finale.x.at(-1)) * H, y: home.bottom };
  const where = [from.x, from.y, b.left, b.top, b.right, spot.x, spot.y, seatScale].map(Math.round).join();
  return { where, stunt: createStunt({ from, button: b, seat: spot, scaleFrom: H, scaleTo: seatScale, viewport: { width, height: innerHeight } }, { hop: HOP }) };
}

/* ---------- Before the show ---------- */

const slideIn = () => {
  // If the page's own late slide has already started, it's left alone.
  if ((logo.getAnimations()[0]?.currentTime ?? 0) < ON_ITS_OWN) root.classList.replace("buddy-wait", "buddy-slide");
  const tidy = () => root.classList.remove("buddy-wait", "buddy-slide");
  Promise.all(logo.getAnimations().map((a) => a.finished)).then(tidy, tidy);
};
const headerInView = () => logo.offsetHeight > 0 && header.getBoundingClientRect().top > -20;

async function begin() {
  const since = logo.getAnimations()[0]?.currentTime ?? 0;
  const patience = Math.min(PATIENCE, ON_ITS_OWN - 150 - since);
  const stop = new AbortController();
  const art = { data: null, push: null, rest: null, jump: null };
  const free = () => { stop.abort(); [art.push, ...(art.rest ?? [])].forEach((sheet) => sheet?.close()); art.push = art.rest = null; };
  try {
    if (patience <= 0 || !empty || !button || !REST.length) throw new Error("no time or no art");
    const asked = performance.now();
    const got = Promise.all([load(file("buddy.json"), stop.signal).then((r) => r.json()).then((data) => {
      // Working out the jump takes a moment, so that's done here, while the pictures are still coming in.
      art.jump = planJump(data, stage());
      return data;
    }), picture(file("push.webp"), stop.signal), ...spots.map(fill)]);
    got.then(([, push]) => { if (stop.signal.aborted) push.close(); }, () => {});
    [art.data, art.push] = await Promise.race([got, late(patience)]);
    // On a connection that would leave him running on the spot for ages, it's better not to start at all.
    const speed = performance.getEntriesByName(new URL(file("push.webp"), location.href).href).at(-1);
    const pace = speed?.transferSize ? speed.transferSize / Math.max(1, speed.responseEnd - speed.responseStart) : Infinity; // bytes per ms
    if (art.data.bytes / pace > STUCK + 1500) throw new Error("slow connection");
    if (document.hidden || calm.matches || !headerInView() || $(".menu.is-open")) { root.classList.remove("buddy-wait"); free(); return; }
    console.debug?.("buddy: ready after", Math.round(performance.now() - asked), "ms");
    show(art, stop, free);
  } catch (problem) {
    free();
    if (root.classList.contains("buddy-show")) root.classList.remove("buddy-show"); // the show broke while setting up
    else slideIn();
    console.debug?.("buddy: no show,", problem.message);
  } finally { settled(); }
}

/* ---------- The show ---------- */

function show(art, stop, free) {
  const { clips, fps, stride, gap } = art.data;

  root.classList.replace("buddy-wait", "buddy-show");
  const { width, home, H, art: art1, seatScale, spot } = stage();

  const canvas = el("canvas");
  const ground = el("i"); // his soft shadow on the header
  const layer = el("div", { class: "buddy", "aria-hidden": "true" }, ground, canvas);
  layer.style.height = `${Math.min(document.body.offsetHeight, art1.bottom + H)}px`;
  const pen = canvas.getContext("2d");
  // The canvas is one cell big. CELL: what fits around his origin, in units: left and right, up, down.
  const CELL = { side: 0.85, up: 1.38, down: 1.35 };
  let density = 0; // canvas pixels per unit
  const sharpen = (scale) => {
    density = Math.min(clips.finale.unit, Math.round(scale * devicePixelRatio));
    canvas.width = Math.ceil(2 * CELL.side * density);
    canvas.height = Math.ceil((CELL.up + CELL.down) * density);
    drawn = "";
  };

  /* Drawing him. x, y: where his origin is on the page. */
  let drawn = "";
  const draw = (name, n, x, y, scale, { rot = 0, stretch = 1, tall = 1, snap = false } = {}) => {
    const clip = clips[name];
    const key = `${name}-${n}`;
    if (key !== drawn) {
      drawn = key;
      const [sheet, sx, sy, w, h, ox, oy] = clip.cells[n];
      const k = density / clip.unit;
      const cx = CELL.side * density;
      const cy = CELL.up * density;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.imageSmoothingQuality = "high";
      pen.drawImage(name === "push" ? art.push : art.rest[sheet], sx, sy, w, h, cx + (ox - clip.origin[0]) * k, cy + (oy - clip.origin[1]) * k, w * k, h * k);
    }
    const size = scale / density;
    // Standing still he sits on whole screen pixels, so he stays sharp.
    const whole = (v) => (snap ? Math.round(v * devicePixelRatio) / devicePixelRatio : v);
    const left = whole(x - CELL.side * scale) + CELL.side * scale;
    const top = whole(y - CELL.up * scale) + CELL.up * scale;
    canvas.style.transform = `translate(${left}px, ${top}px) rotate(${rot}rad) scale(${size / Math.sqrt(stretch)}, ${size * stretch * tall}) translate(${-CELL.side * density}px, ${-CELL.up * density}px)`;
  };
  const shade = (wide, dark) => {
    const size = (wide * H) / 200;
    ground.style.transform = `translate(${him.x - size * 100}px, ${home.bottom - size * 18}px) scale(${size})`;
    ground.style.opacity = dark;
  };
  const moveLogo = (x, y, turn) => { logo.style.transform = x || y || turn ? `translate(${x * H}px, ${y * H}px) rotate(${turn}deg)` : ""; };

  /* Reading the lists between two pictures, so he and the logo glide on fast screens. */
  const between = (list, at) => {
    const i = Math.min(Math.floor(at), list.length - 1);
    const a = list[i];
    const b = list[Math.min(i + 1, list.length - 1)];
    return Array.isArray(a) ? a.map((v, k) => mix(v, b[k], at - i)) : mix(a, b, at - i);
  };
  const frames = (name) => clips[name].cells.length;
  const nearest = (name, at) => Math.min(Math.round(at), frames(name) - 1);

  // How many push loops bring the logo in from just past the right edge. He starts partway through one if that's enough.
  const LOOP = frames("push");
  const SNAG = art.data.snag ?? 0; // the picture in "finale" where the logo gets stuck
  const away = (width + 14 - home.left) / H;
  const loops = Math.max(1, Math.ceil((away - gap) / stride));
  const hurry = 1 + (HURRY - 1) * Math.min(1, Math.max(0, (away - 4) / 4));
  const pushing = (at) => {
    const loop = Math.min(Math.floor(at / LOOP), loops - 1);
    const shift = (loops - loop) * stride;
    const f = at - loop * LOOP;
    const [x, y, turn] = between(clips.push.logo, f);
    return { logo: [x + shift + gap, y, turn], x: between(clips.push.x, f) + shift + art.data.root };
  };
  let clock = 0; // in frames, from the start of the act
  while (pushing(clock + 1).logo[0] > away && clock + 1 < loops * LOOP) clock += 1;

  /* The rest of his pictures arrive while he pushes. */
  let failed = false;
  Promise.all(REST.map((url) => picture(url, stop.signal).then((sheet) => { if (stop.signal.aborted) sheet.close(); return sheet; })))
    .then((sheets) => { 
      if (stop.signal.aborted) return;
      art.rest = sheets;
      sheets.forEach((sheet) => pen.drawImage(sheet, 0, 0, 1, 1, 0, 0, 1, 1)); // the browser readies them now, not at the jolt
      drawn = "";
    }, () => { failed = true; });

  /* ---------- The end, whichever way it comes ---------- */
  let over = false;
  let tug = null; // the button's give while he hangs on it
  let blinkSoon = true;
  const watch = new AbortController();
  const clear = () => {
    layer.remove();
    canvas.width = canvas.height = 0; // gives the memory back at once on iPhones
    free();
    for (const node of spots) { node.style.visibility = node.style.opacity = ""; node.removeAttribute("href"); node.removeAttribute("src"); }
    logo.style.transform = logo.style.willChange = sign.style.translate = "";
    for (const node of [logo, sign, ...spots]) if (!node.getAttribute("style")) node.removeAttribute("style");
    root.classList.remove("buddy-show");
    if (blinkSoon) blink();
  };
  // ms: how long the last bit of moving and fading may take. 0 cuts straight to the finished page.
  const finish = (ms = 0) => {
    if (over) return;
    over = true;
    watch.abort();
    stop.abort();
    tug?.cancel();
    if (!ms || document.hidden) return clear();
    const end = { duration: ms, easing: "ease-out", fill: "forwards" };
    const moves = [canvas.animate([{ opacity: 1 }, { opacity: 0 }], end)];
    if (ground.isConnected) moves.push(ground.animate([{ opacity: ground.style.opacity }, { opacity: 0 }], end));
    if (logo.style.transform) moves.push(logo.animate([{ transform: logo.style.transform }, { transform: "none" }], end));
    // Handing over on the spot needs no fade of the empty saucer: he's already drawn over it in the same place.
    if (landed) spots.forEach((node) => { node.style.visibility = ""; });
    else moves.push(...spots.map((node) => node.animate([{ opacity: node.style.opacity || 1 }, { opacity: 0 }], end)));
    const done = () => { clear(); moves.forEach((m) => m.cancel()); };
    Promise.race([Promise.all(moves.map((m) => m.finished)), wait(ms + 400)]).then(done, done);
  };

  // Anything the visitor does that changes the stage ends it kindly.
  const on = (target, name, run) => target.addEventListener(name, run, { signal: watch.signal, passive: true });
  on(window, "resize", () => { if (root.clientWidth !== width) finish(250); }); // a phone's address bar only changes the height
  on($("[data-menu-button]"), "click", () => finish(250));
  on($(".site-header .logo-link"), "focus", () => { if (logo.style.transform) finish(250); });
  on(document, "visibilitychange", () => { if (document.hidden) finish(); });
  on(window, "keydown", (e) => { if (e.key === "Escape") finish(250); }); // anyone can skip it: Escape, or a click or tap anywhere
  on(document, "click", () => finish(250));
  on(window, "pagehide", () => finish());
  on(calm, "change", () => finish());
  on(window, "scroll", () => {
    // What he's busy with has to be in view: the header first, then wherever he is on the way down.
    const out = act === "stunt" ? him.y - scrollY < -0.1 * H || him.y - scrollY - him.scale > innerHeight + 0.5 * H : header.getBoundingClientRect().bottom < 0;
    if (out) finish();
  });
  on(canvas, "contextlost", () => finish());

  /* ---------- Frame by frame ---------- */
  let act = "push";
  let last = 0;
  let stuck = 0;
  let shove = -1; // when his other pictures never come: how far he is with the last bit of pushing
  let { stunt, where } = art.jump;
  let phase = "";
  let phaseStart = 0;
  let landed = false;
  let rested = 0;
  const him = { x: 0, y: home.bottom, scale: H };

  const acts = {
    push(dt) {
      if (shove >= 0) { // no more pictures: he pushes it the last bit home, and fades
        shove = Math.min(1, shove + dt / 0.45);
        clock += dt * fps;
        const left = gap * (1 - shove) ** 2;
        him.x = home.right + (left + art.data.root - gap) * H;
        draw("push", Math.floor(clock) % LOOP, him.x, home.bottom, H);
        moveLogo(left, 0, 0);
        shade(...clips.push.shadow[0]);
        if (shove === 1) finish(250);
        return;
      }
      clock += dt * fps * hurry;
      const end = loops * LOOP;
      if (clock >= end) {
        if (art.rest) { act = "finale"; clock -= end; return acts.finale(0); }
        // Not here yet: the logo snags a moment early and he runs on the spot.
        stuck += dt * 1000;
        if (failed || stuck > STUCK) shove = 0;
      }
      const now = pushing(Math.min(clock, end));
      him.x = home.right + now.x * H;
      draw("push", Math.round(clock) % LOOP, him.x, home.bottom, H);
      moveLogo(...now.logo);
      shade(...between(clips.push.shadow, Math.min(clock, end) % LOOP));
    },
    finale(dt) {
      clock += dt * fps * (clock < SNAG ? hurry : 1); // full speed right up to the jolt
      if (clock >= frames("finale")) return leave();
      him.x = home.right + (art.data.root + between(clips.finale.x, clock)) * H;
      moveLogo(...between(clips.finale.logo, clock));
      shade(...between(clips.finale.shadow, clock));
      draw("finale", nearest("finale", clock), him.x, home.bottom, H, { snap: clock > art.data.home });
    },
    stunt(dt) {
      const now = stunt.step(dt);
      if (now.done) rested += dt; // stunt.js may be done before his landing is
      if (now.phase !== phase) { phase = now.phase; phaseStart = phase === "land" ? stunt.marks.land : now.t; }
      const at = (now.t + rested - phaseStart) * fps;
      const n = frames(phase);
      if (ground.isConnected) { // he's off the ground: it fades where he left it
        ground.style.opacity = clips.finale.shadow.at(-1)[1] * (1 - now.t / 0.16);
        if (now.t > 0.16) ground.remove();
      }
      // His landing knocks the whole banner down a little, and it springs back with him on it.
      const since = now.t + rested - stunt.marks.land;
      const dip = since > 0 && since < 0.8 ? seatScale * 0.055 * (1 - since / 0.8) * Math.exp(-5 * since) * Math.sin(24 * since) : 0;
      sign.style.translate = Math.abs(dip) > 0.02 ? `0 ${dip}px` : "";
      // The clean saucer fades off the one with his shadow as he comes down to it.
      empty.style.opacity = 1 - Math.min(1, Math.max(0, 1 + since / 0.22)) ** 2;
      him.x = now.x; him.y = now.y + dip; him.scale = now.scale;
      if (now.buttonPull) pull(now.buttonPull);
      if (phase === "land" && at >= n) {
        landed = true;
        draw("perch", 0, spot.x, him.y, seatScale, { rot: LEAN, tall: seat.tall });
        if (now.done) finish(200);
        return;
      }
      const duck = phase === "leap" ? 1 - 0.1 * Math.min(1, now.t / 0.05, Math.max(0, (0.3 - now.t) / 0.15)) : 1; // stretched out he's taller than the header
      const [nudgeX, nudgeY] = join(now.t);
      // The banner is seen a little from above and from the side, so landing he takes on its angle.
      const settle = phase === "land" ? Math.min(1, since / 0.4) ** 2 * (3 - 2 * Math.min(1, since / 0.4)) : 0;
      draw(phase, pose(now, at), now.x + nudgeX, him.y + nudgeY, now.scale, { rot: now.rot + LEAN * settle, stretch: now.stretch, tall: (1 + (seat.tall - 1) * settle) * duck });
    },
  };

  // Which picture fits this moment of the jump. Hanging, it goes by how far his legs trail behind. Flying to the banner,
  // by how much of the way is done. Otherwise by time. at: pictures since this part began.
  function pose(now, at) {
    const n = frames(now.phase);
    if (now.phase === "swing") return Math.round(((now.lag + 1) / 2) * (n - 1));
    if (clips[now.phase].progress) return Math.round(Math.min(1, at / fps / (stunt.marks.land - (stunt.marks.release ?? 0.3))) * (n - 1));
    return now.phase === "air" || now.phase === "fly" ? Math.round(at) % n : nearest(now.phase, at);
  }
  // His hand isn't in quite the same place in the flying and the hanging pictures. So just before the catch he's drawn a
  // little towards where he'll hang, and just after letting go a little towards where he hung: no jump between the two.
  let joins = [];
  const EASE = 0.13; // seconds
  function planJoins() {
    const { catch: caught, release } = stunt.marks;
    joins = [];
    if (!caught) return;
    const middle = (t, before) => {
      const q = stunt.sample(t);
      const [x, y] = clips[q.phase].mid[pose(q, before * fps)];
      const [a, b] = [(x * q.scale) / Math.sqrt(q.stretch), y * q.scale * q.stretch];
      return [q.x + a * Math.cos(q.rot) - b * Math.sin(q.rot), q.y + a * Math.sin(q.rot) + b * Math.cos(q.rot)];
    };
    const gap = (from, to) => to.map((v, i) => v - from[i]);
    joins = [[caught, -1, gap(middle(caught - 0.004, caught - 0.304), middle(caught + 0.004, 0))], [release, 1, gap(middle(release + 0.004, 0), middle(release - 0.004, 0))]];
  }
  function join(t) {
    for (const [when, side, by] of joins) {
      const u = 1 - ((t - when) * side) / EASE;
      if (u >= 0 && u <= 1) return by.map((v) => v * u * u * (3 - 2 * u));
    }
    return [0, 0];
  }

  function leave() {
    moveLogo(0, 0, 0);
    logo.style.willChange = "auto";
    act = "stunt";
    sharpen(Math.max(H, seatScale));
    Object.assign(spot, checkJump());
    planJoins();
    acts.stunt(0);
  }

  // The words' own font may have arrived since the jump was planned, and moved the button or the banner.
  function checkJump() {
    const now = stage();
    const again = [him.x, home.bottom, now.button.left, now.button.top, now.button.right, now.spot.x, now.spot.y, now.seatScale].map(Math.round).join();
    if (again !== where) ({ stunt, where } = planJump(art.data, now));
    return now.spot;
  }

  // The button gives a little under his weight. It's added to the button's own hover and swing, so those keep working.
  function pull({ x, y, rot }) {
    const still = Math.abs(x) + Math.abs(y) + Math.abs(rot) * 100 < 0.02;
    if (still && !tug) return;
    const to = { transform: `translate(${x}px, ${y}px) rotate(${rot}rad)` };
    if (!tug) { tug = button.animate([to, to], { duration: 1, fill: "both", composite: "add" }); tug.pause(); }
    else tug.effect.setKeyframes([to, to]);
  }

  const frame = (now) => {
    if (over) return;
    try {
      acts[act](last ? Math.min(0.1, Math.max(0, now - last) / 1000) : 0); // after a hiccup he goes on from where he was
      last = now;
      if (!over) requestAnimationFrame(frame);
    } catch (problem) { console.debug?.("buddy:", problem); finish(); }
  };

  try {
    sharpen(H);
    acts.push(0); // in place before the first paint
    document.body.append(layer);
    spots.forEach((node) => { node.style.visibility = "visible"; });
    requestAnimationFrame(frame);
    setTimeout(finish, 25_000, 0); // whatever happens, it ends
  } catch (problem) { blinkSoon = false; finish(); throw problem; }
}

/* ---------- Living on the banner ---------- */

// He blinks now and then. Only his eyes are drawn, over the banner's own picture of him.
let blinking = false;
async function blink() {
  if (blinking || calm.matches || navigator.connection?.saveData || !sign || !file("blink.webp")) return;
  blinking = true;
  try {
    const [data, { src }] = await Promise.all([load(file("buddy.json")).then((r) => r.json()), ready(file("blink.webp"))]);
    const { n, box: [x, y, w, h] } = data.blink; // in banner pixels
    const make = (name, props) => { const node = document.createElementNS("http://www.w3.org/2000/svg", name); for (const key in props) node.setAttribute(key, props[key]); return node; };
    const lids = make("image", { href: src, width: n * w, height: h, preserveAspectRatio: "none" }); // all the pictures side by side
    const view = make("svg", { x, y, width: w, height: h, viewBox: `0 0 ${w} ${h}`, visibility: "hidden", "data-blink": "" });
    view.append(lids);
    $("[data-seat-layers]", sign).append(view);
    let seen = false;
    let timer = 0;
    let left = 12; // then he rests: nothing on the page moves forever
    const show = (i) => { view.setAttribute("visibility", i < n ? "visible" : "hidden"); if (i < n) lids.setAttribute("x", -i * w); };
    const once = (then) => { let i = 0; const step = () => { show(i); if (i++ < n) timer = setTimeout(step, 1000 / 24); else then(); }; step(); };
    const plan = () => { clearTimeout(timer); show(n); if (seen && left-- > 0 && !document.hidden && !calm.matches) timer = setTimeout(() => once(Math.random() < 0.15 ? () => { timer = setTimeout(once, 110, plan); } : plan), 2400 + Math.random() * 4200); };
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; plan(); }, { threshold: 0.3 }).observe(sign);
    document.addEventListener("visibilitychange", plan);
    calm.addEventListener("change", plan);
  } catch { /* he just doesn't blink */ }
}

const go = () => begin().then(() => { if (!root.classList.contains("buddy-show")) later(); });
if (root.classList.contains("buddy-wait") && logo) go();
else if (root.classList.contains("buddy-later") && logo) document.addEventListener("buddy-go", go, { once: true });
else { settled(); later(); }
function later() {
  const go = () => (window.requestIdleCallback ?? setTimeout)(() => blink());
  if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
}
