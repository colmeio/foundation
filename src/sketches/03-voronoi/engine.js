export const BASE_GRAVITY = 1500 / 960;
export const VMAX = 760 / 960;
export const SPAWN_EVERY = 0.5;
const SPAWN_FIRST = 0.05;
const HOLD_FULL = 5;
export const DISSOLVE = 0.9;
export const BLOOM_LIFE = 0.5;
export const EDGE = 1 / 120;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tint(w) {
  if (w.rng() < 0.12) return 0.34 + w.rng() * 0.26;
  return 0.05 + w.rng() * 0.25;
}

export function makeWorld(seed, opts = {}) {
  return {
    seed: seed >>> 0,
    rng: mulberry32(seed),
    gravity: opts.gravity ?? BASE_GRAVITY,
    max: opts.max ?? 56,
    auto: opts.auto ?? true,
    sites: [],
    falling: [],
    blooms: [],
    spawnT: SPAWN_EVERY - SPAWN_FIRST,
    t: 0,
    phase: "growing",
    hold: 0,
    fade: 0,
    cycles: 0,
    dirty: true,
  };
}

export function resetPlane(w) {
  w.sites.length = 0;
  w.falling.length = 0;
  w.blooms.length = 0;
  w.spawnT = SPAWN_EVERY - SPAWN_FIRST;
  w.phase = "growing";
  w.hold = 0;
  w.fade = 0;
  w.cycles += 1;
  w.dirty = true;
}

export function setCapacity(w, n) {
  w.max = n;
  if (w.phase === "full" && w.sites.length < n) {
    w.phase = "growing";
    w.spawnT = SPAWN_EVERY - SPAWN_FIRST;
  }
}

export function spawnAt(w, x, y) {
  if (w.sites.length + w.falling.length >= w.max) return false;
  w.falling.push({
    x: Math.min(1 - EDGE, Math.max(EDGE, x)),
    y: -0.012,
    vx: (w.rng() - 0.5) * 0.031,
    vy: 0.021,
    restY: Math.min(0.98, Math.max(0.03, y)),
    u: tint(w),
  });
  return true;
}

function autoSpawn(w) {
  spawnAt(w, 0.06 + w.rng() * 0.88, 0.08 + w.rng() * 0.86);
}

export function step(w, dt) {
  w.t += dt;
  if (w.phase === "dissolving") {
    w.fade += dt;
    if (w.fade >= DISSOLVE) resetPlane(w);
    return;
  }
  if (w.phase === "full") {
    w.hold += dt;
    if (w.hold >= HOLD_FULL) {
      w.phase = "dissolving";
      w.fade = 0;
    }
    return;
  }
  w.spawnT += dt;
  if (w.auto && w.spawnT >= SPAWN_EVERY) {
    w.spawnT -= SPAWN_EVERY;
    autoSpawn(w);
  }
  for (let i = w.falling.length - 1; i >= 0; i--) {
    const f = w.falling[i];
    f.vy = Math.min(f.vy + w.gravity * dt, VMAX);
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.x < EDGE || f.x > 1 - EDGE) {
      f.vx *= -0.6;
      f.x = Math.min(1 - EDGE, Math.max(EDGE, f.x));
    }
    if (f.y >= f.restY) {
      w.sites.push({ x: f.x, y: f.restY, u: f.u });
      w.blooms.push({ x: f.x, y: f.restY, t0: w.t });
      w.falling.splice(i, 1);
      w.dirty = true;
    }
  }
  for (let i = w.blooms.length - 1; i >= 0; i--) {
    if (w.t - w.blooms[i].t0 > BLOOM_LIFE) w.blooms.splice(i, 1);
  }
  if (w.sites.length >= w.max && w.falling.length === 0) {
    w.phase = "full";
    w.hold = 0;
  }
}

function clipCloser(poly, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const c = (bx * bx + by * by - ax * ax - ay * ay) / 2;
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % n];
    const fp = p[0] * dx + p[1] * dy - c;
    const fq = q[0] * dx + q[1] * dy - c;
    if (fp <= 0) out.push(p);
    if (fp <= 0 !== fq <= 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

function farthest(poly, x, y) {
  let r = 0;
  for (const v of poly) {
    const q = (v[0] - x) * (v[0] - x) + (v[1] - y) * (v[1] - y);
    if (q > r) r = q;
  }
  return r;
}

export function cellPolygons(sites, w, h, margin = 0) {
  const n = sites.length;
  const px = sites.map((s) => s.x * w);
  const py = sites.map((s) => s.y * h);
  const others = sites.map((_, i) =>
    Array.from({ length: n }, (_, j) => j)
      .filter((j) => j !== i)
    .sort((a, b) => (px[a] - px[i]) ** 2 + (py[a] - py[i]) ** 2 - ((px[b] - px[i]) ** 2 + (py[b] - py[i]) ** 2))
  );
  return sites.map((_, i) => {
    let poly = [
      [-margin, -margin],
      [w + margin, -margin],
      [w + margin, h + margin],
      [-margin, h + margin],
    ];
    const x = px[i];
    const y = py[i];
    for (const j of others[i]) {
      const d2 = (px[j] - x) ** 2 + (py[j] - y) ** 2;
      if (d2 === 0) {
        if (j < i) return [];
        continue;
      }
      if (d2 >= 4 * farthest(poly, x, y)) break;
      poly = clipCloser(poly, x, y, px[j], py[j]);
      if (poly.length < 3) break;
    }
    return poly.length >= 3 ? poly : [];
  });
}
