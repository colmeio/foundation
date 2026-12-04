import { MOONS, PAIRS, BAR, STEPS, TAU, SYNODIC, wrap, trueLon, trueRadius, meanL3 } from "./engine.js";

const FLASH_LIFE = 0.6;
const PAIR_BY_ID = Object.fromEntries(PAIRS.map((p) => [p.id, p]));
const CLOUD_SPEED = 0.48;
const CLOUDS = [
  { y: -0.5, lw: 0.1, dash: 0.34, gap: 0.26, al: 0.5, sp: 0.85 },
  { y: -0.12, lw: 0.14, dash: 0.26, gap: 0.14, al: 0.65, sp: 1.15 },
  { y: 0.28, lw: 0.1, dash: 0.4, gap: 0.2, al: 0.5, sp: 1 },
  { y: 0.62, lw: 0.08, dash: 0.18, gap: 0.12, al: 0.4, sp: 0.75 },
];

function cssRgb(name, fallback) {
  let v = "";
  try {
    v = getComputedStyle(document.documentElement).getPropertyValue(name);
  } catch {
    v = "";
  }
  const m = /^#([0-9a-f]{6})$/i.exec(String(v).trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

const mix = (a, b, u) => {
  const A = a.split(",").map(Number);
  const B = b.split(",").map(Number);
  return A.map((v, i) => Math.round(v + (B[i] - v) * u)).join(",");
};

export function palette() {
  return {
    paper: cssRgb("--paper", "250,249,245"),
    ink: cssRgb("--ink", "25,23,16"),
    faint: cssRgb("--ink-faint", "111,108,99"),
    hairline: cssRgb("--hairline", "231,228,218"),
    tide: cssRgb("--tide", "14,138,160"),
    tideInk: cssRgb("--tide-ink", "11,85,99"),
    tideSoft: cssRgb("--tide-soft", "215,238,242"),
  };
}

export class Scene {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.k = palette();
    this.pairs = { EG: this.k.tideInk, IG: this.k.tide, IE: mix(this.k.tide, this.k.paper, 0.22) };
    this.moonColors = [this.k.tide, mix(this.k.tide, this.k.paper, 0.42), this.k.tideInk];
    this.w = 0;
    this.h = 0;
    this.dpr = 0;
    this.cx = 0;
    this.cy = 0;
    this.R = 0;
    this.flashes = [];
    this.stamps = [];
    this.lastLon = {};
    this.trails = MOONS.map(() => []);
    this.trailLen = 26;
    this.pulse = 0;
    this.pulsePair = "IG";
    this.l = [0, 0, 0];
    this.meanL = [0, 0, 0];
    this.t = 0;
    this.ecc = 0;
    this.ro = new ResizeObserver((entries) => {
      for (const e of entries) this.resize(e.contentRect.width, e.contentRect.height);
    });
    this.ro.observe(canvas.parentElement);
    this.resize(canvas.parentElement.clientWidth, canvas.parentElement.clientHeight);
  }

  resize(w, h) {
    if (!w || !h || w < 10 || h < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.c.width = Math.round(w * dpr);
    this.c.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cx = w / 2;
    this.cy = h > w * 1.2 ? h * 0.54 : h / 2 - 14;
    this.R = Math.min(w, h) * 0.46;
    for (const tr of this.trails) tr.length = 0;
  }

  destroy() {
    this.ro.disconnect();
  }

  orbitR(a) {
    return (a * this.R) / 0.85;
  }

  get Rj() {
    return this.R * 0.1;
  }

  clearMarks() {
    this.flashes = [];
    this.stamps = [];
    this.lastLon = {};
    for (const tr of this.trails) tr.length = 0;
  }

  flash(e, hand, tEv, frameOn) {
    const off = frameOn ? meanL3(tEv) : 0;
    this.flashes.push({ pair: e.pair, lon: wrap(e.lon - off), age: 0 });
    this.stamps.push({ pair: e.pair, angle: wrap(hand - off), age: 0 });
    this.lastLon[e.pair] = { lon: wrap(e.lon - off), age: 0 };
    this.pulse = 1;
    this.pulsePair = e.pair;
  }

  update(ds, l, meanL, params, t) {
    for (const f of this.flashes) f.age += ds;
    this.flashes = this.flashes.filter((f) => f.age < FLASH_LIFE);
    for (const s of this.stamps) s.age += ds;
    this.stamps = this.stamps.filter((s) => s.age < BAR);
    for (const id in this.lastLon) this.lastLon[id].age += ds;
    this.pulse = Math.max(0, this.pulse - ds * 3);
    this.l = l;
    this.meanL = meanL;
    this.t = t;
    this.ecc = params.ecc;
    if (!params.trails) for (const tr of this.trails) tr.length = 0;
  }

  render(t, params) {
    const g = this.g;
    const { w, h, cx, cy } = this;
    g.fillStyle = `rgb(${this.k.paper})`;
    g.fillRect(0, 0, w, h);
    const halo = g.createRadialGradient(cx, cy, this.R * 0.08, cx, cy, this.R * 1.12);
    halo.addColorStop(0, `rgba(${this.k.tideSoft},0.55)`);
    halo.addColorStop(1, `rgba(${this.k.tideSoft},0)`);
    g.fillStyle = halo;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(cx, cy);
    const off = params.frame ? meanL3(t) : 0;
    this.drawRing(g);
    this.drawOrbits(g, off);
    this.drawHand(g, off);
    this.drawFlashes(g);
    this.drawJupiter(g, t);
    this.drawMoons(g, off);
    g.restore();
  }

  drawRing(g) {
    const R = this.R;
    g.lineWidth = 1;
    g.strokeStyle = `rgba(${this.k.faint},0.35)`;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    for (let i = 0; i < STEPS; i++) {
      const a = (i * TAU) / STEPS;
      const major = i % 12 === 0;
      const len = major ? 11 : 5;
      g.strokeStyle = major ? `rgba(${this.k.faint},0.8)` : `rgba(${this.k.faint},0.4)`;
      g.beginPath();
      g.moveTo(Math.cos(a) * (R - len), Math.sin(a) * (R - len));
      g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      g.stroke();
    }
    for (const s of this.stamps) {
      const k = 1 - s.age / BAR;
      if (k <= 0) continue;
      const col = this.pairs[s.pair];
      const a = s.angle;
      g.strokeStyle = `rgba(${col},${0.55 * k})`;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, R, a - 0.3 * k, a);
      g.stroke();
      g.fillStyle = `rgba(${col},${0.95 * k})`;
      g.beginPath();
      g.arc(Math.cos(a) * R, Math.sin(a) * R, 2 + 3 * k, 0, TAU);
      g.fill();
      g.lineWidth = 1;
    }
  }

  drawOrbits(g, off) {
    g.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const m = MOONS[i];
      g.strokeStyle = `rgba(${this.k.faint},0.5)`;
      g.beginPath();
      if (this.ecc <= 0) {
        g.arc(0, 0, this.orbitR(m.a), 0, TAU);
      } else {
        for (let k = 0; k <= 96; k++) {
          const lon = (k / 96) * TAU;
          const a = trueLon(lon, this.ecc, m.per) - off;
          const r = this.orbitR(trueRadius(m.a, lon, this.ecc, m.per));
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          k ? g.lineTo(x, y) : g.moveTo(x, y);
        }
      }
      g.stroke();
    }
    for (const id in this.lastLon) {
      const s = this.lastLon[id];
      const p = PAIR_BY_ID[id];
      const k = 1 - s.age / SYNODIC[id];
      if (k <= 0) continue;
      const r0 = this.orbitR(MOONS[p.a].a);
      const r1 = this.orbitR(MOONS[p.b].a);
      const c = Math.cos(s.lon);
      const sn = Math.sin(s.lon);
      g.strokeStyle = `rgba(${this.pairs[id]},${0.6 * k})`;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(c * r0, sn * r0);
      g.lineTo(c * r1, sn * r1);
      g.stroke();
      g.lineWidth = 1;
    }
  }

  drawHand(g, off) {
    const a = wrap(this.l[2] - off);
    const r0 = this.Rj + 4;
    g.save();
    g.setLineDash([2, 5]);
    g.strokeStyle = `rgba(${this.k.tideInk},0.5)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    g.lineTo(Math.cos(a) * this.R, Math.sin(a) * this.R);
    g.stroke();
    g.restore();
    g.fillStyle = `rgba(${this.k.tideInk},0.9)`;
    g.beginPath();
    g.arc(Math.cos(a) * this.R, Math.sin(a) * this.R, 3, 0, TAU);
    g.fill();
  }

  drawFlashes(g) {
    for (const f of this.flashes) {
      const k = 1 - f.age / FLASH_LIFE;
      if (k <= 0) continue;
      const col = this.pairs[f.pair];
      const x = Math.cos(f.lon);
      const y = Math.sin(f.lon);
      g.strokeStyle = `rgba(${col},${0.85 * k})`;
      g.lineWidth = 1.5 + 2 * k;
      g.beginPath();
      g.moveTo(x * this.Rj * 1.05, y * this.Rj * 1.05);
      g.lineTo(x * this.R, y * this.R);
      g.stroke();
      g.lineWidth = 1;
      const p = PAIR_BY_ID[f.pair];
      const r0 = this.orbitR(MOONS[p.a].a);
      const rr = 14 + 40 * (1 - k);
      const gr = g.createRadialGradient(x * r0, y * r0, 0, x * r0, y * r0, rr);
      gr.addColorStop(0, `rgba(${col},${0.9 * k})`);
      gr.addColorStop(0.4, `rgba(${col},${0.35 * k})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x * r0, y * r0, rr, 0, TAU);
      g.fill();
    }
  }

  drawJupiter(g, t) {
    const r = this.Rj * (1 + 0.03 * this.pulse);
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.clip();
    g.fillStyle = `rgb(${this.k.tideSoft})`;
    g.fillRect(-r, -r, 2 * r, 2 * r);
    for (const c of CLOUDS) {
      g.strokeStyle = `rgba(${this.k.tide},${c.al})`;
      g.lineWidth = c.lw * r;
      g.setLineDash([c.dash * r, c.gap * r]);
      g.lineDashOffset = -((t * CLOUD_SPEED * c.sp * r) % ((c.dash + c.gap) * r));
      g.beginPath();
      g.moveTo(-r, c.y * r);
      g.lineTo(r, c.y * r);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = `rgba(${this.k.tideInk},0.85)`;
    g.beginPath();
    g.ellipse(0.34 * r, 0.55 * r, 0.16 * r, 0.07 * r, 0, 0, TAU);
    g.fill();
    g.restore();
    g.strokeStyle = `rgba(${this.k.ink},0.45)`;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
    if (this.pulse > 0) {
      const k = this.pulse;
      g.strokeStyle = `rgba(${this.pairs[this.pulsePair]},${0.7 * k})`;
      g.lineWidth = 1.5 + 4 * k;
      g.beginPath();
      g.arc(0, 0, r + 3 + 14 * (1 - k), 0, TAU);
      g.stroke();
      g.lineWidth = 1;
    }
  }

  drawMoons(g, off) {
    g.lineWidth = 1;
    g.font = "10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    g.textAlign = "left";
    for (let i = 0; i < 3; i++) {
      const m = MOONS[i];
      const a = wrap(this.l[i] - off);
      const r = this.orbitR(trueRadius(m.a, this.meanL[i], this.ecc, m.per));
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const tr = this.trails[i];
      const last = tr[tr.length - 1];
      if (!last || Math.hypot(last.x - x, last.y - y) > 1.2) tr.push({ x, y });
      if (tr.length > this.trailLen) tr.shift();
      g.lineWidth = 1.3;
      for (let k = 1; k < tr.length; k++) {
        const al = k / tr.length;
        g.strokeStyle = `rgba(${this.moonColors[i]},${0.45 * al * al})`;
        g.beginPath();
        g.moveTo(tr[k - 1].x, tr[k - 1].y);
        g.lineTo(tr[k].x, tr[k].y);
        g.stroke();
      }
      g.lineWidth = 1;
      const gr = g.createRadialGradient(x, y, 0, x, y, m.radius * 3.2);
      gr.addColorStop(0, `rgba(${this.moonColors[i]},0.3)`);
      gr.addColorStop(1, `rgba(${this.moonColors[i]},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, m.radius * 3.2, 0, TAU);
      g.fill();
      g.fillStyle = `rgb(${this.moonColors[i]})`;
      g.beginPath();
      g.arc(x, y, m.radius, 0, TAU);
      g.fill();
      g.strokeStyle = `rgba(${this.k.ink},0.5)`;
      g.beginPath();
      g.arc(x, y, m.radius, 0, TAU);
      g.stroke();
      g.fillStyle = "rgba(255,255,255,0.75)";
      g.beginPath();
      g.arc(x - m.radius * 0.3, y - m.radius * 0.3, m.radius * 0.3, 0, TAU);
      g.fill();
      g.fillStyle = `rgba(${this.k.faint},0.9)`;
      g.fillText(m.name.toUpperCase(), x + m.radius + 7, y + 3.5);
    }
  }
}
