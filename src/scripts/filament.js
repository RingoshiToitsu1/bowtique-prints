// Homepage, mouse only: the strand from the banner's nozzle follows the mouse, and the pointer is its tip.
// The pointer itself is a real cursor picture (see "Filament" in global.css), so clicks stay exact.
// Touch screens, keyboards and people who ask for less motion keep the ordinary page.
import { $ } from "./dom.js";

const sign = $("[data-sign]");
const nozzle = $("[data-nozzle-tip]");
const wanted = nozzle && matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;

const LINKS = 26; // pieces in the strand
const STEP = 1 / 120; // seconds per physics step
const GRAVITY = 2600;
const DRAG = 0.972;
const REST = 70; // how much hangs out of the nozzle when the mouse is away

function start() {
  const root = document.documentElement;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "filament-strand");
  svg.setAttribute("aria-hidden", "true");
  const paths = ["shadow", "edge", "body", "round", "shine"].map((name) => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("class", `strand-${name}`);
    svg.append(path);
    return path;
  });
  const ball = document.createElementNS(NS, "circle");
  ball.setAttribute("r", "6");
  ball.setAttribute("class", "filament-end");
  svg.append(ball);

  const from = () => { const r = nozzle.getBoundingClientRect(); return { x: r.left, y: r.top }; };
  let top = from();
  const dots = Array.from({ length: LINKS + 1 }, (_, i) => ({ x: top.x, y: top.y + i, px: top.x, py: top.y + i }));
  const end = dots[LINKS];
  const mouse = { x: 0, y: 0 };
  let held = false; // is the mouse holding the end?
  let reach = 0; // 0 to 1: how far the end has travelled from where it was to the mouse
  let grab = { x: 0, y: 0 };
  let length = 10;
  let running = false;
  let last = 0;
  let spare = 0;
  let calm = 0;

  function step() {
    top = from();
    if (held) {
      reach = Math.min(1, reach + STEP / 0.4);
      const e = 1 - (1 - reach) ** 3;
      end.x = grab.x + (mouse.x - grab.x) * e;
      end.y = grab.y + (mouse.y - grab.y) * e;
    }
    // The nozzle feeds out what's needed, plus a little slack so it droops.
    const far = Math.hypot(end.x - top.x, end.y - top.y);
    const want = held ? far * 1.03 + Math.min(70, 8 + far * 0.12) : REST;
    length += (want - length) * (want > length ? 0.2 : 0.05);
    if (held && length < far * 1.01) length = far * 1.01;
    const piece = length / LINKS;

    for (let i = 1; i <= LINKS; i++) {
      const d = dots[i];
      if (i === LINKS && held) { d.px = d.x; d.py = d.y; continue; }
      const vx = (d.x - d.px) * DRAG;
      const vy = (d.y - d.py) * DRAG;
      d.px = d.x; d.py = d.y;
      d.x += vx; d.y += vy + GRAVITY * STEP * STEP;
    }
    // Filament is springy, so it bends in curves and never folds.
    for (const [apart, stiff] of [[2, 0.5], [4, 0.35], [7, 0.2]]) {
      const open = piece * apart * 0.93;
      for (let i = 0; i + apart <= LINKS; i++) {
        const a = dots[i];
        const b = dots[i + apart];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 0.001;
        if (gap >= open) continue;
        const push = ((open - gap) / gap) * stiff * 0.5;
        if (i) { a.x -= dx * push; a.y -= dy * push; }
        if (!(held && i + apart === LINKS)) { b.x += dx * push; b.y += dy * push; }
      }
    }
    for (let n = 0; n < 24; n++) {
      dots[0].x = top.x; dots[0].y = top.y;
      for (let i = 0; i < LINKS; i++) {
        const a = dots[i];
        const b = dots[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 0.001;
        const pull = (gap - piece) / gap;
        const aFixed = i === 0;
        const bFixed = held && i + 1 === LINKS;
        if (aFixed && bFixed) continue;
        const share = aFixed || bFixed ? 1 : 0.5;
        if (!aFixed) { a.x += dx * pull * share; a.y += dy * pull * share; }
        if (!bFixed) { b.x -= dx * pull * share; b.y -= dy * pull * share; }
      }
    }
  }

  function draw() {
    const f = (n) => n.toFixed(1);
    // Leaves the nozzle pointing straight down, then curves through the middle of each piece.
    let d = `M${f(top.x)} ${f(top.y - 2)}`;
    for (let i = 1; i < LINKS; i++) d += `Q${f(dots[i].x)} ${f(dots[i].y)} ${f((dots[i].x + dots[i + 1].x) / 2)} ${f((dots[i].y + dots[i + 1].y) / 2)}`;
    d += `L${f(end.x)} ${f(end.y)}`;
    paths.forEach((p) => p.setAttribute("d", d));
    ball.setAttribute("cx", f(end.x));
    ball.setAttribute("cy", f(end.y));
    // While the mouse has it, the real pointer is the tip.
    ball.style.opacity = held && reach === 1 ? 0 : 1;
  }

  function frame(now) {
    const before = dots.map((d) => d.x + d.y);
    spare += Math.min(0.05, (now - last) / 1000);
    last = now;
    while (spare >= STEP) { step(); spare -= STEP; }
    if (held && reach === 1) { end.x = mouse.x; end.y = mouse.y; }
    draw();
    // Rest once nothing has moved for a while, so an idle page does no work.
    const moved = dots.some((d, i) => Math.abs(d.x + d.y - before[i]) > 0.04);
    calm = moved ? 0 : calm + 1;
    if (calm < 40) requestAnimationFrame(frame);
    else running = false;
  }
  function wake() {
    calm = 0;
    if (running || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function follow(e) {
    if (e.pointerType !== "mouse") return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (!held) { held = true; reach = 0; grab = { x: end.x, y: end.y }; }
    wake();
  }
  document.body.append(svg);
  root.classList.add("has-filament");
  addEventListener("pointermove", follow, { passive: true });
  root.addEventListener("pointerleave", () => { held = false; wake(); });
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", wake);
  document.addEventListener("visibilitychange", wake);
  return follow;
}

if (wanted) {
  // Wait for the banner to finish printing, then for the mouse to move.
  let follow = null;
  addEventListener("pointermove", function first(e) {
    if (e.pointerType !== "mouse" || !sign.classList.contains("is-done")) return;
    removeEventListener("pointermove", first);
    follow = start();
    follow(e);
  }, { passive: true });
}
