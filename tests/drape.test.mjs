// Checks the filament's physics without a browser: node tests/drape.test.mjs
import { drape } from "../src/scripts/drape.js";

const box = (id, kind, x, y, w, h, r, hold) => ({ id, kind, x, y, w, h, r, hold });
const page = (s = 1) => {
  const list = [box("button", "button", 160 * s, 420, 200, 52, 26, 0.75)];
  for (let i = 0; i < 4; i++) list.push(box(`photo${i}`, "photo", (100 + i * 280) * s, 900, 256 * s, 256 * s, 18, 0.95));
  for (let i = 0; i < 5; i++) list.push(box(`word${i}`, "heading", (100 + i * 130) * s, 820, 118 * s, 34, 4, 0.4));
  for (let i = 0; i < 12; i++) list.push(box(`line${i}`, "text", 500 * s, 1400 + i * 28, (520 - (i % 4) * 60) * s, 18, 3, 0.2));
  for (let i = 0; i < 3; i++) list.push(box(`low${i}`, "photo", (150 + i * 350) * s, 2100, 300, 220, 18, 0.95));
  return list;
};
let seed = 7;
const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const NOZZLE = [640, 300];
let failed = 0;
let spent = 0;
let frames = 0;
let slowest = 0;
const make = (at = [640, 380], s = 1) => {
  const d = drape();
  d.things(page(s), 3.5);
  d.set(Array.from({ length: 12 }, (_, i) => ({ x: NOZZLE[0] + ((at[0] - NOZZLE[0]) * i) / 11, y: NOZZLE[1] + ((at[1] - NOZZLE[1]) * i) / 11 })), 3.5);
  d.at = [...at];
  d.worst = 0;
  d.go = (x, y) => {
    d.at = [x, y];
    const t = performance.now();
    const busy = d.frame(1 / 60, ...NOZZLE, x, y);
    const took = performance.now() - t;
    spent += took; frames++; slowest = Math.max(slowest, took);
    return busy;
  };
  d.to = (x, y, speed = 20) => {
    const [a, b] = d.at;
    const k = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / speed));
    for (let i = 1; i <= k; i++) { d.go(a + ((x - a) * i) / k, b + ((y - b) * i) / k); check(d); }
  };
  d.rest = (k = 60) => { let busy; for (let i = 0; i < k; i++) { busy = d.go(...d.at); check(d); } return busy; };
  return d;
};
// Every frame: real numbers, the end on the mouse, no spike, and nothing deep inside a big thing without a reason.
function check(d) {
  let bad = "";
  for (let i = 0; i < d.n; i++) if (!Number.isFinite(d.x[i] + d.y[i])) bad = "not a number";
  if (d.x[d.n - 1] !== d.at[0] || d.y[d.n - 1] !== d.at[1]) bad = "end not on the mouse";
  let longest = 0;
  for (let i = 1; i < d.n; i++) longest = Math.max(longest, Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]));
  if (longest > 60) bad = `stretched ${longest.toFixed(0)}`;
  d.boxes.forEach((b, k) => {
    if (b.off || !b.big) return;
    for (let i = 1; i < d.n - 1; i++) if (d.over[i] !== k && d.depth(b, d.x[i], d.y[i]) < -9) bad = `inside ${b.id} by ${-d.depth(b, d.x[i], d.y[i]).toFixed(0)}`;
  });
  // Anything still sliding off a photo has to get there soon.
  const sliding = d.boxes.some((b, k) => k !== d.inside && Array.from(d.over.slice(0, d.n)).includes(k));
  d.worst = sliding ? d.worst + 1 : 0;
  if (d.worst > 60) bad = "stuck on a photo";
  if (bad) throw new Error(bad);
}
const sag = (d) => d.long / Math.hypot(d.x[d.n - 1] - d.x[0], d.y[d.n - 1] - d.y[0]);
function test(name, run) {
  try { console.log("ok  ", name, run() ?? ""); } catch (e) { failed++; console.log("FAIL", name, e.message); }
}
const need = (yes, what) => { if (!yes) throw new Error(what); };

test("wheel steps of 120", () => {
  const d = make();
  for (let i = 0; i < 18; i++) { d.go(640, 380 + i * 120); check(d); d.rest(4); }
  d.rest(120);
  return `length ${sag(d).toFixed(2)}x, ${d.n} beads`;
});
test("flicks of 1500 in one frame", () => {
  const d = make();
  for (const [x, y] of [[300, 1880], [1200, 380], [200, 1000], [1150, 2300], [640, 800], [640, 2300], [640, 700]]) { d.go(x, y); check(d); d.rest(10); }
  d.rest(240);
  return `length ${sag(d).toFixed(2)}x`;
});
test("three times round a photo and back", () => {
  const d = make();
  const c = [508, 1028];
  d.to(c[0] + 170, c[1] - 170);
  const lap = (dir, k) => { for (let i = 0; i < k * 60; i++) { const a = -Math.PI / 4 + (dir * (i + 1) * Math.PI) / 30; d.go(c[0] + Math.cos(a) * 240, c[1] + Math.sin(a) * 200); check(d); } };
  lap(1, 3);
  const wound = d.long;
  lap(-1, 3);
  d.to(640, 700); d.rest(200);
  need(wound < 5500, `wound ${wound}`);
  need(sag(d) < 1.3, `still ${sag(d)} long`);
  return `wound ${wound.toFixed(0)} px, unwound ${sag(d).toFixed(2)}x`;
});
test("in and out of photos", () => {
  const d = make();
  for (let i = 0; i < 40; i++) { d.to(130 + random() * 1100, 800 + random() * 480, 25); d.rest(8); }
  return `length ${sag(d).toFixed(2)}x`;
});
test("resize", () => {
  const d = make();
  d.to(1200, 1250); d.to(90, 1250);
  for (const s of [0.8, 1.2, 0.6, 1]) { d.things(page(s), 3.5); d.rest(40); }
});
test("calm when idle", () => {
  let worst = 0;
  for (const spots of [[[900, 700]], [[640, 2000]], [[1300, 880], [1300, 1250], [240, 1250]], [[470, 1300], [508, 1028]], [[1200, 1500], [700, 1800]], [[80, 1300], [508, 1300], [508, 860], [780, 1040]]]) {
    const d = make();
    spots.forEach(([x, y]) => d.to(x, y));
    let k = 0;
    while (d.rest(1) > 0.02 && k < 900) k++;
    need(k < 600, `still moving at ${spots.at(-1)} after ${k} frames: ${d.rest(1).toFixed(3)}`);
    worst = Math.max(worst, k);
  }
  return `at most ${worst} frames`;
});
test("100000 random frames", () => {
  let d = make();
  let most = 0;
  let k = 0;
  let [x, y, vx, vy] = [640, 380, 0, 0];
  for (let i = 0; i < 100000; i++) {
    if (i % 5000 === 4999) d.things(page(0.7 + random() * 0.5), 3.5);
    const r = random();
    if (r < 0.004) { x = random() * 1280; y = 100 + random() * 2400; }
    else if (r < 0.03) y = Math.min(2600, Math.max(50, y + (random() < 0.5 ? -120 : 120)));
    else if (r < 0.06) { vx = (random() - 0.5) * 60; vy = (random() - 0.5) * 60; }
    else if (r < 0.1) vx = vy = 0;
    x += vx; y += vy;
    if (x < 0 || x > 1280) { vx = -vx; x = Math.min(1280, Math.max(0, x)); }
    if (y < 50 || y > 2600) { vy = -vy; y = Math.min(2600, Math.max(50, y)); }
    d.go(x, y);
    try { check(d); } catch (e) { throw new Error(`${e.message} at frame ${i}`); }
    most = Math.max(most, d.long); k = Math.max(k, d.n);
  }
  return `longest ${most.toFixed(0)} px, ${k} beads`;
});
console.log(`${(spent / frames).toFixed(3)} ms a frame on average, slowest ${slowest.toFixed(1)}`);
process.exit(failed ? 1 : 0);
