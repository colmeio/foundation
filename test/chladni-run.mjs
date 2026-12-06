import { amplitude, gradientInto, makeWorld, step, settle, scatterAll, setGrains, setMode, stir, PRESETS, QUIET, MODE_MAX, WAKE_SPAN, WAKE_RAMP, ENTRANCE } from "../src/sketches/06-chladni/engine.js";

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${detail ? " " + detail : ""}`);
};
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

let maxCenter = 0;
let maxDiag = 0;
let maxAntiMismatch = 0;
for (let m = 1; m <= MODE_MAX; m++) {
  for (let n = 1; n <= MODE_MAX; n++) {
    maxCenter = Math.max(maxCenter, Math.abs(amplitude(0.5, 0.5, m, n)));
    for (let t = 0.05; t < 1; t += 0.1) {
      maxDiag = Math.max(maxDiag, Math.abs(amplitude(t, t, m, n)));
      const anti = Math.abs(amplitude(t, 1 - t, m, n));
      if ((m % 2) === (n % 2)) maxAntiMismatch = Math.max(maxAntiMismatch, anti);
    }
  }
}
ok("center is a node for every mode", maxCenter < 1e-12, `max ${maxCenter.toExponential(1)}`);
ok("main diagonal is a node for every mode", maxDiag < 1e-12, `max ${maxDiag.toExponential(1)}`);
ok("anti-diagonal is a node when m and n share parity", maxAntiMismatch < 1e-12, `max ${maxAntiMismatch.toExponential(1)}`);

let antiOdd = 0;
for (let t = 0.05; t < 0.5; t += 0.05) antiOdd = Math.max(antiOdd, Math.abs(amplitude(t, 1 - t, 1, 2)));
ok("anti-diagonal is NOT a node for (1, 2)", antiOdd > 0.1, `max ${antiOdd.toFixed(3)}`);

let swapErr = 0;
let transErr = 0;
for (let i = 0; i < 400; i++) {
  const x = (i * 0.6180339887) % 1;
  const y = (i * 0.7548776662) % 1;
  swapErr = Math.max(swapErr, Math.abs(amplitude(x, y, 2, 5) + amplitude(x, y, 5, 2)));
  transErr = Math.max(transErr, Math.abs(amplitude(x, y, 3, 4) + amplitude(y, x, 3, 4)));
}
ok("swapping m and n flips the sign (same nodal lines)", swapErr < 1e-12, `max ${swapErr.toExponential(1)}`);
ok("transposing x and y flips the sign (diagonal mirror)", transErr < 1e-12, `max ${transErr.toExponential(1)}`);

ok("exact node on the left edge for (1, 2): y = 2/3", close(amplitude(0, 2 / 3, 1, 2), 0, 1e-12));
ok("left edge is not a node at y = 1 for (1, 2)", close(amplitude(0, 1, 1, 2), -2, 1e-12));
ok("edge amplitude formula A(0,y) = cos(m pi y) - cos(n pi y)", close(amplitude(0, 0.31, 3, 5), Math.cos(3 * Math.PI * 0.31) - Math.cos(5 * Math.PI * 0.31), 1e-12));

const g = [0, 0];
let gErr = 0;
for (let i = 0; i < 300; i++) {
  const x = 0.03 + ((i * 0.3819660113) % 1) * 0.94;
  const y = 0.03 + ((i * 0.2360679775) % 1) * 0.94;
  const m = 1 + (i % MODE_MAX);
  const n = 1 + ((i * 3) % MODE_MAX);
  gradientInto(g, x, y, m, n);
  const h = 1e-6;
  const nx = (amplitude(x + h, y, m, n) - amplitude(x - h, y, m, n)) / (2 * h);
  const ny = (amplitude(x, y + h, m, n) - amplitude(x, y - h, m, n)) / (2 * h);
  gErr = Math.max(gErr, Math.abs(g[0] - nx), Math.abs(g[1] - ny));
}
ok("analytic gradient matches finite differences", gErr < 1e-5, `max err ${gErr.toExponential(1)}`);

let descentFails = 0;
let trials = 0;
for (let i = 0; i < 600; i++) {
  const x = (i * 0.6180339887) % 1;
  const y = (i * 0.4142135624) % 1;
  const m = 1 + (i % 4);
  const n = 1 + ((i * 5) % 6);
  const a = amplitude(x, y, m, n);
  if (Math.abs(a) < 0.05) continue;
  gradientInto(g, x, y, m, n);
  const gl = Math.hypot(g[0], g[1]);
  if (gl < 1e-9) continue;
  const s = a < 0 ? 1 : -1;
  const eps = 1e-4;
  const a2 = amplitude(x + (s * g[0] * eps) / gl, y + (s * g[1] * eps) / gl, m, n);
  trials++;
  if (Math.abs(a2) >= Math.abs(a)) descentFails++;
}
ok("one step along -sign(A) grad A shrinks |A| for every trial", descentFails === 0, `${trials} trials, ${descentFails} fails`);

const w = makeWorld(1971);
const w2 = makeWorld(1971);
const w3 = makeWorld(1972);
let same = true;
let diff = false;
for (let i = 0; i < w.count; i++) {
  if (w.x[i] !== w2.x[i] || w.y[i] !== w2.y[i]) same = false;
  if (w.x[i] !== w3.x[i]) diff = true;
}
ok("same seed reproduces the same grains", same);
ok("different seed gives different grains", diff);

let inBounds = true;
let meanA0 = 0;
for (let i = 0; i < w.count; i++) meanA0 += Math.abs(amplitude(w.x[i], w.y[i], w.m, w.n));
meanA0 /= w.count;
const windowMeans = [];
let acc = 0;
for (let s = 0; s < 360; s++) {
  step(w, 1 / 60, true);
  for (let i = 0; i < w.count; i += 7) {
    if (w.x[i] < 0 || w.x[i] > 1 || w.y[i] < 0 || w.y[i] > 1) inBounds = false;
    acc += Math.abs(amplitude(w.x[i], w.y[i], w.m, w.n));
  }
  if ((s + 1) % 60 === 0) {
    windowMeans.push(acc / (60 * Math.ceil(w.count / 7)));
    acc = 0;
  }
}
ok("grains stay on the plate", inBounds);
ok("still descent settles most grains on nodal lines", w.quiet > 0.9, `quiet ${(w.quiet * 100).toFixed(1)}% after 360 steps`);
ok("mean |A| falls monotonically across windows", windowMeans.every((v, i) => i === 0 || v <= windowMeans[i - 1] + 1e-4), windowMeans.map((v) => v.toFixed(4)).join(" > "));
ok("settled mean |A| is far below the random start", windowMeans.at(-1) < meanA0 * 0.1, `${windowMeans.at(-1).toFixed(4)} vs ${meanA0.toFixed(4)}`);

const wa = makeWorld(11, { m: 1, n: 2 });
settle(wa);
const qa = wa.quiet;
setMode(wa, 3, 5);
ok("mode target differs from the live mode right after setMode", wa.mt === 3 && wa.nt === 5 && wa.m === 1 && wa.n === 2);
for (let s = 0; s < 240; s++) step(wa, 1 / 60, true);
ok("live mode eases to the target", wa.m === 3 && wa.n === 5, `m ${wa.m} n ${wa.n}`);
ok("grains re-settle on the new figure", wa.quiet > 0.85, `quiet ${(wa.quiet * 100).toFixed(1)}% (was ${(qa * 100).toFixed(1)}%)`);
ok("quiet count is a fraction in [0, 1]", wa.quiet >= 0 && wa.quiet <= 1);

const wb = makeWorld(5, { m: 1, n: 2 });
settle(wb);
let nearBefore = 0;
for (let i = 0; i < wb.count; i++) if (Math.abs(amplitude(wb.x[i], wb.y[i], 1, 2)) < QUIET) nearBefore++;
stir(wb, 0.5, 0.5, 0.25);
let flyingIn = 0;
let flyingOut = 0;
for (let i = 0; i < wb.count; i++) {
  const inside = Math.hypot(wb.x[i] - 0.5, wb.y[i] - 0.5) <= 0.25;
  if (inside && wb.fly[i] === 1) flyingIn++;
  if (!inside && wb.fly[i] !== 0) flyingOut++;
}
ok("a stir launches only the grains under it into a glide", flyingIn > 0 && flyingOut === 0, `${flyingIn} lifted, ${flyingOut} outside`);
const sx = wb.x.slice();
const sy = wb.y.slice();
for (let s = 0; s < 40; s++) step(wb, 1 / 60, true);
ok("a glide lasts half a second", wb.fly.every((v) => v === 0), `airborne ${(wb.airborne * 100).toFixed(0)}%`);
let movedFar = 0;
for (let i = 0; i < wb.count && flyingIn > 0; i++) if (Math.hypot(wb.x[i] - sx[i], wb.y[i] - sy[i]) > 0.05) movedFar++;
ok("lifted grains really travel", movedFar > flyingIn * 0.5, `${movedFar} grains moved more than 0.05`);
let nearAfter = 0;
for (let i = 0; i < wb.count; i++) if (Math.abs(amplitude(wb.x[i], wb.y[i], 1, 2)) < QUIET) nearAfter++;
ok("stirring scatters settled grains off the lines", nearAfter < nearBefore * 0.9, `${nearBefore} -> ${nearAfter}`);
for (let i = 0; i < wb.count; i++) if (wb.x[i] < 0 || wb.x[i] > 1 || wb.y[i] < 0 || wb.y[i] > 1) inBounds = false;
ok("stirred grains stay on the plate", inBounds);

const wc = makeWorld(7, { m: 1, n: 2 });
settle(wc);
const keptX = wc.x[0];
const keptY = wc.y[0];
setGrains(wc, 3000);
ok("shrinking the grain count clamps inside the range", wc.count === 3000);
ok("shrinking keeps the surviving grains where they were", wc.x[0] === keptX && wc.y[0] === keptY);
setGrains(wc, 9000);
ok("growing the grain count keeps old grains and adds new ones", wc.count === 9000 && wc.x[0] === keptX && wc.y[0] === keptY);
ok("grain count is clamped to the maximum", setGrains(wc, 99999) === 12000 && wc.count === 12000);
ok("grain count is clamped to the minimum", setGrains(wc, 1) === 2000 && wc.count === 2000);

const wd = makeWorld(3, { m: 1, n: 2 });
settle(wd);
scatterAll(wd);
ok("scatterAll resets the entrance clock", wd.age === 0);
let spread = 0;
for (let i = 0; i < wd.count; i += 5) if (Math.abs(amplitude(wd.x[i], wd.y[i], 1, 2)) < QUIET) spread++;
ok("scatterAll re-spreads grains off the lines", spread / Math.ceil(wd.count / 5) < 0.1, `${((spread / Math.ceil(wd.count / 5)) * 100).toFixed(1)}% still quiet`);
for (const p of PRESETS) ok(`preset ${p.id} is a valid mode pair`, p.m >= 1 && p.n >= 1 && p.m <= MODE_MAX && p.n <= MODE_MAX && p.m !== p.n);

const we = makeWorld(21);
const jitterStart = [];
for (let s = 0; s < 180; s++) {
  step(we, 1 / 60);
  jitterStart.push(we.jitter);
}
ok("entrance jitter starts high and decays to the ambient floor", jitterStart[0] > 0.9 && Math.abs(jitterStart.at(-1) - 0.05) < 1e-9, `${jitterStart[0].toFixed(3)} -> ${jitterStart.at(-1).toFixed(3)}`);
step(we, 1 / 60, true);
ok("still mode zeroes the jitter", we.jitter === 0);

const wf = makeWorld(31);
let coreMax = 0;
let rimMin = Infinity;
for (let i = 0; i < wf.count; i++) {
  const r = Math.hypot(wf.x[i] - 0.5, wf.y[i] - 0.5);
  if (r < 0.08) coreMax = Math.max(coreMax, wf.wake[i]);
  if (r > 0.6) rimMin = Math.min(rimMin, wf.wake[i]);
}
ok("the hum wakes the plate from the centre outward", coreMax < rimMin, `core max ${coreMax.toFixed(3)} < rim min ${rimMin.toFixed(3)}`);
let wakeMax = 0;
for (let i = 0; i < wf.count; i++) wakeMax = Math.max(wakeMax, wf.wake[i]);
ok("every grain is awake before the entrance ends", wakeMax < ENTRANCE - WAKE_RAMP, `latest wake ${wakeMax.toFixed(3)} s`);
const x0 = wf.x.slice();
const y0 = wf.y.slice();
for (let s = 0; s < 24; s++) step(wf, 1 / 60, true);
let sleepingMoved = 0;
let awakeMoved = 0;
let awakeCount = 0;
for (let i = 0; i < wf.count; i++) {
  if (wf.wake[i] > 0.45) {
    if (wf.x[i] !== x0[i] || wf.y[i] !== y0[i]) sleepingMoved++;
  } else if (wf.wake[i] < 0.1) {
    awakeCount++;
    if (wf.x[i] !== x0[i] || wf.y[i] !== y0[i]) awakeMoved++;
  }
}
ok("sleeping grains hold still until their wake (0.4 s in)", sleepingMoved === 0, `${sleepingMoved} moved`);
ok("early-waking grains are already moving (0.4 s in)", awakeCount >= 10 && awakeMoved === awakeCount, `${awakeMoved}/${awakeCount} moving`);
const wg = makeWorld(41);
for (let s = 0; s < 30; s++) step(wg, 1 / 60, true);
const qEarly = wg.quiet;
for (let s = 0; s < 150; s++) step(wg, 1 / 60, true);
ok("the entrance is choreographed: few grains are quiet at half a second, most by three", qEarly < 0.35 && wg.quiet > 0.9, `${(qEarly * 100).toFixed(1)}% -> ${(wg.quiet * 100).toFixed(1)}%`);
ok("wake span is a positive fraction of the entrance", WAKE_SPAN > 0 && WAKE_SPAN < ENTRANCE);

const ws = makeWorld(51, { m: 1, n: 3 });
settle(ws);
let upper = 0;
let lower = 0;
let pending = 0;
for (let i = 0; i < ws.count; i++) {
  if (Math.abs(ws.x[i] - 0.5) < 0.01 && ws.y[i] < 0.45) upper++;
  if (Math.abs(ws.x[i] - 0.5) < 0.01 && ws.y[i] > 0.55) lower++;
  if (ws.slide[i] > 0) pending++;
}
ok("sand spreads along a line: both halves of the centre line are populated", upper > 50 && lower > 50 && lower / upper > 0.5 && lower / upper < 2, `upper ${upper} lower ${lower}`);
ok("spreads finish inside one settle", pending < ws.count * 0.1, `${pending} still sliding`);

const wb2 = makeWorld(61, { m: 1, n: 2 });
settle(wb2);
setMode(wb2, 1, 2);
ok("re-selecting the current figure leaves the sand alone", wb2.fly.every((v) => v === 0));
const ox = wb2.x.slice();
const oy = wb2.y.slice();
setMode(wb2, 1, 3);
ok("changing the figure lifts every grain", wb2.fly.every((v) => v === 1));
step(wb2, 1 / 60);
ok("lifted grains count as airborne", wb2.airborne === 1, `${(wb2.airborne * 100).toFixed(1)}%`);
for (let s = 0; s < 36; s++) step(wb2, 1 / 60);
ok("the glide ends within half a second", wb2.fly.every((v) => v === 0) && wb2.airborne === 0);
let liftMoved = 0;
let maxLift = 0;
for (let i = 0; i < wb2.count; i++) {
  const d = Math.hypot(wb2.x[i] - ox[i], wb2.y[i] - oy[i]);
  if (d > 0.05) liftMoved++;
  maxLift = Math.max(maxLift, d);
}
ok("the lift redistributes the sand across the plate (within lift radius plus a step of descent)", liftMoved > wb2.count * 0.8 && maxLift <= 0.3 + 0.06, `${((liftMoved / wb2.count) * 100).toFixed(1)}% moved, max ${maxLift.toFixed(3)}`);
ok("the new figure is still incomplete right after the glide", wb2.quiet < 0.6, `quiet ${(wb2.quiet * 100).toFixed(1)}%`);
for (let s = 0; s < 300; s++) step(wb2, 1 / 60);
ok("the sand re-settles on the new figure", wb2.quiet > 0.9, `quiet ${(wb2.quiet * 100).toFixed(1)}%`);
let up = 0;
let lo = 0;
for (let i = 0; i < wb2.count; i++) {
  if (Math.abs(wb2.x[i] - 0.5) < 0.01 && wb2.y[i] < 0.45) up++;
  if (Math.abs(wb2.x[i] - 0.5) < 0.01 && wb2.y[i] > 0.55) lo++;
}
ok("after a morph both halves of the centre line carry sand", up > 50 && lo > 50 && lo / up > 0.5 && lo / up < 2, `upper ${up} lower ${lo}`);
setMode(wb2, 1, 5);
settle(wb2);
ok("settle lands every grain and clears the glide", wb2.fly.every((v) => v === 0) && wb2.airborne === 0);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
