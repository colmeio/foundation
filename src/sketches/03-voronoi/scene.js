import { GRID_W, gridH, assign, facets, BLOOM_LIFE, DISSOLVE } from "./engine.js";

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
    faint: cssRgb("--ink-faint", [111, 108, 99]),
    hairline: cssRgb("--hairline", [231, 228, 218]),
    moss: cssRgb("--moss", [61, 151, 80]),
    mossInk: cssRgb("--moss-ink", [43, 95, 49]),
    mossSoft: cssRgb("--moss-soft", [223, 240, 226]),
  };
}

export class Scene {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.k = palette();
    this.w = 0;
    this.h = 0;
    this.dpr = 0;
    this.gh = 0;
    this.rgbs = [];
    this.needRaster = true;
    this.gox = 0;
    this.goy = 0;
    this.base = document.createElement("canvas");
    this.bctx = this.base.getContext("2d");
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
    const gh = gridH(w, h);
    if (gh !== this.gh) {
      this.gh = gh;
      this.base.width = GRID_W;
      this.base.height = gh;
      this.img = this.bctx.createImageData(GRID_W, gh);
      this.needRaster = true;
    }
    this.vig = this.g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.72);
    this.vig.addColorStop(0, `rgba(${this.k.ink},0)`);
    this.vig.addColorStop(1, `rgba(${this.k.ink},0.05)`);
  }

  destroy() {
    this.ro.disconnect();
  }

  syncRgbs(world) {
    if (this.rgbs.length !== world.sites.length) {
      this.rgbs = world.sites.map((s) => mixArr(this.k.paper, this.k.moss, s.u));
    }
  }

  raster(world) {
    if (!world.dirty && !this.needRaster) return;
    this.syncRgbs(world);
    const ids = assign(world.sites, GRID_W, this.gh);
    const mask = facets(ids, GRID_W, this.gh);
    const seam = mixArr(this.k.paper, this.k.mossInk, 0.5);
    const d = this.img.data;
    for (let i = 0; i < ids.length; i++) {
      const o = i * 4;
      const id = ids[i];
      if (id < 0) {
        d[o] = this.k.paper[0];
        d[o + 1] = this.k.paper[1];
        d[o + 2] = this.k.paper[2];
      } else if (mask[i]) {
        d[o] = seam[0];
        d[o + 1] = seam[1];
        d[o + 2] = seam[2];
      } else {
        const c = this.rgbs[id];
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
      }
      d[o + 3] = 255;
    }
    this.bctx.putImageData(this.img, 0, 0);
    world.dirty = false;
    this.needRaster = false;
  }

  render(world, params) {
    const g = this.g;
    const { w, h } = this;
    g.fillStyle = `rgb(${this.k.paper})`;
    g.fillRect(0, 0, w, h);
    const fading = world.phase === "dissolving";
    const k = fading ? Math.max(0, 1 - world.fade / DISSOLVE) : 1;
    if (k > 0) {
      g.imageSmoothingEnabled = false;
      g.globalAlpha = k * k;
      g.drawImage(this.base, 0, 0, w, h);
      g.globalAlpha = 1;
    }
    g.fillStyle = this.vig;
    g.fillRect(0, 0, w, h);
    for (const b of world.blooms) {
      const t = (world.t - b.t0) / BLOOM_LIFE;
      if (t < 0 || t > 1) continue;
      g.strokeStyle = `rgba(${this.k.moss},${(0.6 * (1 - t)).toFixed(3)})`;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(b.x * w, b.y * h, 4 + 36 * t, 0, Math.PI * 2);
      g.stroke();
    }
    for (const f of world.falling) {
      const x = f.x * w;
      const y = f.y * h;
      const len = Math.min(46, f.vy * w * 0.055);
      const st = g.createLinearGradient(x, y - len, x, y);
      st.addColorStop(0, `rgba(${this.k.moss},0)`);
      st.addColorStop(1, `rgba(${this.k.moss},0.75)`);
      g.strokeStyle = st;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y - len);
      g.lineTo(x, y);
      g.stroke();
      g.fillStyle = `rgb(${this.k.mossInk})`;
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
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
