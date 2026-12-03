import {
  GRID_W,
  PRESETS,
  makeWorld,
  step,
  stats,
  setPreset,
  reset,
  paintAt,
  mulberry32,
} from "../src/sketches/05-turing/engine.js";

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) {
    pass++;
    console.log(`ok ${pass} - ${name}`);
  } else {
    fail++;
    console.log(`FAIL ${fail} - ${name} ${detail}`);
  }
};

const sum = (a) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
};

ok("presets: five unique recipes in valid ranges", (() => {
  const ids = new Set(PRESETS.map((p) => p.id));
  if (ids.size !== 5) return false;
  return PRESETS.every((p) => p.f > 0 && p.f < 0.15 && p.k > 0 && p.k < 0.075 && p.blurb.length > 3);
})(), JSON.stringify(PRESETS));

{
  const w = makeWorld(1234, "mitosis", 144);
  const w2 = makeWorld(1234, "mitosis", 144);
  ok("determinism: same seed makes identical fields", sum(w.v) === sum(w2.v) && sum(w.u) === sum(w2.u));
  step(w, 200);
  step(w2, 200);
  ok("determinism: same seed, 200 steps, still identical", sum(w.v) === sum(w2.v) && sum(w.u) === sum(w2.u));
}

{
  const w = makeWorld(42, "mitosis", 144);
  w.v.fill(0);
  w.u.fill(1);
  step(w, 300);
  let maxU = 0;
  let maxV = 0;
  for (let i = 0; i < w.u.length; i++) {
    maxU = Math.max(maxU, Math.abs(w.u[i] - 1));
    maxV = Math.max(maxV, w.v[i]);
  }
  ok("invariant: no seed chemical stays absent and u returns to 1", maxU < 1e-6 && maxV < 1e-9, `maxU=${maxU} maxV=${maxV}`);
}

{
  const w = makeWorld(7, "coral", 144);
  w.v.fill(0);
  w.u.fill(0.5);
  step(w, 300);
  let spread = 0;
  let min = 2;
  let max = -2;
  for (let i = 0; i < w.u.length; i++) {
    spread = Math.max(spread, Math.abs(w.u[i] - w.u[0]));
    min = Math.min(min, w.u[i]);
    max = Math.max(max, w.u[i]);
  }
  ok("uniform field stays uniform (laplacian exact on constants)", spread < 1e-12, `spread=${spread}`);
  ok("uniform u=0.5 relaxes toward 1 (feed law only)", max > 0.99 && min > 0.99, `min=${min} max=${max}`);
}

{
  const w = makeWorld(99, "mitosis", 144);
  const s0 = stats(w);
  step(w, 1500);
  const s1 = stats(w);
  ok("growth: coat coverage multiplies from the seeds", s1.cover > s0.cover * 3, `cover ${s0.cover.toFixed(4)} -> ${s1.cover.toFixed(4)}`);
  ok("growth: mean v positive and meaningful", s1.meanV > 0.02, `meanV=${s1.meanV.toFixed(4)}`);
  step(w, 2500);
  const s2 = stats(w);
  ok("bounded: coverage never floods the page", s2.cover < 0.9, `cover=${s2.cover.toFixed(4)}`);
  ok("alive: pattern still moving after 4000 steps", s2.life > 1e-6, `life=${s2.life.toExponential(2)}`);
  let lo = 2;
  let hi = -2;
  for (let i = 0; i < w.u.length; i++) {
    lo = Math.min(lo, w.u[i], w.v[i]);
    hi = Math.max(hi, w.u[i], w.v[i]);
  }
  ok("stability: both fields stay inside [-0.001, 1.001]", lo > -0.001 && hi < 1.001, `lo=${lo} hi=${hi}`);
}

{
  const w = makeWorld(5, "mitosis", 144);
  const w2 = makeWorld(5, "mitosis", 144);
  step(w, 2000);
  step(w2, 2000);
  setPreset(w2, "labyrinth");
  step(w2, 500);
  step(w, 500);
  ok("recipe switch: same history, different rules, different coats", sum(w.v) !== sum(w2.v));
}

{
  const w = makeWorld(11, "mitosis", 144);
  const c = Math.floor(w.h / 2) * w.w + Math.floor(w.w / 2);
  const before = w.v[c];
  paintAt(w, w.w / 2, w.h / 2, 6);
  ok("paint: brush plants the seed chemical at the target", w.v[c] > 0.5 && before < 0.05, `before=${before} after=${w.v[c]}`);
  step(w, 300);
  ok("painted seed survives and spreads", stats(w).cover > 0.002, `cover=${stats(w).cover.toFixed(4)}`);
}

{
  const w = makeWorld(2024, "mitosis", 144);
  step(w, 600);
  reset(w);
  const fresh = makeWorld(2024, "mitosis", 144);
  ok("reset: field returns to the original seeded state", sum(w.v) === sum(fresh.v) && w.step === 0);
}

{
  const w = makeWorld(77, "mitosis", 144);
  const t0 = performance.now();
  step(w, 1000);
  const dt = performance.now() - t0;
  ok("performance: 1000 steps of 192x144 in under 2.5 s", dt < 2500, `${dt.toFixed(0)} ms`);
}

{
  const w = makeWorld(3, "mitosis", 144);
  ok("world geometry: grid width and cell count", w.w === GRID_W && w.u.length === GRID_W * 144);
  ok("mulberry32: seeded generator is reproducible", mulberry32(9)() === mulberry32(9)());
}

console.log(fail === 0 ? `ALL ${pass} CHECKS PASSED` : `${fail} FAILED of ${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
