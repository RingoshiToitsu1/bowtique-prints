// The physics of the filament while the mouse holds its end. No page in here, only numbers, so it can be tested alone.
// Everything is in page pixels: photos and words stand still, and scrolling is just the mouse moving over the page.
//
// The strand is a chain of beads about 11 px apart. The nozzle feeds it out and reels it in all the time, so instead of
// a fixed length it has a steady pull: beads are added where it gets long and taken out where it gets short.
// Each small step: the pull and gravity move the beads, in hops shorter than the thinnest thing is thick (so nothing
// can jump through anything), and beads that ended up inside a thing are put back on its edge, with friction.
// Where the mouse is inside a thing, the last stretch lies over it. When the mouse comes out somewhere else, that
// stretch slides off the nearest side, and the strand is caught.

const MAX = 1400; // beads
const STEP = 1 / 480; // seconds per small step
const GRAVITY = 2600;
const FAST = 7; // the furthest a bead goes before it looks for things in its way
const BAND = 96; // things are looked up by horizontal bands of the page this tall
const TURN = Math.PI * 2;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

export function drape() {
  const row = () => new Float64Array(MAX);
  let [x, y, vx, vy, lift] = Array.from({ length: 5 }, row);
  let on = new Int32Array(MAX); // the thing a bead rests against, or -1
  let over = new Int32Array(MAX); // the thing a bead lies on top of, or -1
  let [ax, ay] = [row(), row()]; // which way a bead is sliding off the thing it lies on
  const [ox, oy, c, rx, ry, len] = Array.from({ length: 6 }, row);
  let n = 0;
  let gap = 11; // wanted distance between beads
  let long = 0; // length of the whole strand
  let boxes = [];
  let bands = new Map();
  let inside = -1; // the thing the end is in
  let spare = 0;
  let quick = 0; // how fast the end is going, smoothed
  let snaps = [];

  // Things, with room around them for the strand. Neighbors share the space between them, so the strand always fits.
  function things(list, radius) {
    const old = boxes;
    const room = radius + 2.5;
    const all = list.filter((t) => t.w > 2 && t.h > 2).map((t) => ({ ...t, m: [room, room, room, room], off: false, age: 0, strain: 0, load: null }));
    all.sort((a, b) => b.hold - a.hold);
    boxes = [];
    for (const a of all) {
      let keep = true;
      for (const b of boxes) {
        const gx = Math.max(a.x - b.x - b.w, b.x - a.x - a.w);
        const gy = Math.max(a.y - b.y - b.h, b.y - a.y - a.h);
        if (gx < 0 && gy < 0) { keep = Math.min(-gx, -gy) < 3; if (!keep) break; }
        if (gx >= room * 2 || gy >= room * 2) continue;
        // Sides in order: left, top, right, bottom.
        const across = gx > gy;
        const first = across ? a.x < b.x : a.y < b.y;
        const half = Math.max(0, (across ? gx : gy) / 2);
        const s = across ? 0 : 1;
        a.m[first ? s + 2 : s] = Math.min(a.m[first ? s + 2 : s], half);
        b.m[first ? s : s + 2] = Math.min(b.m[first ? s : s + 2], half);
      }
      if (keep) boxes.push(a);
    }
    bands = new Map();
    boxes.forEach((b, i) => {
      const [l, t, r, d] = [b.x - b.m[0], b.y - b.m[1], b.x + b.w + b.m[2], b.y + b.h + b.m[3]];
      Object.assign(b, { cx: (l + r) / 2, cy: (t + d) / 2, hx: (r - l) / 2, hy: (d - t) / 2 });
      b.round = Math.min((b.r || 0) + Math.min(...b.m), b.hx, b.hy);
      b.big = b.hold >= 0.6;
      b.off = old.some((o) => o.off && o.id === b.id);
      for (let k = Math.floor((t - 12) / BAND); k <= Math.floor((d + 12) / BAND); k++) bands.has(k) ? bands.get(k).push(i) : bands.set(k, [i]);
    });
    // After a new layout, whatever now lies inside a thing slides off it.
    on.fill(-1); over.fill(-1); ax.fill(0); ay.fill(0); lift.fill(0);
    inside = n ? at(x[n - 1], y[n - 1]) : -1;
    if (inside >= 0) for (let i = n - 1; i > 0 && depth(boxes[inside], x[i], y[i], 0) < 0; i--) over[i] = inside;
    strays();
  }

  // How far a spot is from a thing's edge (less than 0 is inside), and which way is out.
  let nx = 0;
  let ny = 0;
  function depth(b, px, py, extra) {
    const dx = px - b.cx;
    const dy = py - b.cy;
    const qx = Math.abs(dx) - b.hx + b.round;
    const qy = Math.abs(dy) - b.hy + b.round;
    const sx = dx < 0 ? -1 : 1;
    const sy = dy < 0 ? -1 : 1;
    if (qx > 0 && qy > 0) {
      const d = Math.sqrt(qx * qx + qy * qy);
      nx = (sx * qx) / d; ny = (sy * qy) / d;
      return d - b.round - extra;
    }
    if (qx > qy) { nx = sx; ny = 0; return qx - b.round - extra; }
    nx = 0; ny = sy;
    return qy - b.round - extra;
  }
  const near = (py) => bands.get(Math.floor(py / BAND));
  function at(px, py) {
    const list = near(py);
    if (list) for (const k of list) if (!boxes[k].off && depth(boxes[k], px, py, 0) < 0) return k;
    return -1;
  }

  // Copies bead j to place i (the lists are only ever rebuilt front to back, or shifted).
  function shift(from, by) {
    for (const list of [x, y, vx, vy, lift, on, over, ax, ay]) list.copyWithin(from + by, from, n);
    n += by;
  }
  function add(i, px, py) { // a new bead at i
    shift(i, 1);
    x[i] = px; y[i] = py;
    vx[i] = vy[i] = lift[i] = ax[i] = ay[i] = 0;
    on[i] = over[i] = -1;
  }

  // How far along a thing's edge a spot is, clockwise from the top left.
  function along(b, px, py) {
    const u = clamp(px - b.cx + b.hx, 0, 2 * b.hx);
    const v = clamp(py - b.cy + b.hy, 0, 2 * b.hy);
    const w = 2 * b.hx;
    const h = 2 * b.hy;
    const side = Math.min(u, v, w - u, h - v);
    return side === v ? u : side === w - u ? w + v : side === h - v ? w + h + w - u : (w + h + w + h - v) % (2 * (w + h));
  }
  function edge(b, s) {
    const w = 2 * b.hx;
    const h = 2 * b.hy;
    s = ((s % (2 * (w + h))) + 2 * (w + h)) % (2 * (w + h));
    const [u, v] = s < w ? [s, 0] : s < w + h ? [w, s - w] : s < w + h + w ? [w + h + w - s, h] : [0, 2 * (w + h) - s];
    return [b.cx - b.hx + u, b.cy - b.hy + v];
  }
  // Beads i to j lie on a thing and the end has gone on. They slide off the side that's the shorter way round.
  // If that's a long way (the middle of a long line of text), the strand stays lying over it instead.
  function shed(i, j, k) {
    const b = boxes[k];
    const total = 4 * (b.hx + b.hy);
    const from = along(b, x[i], y[i]);
    let go = (((along(b, x[j], y[j]) - from) % total) + total) % total;
    if (go > total / 2) go -= total;
    const straight = Math.hypot(x[j] - x[i], y[j] - y[i]);
    if (!b.big && Math.abs(go) - straight > 60 + b.hold * 900) return letGo(k);
    const [mx, my] = edge(b, from + go / 2);
    let dx = mx - (x[i] + x[j]) / 2;
    let dy = my - (y[i] + y[j]) / 2;
    let size = Math.hypot(dx, dy);
    if (size < 4) { depth(b, mx, my, 0); dx = nx; dy = ny; size = 1; }
    for (let a = i; a <= j; a++) { over[a] = k; on[a] = -1; ax[a] = dx / size; ay[a] = dy / size; }
  }
  // The strand comes off a thing, and ignores it until it's clear of it.
  function letGo(k) {
    boxes[k].off = true;
    boxes[k].age = 0;
    boxes[k].strain = 0;
    for (let i = 0; i < n; i++) {
      if (over[i] === k) { over[i] = -1; ax[i] = ay[i] = 0; }
      if (on[i] === k) on[i] = -1;
    }
    if (inside === k) inside = -1;
  }
  // Beads deep inside something they shouldn't be in: after a new layout, or a removed loop.
  function strays() {
    for (let i = 1; i < n - 1; i++) {
      if (over[i] >= 0) continue;
      const k = at(x[i], y[i]);
      if (k < 0 || depth(boxes[k], x[i], y[i], 0) > -FAST * 1.5) continue;
      let a = i;
      let b = i;
      while (a > 1 && over[a - 1] < 0 && depth(boxes[k], x[a - 1], y[a - 1], 0) < 0) a--;
      while (b < n - 2 && over[b + 1] < 0 && depth(boxes[k], x[b + 1], y[b + 1], 0) < 0) b++;
      shed(a, b, k);
      i = b;
    }
  }

  // Moves the end a few pixels. It's never stopped by anything.
  function lead(px, py) {
    const e = n - 1;
    const k = at(px, py);
    const changed = k !== inside;
    const far = Math.hypot(px - x[e - 1], py - y[e - 1]);
    if (n < MAX - 2 && (far > gap * 1.3 || (changed && far > 3))) {
      add(n, px, py);
      over[n - 1] = -1;
    }
    const tip = n - 1;
    if (changed) {
      if (inside >= 0) {
        const last = over[tip] === inside ? tip : tip - 1;
        let i = last;
        while (i > 1 && over[i - 1] === inside && !ax[i - 1] && !ay[i - 1]) i--;
        if (over[last] === inside) shed(i, last, inside);
      }
      inside = k;
    }
    x[tip] = px; y[tip] = py;
    vx[tip] = vy[tip] = ax[tip] = ay[tip] = 0;
    over[tip] = k; on[tip] = -1;
  }

  function measure() {
    long = 0;
    for (let i = 0; i < n - 1; i++) {
      const dx = x[i + 1] - x[i];
      const dy = y[i + 1] - y[i];
      long += len[i] = Math.sqrt(dx * dx + dy * dy);
    }
  }

  // The new bead after i landed in a thing, with its neighbors on two sides of it: the strand runs across. It slides off
  // the shorter way, or the thing lets go. Just pushing the bead back out would go on forever.
  function across(i) {
    if (over[i + 1] >= 0) return;
    const k = at(x[i + 1], y[i + 1]);
    if (k < 0 || depth(boxes[k], x[i + 1], y[i + 1], 0) > -4) return;
    const b = boxes[k];
    const total = 4 * (b.hx + b.hy);
    const go = Math.abs(along(b, x[i + 2], y[i + 2]) - along(b, x[i], y[i]));
    if (Math.min(go, total - go) < len[i] * 2 + 8) return;
    shed(i, i + 2, k);
    if (i === 0) over[0] = -1;
    if (i + 2 === n - 1) { over[n - 1] = inside; ax[n - 1] = ay[n - 1] = 0; }
  }

  // Keeps the beads evenly spread.
  function feed() {
    measure();
    gap = Math.max(11, long / (MAX * 0.7));
    for (let i = 0; i < n - 1; i++) {
      if (len[i] > gap * 1.6 && n < MAX - 1) {
        add(i + 1, (x[i] + x[i + 1]) / 2, (y[i] + y[i + 1]) / 2);
        vx[i + 1] = (vx[i] + vx[i + 2]) / 2; vy[i + 1] = (vy[i] + vy[i + 2]) / 2;
        lift[i + 1] = Math.min(lift[i], lift[i + 2]);
        if (over[i] >= 0 && over[i] === over[i + 2]) { over[i + 1] = over[i]; ax[i + 1] = ax[i]; ay[i + 1] = ay[i]; }
        len.copyWithin(i + 1, i, n - 2);
        len[i] = len[i + 1] = len[i] / 2;
        across(i);
        i++;
      } else if (n > 4 && i < n - 2 && len[i] < gap * 0.45) {
        // Take out one of the pair, but never an end.
        const out = i === 0 ? 1 : len[i + 1] < len[i - 1] ? i + 1 : i;
        shift(out + 1, -1);
        len.copyWithin(out, out + 1, n);
        const fix = out - 1;
        len[fix] = Math.hypot(x[fix + 1] - x[fix], y[fix + 1] - y[fix]);
        i = Math.max(-1, out - 2);
      }
    }
  }

  function step() {
    const pull = GRAVITY * Math.min(150 + long * 0.7, 780);
    const h2 = STEP * STEP;
    // Where each bead would go by itself.
    for (let i = 1; i < n - 1; i++) {
      ox[i] = x[i]; oy[i] = y[i];
      const drag = over[i] >= 0 ? 0.96 : 0.988;
      // Weight only bends the strand. Along the strand, the nozzle holds it.
      const tx = x[i + 1] - x[i - 1];
      const ty = y[i + 1] - y[i - 1];
      const size = tx * tx + ty * ty || 1;
      const g = (GRAVITY * h2) / size;
      rx[i] = x[i] + vx[i] * drag - g * tx * ty;
      ry[i] = y[i] + vy[i] * drag + g * tx * tx;
    }
    // The pull along the strand, solved for all beads at once, so it can't shake itself apart.
    const w = (i) => (pull * h2 / gap) * (0.75 / Math.max(len[i], gap * 0.4) + 0.25 / gap);
    let before = w(0);
    c[0] = 0; rx[0] = x[0]; ry[0] = y[0];
    for (let i = 1; i < n - 1; i++) {
      const after = w(i);
      const m = 1 / (1 + before + after - before * c[i - 1]);
      c[i] = after * m;
      rx[i] = (rx[i] + before * rx[i - 1]) * m;
      ry[i] = (ry[i] + before * ry[i - 1]) * m;
      before = after;
    }
    let bx = x[n - 1];
    let by = y[n - 1];
    for (let i = n - 2; i > 0; i--) {
      bx = rx[i] + c[i] * bx; by = ry[i] + c[i] * by;
      let dx = bx - x[i];
      let dy = by - y[i];
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= FAST) { x[i] += dx; y[i] += dy; continue; }
      // A fast one goes in short hops and stops at the first thing it meets.
      const far = over[i] >= 0 ? 1 : Math.min(4, d / FAST);
      for (let k = 0; k < far; k++) {
        const hop = (Math.min(1, far - k) * FAST) / d;
        x[i] += dx * hop; y[i] += dy * hop;
        if (at(x[i], y[i]) >= 0) break;
      }
    }
    // Things push back.
    for (let i = n - 2; i > 0; i--) {
      const lies = over[i];
      if (lies >= 0) {
        const b = boxes[lies];
        if (ax[i] || ay[i]) {
          // Sliding off: never back in, and steadily out.
          const back = (x[i] - ox[i]) * ax[i] + (y[i] - oy[i]) * ay[i];
          const push = 2.6 - Math.min(back, 2.6);
          x[i] += ax[i] * push; y[i] += ay[i] * push;
        } else if (over[i + 1] !== lies) over[i] = -1;
        if (depth(b, x[i], y[i], 0) >= 0) { over[i] = -1; ax[i] = ay[i] = 0; }
      }
      const was = on[i];
      on[i] = -1;
      const list = near(y[i]);
      if (list) for (const k of list) {
        const b = boxes[k];
        if (b.off || over[i] === k) continue;
        const d = depth(b, x[i], y[i], lift[i]);
        if (d > 0.4) continue;
        // Next to the stretch under the mouse: a stretch hanging free goes over the edge too, a wrapped one stays
        // caught there unless it's pulled right back.
        if (k === inside && over[i + 1] === k && !ax[i + 1] && !ay[i + 1] && d < 0) {
          const ex = x[i + 1] - x[i];
          const ey = y[i + 1] - y[i];
          const fx = x[i] - x[i - 1];
          const fy = y[i] - y[i - 1];
          if (was !== k || ex * fx + ey * fy < -0.25 * Math.sqrt((ex * ex + ey * ey) * (fx * fx + fy * fy))) { over[i] = k; on[i] = -1; continue; }
        }
        on[i] = k;
        if (d >= 0) continue;
        x[i] -= nx * d; y[i] -= ny * d;
        // Friction: it grips up to a point, then slides.
        const s = (x[i] - ox[i]) * -ny + (y[i] - oy[i]) * nx;
        const grip = Math.min(Math.abs(s), 0.004 - d * (0.1 + 0.3 * b.hold)) * Math.sign(s);
        x[i] += ny * grip; y[i] -= nx * grip;
      }
      vx[i] = x[i] - ox[i]; vy[i] = y[i] - oy[i];
    }
  }

  // Once per frame: which things are being pulled, how hard, and is it too much for them?
  function catches(dt) {
    for (const b of boxes) b.load = null;
    let count = 0;
    let weakest = -1;
    for (let i = 1; i < n - 1; i++) {
      const k = on[i];
      if (k < 0) continue;
      let j = i;
      while (j < n - 2 && (on[j + 1] === k || (j < n - 3 && on[j + 2] === k))) j++;
      const a = Math.max(0, i - 2);
      const z = Math.min(n - 1, j + 2);
      const s1 = Math.hypot(x[i] - x[a], y[i] - y[a]) || 1;
      const s2 = Math.hypot(x[z] - x[j], y[z] - y[j]) || 1;
      const fx = (x[z] - x[j]) / s2 - (x[i] - x[a]) / s1;
      const fy = (y[z] - y[j]) / s2 - (y[i] - y[a]) / s1;
      const b = boxes[k];
      const m = (i + j) >> 1;
      const size = Math.hypot(fx, fy) / 2;
      if (!b.load || size > b.load.size) b.load = { fx: fx / 2, fy: fy / 2, size, x: x[m], y: y[m] };
      if (size > 0.45) {
        count++;
        if (weakest < 0 || b.hold < boxes[weakest].hold - 0.1) weakest = k;
      }
      i = j;
    }
    // Hanging down to something far below the mouse and coming all the way back up: it slips off that.
    const floor = Math.max(y[0], y[n - 1]) + 300;
    const straight = Math.hypot(x[n - 1] - x[0], y[n - 1] - y[0]);
    if (weakest >= 0 && (count > 12 || long > straight * 1.5 + 5000)) boxes[weakest].strain = 9;
    boxes.forEach((b, k) => {
      if (b.load) {
        const low = b.load.y > floor;
        const much = low || b.load.size + quick * 0.25 > 0.34 + b.hold * 0.9;
        b.strain = much || b.strain >= 9 ? b.strain + dt * (low ? 4 : 1) : Math.max(0, b.strain - dt * 2);
        if (b.strain > 0.1 + b.hold * 0.4) { snaps.push({ id: b.id, x: b.load.x, y: b.load.y }); letGo(k); }
        else if (b.big) turns(k);
      } else b.strain = 0;
      if (b.off && (b.age += dt) > 0.3) {
        // Clear of it again?
        let clear = depth(b, x[n - 1], y[n - 1], 0) > 1;
        for (let i = 1; i < n - 1 && clear; i++) if (Math.abs(y[i] - b.cy) < b.hy + 3 && depth(b, x[i], y[i], 0) < 2) clear = false;
        if (clear) b.off = false;
      }
    });
    for (let i = 1; i < n - 1; i++) if (on[i] < 0 && lift[i]) lift[i] *= 0.8;
  }

  // Wound round a thing: later turns lie outside the first. A fourth one never comes: the oldest turn slips off,
  // which nobody sees, because the turns lie against each other.
  const angle = row();
  function turns(k) {
    const b = boxes[k];
    let sum = 0;
    let most = 0;
    angle[0] = 0;
    for (let i = 1; i < n; i++) {
      const ux = x[i - 1] - b.cx;
      const uy = y[i - 1] - b.cy;
      const wx = x[i] - b.cx;
      const wy = y[i] - b.cy;
      angle[i] = sum += Math.atan2(ux * wy - uy * wx, ux * wx + uy * wy);
      if (Math.abs(sum) > most) most = Math.abs(sum);
    }
    if (most < TURN * 0.9) { for (let i = 1; i < n; i++) if (on[i] === k) lift[i] = 0; return; }
    let first = 1;
    while (first < n - 1 && on[first] !== k) first++;
    for (let i = first; i < n - 1; i++) if (on[i] === k) lift[i] = clamp((Math.abs(angle[i] - angle[first]) - TURN * 0.93) / 0.35, 0, 1) * wide;
    if (Math.abs(angle[n - 1] - angle[first]) < TURN * 3.05) return;
    // Cut where the strand passes closest to itself one turn later.
    let best = Infinity;
    let from = 0;
    let to = 0;
    for (let i = first, j = first; i < n - 2; i++) {
      while (j < n - 2 && Math.abs(angle[j] - angle[i]) < TURN) j++;
      if (Math.abs(angle[j] - angle[i]) < TURN * 0.98) break;
      const d = Math.hypot(x[i] - x[j], y[i] - y[j]);
      if (d < best - 0.5 && over[j] < 0 && over[i] < 0) { best = d; from = i; to = j; }
    }
    if (to > from + 1) { shift(to, from + 1 - to); strays(); }
  }

  let wide = 7;
  return {
    things,
    // Starts from a line of spots.
    set(points, radius) {
      n = points.length;
      wide = radius * 1.9;
      points.forEach((p, i) => { x[i] = p.x; y[i] = p.y; });
      for (const list of [vx, vy, ax, ay, lift]) list.fill(0);
      on.fill(-1); over.fill(-1);
      spare = 0;
      quick = 0;
      inside = at(x[n - 1], y[n - 1]);
      over[n - 1] = inside;
      for (const b of boxes) { b.off = false; b.strain = 0; b.load = null; }
      measure();
    },
    // One frame: the nozzle is at (hx, hy), and the end goes to (px, py). Returns how far the busiest bead moved.
    frame(dt, hx, hy, px, py) {
      x[0] = hx; y[0] = hy;
      const fromX = x[n - 1];
      const fromY = y[n - 1];
      const way = Math.hypot(px - fromX, py - fromY);
      quick += (clamp(way / Math.max(dt, 0.001) / 2500, 0, 1) - quick) * 0.2;
      spare = Math.min(spare + dt, 0.05);
      const steps = Math.floor(spare / STEP);
      spare -= steps * STEP;
      const pieces = Math.ceil(way / FAST);
      let done = 0;
      for (let s = 1; s <= Math.max(1, steps); s++) {
        const upTo = Math.ceil((pieces * s) / Math.max(1, steps));
        while (done < upTo) { done++; lead(fromX + ((px - fromX) * done) / pieces, fromY + ((py - fromY) * done) / pieces); }
        if (s === 1 || way) feed(); else if (s % 2) feed(); else measure();
        if (steps) step();
      }
      x[n - 1] = px; y[n - 1] = py;
      measure();
      strays();
      catches(dt);
      let busy = way;
      for (let i = 1; i < n - 1; i++) busy = Math.max(busy, Math.abs(vx[i]) + Math.abs(vy[i]));
      return busy;
    },
    get n() { return n; },
    get x() { return x; },
    get y() { return y; },
    get over() { return over; },
    get on() { return on; },
    get inside() { return inside; },
    get long() { return long; },
    get boxes() { return boxes; },
    depth: (b, px, py) => depth(b, px, py, 0),
    // The things that just let go since last time.
    snaps() { const s = snaps; snaps = []; return s; },
  };
}
