export const BASE_GRAVITY = 1500 / 960;
export const VMAX = 760 / 960;
export const SPAWN_EVERY = 0.5;
export const SPAWN_FIRST = 0.05;
export const HOLD_FULL = 5;
export const DISSOLVE = 0.9;
export const BLOOM_LIFE = 0.5;
export const GRID_W = 160;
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

export function gridH(w, h) {
  if (!w || !h || w < 10 || h < 10) return 120;
  return Math.min(220, Math.max(80, Math.round((GRID_W * h) / w)));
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

export function assign(sites, gw, gh) {
  const ids = new Int16Array(gw * gh).fill(-1);
  const n = sites.length;
  if (n === 0) return ids;
  const sx = new Float64Array(n);
  const sy = new Float64Array(n);
  for (let s = 0; s < n; s++) {
    sx[s] = sites[s].x * gw;
    sy[s] = sites[s].y * gh;
  }
  for (let y = 0, i = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++, i++) {
      let bi = 0;
      let bd = Infinity;
      for (let s = 0; s < n; s++) {
        const dx = sx[s] - x;
        const dy = sy[s] - y;
        const q = dx * dx + dy * dy;
        if (q < bd) {
          bd = q;
          bi = s;
        }
      }
      ids[i] = bi;
    }
  }
  return ids;
}

export function facets(ids, gw, gh) {
  const mask = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      const id = ids[i];
      if (id < 0) continue;
      const l = x > 0 ? ids[i - 1] : id;
      const u = y > 0 ? ids[i - gw] : id;
      if (l !== id || u !== id) mask[i] = 1;
    }
  }
  return mask;
}
