import {
  N,
  TOTAL,
  LAYER,
  DUST_MOTES,
  CORE_R,
  MID_R,
  ZOOM_MIN,
  ZOOM_MAX,
  SPIN_MAX,
  SETTLE_T,
  mulberry32,
  sieve,
  spiral,
  isArm,
  radius,
  starStyle,
  dustSpot,
  zoomAt,
  rotDust,
  rotStars,
  flicker,
} from "../src/sketches/04-ulam/engine.js";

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
  let inRange = true;
  let sum = 0;
  for (let i = 0; i < 100000; i++) {
    const v = r();
    if (v < 0 || v >= 1) inRange = false;
    sum += v;
  }
  ok(inRange, "outputs stay in [0, 1)");
  ok(Math.abs(sum / 100000 - 0.5) < 0.01, `mean converges to 0.5 (${(sum / 100000).toFixed(4)})`);
}

console.log("— sieve —");
{
  ok(sieve(100).length === 25, "π(100) = 25");
  ok(sieve(1000).length === 168, "π(1000) = 168");
  ok(sieve(10000).length === 1229, "π(10000) = 1229");
  ok(sieve(100000).length === 9592, "π(100000) = 9592");
  const p = new Set(sieve(200));
  ok(p.has(2) && p.has(3) && p.has(41) && p.has(199), "small primes present");
  ok(!p.has(1) && !p.has(4) && !p.has(91) && !p.has(169), "composites and 1 absent");
  ok(TOTAL === 180625 && N === 425, "grid is 425 × 425 = 180,625 integers");
  const primes = sieve(TOTAL);
  ok(primes.length === 16393, `π(180,625) = 16,393 (got ${primes.length.toLocaleString("en-US")})`);
}

console.log("— spiral —");
{
  const { xs, ys } = spiral(N);
  const expect = [
    [1, 0, 0],
    [2, 1, 0],
    [3, 1, -1],
    [4, 0, -1],
    [5, -1, -1],
    [6, -1, 0],
    [7, -1, 1],
    [8, 0, 1],
    [9, 1, 1],
    [10, 2, 1],
  ];
  ok(expect.every(([k, x, y]) => xs[k] === x && ys[k] === y), "first ten cells sit on the canonical spiral path");
  const seen = new Set();
  let unique = true;
  let bounded = true;
  for (let k = 1; k <= TOTAL; k++) {
    const key = xs[k] * 1000 + ys[k];
    if (seen.has(key)) unique = false;
    seen.add(key);
    if (Math.abs(xs[k]) > 212 || Math.abs(ys[k]) > 212) bounded = false;
  }
  ok(unique && seen.size === TOTAL, "all 180,625 cells are distinct");
  ok(bounded, "coordinates stay inside the ±212 half-extent");
}

console.log("— structure —");
{
  ok(isArm(0, 5) && isArm(5, 0) && isArm(3, 3) && isArm(-2, 2), "axes and main diagonals are arms");
  ok(!isArm(3, 4) && !isArm(1, 2) && !isArm(-3, 1), "off-line cells are not arms");
  const primes = sieve(TOTAL);
  const primeSet = new Set(primes);
  const { xs, ys } = spiral(N);
  let diagCells = 0;
  let diagPrimes = 0;
  for (let k = 1; k <= TOTAL; k++) {
    if (Math.abs(xs[k]) === Math.abs(ys[k])) {
      diagCells++;
      if (primeSet.has(k)) diagPrimes++;
    }
  }
  const overall = primes.length / TOTAL;
  const ratio = diagPrimes / diagCells / overall;
  ok(ratio > 1.8, `main diagonals are prime-rich: ${ratio.toFixed(2)}× the plane average`);
  let euler = 0;
  for (let n = 0; n < 40; n++) if (primeSet.has(n * n + n + 41)) euler++;
  ok(euler === 40, "Euler's n² + n + 41 is prime for every n from 0 to 39");
  let ulamPoly = 0;
  for (let n = 0; n < 40; n++) if (primeSet.has(4 * n * n + 2 * n + 41)) ulamPoly++;
  ok(ulamPoly === 36, `4n² + 2n + 41 holds 36 of its first 40 values prime`);
  ok(near(radius(0, 0, N), 0), "center radius is 0");
  ok(radius(212, 212, N) > 0.99 && radius(212, 212, N) < 1.02, "corner radius reaches ~1");
}

console.log("— star styling —");
{
  const core = starStyle(0.1, false, 0.5, 0.5);
  const rim = starStyle(0.95, false, 0.5, 0.5);
  const armCore = starStyle(0.1, true, 0.5, 0.5);
  ok(core.tone === 0, "core stars take the deep tone");
  ok(starStyle(0.4, false, 0.5, 0.5).tone === 1, "mid-radius stars take the accent tone");
  ok(rim.tone === 2, "rim stars take the pale tone");
  ok(starStyle(CORE_R - 1e-9, false, 0.5, 0.5).tone === 0 && starStyle(CORE_R, false, 0.5, 0.5).tone === 1, `tone flips to accent exactly at r = CORE_R (${CORE_R})`);
  ok(starStyle(MID_R - 1e-9, false, 0.5, 0.5).tone === 1 && starStyle(MID_R, false, 0.5, 0.5).tone === 2, `tone flips to pale exactly at r = MID_R (${MID_R})`);
  ok(armCore.alpha > core.alpha, "arm stars burn brighter than field stars");
  ok(armCore.size > core.size, "arm stars are drawn larger");
  let inRange = true;
  const r = mulberry32(11);
  for (let i = 0; i < 20000; i++) {
    const s = starStyle(r(), r() < 0.5, r(), r());
    if (s.alpha <= 0 || s.alpha > 1 || s.size <= 0 || s.size > 4.5) inRange = false;
  }
  ok(inRange, "alpha stays in (0, 1] and size in (0, 4.5] across 20,000 samples");
  const a = starStyle(0.5, true, 0.3, 0.7);
  const b = starStyle(0.5, true, 0.3, 0.7);
  ok(a.alpha === b.alpha && a.size === b.size && a.tone === b.tone, "star styling is deterministic");
}

console.log("— dust —");
{
  const r = mulberry32(99);
  let inRange = true;
  for (let i = 0; i < 20000; i++) {
    const d = dustSpot(r(), r(), r(), r());
    if (d.rr < 0 || d.rr > 0.52 || d.th < 0 || d.th >= Math.PI * 2) inRange = false;
    if (d.alpha < 0.04 || d.alpha > 0.17 || d.size < 0.6 || d.size > 1.9) inRange = false;
  }
  ok(inRange, "motes stay inside the disc with bounded alpha and size");
  const r2 = mulberry32(20261204);
  let pale = 0;
  let deep = 0;
  const M = 100000;
  for (let i = 0; i < M; i++) {
    const d = dustSpot(r2(), r2(), r2(), r2());
    if (d.tone === 2) pale++;
    if (d.tone === 0) deep++;
  }
  ok(Math.abs(pale / M - 0.62) < 0.01, `62% of motes are pale (${((pale / M) * 100).toFixed(1)}%)`);
  ok(Math.abs(deep / M - 0.23) < 0.01, `23% of motes are deep (${((deep / M) * 100).toFixed(1)}%)`);
  ok(DUST_MOTES === 14000 && LAYER === 2000, "14,000 motes baked into a 2000 × 2000 layer");
}

console.log("— motion —");
{
  ok(near(zoomAt(0, 1), 1.0815), "zoom starts 5% wide for the entrance settle");
  ok(near(zoomAt(SETTLE_T, 1), 1.03 + 0.03 * Math.sin(0.13 * SETTLE_T)), `settle window expires exactly at t = SETTLE_T (${SETTLE_T} s)`);
  ok(zoomAt(0, 1) > zoomAt(2, 1), "zoom settles inward over the first seconds");
  ok(near(zoomAt(20, 1), (1.03 + 0.03 * Math.sin(2.6)) * 1), "breathing zoom at t = 20 is exact");
  ok(near(zoomAt(5, 2), zoomAt(5, 1) * 2, 1e-12), "user zoom multiplies the breathing zoom");
  ok(near(rotDust(10, 0.5), 0.33 + 0.3), "dust rotation is t · 0.033 + spinOff · 0.6");
  ok(near(rotStars(10, 0.5) - rotDust(10, 0.5), 10 * 0.017 + 0.5), "stars outpace the dust by t · 0.017 + spinOff");
  ok(near(flicker(0), 0.9) && flicker(3) >= 0.8 && flicker(3) <= 1, "global flicker stays in [0.8, 1]");
  ok(ZOOM_MIN === 0.45 && ZOOM_MAX === 3 && SPIN_MAX === 2.5, "zoom clamps 0.45–3×, spin caps at 2.5×");
}

console.log(fails === 0 ? `\n${count}/${count} passed` : `\n${fails}/${count} FAILED`);
process.exit(fails === 0 ? 0 : 1);
