export const TAU = Math.PI * 2;

export const MOONS = [
  { name: "Io", n: 1, a: 0.3, radius: 5, midi: 86, per: 0 },
  { name: "Europa", n: 0.5, a: 0.5, radius: 4.3, midi: 67, per: Math.PI / 3 },
  { name: "Ganymede", n: 0.25, a: 0.78, radius: 7, midi: 48, per: (2 * Math.PI) / 3 },
];

export const PAIRS = [
  { id: "IE", a: 0, b: 1, label: "Io–Europa" },
  { id: "EG", a: 1, b: 2, label: "Europa–Ganymede" },
  { id: "IG", a: 0, b: 2, label: "Io–Ganymede" },
];

export const BAR = 4;
export const STEPS = 48;
export const LIB_PERIOD = 16;
export const SYNODIC = { IE: 2, EG: 4, IG: 4 / 3 };

export const wrap = (x) => ((x % TAU) + TAU) % TAU;
export const wrapDiff = (x) => {
  const w = wrap(x);
  return w >= Math.PI ? w - TAU : w;
};

const EPS = 1e-12;

export function laplaceAngle(t, lib = {}) {
  const ampl = lib.ampl ?? 0;
  const period = lib.period ?? LIB_PERIOD;
  return Math.PI + ampl * Math.sin((TAU * t) / period);
}

export function longitudes(t, lib = {}) {
  const p = lib.phases || [0, 0];
  const l1 = p[0] + TAU * t;
  const l2 = p[1] + (TAU * t) / 2;
  const l3 = (laplaceAngle(t, lib) - l1 + 3 * l2) / 2;
  return [l1, l2, l3];
}

export function meanL3(t) {
  return Math.PI / 2 + (TAU * t) / 4;
}

export function trueLon(lon, e, per) {
  return lon + 2 * e * Math.sin(lon - per);
}

export function trueRadius(a, lon, e, per) {
  return a * (1 - e * Math.cos(lon - per));
}

export function trueLongitudes(t, lib = {}, ecc = {}) {
  const l = longitudes(t, lib);
  const e = ecc.e ?? 0;
  return l.map((lon, i) => trueLon(lon, e, MOONS[i].per));
}

export function detectConjunctions(prev, now) {
  const out = [];
  for (const p of PAIRS) {
    const raw0 = prev[p.a] - prev[p.b];
    const d0 = wrapDiff(raw0);
    const d1 = now[p.a] - now[p.b] - raw0 + d0;
    if (d0 <= EPS && d1 > EPS) {
      const frac = Math.min(1, Math.max(0, d1 === d0 ? 0 : -d0 / (d1 - d0)));
      const lon = prev[p.b] + (now[p.b] - prev[p.b]) * frac;
      out.push({ pair: p.id, a: p.a, b: p.b, frac, lon: wrap(lon) });
    }
  }
  return out;
}

export function nextConjunction(t0, lib = {}, ecc = {}, skip = {}) {
  const dt = 1 / 240;
  let prev = trueLongitudes(t0, lib, ecc);
  for (let i = 1; i <= Math.ceil(BAR / dt); i++) {
    const t = t0 + i * dt;
    const now = trueLongitudes(t, lib, ecc);
    const ev = detectConjunctions(prev, now).filter((e) => !skip[e.pair]);
    if (ev.length) return { pair: ev[0].pair, t: t - dt + ev[0].frac * dt };
    prev = now;
  }
  return null;
}

export function barEvents(tStart, lib = {}, ecc = {}) {
  const dt = 1 / 960;
  const ev = [];
  let prev = trueLongitudes(tStart, lib, ecc);
  const n = Math.round(BAR / dt);
  for (let i = 1; i < n; i++) {
    const t = tStart + i * dt;
    const now = trueLongitudes(t, lib, ecc);
    for (const e of detectConjunctions(prev, now)) ev.push({ ...e, t: t - dt + e.frac * dt });
    prev = now;
  }
  return ev;
}
