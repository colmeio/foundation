import {
  longitudes,
  trueLongitudes,
  detectConjunctions,
  laplaceAngle,
  nextConjunction,
  barEvents,
  meanL3,
  BAR,
  LIB_PERIOD,
  STEPS,
  wrap,
  wrapDiff,
} from "../src/sketches/02-laplace/engine.js";
import { midiToFreq } from "../src/sketches/02-laplace/audio.js";

let fails = 0;
let count = 0;
const ok = (c, msg) => {
  count++;
  if (!c) fails++;
  console.log(`${c ? "✓" : "✗"} ${msg}`);
};
const DEG = 180 / Math.PI;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function scan(T, dt, lib, ecc = {}, from = 0) {
  const ev = [];
  let prev = trueLongitudes(from - 1e-9, lib, ecc);
  const n = Math.round(T / dt);
  for (let i = 1; i < n; i++) {
    const t = from + i * dt;
    const now = trueLongitudes(t, lib, ecc);
    for (const e of detectConjunctions(prev, now)) ev.push({ ...e, t: t - dt + e.frac * dt });
    prev = now;
  }
  return ev;
}

const IDEAL = [
  ["IE", 0, 0],
  ["IG", 1 / 3, 120],
  ["EG", 1, 180],
  ["IG", 5 / 3, 240],
  ["IE", 2, 0],
  ["IG", 3, 0],
];

console.log("— ideal (zero libration, zero eccentricity) bar —");
const ideal = scan(BAR, 1 / 960, { ampl: 0 });
ok(ideal.length === 6, `one bar holds exactly 6 conjunctions (got ${ideal.length})`);
ideal.forEach((e, i) => {
  const [p, t, lon] = IDEAL[i];
  ok(e && e.pair === p && Math.abs(e.t - t) < 2e-3, `  #${i} ${e.pair} @ t=${e.t.toFixed(4)}  (want ${p} @ ${t.toFixed(4)})`);
  ok(Math.abs(angDiff(e.lon, lon / DEG)) < 2e-3, `  #${i} longitude ${(wrap(e.lon) * DEG).toFixed(2)}°  (want ${lon}°)`);
});
for (const e of ideal.filter((e) => e.pair === "IE")) {
  const d = Math.abs(angDiff(longitudes(e.t, { ampl: 0 })[2], e.lon));
  ok(Math.abs(d - Math.PI / 2) < 2e-3, `Io–Europa conjunction: Ganymede sits ${(d * DEG).toFixed(2)}° away (want 90° — no triple conjunction)`);
}
{
  let max = 0;
  for (let t = 0; t < 4; t += 1 / 97) max = Math.max(max, Math.abs(angDiff(laplaceAngle(t, { ampl: 0 }), Math.PI)));
  ok(max < 1e-9, `Laplace angle φ = 180° at every sample (max deviation ${(max * DEG).toExponential(2)}°)`);
}

console.log("— libration —");
const LIB = { ampl: 20 / DEG };
const libEv = scan(BAR, 1 / 960, LIB);
ok(libEv.length === 6, `librating bar still holds 6 conjunctions (got ${libEv.length})`);
const idealIE = IDEAL.filter((x) => x[0] === "IE");
ok(
  libEv.filter((e) => e.pair === "IE").every((e, i) => Math.abs(e.t - idealIE[i][1]) < 2e-3),
  "Io–Europa times untouched (Io and Europa run free)"
);
ok(libEv.some((e, i) => e.pair === "IG" && Math.abs(e.t - IDEAL[i][1]) > 5e-3), "Io–Ganymede hits swing");
ok(libEv.some((e, i) => e.pair === "EG" && Math.abs(e.t - IDEAL[i][1]) > 5e-3), "Europa–Ganymede hit swings");
{
  let max = 0;
  for (let t = 0; t < LIB_PERIOD; t += 1 / 53) max = Math.max(max, Math.abs(angDiff(laplaceAngle(t, LIB), Math.PI)));
  ok(max <= 20 / DEG + 1e-9 && max > 19.9 / DEG, `φ bounded by the libration amplitude (max ${(max * DEG).toFixed(2)}° of 20°)`);
}
{
  let minW = Infinity;
  const L = { ampl: 40 / DEG };
  for (let t = 0; t < LIB_PERIOD; t += 1 / 200) {
    const a = longitudes(t, L)[2];
    const b = longitudes(t + 1 / 1000, L)[2];
    minW = Math.min(minW, b - a);
  }
  ok(minW > 0, `Ganymede never reverses even at 40° libration (min Δλ per 0.001 Io-period = ${minW.toExponential(2)})`);
}
{
  const a = scan(BAR, 1 / 480, LIB);
  const b = scan(BAR, 1 / 480, LIB, {}, LIB_PERIOD);
  ok(
    a.length === b.length && a.every((e, i) => e.pair === b[i].pair && Math.abs(e.t + LIB_PERIOD - b[i].t) < 2e-3),
    "pattern repeats exactly after one libration period (16 Io periods)"
  );
}
{
  const coarse = scan(BAR, 1 / 60, LIB);
  ok(
    coarse.length === 6 && coarse.every((e, i) => e.pair === libEv[i].pair && Math.abs(e.t - libEv[i].t) < 5e-3),
    "60 fps sampling finds the same 6 events within 5 ms"
  );
}

console.log("— eccentricity swing —");
const ECC = { e: 0.08 };
const eccEv = scan(BAR, 1 / 960, LIB, ECC);
ok(eccEv.length === 6, `eccentric bar still holds exactly 6 conjunctions (got ${eccEv.length})`);
{
  const ig = eccEv.filter((e) => e.pair === "IG").map((e) => e.t);
  const gaps = ig.slice(1).map((t, i) => t - ig[i]);
  const dev = Math.max(...gaps.map((g) => Math.abs(g - 4 / 3)));
  ok(
    ig.length === 3 && dev > 0.01,
    `Io–Ganymede triplet timing swings with e=0.08 (max spacing deviation ${dev.toFixed(4)} Io periods from 4/3)`
  );
}
{
  const a = scan(BAR, 1 / 960, { ampl: 0 }, ECC);
  const b = scan(BAR, 1 / 960, { ampl: 0 }, ECC, BAR);
  ok(
    a.length === b.length && a.every((e, i) => e.pair === b[i].pair && Math.abs(e.t + BAR - b[i].t) < 2e-3),
    "eccentric pattern repeats exactly bar after bar (orbits close, libration off)"
  );
}
{
  const spacingDev = (e) => {
    const ev = scan(BAR, 1 / 960, { ampl: 0 }, { e });
    const ig = ev.filter((x) => x.pair === "IG").map((x) => x.t);
    return Math.max(...ig.slice(1).map((t, i) => Math.abs(t - ig[i] - 4 / 3)));
  };
  const d0 = spacingDev(0);
  const d1 = spacingDev(0.005);
  const d2 = spacingDev(0.08);
  ok(
    d0 < d1 && d1 < d2,
    `triplet swing grows monotonically with e (spacing deviation ${d0.toFixed(4)} → ${d1.toFixed(4)} → ${d2.toFixed(4)})`
  );
}

console.log("— co-rotating frame —");
{
  const ev = scan(2 * BAR, 1 / 960, { ampl: 0 });
  const ig = ev.filter((e) => e.pair === "IG");
  const eg = ev.filter((e) => e.pair === "EG");
  const rel = (e) => angDiff(e.lon, meanL3(e.t));
  ok(
    ig.every((e) => Math.abs(rel(e)) < 1e-6) && eg.every((e) => Math.abs(rel(e)) < 1e-6),
    "in Ganymede's co-rotating frame every Io–Ganymede and Europa–Ganymede conjunction sits on Ganymede's fixed ray"
  );
  const ie = ev.filter((e) => e.pair === "IE");
  ok(
    ie.every((e) => Math.abs(Math.abs(rel(e)) - Math.PI / 2) < 1e-6),
    "Io–Europa conjunctions sit at the two doorways 90° from Ganymede's ray"
  );
}
{
  const ev = scan(BAR, 1 / 960, { ampl: 20 / DEG });
  const ig = ev.filter((e) => e.pair === "IG");
  const rel = (e) => angDiff(e.lon, meanL3(e.t));
  const maxDev = Math.max(...ig.map(rel).map(Math.abs));
  ok(maxDev > 1e-4, `with libration the doorways wobble around Ganymede's ray (max ${(maxDev * DEG).toFixed(2)}°)`);
}

console.log("— bar sequencer —");
{
  const ev = barEvents(0, { ampl: 0 });
  ok(ev.length === 6, `barEvents returns the 6 events of a bar (got ${ev.length})`);
  ok(
    ev.every((e) => {
      const col = Math.floor((e.t / BAR) * STEPS);
      return col >= 0 && col < STEPS;
    }),
    "every event lands on a sequencer step in [0, 48)"
  );
}
{
  const ev = barEvents(4, { ampl: 0 });
  ok(
    ev.length === 6 && ev[0].pair === "IE" && Math.abs(ev[0].t - 4) < 1e-9,
    "an event exactly on the bar boundary belongs to the bar it starts (IE @ t=4 opens bar 2)"
  );
}

console.log("— lookahead + helpers —");
{
  const nx = nextConjunction(0.05, { ampl: 0 });
  ok(nx && nx.pair === "IG" && Math.abs(nx.t - 1 / 3) < 3e-3, `next conjunction after t=0.05 is Io–Ganymede @ ${nx?.t.toFixed(4)} (want 0.3333)`);
}
{
  const nx = nextConjunction(0.05, { ampl: 0 }, {}, { IG: true });
  ok(nx && nx.pair === "EG" && Math.abs(nx.t - 1) < 3e-3, `with Io–Ganymede muted, next is Europa–Ganymede @ ${nx?.t.toFixed(4)} (want 1.0000)`);
}
{
  const nx = nextConjunction(0.05, { ampl: 0 }, { e: 0.08 });
  ok(nx && Math.abs(nx.t - 1 / 3) > 5e-3, `eccentricity shifts the lookahead too (IG @ ${nx?.t.toFixed(4)} vs 0.3333)`);
}
ok(
  Math.abs(wrapDiff(0.1) - 0.1) < 1e-12 && Math.abs(wrapDiff(-0.1) + 0.1) < 1e-12 && Math.abs(wrapDiff(2 * Math.PI - 0.1) + 0.1) < 1e-12,
  "wrapDiff maps to (−π, π]"
);
ok(Math.abs(midiToFreq(69) - 440) < 1e-9 && Math.abs(midiToFreq(60) - 261.6256) < 1e-3, "midiToFreq: A4 = 440 Hz, C4 = 261.63 Hz");

console.log(`\n${count - fails}/${count} checks passed${fails ? ` — ${fails} FAILED` : ""}`);
process.exit(fails ? 1 : 0);
