export const GRID_W = 192;
export const DU = 1.0;
export const DV = 0.5;
export const STEPS_BASE = 8;
export const V_FULL = 0.42;

export const PRESETS = [
  { id: "mitosis", f: 0.030, k: 0.062, blurb: "spots swell until they split, like cells dividing" },
  { id: "pulses", f: 0.025, k: 0.060, blurb: "solitons that breathe in and out without dividing" },
  { id: "coral", f: 0.0545, k: 0.062, blurb: "slow branching growth, a reef claiming the page" },
  { id: "labyrinth", f: 0.029, k: 0.057, blurb: "stripes chase each other into a maze" },
  { id: "worms", f: 0.078, k: 0.061, blurb: "fat wiggling lanes that never settle" },
];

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
  if (!w || !h || w < 10 || h < 10) return 144;
  return Math.min(260, Math.max(96, Math.round((GRID_W * h) / w)));
}

export function presetById(id) {
  return PRESETS.find((p) => p.id === id) || PRESETS[0];
}

function seedField(world) {
  world.u.fill(1);
  world.v.fill(0);
  const rng = mulberry32(world.seed);
  const blobs = 5 + Math.floor(rng() * 3);
  for (let b = 0; b < blobs; b++) {
    const cx = (0.14 + rng() * 0.72) * world.w;
    const cy = (0.14 + rng() * 0.72) * world.h;
    const r = 4 + rng() * 5;
    paintAt(world, cx, cy, r, 0.9, 0.5);
  }
  world.step = 0;
  world.flux = 0;
  world.lastN = 0;
}

export function makeWorld(seed, presetId = "mitosis", h = 144) {
  const p = presetById(presetId);
  const n = GRID_W * h;
  const world = {
    seed: seed >>> 0,
    w: GRID_W,
    h,
    f: p.f,
    k: p.k,
    preset: p.id,
    u: new Float32Array(n),
    v: new Float32Array(n),
    un: new Float32Array(n),
    vn: new Float32Array(n),
    step: 0,
    flux: 0,
    lastN: 0,
  };
  seedField(world);
  return world;
}

export function reset(world) {
  seedField(world);
}

export function setPreset(world, id) {
  const p = presetById(id);
  world.f = p.f;
  world.k = p.k;
  world.preset = p.id;
}

export function paintAt(world, cx, cy, r, vAdd = 0.9, uCut = 0.6) {
  const { w, h, u, v } = world;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let j = y0; j <= y1; j++) {
    for (let i = x0; i <= x1; i++) {
      const d = Math.hypot(i - cx, j - cy);
      if (d >= r) continue;
      const s = 1 - d / r;
      const idx = j * w + i;
      v[idx] = Math.min(1, v[idx] + vAdd * s);
      u[idx] = Math.max(0, u[idx] - uCut * s);
    }
  }
}

export function step(world, n = 1) {
  let u = world.u;
  let v = world.v;
  let un = world.un;
  let vn = world.vn;
  const { w, h, f, k } = world;
  let flux = 0;
  for (let s = 0; s < n; s++) {
    for (let j = 0; j < h; j++) {
      const row = j * w;
      const up = ((j + h - 1) % h) * w;
      const dn = ((j + 1) % h) * w;
      for (let i = 0; i < w; i++) {
        const l = (i + w - 1) % w;
        const r = (i + 1) % w;
        const idx = row + i;
        const uu = u[idx];
        const vv = v[idx];
        const lapU = 0.2 * (u[row + l] + u[row + r] + u[up + i] + u[dn + i]) + 0.05 * (u[up + l] + u[up + r] + u[dn + l] + u[dn + r]) - uu;
        const lapV = 0.2 * (v[row + l] + v[row + r] + v[up + i] + v[dn + i]) + 0.05 * (v[up + l] + v[up + r] + v[dn + l] + v[dn + r]) - vv;
        const uvv = uu * vv * vv;
        const nvv = vv + DV * lapV + uvv - (f + k) * vv;
        un[idx] = uu + DU * lapU - uvv + f * (1 - uu);
        vn[idx] = nvv;
        flux += Math.abs(nvv - vv);
      }
    }
    const tu = u;
    u = un;
    un = tu;
    const tv = v;
    v = vn;
    vn = tv;
    world.step++;
  }
  world.u = u;
  world.v = v;
  world.un = un;
  world.vn = vn;
  world.flux = flux;
  world.lastN = n;
}

export function stats(world) {
  const v = world.v;
  let sum = 0;
  let cover = 0;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    sum += x;
    if (x > 0.08) cover++;
  }
  const n = v.length;
  return {
    step: world.step,
    meanV: sum / n,
    cover: cover / n,
    life: world.flux / Math.max(1, world.lastN * n),
  };
}
