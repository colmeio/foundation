import { GRID_W, V_FULL } from "./engine.js";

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

const RAMP = [
  [0, 0.2],
  [0.2, 0.48],
  [0.48, 0.78],
  [0.78, 1],
];

export function palette() {
  return {
    paper: cssRgb("--paper", [250, 249, 245]),
    ink: cssRgb("--ink", [25, 23, 16]),
    coral: cssRgb("--coral", [214, 69, 107]),
    coralInk: cssRgb("--coral-ink", [140, 36, 64]),
    coralSoft: cssRgb("--coral-soft", [255, 228, 234]),
  };
}

function buildLut(k) {
  const stops = [k.paper, k.paper, k.coralSoft, k.coral, k.coralInk];
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let seg = RAMP.length - 1;
    for (let s = 0; s < RAMP.length; s++) {
      if (t <= RAMP[s][1]) {
        seg = s;
        break;
      }
    }
    const [a, b] = RAMP[seg];
    const u = (t - a) / Math.max(1e-9, b - a);
    const c = mixArr(stops[seg], stops[seg + 1], Math.min(1, Math.max(0, u)));
    lut[i * 3] = c[0];
    lut[i * 3 + 1] = c[1];
    lut[i * 3 + 2] = c[2];
  }
  return lut;
}

export class Scene {
  constructor(canvas, gh) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.k = palette();
    this.lut = buildLut(this.k);
    this.gh = gh;
    this.w = 0;
    this.h = 0;
    this.dpr = 0;
    this.gox = 0;
    this.goy = 0;
    this.base = document.createElement("canvas");
    this.base.width = GRID_W;
    this.base.height = gh;
    this.bctx = this.base.getContext("2d");
    this.img = this.bctx.createImageData(GRID_W, gh);
    this.noise = document.createElement("canvas");
    this.noise.width = this.noise.height = 140;
    const n = this.noise.getContext("2d");
    const nd = n.createImageData(140, 140);
    for (let i = 0; i < nd.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      nd.data[i] = nd.data[i + 1] = nd.data[i + 2] = v;
      nd.data[i + 3] = 9;
    }
    n.putImageData(nd, 0, 0);
    this.grain = this.g.createPattern(this.noise, "repeat");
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
    this.vig = this.g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.72);
    this.vig.addColorStop(0, `rgba(${this.k.ink},0)`);
    this.vig.addColorStop(1, `rgba(${this.k.ink},0.05)`);
  }

  destroy() {
    this.ro.disconnect();
  }

  raster(world) {
    const v = world.v;
    const d = this.img.data;
    const scale = 255 / V_FULL;
    for (let i = 0, o = 0; i < v.length; i++, o += 4) {
      let x = (v[i] * scale + 0.5) | 0;
      if (x < 0) x = 0;
      else if (x > 255) x = 255;
      const l = x * 3;
      d[o] = this.lut[l];
      d[o + 1] = this.lut[l + 1];
      d[o + 2] = this.lut[l + 2];
      d[o + 3] = 255;
    }
    this.bctx.putImageData(this.img, 0, 0);
  }

  render(world, params) {
    const g = this.g;
    const { w, h } = this;
    g.fillStyle = `rgb(${this.k.paper})`;
    g.fillRect(0, 0, w, h);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, 0, 0, w, h);
    g.fillStyle = this.vig;
    g.fillRect(0, 0, w, h);
    if (this.grain && !params.reduced) {
      if (!params.paused) {
        this.gox = (Math.random() * 140) | 0;
        this.goy = (Math.random() * 140) | 0;
      }
      g.save();
      g.translate(-this.gox, -this.goy);
      g.fillStyle = this.grain;
      g.fillRect(0, 0, w + 140, h + 140);
      g.restore();
    }
  }
}
