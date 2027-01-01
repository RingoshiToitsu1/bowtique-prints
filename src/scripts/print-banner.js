// 3D prints the words on the banner when the page opens. About two and a half seconds, once.
import { $, $$ } from "./dom.js";
import { decided } from "./buddy.js";

const sign = $("[data-sign]");
const print = sign && $("[data-print]", sign);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const finish = () => { sign.classList.add("is-ready", "is-done"); print?.remove(); };
// The printed layers melt into the real, finished banner underneath.
const settle = () => {
  sign.classList.add("is-done");
  print.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: "ease-out", fill: "forwards" }).finished.then(finish, finish);
};

// Where each line of words sits inside the printed area, as fractions of its width and height.
const LINES = [
  { left: 0.0, right: 0.99, top: 0.12, bottom: 0.44 },
  { left: 0.05, right: 0.94, top: 0.52, bottom: 0.84 },
];
// layer: which picture is being printed. The nozzle runs right on one line and back left on the next, like a real printer.
const PASSES = [
  { layer: 1, line: 0, back: false, ms: 420 },
  { layer: 2, line: 1, back: true, ms: 420 },
  { layer: 3, line: 0, back: false, ms: 640 },
  { layer: 4, line: 1, back: true, ms: 640 },
];
const MOVE = 90; // time to hop between passes
const LOOPS = 9; // how many times the nozzle dips along each line

async function run() {
  const layers = $$("[data-layer]", print);
  const nozzle = $("[data-nozzle]", print);
  try {
    const strand = $$(".strand image", sign).map((part) => Object.assign(new Image(), { src: part.getAttribute("href") }));
    await Promise.all([...layers, nozzle, $(".blank-shadow", print), $(".banner", sign), ...strand].map((img) => img.decode()));
    await decided; // whether the can holder starts on the banner or still has to get there. About a second at most.
  } catch { finish(); return; }

  layers.slice(1).forEach((l) => { l.style.clipPath = "inset(0 100% 0 0)"; });
  const place = (x, y, opacity = 1) => {
    nozzle.style.transform = `translate(${x * print.offsetWidth}px, ${y * print.offsetHeight}px) translate(-50%, -100%)`;
    nozzle.style.opacity = opacity;
  };
  place(0, -0.3, 0);
  sign.classList.add("is-ready");

  const start = performance.now() + 350;
  const frame = (now) => {
    let t = now - start;
    if (t < 0) { place(0, -0.3 + 0.42 * (1 + t / 350), Math.min(1, 1 + t / 350)); return requestAnimationFrame(frame); }
    for (const p of PASSES) {
      const { left, right, top, bottom } = LINES[p.line];
      const layer = layers[p.layer];
      if (t < p.ms) {
        const done = p.back ? 1 - t / p.ms : t / p.ms;
        const x = left + (right - left) * done;
        layer.style.clipPath = p.back ? `inset(0 0 0 ${x * 100}%)` : `inset(0 ${(1 - x) * 100}% 0 0)`;
        place(x, top + (bottom - top) * (0.5 + 0.5 * Math.sin((t / p.ms) * LOOPS * 2 * Math.PI)));
        return requestAnimationFrame(frame);
      }
      layer.style.clipPath = "none";
      t -= p.ms;
      if (t < MOVE) { place(p.back ? left : right, (top + bottom) / 2 + (p.back ? -0.36 : 0.36) * (t / MOVE)); return requestAnimationFrame(frame); }
      t -= MOVE;
    }
    if (t < 260) { place(0.05, 0.3 - 0.8 * (t / 260), 1 - t / 260); return requestAnimationFrame(frame); }
    settle();
  };
  requestAnimationFrame(frame);
}

if (print) {
  // Opened in the background with the can holder's show still to come: the printing waits for it (BuddyHead.astro).
  if (!calm && document.documentElement.classList.contains("buddy-later")) document.addEventListener("buddy-go", run, { once: true });
  else if (calm || document.hidden) finish();
  else run();
}

// The sign leans a little toward the mouse, so its depth shows. Mouse only.
if (sign && !calm && matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const area = sign.parentElement;
  area.addEventListener("pointermove", (e) => {
    const r = area.getBoundingClientRect();
    sign.style.setProperty("--lean-y", `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
    sign.style.setProperty("--lean-x", `${(0.5 - (e.clientY - r.top) / r.height) * 12}deg`);
  });
  area.addEventListener("pointerleave", () => { sign.style.removeProperty("--lean-x"); sign.style.removeProperty("--lean-y"); });
}
