function cssRgb(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name);
  const m = /^#([0-9a-f]{6})$/i.exec(String(v).trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function palette() {
  return {
    paper: cssRgb("--paper", [246, 247, 255]),
    raised: cssRgb("--paper-raised", [255, 255, 255]),
    hairline: cssRgb("--hairline", [217, 221, 242]),
    cobaltInk: cssRgb("--cobalt-ink", [26, 60, 199]),
  };
}

const rgb = (c) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
const rgba = (c, a) => `rgba(${c[0]} ${c[1]} ${c[2]} / ${a})`;
const BATCH = 1000;
const MARGIN = 12;
const GRAIN_W = 2.6;
const GRAIN_A = 0.55;

export class Scene {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext("2d");
    this.k = palette();
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.plate = { x: 0, y: 0, s: 1 };
    this.n = 0;
    this.px = null;
    this.py = null;
    this.fresh = true;
  }

  sync(count) {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (w !== this.c.width || h !== this.c.height) {
      this.c.width = w;
      this.c.height = h;
      this.fresh = true;
    }
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    if (count !== this.n) {
      this.px = new Float32Array(count);
      this.py = new Float32Array(count);
      this.n = count;
      this.fresh = true;
    }
  }

  toPlate(clientX, clientY) {
    const r = this.c.getBoundingClientRect();
    const u = (clientX - r.left) / r.width;
    const v = (clientY - r.top) / r.height;
    const { x, y, s } = this.plate;
    return { u: (u * this.w - x) / s, v: (v * this.h - y) / s, s };
  }

  render(world) {
    this.sync(world.count);
    const g = this.g;
    const k = this.k;
    const { w, h, dpr } = this;
    const s = Math.max(1, Math.min(w, h) - 2 * MARGIN * dpr);
    const ox = (w - s) / 2;
    const oy = (h - s) / 2;
    this.plate = { x: ox, y: oy, s };

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = rgb(k.paper);
    g.fillRect(0, 0, w, h);
    g.fillStyle = rgb(k.raised);
    g.fillRect(ox, oy, s, s);
    g.strokeStyle = rgb(k.hairline);
    g.lineWidth = dpr;
    g.strokeRect(ox + dpr * 0.5, oy + dpr * 0.5, s - dpr, s - dpr);

    g.lineCap = "round";
    g.lineWidth = GRAIN_W * dpr;
    g.strokeStyle = rgba(k.cobaltInk, GRAIN_A);
    const { x, y, count } = world;
    const { px, py } = this;
    const fresh = this.fresh;
    for (let b = 0; b < count; b += BATCH) {
      const end = Math.min(count, b + BATCH);
      g.beginPath();
      for (let i = b; i < end; i++) {
        const cx = ox + x[i] * s;
        const cy = oy + y[i] * s;
        if (fresh) {
          px[i] = cx;
          py[i] = cy;
        }
        let dx = cx - px[i];
        let dy = cy - py[i];
        if (dx * dx + dy * dy < 0.04) {
          dx = 0.2;
          dy = 0;
          g.moveTo(cx - dx, cy - dy);
          g.lineTo(cx + dx, cy + dy);
        } else {
          g.moveTo(px[i], py[i]);
          g.lineTo(cx, cy);
        }
        px[i] = cx;
        py[i] = cy;
      }
      g.stroke();
    }
    this.fresh = false;
  }
}
