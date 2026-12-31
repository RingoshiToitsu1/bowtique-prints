// Homepage, mouse only: the strand hanging out of the banner's nozzle comes alive and the pointer is its tip.
// Until then, and for everyone else, it's a still picture (PrintedBanner.astro). The live one is a round 3D tube on a
// see-through WebGL layer. It starts in exactly the still's shape and is lit with a picture of the same material
// (matcap.png), so nobody sees the change. The pointer is a real cursor picture (global.css), so clicks stay exact.
// While the mouse holds it, drape.js does the physics and snags.js knows what it can catch on. When the mouse leaves,
// the strand comes free of everything and reels back in (step, below).
import { $ } from "./dom.js";
import { drape } from "./drape.js";
import * as snags from "./snags.js";
import hang from "../assets/brand/3d/hang.json";

const sign = $("[data-sign]");
const still = $("[data-hang]");
const stillShadow = $("[data-hang-shadow]");
const wanted = still && matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;

const LINKS = 26; // pieces in the strand when it hangs by itself
const STEP = 1 / 120; // seconds per physics step
const GRAVITY = 2600;
const DRAG = 0.972;
const SIDES = 20; // around the tube
const FLOATS = 12; // numbers per ring: middle + radius, across + distance, along + shadow
const RINGS = 4800;
const [ART_W, ART_H] = hang.banner;
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const smooth = (n) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// The still strand's middle line, in banner pixels: the part inside the nozzle, then evenly spaced points below it.
const line = hang.centreline;
const inside = line.filter((p) => p[1] < hang.lip);
const outside = (() => {
  const from = line[inside.length - 1];
  const to = line[inside.length];
  const t = (hang.lip - from[1]) / (to[1] - from[1]);
  const points = [from.map((n, k) => mix(n, to[k], t)), ...line.slice(inside.length)];
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = far.at(-1);
  let k = 1;
  const even = Array.from({ length: LINKS + 1 }, (_, i) => {
    const want = (total * i) / LINKS;
    while (k < points.length - 1 && far[k] < want) k++;
    const u = clamp((want - far[k - 1]) / (far[k] - far[k - 1]));
    return points[k - 1].map((n, a) => mix(n, points[k][a], u));
  });
  return { even, total };
})();

const RING = `
in vec2 corner; in vec4 a0, b0, c0, a1, b1, c1; uniform vec2 size;
#define PICK(one, two) (corner.y < .5 ? one : two)
`;
const TUBE_V = `#version 300 es
${RING}
uniform float radius; out vec3 vN; out float vS;
void main() {
  vec4 a = PICK(a0, a1), b = PICK(b0, b1); vec3 along = PICK(c0, c1).xyz;
  float turn = corner.x * 6.2831853;
  vec3 out_ = cos(turn) * b.xyz + sin(turn) * cross(along, b.xyz);
  float c = clamp(a.w / radius, 0., 1.);
  vN = out_ * c + along * sqrt(1. - c * c);
  vS = b.w;
  vec3 p = a.xyz + out_ * a.w;
  gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., -p.z / 4000., 1.);
}`;
// The collar is the front of the nozzle's end. It's painted over the strand's first bit, so the strand comes from inside.
// "place" turns a spot on the screen into a spot on the collar picture, lean included.
const TUBE_F = `#version 300 es
precision highp float;
in vec3 vN; in float vS; out vec4 color;
uniform sampler2D matcap, collar; uniform mat3 place; uniform vec2 size; uniform float dpr, radius;
void main() {
  vec3 n = normalize(vN);
  vec4 m = texture(matcap, vec2(.5 + n.x * .485, .5 + n.y * .485), -.5);
  vec3 rgb = m.rgb / max(m.a, .01);
  rgb *= mix(vec3(${hang.dark.join(",")}), vec3(1.), smoothstep(.1, 1.45, vS / radius));
  if (vS < radius * 4.) {
    vec3 q = place * vec3(gl_FragCoord.x / dpr, size.y - gl_FragCoord.y / dpr, 1.);
    vec2 uv = q.xy / q.z;
    if (uv == clamp(uv, 0., 1.)) { vec4 front = texture(collar, uv); rgb = rgb * (1. - front.a) + front.rgb; }
  }
  color = vec4(rgb, 1.);
}`;
const SHADE_V = `#version 300 es
${RING}
uniform float radius; out float vX, vA;
void main() {
  vec4 a = PICK(a0, a1), b = PICK(b0, b1), c = PICK(c0, c1);
  float lift = min(max(b.w, 0.) * .06, 13.);
  float wide = radius * 2.1 + lift;
  vec2 along = c.xy / max(length(c.xy), .001);
  vX = corner.x * 2. - 1.; vA = c.w / (1. + lift * .07);
  vec2 p = a.xy + vec2(${hang.shadow.join(",")}) * radius * 2. + vec2(.45, .9) * lift + vec2(-along.y, along.x) * vX * wide;
  gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.);
}`;
const SHADE_F = `#version 300 es
precision highp float;
in float vX, vA; out vec4 color;
void main() { float x = 1. - vX * vX; float a = vA * x * x; color = vec4(vec3(.62, .05, .28) * a, a); }`;

function start(matcap, collar, stopped) {
  const root = document.documentElement;
  const canvas = document.createElement("canvas");
  canvas.className = "filament-strand";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const program = (vertex, fragment) => {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, source]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    });
    ["corner", "a0", "b0", "c0", "a1", "b1", "c1"].forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const at = {};
    for (const name of ["size", "radius", "dpr", "place", "matcap", "collar"]) at[name] = gl.getUniformLocation(p, name);
    return { p, at };
  };
  const tube = program(TUBE_V, TUBE_F);
  const shade = program(SHADE_V, SHADE_F);
  if (!tube || !shade) return null;

  // One slice of tube, drawn once per pair of neighboring rings.
  const slice = new Float32Array((SIDES + 1) * 4);
  for (let i = 0; i <= SIDES; i++) slice.set([i / SIDES, 0, i / SIDES, 1], i * 4);
  const rings = new Float32Array(RINGS * FLOATS);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, slice, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, rings.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 1; i <= 6; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, (i - 1) * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  [matcap, collar].forEach((picture, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // Where the banner is right now. It leans in 3D, so this is the full page-to-banner transform, both ways.
  const area = sign.parentElement;
  let page = null; // { left, top }: the unleaned banner's corner on the screen
  let scale = 1; // screen pixels per banner pixel
  let radius = 3;
  let H = null;
  let place = null; // screen to collar picture
  function look() {
    const r = area.getBoundingClientRect();
    const w = sign.offsetWidth;
    const h = sign.offsetHeight;
    // Browsers paint a leaning box from a whole pixel of the page.
    const whole = (n, scrolled) => Math.round(n + scrolled) - scrolled;
    const now = { left: whole(r.left + sign.offsetLeft, scrollX), top: whole(r.top + sign.offsetTop, scrollY) };
    const css = getComputedStyle(sign).transform;
    const m = new DOMMatrix(css === "none" ? "" : css);
    scale = w / ART_W;
    radius = (hang.thickness * scale) / 2;
    const cx = now.left + w / 2;
    const cy = now.top + h / 2;
    const sx = w / ART_W;
    const sy = h / ART_H;
    // Columns are banner x, banner y and 1. Rows are screen x, y and distance.
    const row = (a, b, c) => [a * sx, b * sy, c - (a * w) / 2 - (b * h) / 2];
    const W = row(m.m14, m.m24, m.m44);
    const X = row(m.m11, m.m21, m.m41).map((n, i) => n + cx * W[i]);
    const Y = row(m.m12, m.m22, m.m42).map((n, i) => n + cy * W[i]);
    H = [X, Y, W];
    const [[a, b, c], [d, e, f], [g, i, k]] = H;
    const box = hang.collar;
    // The inverse, up to scale, then banner pixels to 0..1 across the collar.
    const back = [[e * k - f * i, c * i - b * k, b * f - c * e], [f * g - d * k, a * k - c * g, c * d - a * f], [d * i - e * g, b * g - a * i, a * e - b * d]];
    const U = back[0].map((n, j) => (n - box.x * back[2][j]) / box.w);
    const V = back[1].map((n, j) => (n - box.y * back[2][j]) / box.h);
    place = [U[0], V[0], back[2][0], U[1], V[1], back[2][1], U[2], V[2], back[2][2]];
    const size = Math.max(...place.map(Math.abs));
    place = place.map((n) => n / size);
    // Scrolling or resizing carries the strand along with the banner.
    if (page && dots) {
      const dx = now.left - page.left;
      const dy = now.top - page.top;
      if (dx || dy) dots.forEach((p) => { p.x += dx; p.px += dx; p.y += dy; p.py += dy; });
    }
    page = now;
    home = outside.even.map(onScreen);
  }
  const onScreen = ([x, y, z]) => {
    const w = H[2][0] * x + H[2][1] * y + H[2][2];
    return { x: (H[0][0] * x + H[0][1] * y + H[0][2]) / w, y: (H[1][0] * x + H[1][1] * y + H[1][2]) / w, z: z * scale };
  };

  let dots = null;
  let home = null; // where each dot sits when the strand hangs still
  let held = false; // is the mouse holding the end?
  look();
  dots = home.map(({ x, y }) => ({ x, y, px: x, py: y }));
  const end = dots[LINKS];
  const mouse = { x: 0, y: 0 };
  let reach = 0; // 0 to 1: how far the end has travelled from where it was to the mouse
  let grab = { x: 0, y: 0 };
  const strand = drape();
  let known = null; // the list of things the strand knows about
  let length = outside.total * scale;
  let away = 0; // seconds since the mouse let go
  let live = false; // is the moving strand showing instead of the still?
  let running = false;
  let gone = false;
  let last = 0;
  let spare = 0;
  let calm = 0;
  let quiet = 0; // seconds since the mouse or the page last moved

  // The strand on its own, after the mouse let go: it falls, reels in and settles into the still's shape.
  function step() {
    const top = home[0];
    away += STEP;
    // Once it's back at the nozzle, it settles into the still's exact shape.
    const settle = smooth((away - 0.35) / 0.8);
    length += (outside.total * scale - length) * 0.05;
    const piece = length / LINKS;

    for (let i = 1; i <= LINKS; i++) {
      const d = dots[i];
      const drag = DRAG - settle * 0.05;
      const vx = (d.x - d.px) * drag;
      const vy = (d.y - d.py) * drag;
      d.px = d.x; d.py = d.y;
      d.x += vx + (home[i].x - d.x) * settle * 0.03;
      d.y += vy + (home[i].y - d.y) * settle * 0.03 + GRAVITY * STEP * STEP * (1 - settle);
    }
    // Filament is springy, so it bends in curves and never folds.
    for (const [apart, stiff] of [[2, 0.5], [4, 0.35], [7, 0.2], [12, 0.1]]) {
      const open = piece * apart * 0.93;
      for (let i = 0; i + apart <= LINKS; i++) {
        const a = dots[i];
        const b = dots[i + apart];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const gap = Math.hypot(dx, dy) || 0.001;
        if (gap >= open) continue;
        const push = ((open - gap) / gap) * stiff * 0.5 * (1 - settle);
        if (i) { a.x -= dx * push; a.y -= dy * push; }
        b.x += dx * push; b.y += dy * push;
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
        const share = i ? 0.5 : 1;
        if (i) { a.x += dx * pull * share; a.y += dy * pull * share; }
        b.x -= dx * pull * share; b.y -= dy * pull * share;
      }
    }
  }

  // One frame with the mouse holding the end. The physics works in page pixels, so scrolling moves the mouse, not the things.
  function hold(dt) {
    const list = snags.things();
    if (list !== known) strand.things(known = list, radius);
    if (reach === 0) strand.set(dots.map((d) => ({ x: d.x + scrollX, y: d.y + scrollY })), radius);
    reach = Math.min(1, reach + Math.max(dt, 0.001) / 0.4);
    const e = 1 - (1 - reach) ** 3;
    const to = { x: grab.x + (mouse.x + scrollX - grab.x) * e, y: grab.y + (mouse.y + scrollY - grab.y) * e };
    const busy = strand.frame(dt, home[0].x + scrollX, home[0].y + scrollY, to.x, to.y);
    for (const b of strand.boxes) if (b.load) snags.tug(b.id, b.load.fx, b.load.fy, b.load.x, b.load.y);
    for (const s of strand.snaps()) snags.snap(s.id, s.x, s.y);
    // The same strand as evenly spaced dots: that's what falls when the mouse lets go.
    length = strand.long;
    const { x, y, n } = strand;
    let k = 0;
    let far = 0;
    let piece = Math.hypot(x[1] - x[0], y[1] - y[0]);
    dots.forEach((d, i) => {
      const want = (length * i) / LINKS;
      while (k < n - 2 && far + piece < want) { far += piece; k++; piece = Math.hypot(x[k + 1] - x[k], y[k + 1] - y[k]); }
      const t = clamp((want - far) / (piece || 1));
      d.x = d.px = mix(x[k], x[k + 1], t) - scrollX;
      d.y = d.py = mix(y[k], y[k + 1], t) - scrollY;
    });
    return busy;
  }
  const take = () => { held = true; reach = 0; grab = { x: end.x + scrollX, y: end.y + scrollY }; };

  // How far the strand is from the still's shape, in pixels.
  const astray = () => dots.reduce((most, d, i) => Math.max(most, Math.hypot(d.x - home[i].x, d.y - home[i].y)), 0);

  let lean = 1; // which way it turns when it has to go up
  let turn = 1;

  // The strand's middle line: a smooth curve through the dots that leaves the nozzle straight down.
  function curve(loose) {
    const free = !held || !live;
    const links = free ? LINKS : strand.n - 1;
    const piece = length / links;
    const rise = Math.min(0.12, 2400 / length);
    const spots = Array.from({ length: links + 1 }, (_, n) => {
      // It rises gently toward the viewer along its length, so where it crosses itself the later part is in front.
      const z = mix(home[Math.round((n * LINKS) / links)].z, home[0].z + n * piece * rise, loose);
      return free ? [dots[n].x, dots[n].y, z] : [strand.x[n] - scrollX, strand.y[n] - scrollY, z];
    });
    const past = (d, a) => d.map((v, k) => 2 * v - a[k]);
    spots.unshift(past(spots[0], spots[1]));
    spots.push(past(spots[links + 1], spots[links]));
    const path = inside.map((p) => { const q = onScreen(p); return [q.x, q.y, q.z]; });
    const first = path.length;
    const low = canvas.clientHeight + 80;
    for (let i = 0; i < links; i++) {
      const p = spots.slice(i, i + 4);
      // Off the screen, one straight piece per link will do.
      const seen = Math.max(p[1][1], p[2][1]) > -80 && Math.min(p[1][1], p[2][1]) < low;
      const cuts = i < 4 ? clamp(Math.ceil(piece / 1.5), 2, 24) : seen ? clamp(Math.ceil(piece / 4), 2, 14) : 1;
      for (let j = 0; j < cuts + (i === links - 1); j++) {
        const t = j / cuts;
        const w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
        path.push([0, 1, 2].map((k) => (p[0][k] * w[0] + p[1][k] * w[1] + p[2][k] * w[2] + p[3][k] * w[3]) / 6));
      }
    }
    if (loose > 0) {
      const bend = Math.min(radius * 14, length * 0.4);
      let s = 0;
      let k = first;
      const far = [0];
      while (k < path.length - 2 && s < bend) { s += Math.hypot(path[k + 1][0] - path[k][0], path[k + 1][1] - path[k][1]); far.push(s); k++; }
      const from = path[first];
      const to = path[k];
      const down = onScreen([outside.even[0][0], outside.even[0][1] + 40, 0]);
      const size = Math.hypot(down.x - from[0], down.y - from[1]);
      const dx = (down.x - from[0]) / size;
      const dy = (down.y - from[1]) / size;
      // When the mouse is above the nozzle, the strand comes out, turns to one side and goes up in front of it.
      const up = smooth(0.35 - ((to[0] - from[0]) * dx + (to[1] - from[1]) * dy) / s);
      const aside = (to[0] - from[0]) / radius;
      if (Math.abs(aside) > 2) lean = Math.sign(aside);
      turn += (lean - turn) * 0.12;
      const push = s * 0.75 + up * radius * 16;
      const go = [dx * push, dy * push, 0];
      const e = path[k + 1];
      const gap = Math.hypot(e[0] - to[0], e[1] - to[1]) || 1;
      const leave = [0, 1, 2].map((n) => ((e[n] - to[n]) / gap) * s);
      for (let j = 1; j < k - first; j++) {
        const t = far[j] / s;
        const p = path[first + j];
        for (let n = 0; n < 3; n++) {
          const soft = (2 * t ** 3 - 3 * t * t + 1) * from[n] + (t ** 3 - 2 * t * t + t) * go[n] + (3 * t * t - 2 * t ** 3) * to[n] + (t ** 3 - t * t) * leave[n];
          p[n] = mix(p[n], soft + (n ? 0 : turn * up * radius * 5 * Math.sin(t * Math.PI) ** 2), loose);
        }
      }
    }
    return { path, first };
  }

  // Fills the ring list. The sideways direction is carried along the curve, so the tube never twists.
  function build(loose) {
    const { path, first } = curve(loose);
    const box = sign.getBoundingClientRect();
    const n = Math.min(path.length, RINGS - 6);
    const s = [0];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(...path[i].map((v, k) => v - path[i - 1][k])));
    const mouth = s[first];
    let count = 0;
    let side = [1, 0, 0];
    const ring = (p, r, across, along, far) => {
      const edge = Math.min(p[0] - box.left, box.right - p[0], p[1] - box.top, box.bottom - p[1]) - box.height * 0.06;
      const soft = smooth((s[n - 1] - far) / (radius * 3)) * smooth((far - mouth) / (radius * 2));
      rings.set([...p, r, ...across, far - mouth, ...along, loose * soft * mix(0.12, 0.36, smooth(edge / 24 + 0.5))], count++ * FLOATS);
    };
    let along;
    for (let i = 0; i < n; i++) {
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(n - 1, i + 1)];
      const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const size = Math.hypot(...t) || 1;
      along = t.map((v) => v / size);
      const dot = side[0] * along[0] + side[1] * along[1] + side[2] * along[2];
      side = side.map((v, k) => v - along[k] * dot);
      const wide = Math.hypot(...side) || 1;
      side = side.map((v) => v / wide);
      ring(path[i], radius, side, along, s[i]);
    }
    for (let i = 1; i <= 6; i++) {
      const turn = (i / 6) * (Math.PI / 2);
      const p = path[n - 1].map((v, k) => v + along[k] * radius * Math.sin(turn));
      ring(p, radius * Math.cos(turn), side, along, s[n - 1]);
    }
    return count;
  }

  let limit = 2;
  let dpr = 1;
  function draw() {
    // The layer's own size, not the window's: the window's includes the scrollbar, which would pull the strand sideways.
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    // Sharp on good screens, but never more than about 6 million dots on huge ones.
    dpr = Math.min(devicePixelRatio || 1, limit, Math.max(1, Math.sqrt(6e6 / (w * h))));
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; gl.viewport(0, 0, pw, ph); }
    const loose = smooth(astray() / (radius * 5));
    stillShadow.style.opacity = 1 - loose;
    const count = build(loose);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, rings, 0, count * FLOATS);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const { p, at } of [shade, tube]) {
      const isTube = p === tube.p;
      if (!isTube && !loose) continue;
      gl.useProgram(p);
      gl.uniform2f(at.size, w, h);
      gl.uniform1f(at.radius, radius);
      if (isTube) {
        gl.enable(gl.DEPTH_TEST);
        gl.blendEquation(gl.FUNC_ADD);
        gl.uniform1f(at.dpr, ph / h);
        gl.uniform1i(at.matcap, 0);
        gl.uniform1i(at.collar, 1);
        gl.uniformMatrix3fv(at.place, false, place);
      } else {
        // The darkest shadow wins, so it doesn't pile up where the strand crosses itself.
        gl.disable(gl.DEPTH_TEST);
        gl.blendEquation(gl.MAX);
      }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, slice.length / 2, count - 1);
    }
  }

  // Swaps the still and the moving strand inside one frame. They're the same picture at that moment.
  function show(moving) {
    live = moving;
    sign.classList.toggle("is-live", moving);
    canvas.style.visibility = moving ? "" : "hidden";
    if (!moving) stillShadow.style.opacity = "";
  }

  let slow = 0;
  function frame(now) {
    if (gone) return;
    const took = now - last;
    const before = held ? null : dots.map((d) => d.x + d.y);
    let moved = false;
    look();
    if (!live) {
      // The first moving frame is exactly the still.
      dots.forEach((d, i) => { d.x = d.px = home[i].x; d.y = d.py = home[i].y; });
      length = outside.total * scale;
      if (held) take();
      spare = 0;
      draw();
      show(true);
      moved = true;
    } else {
      const dt = Math.min(0.05, took / 1000);
      if (held) moved = hold(dt) > 0.008 || reach < 1;
      else {
        spare += dt;
        while (spare >= STEP) { step(); spare -= STEP; }
      }
      if (known) snags.frame(dt); // what it touches moves too
      draw();
      slow = clamp(slow + (took > 30 ? 1 : -1), 0, 30);
      if (slow === 30) limit = 1.25; // a slow computer gets fewer dots
    }
    last = now;
    if (!held && away > 1.2 && astray() < 0.2 && !snags.active()) { show(false); running = false; return; }
    // Rest once nothing has moved for a while, so an idle page does no work.
    moved ||= snags.active() || (before && dots.some((d, i) => Math.abs(d.x + d.y - before[i]) > 0.04));
    calm = moved ? 0 : calm + 1;
    quiet += took / 1000;
    if (held && quiet > 6) calm = 40; // whatever happens, it never keeps the computer busy for nothing
    if (calm < 40) requestAnimationFrame(frame);
    else running = false;
  }
  function wake() {
    calm = 0;
    quiet = 0;
    if (running || gone || document.hidden || (!live && !held)) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function follow(e) {
    if (e.pointerType !== "mouse") return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (!held) take();
    wake();
  }
  const off = new AbortController();
  const on = (target, name, run) => target.addEventListener(name, run, { passive: true, signal: off.signal });
  on(window, "pointermove", follow);
  on(root, "pointerleave", () => { held = false; away = 0; spare = 0; wake(); });
  on(window, "scroll", wake);
  on(window, "resize", wake);
  on(document, "visibilitychange", wake);
  // If the graphics card lets go, the still picture and the ordinary pointer come straight back.
  on(canvas, "webglcontextlost", () => {
    gone = true;
    off.abort();
    show(false);
    canvas.remove();
    root.classList.remove("has-filament");
    stopped();
  });
  canvas.style.visibility = "hidden";
  document.body.append(canvas);
  root.classList.add("has-filament");
  return follow;
}

if (wanted) {
  const pictures = [sign.dataset.matcap, $("[data-collar]").getAttribute("href")].map((src) => Object.assign(new Image(), { src }));
  const ready = Promise.all(pictures.map((img) => img.decode()));
  let tries = 2;
  // Wait for the banner to finish printing, then for the mouse to move.
  const arm = () => addEventListener("pointermove", function first(e) {
    if (e.pointerType !== "mouse" || !sign.classList.contains("is-done")) return;
    removeEventListener("pointermove", first);
    start(...pictures, () => { if (--tries) arm(); })?.(e);
  }, { passive: true });
  ready.then(arm, () => {});
}
