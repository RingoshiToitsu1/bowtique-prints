// The stunt: header -> leap -> catch the button -> swing -> let go -> land on the saucer.
// Everything is planned and simulated once, at 480 Hz, when the stunt is created.
// step(dt) only moves along that recording, so any frame rate gives the same path.
// Page pixels, y down. scale = pixels per unit (1 unit = the logo's height).
// rot is clockwise-positive radians, ready for CSS rotate().

const H = 1 / 480;
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

const DEFAULTS = {
  hand: 1.02, // units from the root (feet) up to the gripping palm
  com: 0.5, // units from the root up to the centre of mass
  halfWidth: 0.3, // units kept clear of the sides of the screen
  hop: 0.2, // units the leap rises before the fall
  leapTime: 0.3, // seconds of the "leap" clip before "air" takes over
  backSwing: 78 * RAD, // how far he swings back to the left
  flips: 1,
  grab: 2.6, // how much speed the catch and the first swing cost him, per second
  flyBase: 0.66, // seconds in the air after letting go, plus 0.04 per unit of distance
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (u) => u * u * (3 - 2 * u);

/* Gravity eases off for a moment around the top of an arc: the hang time. */
const fall = (g, vy) => {
  const w = vy / (g * 0.09);
  return g * (1 - 0.42 * Math.exp(-w * w));
};

/* Height change and end speed after T seconds of free flight. */
function drop(vy, g, T) {
  let y = 0;
  let left = T;
  while (left > 1e-9) {
    const h = Math.min(H, left);
    const next = vy + fall(g, vy) * h;
    y += ((vy + next) / 2) * h;
    vy = next;
    left -= h;
  }
  return { y, vy };
}

/* Root of f between lo and hi (f rises). Regula falsi with the Illinois fix. */
function solve(f, lo, hi, tol, n = 40) {
  let a = f(lo);
  let b = f(hi);
  if (a >= 0) return lo;
  if (b <= 0) return hi;
  let side = 0;
  let x = lo;
  for (let i = 0; i < n; i++) {
    x = i % 4 === 3 ? (lo + hi) / 2 : (lo * b - hi * a) / (b - a);
    const y = f(x);
    if (Math.abs(y) < tol) break;
    if (y < 0) {
      lo = x;
      a = y;
      if (side < 0) b /= 2;
      side = -1;
    } else {
      hi = x;
      b = y;
      if (side > 0) a /= 2;
      side = 1;
    }
  }
  return x;
}

/* Launch speed (up is negative) that changes the height by dy in T seconds. */
function launch(dy, g, T) {
  let v = dy / T - (g * T) / 2;
  for (let i = 0; i < 12; i++) {
    const miss = drop(v, g, T).y - dy;
    v -= miss / T;
    if (Math.abs(miss) < 1e-4) break;
  }
  return v;
}

/* Gravity and launch speed for a fall of dy in T seconds that first rises by `rise`. */
function arc(dy, rise, T) {
  const top = (g) => {
    let v = launch(dy, g, T);
    let y = 0;
    while (v < 0) {
      const next = v + fall(g, v) * H;
      y -= ((v + next) / 2) * H;
      v = next;
    }
    return y;
  };
  const g = solve((x) => top(x) - rise, 1, (12 * (Math.abs(dy) + rise)) / (T * T), 0.05);
  return { g, vy: launch(dy, g, T) };
}

const hermite = (a, va, b, vb, T, t) => {
  const u = clamp(t / T, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    a * (2 * u3 - 3 * u2 + 1) + va * T * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + vb * T * (u3 - u2)
  );
};

/* One catch and swing. Cartesian elastic pendulum: a mass on a springy arm,
   the arm on a button that is itself on springs. Speed is never reset. */
function swing(c, catchAt, pump, letGo, rec) {
  const s = { ...catchAt };
  const b = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 };
  let low = 0;
  let back = false;
  const max = 1.5 / H;
  for (let i = 0; i <= max; i++) {
    const gx = c.grip.x + b.x;
    const gy = c.grip.y + b.y + b.r * c.lever;
    const dx = s.x - gx;
    const dy = s.y - gy;
    const r = Math.hypot(dx, dy);
    const ux = dx / r;
    const uy = dy / r;
    const a = Math.atan2(dx, dy); // 0 hanging, positive to the right
    const wx = s.vx - b.vx;
    const wy = s.vy - b.vy - b.vr * c.lever;
    const vr = wx * ux + wy * uy;
    const vt = wx * uy - wy * ux;
    const spin = vt / r;
    if (!back && a < 0 && spin > 0) back = true;
    low = Math.min(low, a);
    if (rec) rec({ gx, gy, r, a, spin, s, b });
    if (a < -2.6 || (back && spin < 0)) return { failed: true, low, a };
    const long = r - c.len;
    // a straight arm pulls hard; a bent one only pushes back a little
    const pull = long > 0 ? Math.max(0, c.armK * long + c.armC * vr * Math.min(1, (long / c.len) * 14)) : 0.5 * c.armK * long;
    // the kick builds up as he comes off the top of the back swing
    const push = back ? pump * smooth(clamp((a - low) / 1.1, 0, 1)) - 0.3 * vt : -c.drag * vt;
    const ax = -pull * ux + push * uy;
    const ay = -pull * uy - push * ux + c.g;
    const was = { ...s };
    s.vx += ax * H;
    s.vy += ay * H;
    s.x += s.vx * H;
    s.y += s.vy * H;
    plate(c, b, pull * ux, pull * uy);
    if (!back || spin < 0) continue;
    const nx = s.x - c.grip.x - b.x;
    const ny = s.y - c.grip.y - b.y - b.r * c.lever;
    const na = Math.atan2(nx, ny);
    if (na < letGo) continue;
    // He lets go inside this sub-step: go back along the line to the exact moment.
    const k = (na - letGo) / (na - a);
    const mix = (m) => s[m] + (was[m] - s[m]) * k;
    return {
      x: mix("x"),
      y: mix("y"),
      vx: mix("vx"),
      vy: mix("vy"),
      a: letGo,
      spin: (na - a) / H,
      r: r + (Math.hypot(nx, ny) - r) * (1 - k),
      late: k * H,
      low,
      b: { ...b },
      speed: Math.hypot(mix("vx"), mix("vy")),
    };
  }
  return { failed: true, low };
}

/* The button: a plate on springs, pulled at its right end. */
function plate(c, b, fx, fy) {
  b.vx += (fx / 3.2 - 1100 * b.x - 9 * b.vx) * H;
  b.vy += (fy / 3.2 - 1100 * b.y - 9 * b.vy) * H;
  b.vr += ((fy * 0.55) / (3.2 * c.lever) - 1500 * b.r - 10 * b.vr) * H;
  b.x += b.vx * H;
  b.y += b.vy * H;
  b.r += b.vr * H;
}

function plan(opts, o) {
  const { from, seat, button, scaleFrom: S, scaleTo: E, viewport } = opts;
  const width = viewport.width;
  const start = { x: from.x, y: from.y - o.com * S };
  const end = { x: seat.x, y: seat.y - o.com * E };
  const grip = {
    x: button.right - Math.min(0.09 * S, (button.right - button.left) * 0.2),
    y: button.top + (button.bottom - button.top) * 0.6,
  };
  const len = (o.hand - o.com) * S;
  const c = {
    grip,
    len,
    lever: Math.max(20, (button.right - button.left) / 2),
    g: 42 * len, // about 6.5 rad/s for small swings
    armK: 1500,
    armC: 42,
    drag: o.grab,
  };
  const fallBy = grip.y + len * 0.8 - start.y;
  if (fallBy < 0.5 * S || seat.x - grip.x < 0.45 * S || Math.abs(grip.x - from.x) > 4 * S) return null;

  // The leap: pick the lean at the catch that gives the wanted back swing.
  const leapT = Math.round(clamp(0.5 + 0.08 * (fallBy / S), 0.55, 0.78) / H) * H;
  const leapTo = (lean) => {
    const to = { x: grip.x + len * Math.sin(lean), y: grip.y + len * Math.cos(lean) };
    const { g, vy } = arc(to.y - start.y, o.hop * S, leapT);
    const vx = (to.x - start.x) / leapT;
    return { ...to, vx, vy: drop(vy, g, leapT).vy, g, vy0: vy, lean };
  };
  const lean = solve((a) => -swing(c, leapTo(a), 0, 9).low - o.backSwing, 4 * RAD, 62 * RAD, 0.01);
  const leap = leapTo(lean);

  // The flight: time and gravity are chosen, which fixes the speed he needs. The
  // angle at which he lets go and the kick of his forward swing are then tuned
  // until the real pendulum gives exactly that speed.
  const dist = Math.hypot(end.x - grip.x, end.y - grip.y) / S;
  const T = clamp(o.flyBase + 0.04 * dist, 0.6, 1);
  const g = clamp(26 - 1.7 * dist, 15, 23) * S; // short flights go up more than along
  const need = (r) => Math.hypot((end.x - r.x) / T, launch(end.y - r.y, g, T));
  const kick = (angle) =>
    solve(
      (q) => {
        const r = swing(c, leap, q, angle);
        return r.failed ? -500 : r.speed - need(r);
      },
      -60 * S,
      300 * S,
      0.01,
    );
  const turn = (r) => Math.atan2(-r.vy, r.vx) - Math.atan2(-launch(end.y - r.y, g, T), (end.x - r.x) / T);
  const letGo = solve(
    (angle) => {
      const r = swing(c, leap, kick(angle), angle);
      return r.failed ? 1 : turn(r);
    },
    15 * RAD,
    115 * RAD,
    1e-5,
    24,
  );
  const pump = kick(letGo);
  const out = swing(c, leap, pump, letGo);
  if (out.failed) return null;
  const miss = Math.hypot(out.x + out.vx * T - end.x, out.y + drop(out.vy, g, T).y - end.y);
  if (miss > 0.5) return null;
  return { c, start, end, leap, leapT, out, T, g, pump, letGo, width };
}

function record(opts, o, p) {
  const { scaleFrom: S, scaleTo: E, seat } = opts;
  const frames = [];
  const marks = {};
  // Legs and bow: a lighter pendulum tied to the body by a soft spring.
  const legs = { a: 0, v: 0 };
  let was = 0;
  const add = (f) => {
    const w = clamp((f.rot - was) / H, -40, 40);
    was = f.rot;
    legs.v += (190 * (f.rot - legs.a) + 13 * (w - legs.v)) * H;
    legs.a += legs.v * H;
    // positive: feet trail to the right of the body's own axis
    f.lag = Math.tanh((f.rot - legs.a) * 2.6);
    f.t = frames.length * H;
    frames.push(f);
  };
  const rest = { x: 0, y: 0, rot: 0 };
  const rooted = (phase, x, y, rot, scale, stretch, pull) => ({
    phase,
    origin: "root",
    x: x - o.com * scale * Math.sin(rot),
    y: y + o.com * scale * Math.cos(rot),
    rot,
    scale,
    stretch,
    pull,
  });
  // `late`: how long he has been flying when the first sample is taken.
  const flight = (x, y, vx, vy, g, T, each, late = 0) => {
    const move = (d) => {
      const next = vy + fall(g, vy) * d;
      x += vx * d;
      y += ((vy + next) / 2) * d;
      vy = next;
    };
    move(late);
    for (let t = late; t < T - 1e-6; t += H) {
      each(x, y, t);
      move(H);
    }
    return { vx, vy };
  };

  let hit;
  let b = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 };
  let c = { lever: 100 };
  if (p.hop) {
    const spin = -TAU * p.turns * Math.sign(p.vx || 1) * -1;
    hit = flight(p.start.x, p.start.y, p.vx, p.vy, p.g, p.T, (x, y, t) => {
      const u = t / p.T;
      const phase = t < o.leapTime ? "leap" : "fly";
      add(rooted(phase, x, y, spin * smooth(u), S + (E - S) * smooth(u), 1, rest));
    });
  } else {
    c = p.c;
    const spin0 = (p.leap.vx * Math.cos(p.leap.lean) - p.leap.vy * Math.sin(p.leap.lean)) / c.len;
    // He tips over towards the button, then is already turning with the swing at the catch.
    const turnT = 0.1;
    const far = -p.leap.lean + (spin0 * turnT) / 2;
    const tip = (t) => {
      const v = t - (p.leapT - turnT);
      return v < 0 ? hermite(0, 0, far, 0, p.leapT - turnT, t) : far - (spin0 * v * v) / (2 * turnT);
    };
    flight(p.start.x, p.start.y, p.leap.vx, p.leap.vy0, p.leap.g, p.leapT, (x, y, t) =>
      add(rooted(t < o.leapTime ? "leap" : "air", x, y, tip(t), S, 1, rest)),
    );
    marks.catch = frames.length * H;
    swing(c, p.leap, p.pump, p.letGo, (q) =>
      add({
        phase: "swing",
        origin: "grip",
        x: q.gx,
        y: q.gy,
        rot: -q.a,
        scale: S,
        stretch: (q.r + o.com * S) / (o.hand * S),
        pull: { x: q.b.x, y: q.b.y, rot: q.b.r },
      }),
    );
    marks.release = frames.length * H;
    b = { ...p.out.b };
    let st = (p.out.r + o.com * S) / (o.hand * S) - 1;
    const rel = p.out;
    hit = flight(rel.x, rel.y, rel.vx, rel.vy, p.g, p.T, (x, y, t) => {
      const u = t / p.T;
      const rot = hermite(-rel.a, -rel.spin, -TAU * o.flips, o.flips ? -1.5 : 0, p.T, t);
      const pull = { x: b.x, y: b.y, rot: b.r };
      add(rooted("fly", x, y, rot, S + (E - S) * smooth(u), 1 + st, pull));
      st *= 1 - 16 * H;
      plate(c, b, 0, 0);
    }, p.out.late);
  }
  marks.land = frames.length * H;
  // On the saucer. He stays put; the button finishes its jiggle.
  const turns = Math.round(was / TAU) * TAU;
  was -= turns;
  legs.a -= turns;
  const size = () => Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.r) * c.lever + (Math.abs(b.vx) + Math.abs(b.vy)) / 33;
  for (let i = 0; i < 2 / H && (i < 0.9 / H || size() > 0.04); i++) {
    add({
      phase: "land",
      origin: "root",
      x: seat.x,
      y: seat.y,
      rot: 0,
      scale: E,
      stretch: 1,
      pull: { x: b.x, y: b.y, rot: b.r },
    });
    plate(c, b, 0, 0);
  }
  marks.end = frames.length * H;
  frames.push({ ...frames[frames.length - 1], t: marks.end, lag: 0, pull: rest });
  return { frames, marks, impact: hit };
}

/* No button to grab (or no room for it): one big hop straight to the saucer. */
function hop(opts, o) {
  const { from, seat, scaleFrom: S, scaleTo: E } = opts;
  const start = { x: from.x, y: from.y - o.com * S };
  const end = { x: seat.x, y: seat.y - o.com * E };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const far = Math.hypot(dx, dy) / S;
  const T = Math.round(clamp(0.7 + 0.07 * far, 0.75, 1.25) / H) * H;
  const { g, vy } = arc(dy, Math.max(0.45 * S, 0.45 * S - dy), T);
  return { hop: true, start, end, T, g, vy, vx: dx / T, turns: far > 2.5 ? 1 : 0 };
}

export function createStunt(options, tune = {}) {
  const o = { ...DEFAULTS, ...tune };
  const width = options.viewport.width;
  let p = options.button ? plan(options, o) : null;
  let run = p && record(options, o, p);
  if (run) {
    // Sideways he must stay on the screen all the way; if not, hop instead.
    const out = run.frames.some((f) => {
      const k = f.origin === "grip" ? o.hand * f.stretch - o.com : -o.com;
      const x = f.x - Math.sin(f.rot) * k * f.scale;
      return x < o.halfWidth * f.scale || x > width - o.halfWidth * f.scale;
    });
    if (out || run.frames.some((f) => !Number.isFinite(f.x + f.y + f.rot + f.stretch))) run = null;
  }
  if (!run) {
    p = hop(options, o);
    run = record(options, o, p);
  }
  const { frames, marks } = run;
  let clock = 0;

  const sample = (t) => {
    const at = clamp(t * 480, 0, frames.length - 1);
    const near = Math.round(at);
    const i = Math.abs(at - near) < 1e-6 ? near : Math.floor(at);
    const a = frames[i];
    const z = frames[Math.min(i + 1, frames.length - 1)];
    const u = z.phase === a.phase ? Math.max(0, at - i) : 0;
    const mix = (m, n) => m + (n - m) * u;
    return {
      phase: a.phase,
      x: mix(a.x, z.x),
      y: mix(a.y, z.y),
      rot: mix(a.rot, z.rot),
      scale: mix(a.scale, z.scale),
      origin: a.origin,
      lag: mix(a.lag, z.lag),
      stretch: mix(a.stretch, z.stretch),
      t: Math.min(Math.max(t, 0), marks.end),
      buttonPull: {
        x: mix(a.pull.x, z.pull.x),
        y: mix(a.pull.y, z.pull.y),
        rot: mix(a.pull.rot, z.pull.rot),
      },
      done: i >= frames.length - 1,
    };
  };

  return {
    kind: p.hop ? "hop" : "swing",
    marks, // seconds: catch, release, land (touchdown), end
    impact: run.impact, // speed at touchdown, px/s
    sample,
    step(dt) {
      if (dt > 0) clock += dt;
      return sample(clock);
    },
    plan: p,
  };
}
