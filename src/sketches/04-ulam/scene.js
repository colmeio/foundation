import {
  N,
  TOTAL,
  LAYER,
  DUST_MOTES,
  mulberry32,
  sieve,
  spiral,
  radius,
  isArm,
  starStyle,
  dustSpot,
  zoomAt,
  rotDust,
  rotStars,
  flicker,
} from "./engine.js";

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
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const mixArr = (a, b, u) => [
  Math.round(a[0] + (b[0] - a[0]) * u),
  Math.round(a[1] + (b[1] - a[1]) * u),
  Math.round(a[2] + (b[2] - a[2]) * u),
];

export function palette() {
  return {
    paper: cssRgb("--paper", [250, 249, 245]),
    ink: cssRgb("--ink", [25, 23, 16]),
    nebula: cssRgb("--nebula", [132, 94, 247]),
    nebulaInk: cssRgb("--nebula-ink", [75, 63, 158]),
  };
}

function makeLayer(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"));
  return c;
}

export class Scene {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.k = palette();
    this.w = 0;
    this.h = 0;
    this.dpr = 0;
    this.dirty = true;
    this.primeCount = 0;
    this.dustCount = 0;
    this.gox = 0;
    this.goy = 0;
    this.noise = document.createElement("canvas");
    this.noise.width = this.noise.height = 140;
    const n = this.noise.getContext("2d");
    const nd = n.createImageData(140, 140);
    for (let i = 0; i < nd.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      nd.data[i] = nd.data[i + 1] = nd.data[i + 2] = v;
      nd.data[i + 3] = 12;
    }
    n.putImageData(nd, 0, 0);
    this.grain = this.g.createPattern(this.noise, "repeat");
    this.bake();
    this.ro = new ResizeObserver((entries) => {
      for (const e of entries) this.resize(e.contentRect.width, e.contentRect.height);
    });
    this.ro.observe(canvas.parentElement);
    this.resize(canvas.parentElement.clientWidth, canvas.parentElement.clientHeight);
  }

  bake() {
    const rnd = mulberry32(20261204);
    const { xs, ys } = spiral(N);
    const primes = sieve(TOTAL);
    this.primeCount = primes.length;
    const S = LAYER;
    const C = S / 2;
    const sc = (S * 0.94) / N;
    const k = this.k;
    const toneRgb = (t) => (t === 0 ? k.nebulaInk : t === 1 ? k.nebula : mixArr(k.paper, k.nebula, 0.38));
    this.stars = makeLayer(S, (g) => {
      for (const p of primes) {
        const x = xs[p];
        const y = ys[p];
        const px = C + x * sc;
        const py = C + y * sc;
        const r = radius(x, y, N);
        const arm = isArm(x, y);
        const s = starStyle(r, arm, rnd(), rnd());
        const tone = arm && s.tone > 0 ? s.tone - 1 : s.tone;
        g.fillStyle = `rgba(${toneRgb(tone)},${s.alpha.toFixed(3)})`;
        g.beginPath();
        g.arc(px, py, s.size, 0, 6.2832);
        g.fill();
      }
    });
    this.dust = makeLayer(S, (g) => {
      let gr = g.createRadialGradient(C, C, 0, C, C, S * 0.14);
      gr.addColorStop(0, `rgba(${k.nebula},0.35)`);
      gr.addColorStop(0.5, `rgba(${k.nebula},0.12)`);
      gr.addColorStop(1, `rgba(${k.nebula},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      const halo = mixArr(k.paper, k.nebula, 0.55);
      gr = g.createRadialGradient(C, C, S * 0.05, C, C, S * 0.4);
      gr.addColorStop(0, `rgba(${halo},0.30)`);
      gr.addColorStop(1, `rgba(${halo},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < DUST_MOTES; i++) {
        const d = dustSpot(rnd(), rnd(), rnd(), rnd());
        const px = C + Math.cos(d.th) * d.rr * S;
        const py = C + Math.sin(d.th) * d.rr * S;
        g.fillStyle = `rgba(${toneRgb(d.tone)},${d.alpha.toFixed(3)})`;
        g.fillRect(px, py, d.size, d.size);
        this.dustCount++;
      }
    });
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
    this.vig = this.g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.72);
    this.vig.addColorStop(0, `rgba(${this.k.ink},0)`);
    this.vig.addColorStop(1, `rgba(${this.k.ink},0.05)`);
    this.dirty = true;
  }

  destroy() {
    this.ro.disconnect();
  }

  render(st, p) {
    const g = this.g;
    const { w, h } = this;
    const trailsOn = p.trails && !p.paused && !p.reduced && st.frames > 0;
    g.fillStyle = trailsOn ? `rgba(${this.k.paper},0.30)` : `rgb(${this.k.paper})`;
    g.fillRect(0, 0, w, h);
    const zoom = zoomAt(st.t, st.userZoom);
    const zS = (zoom * Math.min(w, h)) / (LAYER * 0.78);
    const enter = p.reduced ? 1 : p.enter;
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(zS, zS);
    const rd = rotDust(st.t, st.spinOff);
    g.rotate(rd);
    if (p.dust) {
      g.globalAlpha = enter;
      g.drawImage(this.dust, -LAYER / 2, -LAYER / 2);
    }
    g.rotate(rotStars(st.t, st.spinOff) - rd);
    g.globalAlpha = Math.min(1, flicker(st.t) * enter);
    g.drawImage(this.stars, -LAYER / 2, -LAYER / 2);
    g.restore();
    g.globalAlpha = 1;
    const washK = trailsOn ? 0.3 : 1;
    g.globalAlpha = washK;
    g.fillStyle = this.vig;
    g.fillRect(0, 0, w, h);
    if (this.grain && !p.reduced) {
      if (!p.paused) {
        this.gox = (Math.random() * 140) | 0;
        this.goy = (Math.random() * 140) | 0;
      }
      g.save();
      g.translate(-this.gox, -this.goy);
      g.fillStyle = this.grain;
      g.fillRect(0, 0, w + 140, h + 140);
      g.restore();
    }
    g.globalAlpha = 1;
  }
}
