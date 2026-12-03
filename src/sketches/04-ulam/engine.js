export const N = 425;
export const TOTAL = N * N;
export const LAYER = 2000;
export const DUST_MOTES = 14000;
export const CORE_R = 0.22;
export const MID_R = 0.62;
export const ZOOM_MIN = 0.45;
export const ZOOM_MAX = 3;
export const SPIN_MAX = 2.5;
export const SETTLE_T = 1.6;

export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sieve(limit) {
  const marks = new Uint8Array(limit + 1);
  for (let i = 2; i * i <= limit; i++) if (!marks[i]) for (let j = i * i; j <= limit; j += i) marks[j] = 1;
  const primes = [];
  for (let k = 2; k <= limit; k++) if (!marks[k]) primes.push(k);
  return primes;
}

export function spiral(n) {
  const count = n * n;
  const xs = new Int16Array(count + 1);
  const ys = new Int16Array(count + 1);
  let x = 0;
  let y = 0;
  let d = 0;
  let seg = 1;
  let step = 0;
  const DX = [1, 0, -1, 0];
  const DY = [0, -1, 0, 1];
  for (let k = 1; k <= count; k++) {
    xs[k] = x;
    ys[k] = y;
    x += DX[d];
    y += DY[d];
    step++;
    if (step === seg) {
      step = 0;
      d = (d + 1) & 3;
      if (d === 0 || d === 2) seg++;
    }
  }
  return { xs, ys };
}

export function isArm(x, y) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return ax === 0 || ay === 0 || ax === ay;
}

export function radius(x, y, n) {
  return Math.hypot(x, y) / (n * 0.7);
}

export function starStyle(r, arm, u, v) {
  const b = (u * 0.5 + 0.5) * (1 - 0.45 * Math.min(1, r));
  const alpha = Math.min(1, Math.min(1, 0.3 + 0.6 * b) * (arm ? 1.5 : 1) * (1 - 0.15 * r));
  const size = (0.9 + 1.6 * (1 - Math.min(1, r)) + (arm ? 0.35 : 0)) * (v * 0.35 + 0.85);
  const tone = r < CORE_R ? 0 : r < MID_R ? 1 : 2;
  return { tone, alpha, size };
}

export function dustSpot(u1, u2, u3, u4) {
  const rr = Math.pow(u1, 0.62) * 0.52;
  const th = u2 * Math.PI * 2;
  const tone = u3 < 0.62 ? 2 : u3 < 0.85 ? 0 : 1;
  const alpha = 0.04 + u4 * 0.13;
  const size = 0.6 + u4 * 1.3;
  return { rr, th, tone, alpha, size };
}

export function zoomAt(t, user) {
  const breathe = 1.03 + 0.03 * Math.sin(t * 0.13);
  const settle = 1 + 0.05 * Math.max(0, 1 - t / SETTLE_T);
  return breathe * settle * user;
}

export function rotDust(t, spinOff) {
  return t * 0.033 + spinOff * 0.6;
}

export function rotStars(t, spinOff) {
  return rotDust(t, spinOff) + t * 0.017 + spinOff;
}

export function flicker(t) {
  return 0.9 + 0.1 * Math.sin(t * 1.7);
}
