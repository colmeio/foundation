import {
  mulberry32,
  makeWorld,
  step,
  spawnAt,
  setCapacity,
  resetPlane,
  cellPolygons,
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
  ok(cellPolygons([], 960, 720).length === 0, "empty world has no cells");

  const area = (poly) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i];
      const [x1, y1] = poly[(i + 1) % poly.length];
      a += x0 * y1 - x1 * y0;
    }
    return Math.abs(a) / 2;
  };
  const inside = (poly, x, y) => {
    let inn = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inn = !inn;
    }
    return inn;
  };
  const edgeDist = (poly, x, y) => {
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[(i + 1) % poly.length];
      const vx = bx - ax;
      const vy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      best = Math.min(best, Math.hypot(x - ax - t * vx, y - ay - t * vy));
    }
    return best;
  };
  const convex = (poly) => {
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[(i + 1) % poly.length];
      const [cx, cy] = poly[(i + 2) % poly.length];
      const cr = (bx - ax) * (cy - by) - (by - ay) * (cx - bx);
      if (Math.abs(cr) < 1e-9) continue;
      if (sign === 0) sign = Math.sign(cr);
      else if (Math.sign(cr) !== sign) return false;
    }
    return true;
  };
  const brute = (sites, w, h, m) =>
    sites.map((s, i) => {
      let poly = [
        [-m, -m],
        [w + m, -m],
        [w + m, h + m],
        [-m, h + m],
      ];
      const ax = s.x * w;
      const ay = s.y * h;
      for (let j = 0; j < sites.length; j++) {
        if (j === i) continue;
        const bx = sites[j].x * w;
        const by = sites[j].y * h;
        const dx = bx - ax;
        const dy = by - ay;
        const c = (bx * bx + by * by - ax * ax - ay * ay) / 2;
        const out = [];
        for (let k = 0; k < poly.length; k++) {
          const p = poly[k];
          const q = poly[(k + 1) % poly.length];
          const fp = p[0] * dx + p[1] * dy - c;
          const fq = q[0] * dx + q[1] * dy - c;
          if (fp <= 0) out.push(p);
          if (fp <= 0 !== fq <= 0) {
            const t = fp / (fp - fq);
            out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
          }
        }
        poly = out;
      }
      return poly.length >= 3 ? poly : [];
    });

  const two = [
    { x: 0.25, y: 0.5, u: 0.3 },
    { x: 0.75, y: 0.5, u: 0.6 },
  ];
  const pair = cellPolygons(two, 960, 720);
  ok(near(Math.max(...pair[0].map((v) => v[0])), 480, 1e-6), "left cell ends on the midplane bisector (x=480)");
  ok(near(Math.min(...pair[1].map((v) => v[0])), 480, 1e-6), "right cell starts on the same bisector");
  ok(pair[0].length === 4 && pair[1].length === 4, "two sites split the plane into two quadrilaterals");

  const diag = [
    { x: 0.4, y: 0.4, u: 0.3 },
    { x: 0.6, y: 0.6, u: 0.3 },
  ];
  const dp = cellPolygons(diag, 1000, 500);
  ok(edgeDist(dp[0], 500, 250) < 1e-6 && edgeDist(dp[1], 500, 250) < 1e-6, "shared edge passes through the pixel midpoint");
  ok(edgeDist(dp[0], 470, 310) < 1e-6 && edgeDist(dp[1], 470, 310) < 1e-6, "edge direction follows the 2:1 canvas aspect");
  ok(edgeDist(dp[0], 470, 280) > 1, "the naive normalized-space bisector is NOT where the seam lies");

  const rng = mulberry32(2026);
  const W = 1200;
  const H = 700;
  const many = Array.from({ length: 96 }, (_, i) => ({
    x: i % 3 === 0 ? 0.45 + rng() * 0.1 : rng(),
    y: i % 3 === 0 ? 0.45 + rng() * 0.1 : rng(),
    u: 0.4,
  }));
  const polys = cellPolygons(many, W, H);
  ok(polys.length === many.length && polys.every((p) => p.length >= 3 && convex(p)), "every site gets a convex cell");
  const cover = polys.reduce((s, p) => s + area(p), 0);
  ok(near(cover / (W * H), 1, 1e-6), `cells tile the canvas exactly (coverage ${(cover / (W * H)).toFixed(9)})`);
  const padded = cellPolygons(many, W, H, 1).reduce((s, p) => s + area(p), 0);
  ok(near(padded / ((W + 2) * (H + 2)), 1, 1e-6), "margin grows every cell outward without overlap");
  let inBounds = true;
  for (const p of polys) for (const [x, y] of p) if (x < -1e-6 || x > W + 1e-6 || y < -1e-6 || y > H + 1e-6) inBounds = false;
  ok(inBounds, "no vertex leaves the canvas");
  let same = true;
  const ref = brute(many, W, H, 0);
  for (let i = 0; i < ref.length; i++) if (near(area(ref[i]), 0) !== near(area(polys[i]), 0) || Math.abs(area(ref[i]) - area(polys[i])) > 1e-6) same = false;
  ok(same, "distance-pruned clipping matches clip-against-every-site");

  let owned = true;
  let checked = 0;
  for (let k = 0; k < 4000; k++) {
    const px = rng() * W;
    const py = rng() * H;
    const d2 = many.map((s) => (s.x * W - px) ** 2 + (s.y * H - py) ** 2);
    const bi = d2.indexOf(Math.min(...d2));
    const second = Math.min(...d2.filter((_, i) => i !== bi));
    if (second - d2[bi] < 16) continue;
    checked++;
    if (!inside(polys[bi], px, py)) owned = false;
  }
  ok(owned && checked > 3000, `${checked} unambiguous points all fall inside their nearest site's cell`);

  const twin = cellPolygons(
    [
      { x: 0.3, y: 0.3, u: 0.2 },
      { x: 0.3, y: 0.3, u: 0.5 },
      { x: 0.7, y: 0.7, u: 0.2 },
    ],
    W,
    H
  );
  ok(twin[1].length === 0 && twin[0].length >= 3, "duplicate site yields an empty cell, the earlier site keeps the ground");
  ok(near(twin.reduce((s, p) => s + area(p), 0) / (W * H), 1, 1e-6), "duplicate world still tiles exactly once");

  const w = makeWorld(2026, { max: 12 });
  for (let i = 0; i < 2000; i++) step(w, 1 / 60);
  const wpolys = cellPolygons(w.sites, 1440, 1080, 1);
  ok(wpolys.length === w.sites.length && wpolys.every((p) => p.length >= 3), "grown plane: every landed seed owns a cell");
  ok(near(wpolys.reduce((s, p) => s + area(p), 0) / (1442 * 1082), 1, 1e-6), "grown plane tiles the canvas exactly once");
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
