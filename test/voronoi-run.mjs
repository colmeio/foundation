import {
  mulberry32,
  makeWorld,
  step,
  spawnAt,
  setCapacity,
  resetPlane,
  assign,
  facets,
  gridH,
  BASE_GRAVITY,
  VMAX,
  SPAWN_EVERY,
  EDGE,
} from "../src/sketches/03-voronoi/engine.js";

let fails = 0;
let count = 0;
const ok = (c, msg) => {
  count++;
  if (!c) fails++;
  console.log(`${c ? "✓" : "✗"} ${msg}`);
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

console.log("— prng —");
{
  const a = mulberry32(1234);
  const b = mulberry32(1234);
  let same = true;
  for (let i = 0; i < 500; i++) if (a() !== b()) same = false;
  ok(same, "same seed reproduces the exact sequence");
  const c = mulberry32(1234);
  const d = mulberry32(1235);
  let diff = false;
  for (let i = 0; i < 50; i++) if (c() !== d()) diff = true;
  ok(diff, "different seeds diverge");
  const r = mulberry32(7);
  let sum = 0;
  let inRange = true;
  for (let i = 0; i < 10000; i++) {
    const v = r();
    if (v < 0 || v >= 1) inRange = false;
    sum += v;
  }
  ok(inRange, "all draws inside [0, 1)");
  ok(Math.abs(sum / 10000 - 0.5) < 0.02, `mean ≈ 0.5 (got ${(sum / 10000).toFixed(4)})`);
}

console.log("— gravity integration —");
{
  const w = makeWorld(42);
  spawnAt(w, 0.5, 0.9);
  const dt = 0.0125;
  const n = 30;
  for (let i = 0; i < n; i++) step(w, dt);
  const f = w.falling[0];
  const expected = -0.012 + dt * (n * 0.021 + BASE_GRAVITY * dt * ((n * (n + 1)) / 2));
  ok(near(f.y, expected, 1e-12), `position matches closed form after ${n} ticks (y=${f.y.toFixed(9)}, want ${expected.toFixed(9)})`);
  ok(f.vy <= VMAX, "velocity respects terminal cap");
  const w2 = makeWorld(42, { auto: false });
  spawnAt(w2, 0.5, 0.999);
  w2.gravity = 5;
  for (let i = 0; i < 40; i++) step(w2, dt);
  const f2 = w2.falling[0];
  ok(f2 && f2.vy === VMAX, `velocity pinned at terminal speed (${f2 && f2.vy.toFixed(6)})`);
  const yA = f2.y;
  step(w2, dt);
  ok(near(f2.y - yA, VMAX * dt, 1e-12), "after the cap, position grows linearly at terminal speed");
}

console.log("— landing —");
{
  const w = makeWorld(9, { auto: false });
  spawnAt(w, 0.5, 0.3);
  let steps = 0;
  while (w.falling.length && steps < 4000) {
    step(w, 0.0125);
    steps++;
  }
  ok(w.sites.length === 1 && w.falling.length === 0, "seed lands exactly once");
  ok(w.sites[0].y === 0.3, `site rests at the requested y (got ${w.sites[0].y})`);
  ok(w.blooms.length === 1, "landing stamps a bloom");
  ok(w.dirty === true, "landing marks the raster dirty");
  let more = 0;
  while (w.blooms.length && more < 200) {
    step(w, 0.0125);
    more++;
  }
  ok(w.blooms.length === 0, `bloom expires (lasted ${(more * 0.0125).toFixed(2)} s)`);
}

console.log("— wall bounce —");
{
  const w = makeWorld(5);
  spawnAt(w, 0.5, 0.95);
  const f = w.falling[0];
  f.vx = 0.5;
  f.x = 0.999;
  step(w, 0.0125);
  ok(near(f.x, 1 - EDGE, 1e-12), `x clamped inside the wall (${f.x.toFixed(6)})`);
  ok(near(f.vx, -0.3, 1e-12), `vx reversed with 0.6 damping (${f.vx})`);
}

console.log("— spawn schedule and capacity —");
{
  const w = makeWorld(77, { max: 8 });
  step(w, 0.01);
  ok(w.falling.length === 0, `no seed before the first beat (t=${w.t})`);
  step(w, 0.045);
  ok(w.falling.length === 1, `first auto seed at t≈${SPAWN_EVERY - 0.45 + 0.045}`);
  const t0 = w.t;
  let spawns = 1;
  let regular = true;
  let prevT = t0;
  while (w.t < 6) {
    step(w, 0.01);
    if (w.falling.length + w.sites.length > spawns) {
      spawns++;
      if (Math.abs(w.t - prevT - SPAWN_EVERY) > 0.02) regular = false;
      prevT = w.t;
    }
  }
  ok(spawns === 8, `exactly max seeds spawned by t=6 (got ${spawns})`);
  ok(regular, "spawns stay on the 0.5 s beat");
  ok(w.sites.length === 8 && w.falling.length === 0, "all landed by t=6");
  ok(w.phase === "full", "plane reports full once the last seed lands");
  ok(spawnAt(w, 0.5, 0.5) === false, "click-drop refused at capacity");
}
{
  const w = makeWorld(77, { max: 4 });
  for (let i = 0; i < 4; i++) spawnAt(w, 0.1 + i * 0.2, 0.5);
  while (w.falling.length) step(w, 0.0125);
  ok(w.phase === "full", "small plane fills");
  setCapacity(w, 20);
  ok(w.phase === "growing", "raising capacity resumes growth");
  while (w.sites.length < 8) step(w, 0.0125);
  ok(w.sites.length + w.falling.length <= 20, "growth respects the new capacity");
}

console.log("— deterministic worlds —");
{
  const run = (seed) => {
    const w = makeWorld(seed, { max: 24 });
    for (let i = 0; i < 3000; i++) step(w, 1 / 60);
    return JSON.stringify({ s: w.sites, f: w.falling.length, t: w.t, c: w.cycles });
  };
  ok(run(314) === run(314), "same seed → identical world after 50 s of stepping");
  ok(run(314) !== run(271), "different seed → different world");
}

console.log("— tessellation —");
{
  const gw = 160;
  const gh = 120;
  ok(gridH(960, 720) === 120, "grid keeps the 4:3 aspect ratio");
  ok(gridH(390, 410) === 168, `portrait canvas gets a taller grid (${gridH(390, 410)})`);
  const empty = assign([], gw, gh);
  ok(empty[0] === -1 && empty[gw * gh - 1] === -1, "empty world assigns no owner");

  const sites = [
    { x: 0.25, y: 0.5, u: 0.3 },
    { x: 0.75, y: 0.5, u: 0.6 },
  ];
  const ids = assign(sites, gw, gh);
  const at = (x, y) => ids[y * gw + x];
  ok(at(79, 60) === 0, "pixel left of the bisector belongs to the left site");
  ok(at(81, 60) === 1, "pixel right of the bisector belongs to the right site");
  ok(at(80, 60) === 0, "exact tie keeps the earlier site");

  const mask = facets(ids, gw, gh);
  ok(mask[60 * gw + 81] === 1, "border detected where the owner flips");
  ok(mask[60 * gw + 20] === 0, "interior pixel is not a border");
  ok(mask[0] === 0, "top-left corner never flags an up-neighbor");

  const rng = mulberry32(2026);
  const rs = Array.from({ length: 5 }, () => ({ x: rng(), y: rng(), u: 0.4 }));
  const rids = assign(rs, gw, gh);
  let consistent = true;
  for (let k = 0; k < 300; k++) {
    const px = (rng() * gw) | 0;
    const py = (rng() * gh) | 0;
    let bi = 0;
    let bd = Infinity;
    for (let s = 0; s < rs.length; s++) {
      const dx = rs[s].x * gw - px;
      const dy = rs[s].y * gh - py;
      const q = dx * dx + dy * dy;
      if (q < bd) {
        bd = q;
        bi = s;
      }
    }
    if (rids[py * gw + px] !== bi) consistent = false;
  }
  ok(consistent, "300 random pixels agree with an independent nearest-site check");

  const w = makeWorld(2026, { max: 12 });
  for (let i = 0; i < 2000; i++) step(w, 1 / 60);
  const wids = assign(w.sites, gw, gh);
  let nonneg = 0;
  for (const id of wids) if (id >= 0) nonneg++;
  ok(nonneg === gw * gh, "every pixel is owned once sites exist");
  const wmask = facets(wids, gw, gh);
  let seams = 0;
  for (const m of wmask) seams += m;
  ok(seams > 300, `grown mosaic has a rich seam network (${seams} seam pixels)`);
}

console.log("— full life cycle —");
{
  const w = makeWorld(11, { max: 4 });
  while (w.phase === "growing") step(w, 1 / 60);
  ok(w.phase === "full", "growth ends at full");
  while (w.phase === "full") step(w, 1 / 60);
  ok(w.phase === "dissolving", "full holds 5 s then dissolves");
  ok(w.fade === 0, "dissolution starts with a cold clock");
  step(w, 1 / 60);
  ok(near(w.fade, 1 / 60, 1e-12), `dissolve clock advances one tick per step (${w.fade})`);
  while (w.phase === "dissolving") step(w, 1 / 60);
  ok(w.sites.length === 0 && w.falling.length === 0, "dissolution clears the plane");
  ok(w.phase === "growing" && w.cycles === 1, "plane regrows and the cycle counter ticks");
  step(w, 0.06);
  ok(w.falling.length === 1, "the new cycle starts raining immediately");
  resetPlane(w);
  ok(w.cycles === 2 && w.phase === "growing", "manual reset counts as a cycle too");
}

console.log(`\n${count - fails}/${count} passed`);
if (fails) process.exit(1);
