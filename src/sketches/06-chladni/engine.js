const PI = Math.PI;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULTS = { grains: 7000, m: 1, n: 2 };
export const PRESETS = [
  { id: "1-2", m: 1, n: 2 },
  { id: "1-3", m: 1, n: 3 },
  { id: "2-3", m: 2, n: 3 },
  { id: "1-5", m: 1, n: 5 },
];
export const MODE_MAX = 8;
export const GRAINS_MIN = 2000;
export const GRAINS_MAX = 12000;
export const SPEED = 0.42;
export const NEAR = 0.1;
export const AMBIENT = 0.05;
export const ENTRANCE = 2.2;
export const WAKE_SPAN = 1.1;
export const WAKE_RAMP = 0.35;
export const QUIET = 0.03;
export const MODE_EASE = 6;
export const SLIDE = 0.25;
export const SLIDE_MIN = 0.15;
export const SLIDE_MAX = 0.5;
export const LIFT = 0.3;
export const FLIGHT = 0.5;
export const FLIGHT_EASE = 0.12;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function amplitude(x, y, m, n) {
  return Math.cos(n * PI * x) * Math.cos(m * PI * y) - Math.cos(m * PI * x) * Math.cos(n * PI * y);
}

export function gradientInto(out, x, y, m, n) {
  const cnx = Math.cos(n * PI * x);
  const cmx = Math.cos(m * PI * x);
  const cny = Math.cos(n * PI * y);
  const cmy = Math.cos(m * PI * y);
  out[0] = PI * (m * Math.sin(m * PI * x) * cny - n * Math.sin(n * PI * x) * cmy);
  out[1] = PI * (n * cmx * Math.sin(n * PI * y) - m * cnx * Math.sin(m * PI * y));
  return out;
}

export function makeWorld(seed, opts = {}) {
  const w = {
    seed: seed >>> 0,
    rng: mulberry32(seed),
    count: Math.round(opts.grains ?? DEFAULTS.grains),
    x: null,
    y: null,
    wake: null,
    slide: null,
    dir: null,
    spread: null,
    fx: null,
    fy: null,
    fly: null,
    m: opts.m ?? DEFAULTS.m,
    n: opts.n ?? DEFAULTS.n,
    mt: opts.m ?? DEFAULTS.m,
    nt: opts.n ?? DEFAULTS.n,
    age: 0,
    jitter: 1,
    step: 0,
    quiet: 0,
  };
  w.x = new Float32Array(w.count);
  w.y = new Float32Array(w.count);
  w.wake = new Float32Array(w.count);
  w.slide = new Float32Array(w.count);
  w.dir = new Int8Array(w.count);
  w.spread = new Uint8Array(w.count);
  w.fx = new Float32Array(w.count);
  w.fy = new Float32Array(w.count);
  w.fly = new Float32Array(w.count);
  scatterAll(w);
  return w;
}

export function scatterAll(w) {
  for (let i = 0; i < w.count; i++) {
    w.x[i] = w.rng();
    w.y[i] = w.rng();
    w.wake[i] = WAKE_SPAN * Math.hypot(w.x[i] - 0.5, w.y[i] - 0.5) + 0.3 * w.rng();
    w.slide[i] = 0;
    w.spread[i] = 0;
    w.fly[i] = 0;
  }
  w.age = 0;
}

export function setMode(w, m, n) {
  if (w.mt === m && w.nt === n) return;
  w.mt = m;
  w.nt = n;
  lift(w, LIFT);
}

export function lift(w, radius) {
  for (let i = 0; i < w.count; i++) {
    const th = w.rng() * 2 * PI;
    const r = radius * Math.sqrt(w.rng());
    w.fx[i] = clamp01(w.x[i] + Math.cos(th) * r);
    w.fy[i] = clamp01(w.y[i] + Math.sin(th) * r);
    w.fly[i] = 1;
    w.spread[i] = 0;
    w.slide[i] = 0;
  }
}

export function setGrains(w, count) {
  const c = Math.max(GRAINS_MIN, Math.min(GRAINS_MAX, Math.round(count)));
  if (c === w.count) return w.count;
  const x = new Float32Array(c);
  const y = new Float32Array(c);
  const wake = new Float32Array(c);
  const slide = new Float32Array(c);
  const dir = new Int8Array(c);
  const spread = new Uint8Array(c);
  const fx = new Float32Array(c);
  const fy = new Float32Array(c);
  const fly = new Float32Array(c);
  const keep = Math.min(c, w.count);
  for (let i = 0; i < keep; i++) {
    x[i] = w.x[i];
    y[i] = w.y[i];
    wake[i] = w.wake[i];
    slide[i] = w.slide[i];
    dir[i] = w.dir[i];
    spread[i] = w.spread[i];
    fx[i] = w.fx[i];
    fy[i] = w.fy[i];
    fly[i] = w.fly[i];
  }
  for (let i = keep; i < c; i++) {
    x[i] = w.rng();
    y[i] = w.rng();
    wake[i] = 0;
    slide[i] = 0;
    spread[i] = 0;
    fly[i] = 0;
  }
  w.x = x;
  w.y = y;
  w.wake = wake;
  w.slide = slide;
  w.dir = dir;
  w.spread = spread;
  w.fx = fx;
  w.fy = fy;
  w.fly = fly;
  w.count = c;
  return c;
}

export function stir(w, cx, cy, r) {
  const r2 = r * r;
  for (let i = 0; i < w.count; i++) {
    const dx = w.x[i] - cx;
    const dy = w.y[i] - cy;
    if (dx * dx + dy * dy > r2) continue;
    w.fx[i] = clamp01(w.x[i] + (w.rng() - 0.5) * 2 * r);
    w.fy[i] = clamp01(w.y[i] + (w.rng() - 0.5) * 2 * r);
    w.fly[i] = 1;
    w.spread[i] = 0;
    w.slide[i] = 0;
  }
}

const g = [0, 0];

export function step(w, dt, still = false) {
  w.age += dt;
  const ease = Math.min(1, w.age / ENTRANCE);
  const jitter = still ? 0 : AMBIENT + (1 - AMBIENT) * (1 - ease) * (1 - ease);
  w.jitter = jitter;
  const k = 1 - Math.exp(-dt * MODE_EASE);
  w.m += (w.mt - w.m) * k;
  w.n += (w.nt - w.n) * k;
  if (Math.abs(w.mt - w.m) < 0.0005) w.m = w.mt;
  if (Math.abs(w.nt - w.n) < 0.0005) w.n = w.nt;
  const { m, n, x, y, rng, wake, slide, dir, spread, fx, fy, fly } = w;
  const jt = jitter * dt * 2;
  const glide = 1 - Math.exp(-dt / FLIGHT_EASE);
  const flight = dt / FLIGHT;
  let quiet = 0;
  let airborne = 0;
  for (let i = 0; i < w.count; i++) {
    const awake = w.age - wake[i];
    if (awake <= 0) continue;
    const px = x[i];
    const py = y[i];
    if (fly[i] > 0) {
      x[i] = px + (fx[i] - px) * glide;
      y[i] = py + (fy[i] - py) * glide;
      fly[i] = Math.max(0, fly[i] - flight);
      airborne++;
      continue;
    }
    const a = amplitude(px, py, m, n);
    gradientInto(g, px, py, m, n);
    const gl = Math.hypot(g[0], g[1]);
    const near = Math.abs(a) < QUIET;
    if (!near && Math.abs(a) > 2 * QUIET) spread[i] = 0;
    if (near && !spread[i] && gl > 1e-6) {
      spread[i] = 1;
      slide[i] = SLIDE_MIN + (SLIDE_MAX - SLIDE_MIN) * rng();
      dir[i] = rng() < 0.5 ? -1 : 1;
    }
    const s = a < 0 ? 1 : -1;
    const push = SPEED * dt * Math.min(1, Math.abs(a) / NEAR);
    let dx;
    let dy;
    if (gl < 1e-9) {
      const th = rng() * 2 * PI;
      dx = Math.cos(th);
      dy = Math.sin(th);
    } else {
      dx = (s * g[0]) / gl;
      dy = (s * g[1]) / gl;
    }
    const ramp = Math.min(1, awake / WAKE_RAMP);
    let nx = px + dx * push * ramp + (rng() - 0.5) * jt;
    let ny = py + dy * push * ramp + (rng() - 0.5) * jt;
    if (slide[i] > 0 && gl > 1e-6) {
      const len = Math.min(slide[i], SLIDE * dt);
      nx += (-g[1] / gl) * dir[i] * len;
      ny += (g[0] / gl) * dir[i] * len;
      slide[i] -= len;
    }
    x[i] = clamp01(nx);
    y[i] = clamp01(ny);
    if (x[i] !== nx || y[i] !== ny) dir[i] = -dir[i];
    if (near) quiet++;
  }
  w.step++;
  w.quiet = quiet / w.count;
  w.airborne = airborne / w.count;
  return w.quiet;
}

export function settle(w, steps = 420, dt = 1 / 60) {
  w.age = ENTRANCE;
  w.m = w.mt;
  w.n = w.nt;
  w.fly.fill(0);
  for (let i = 0; i < steps; i++) step(w, dt, true);
}

export function modeLabel(w) {
  return `${Math.round(w.mt)}, ${Math.round(w.nt)}`;
}

export function quietPct(w) {
  return Math.round(w.quiet * 100);
}
