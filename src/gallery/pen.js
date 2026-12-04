import { epicyclesFromPoints, traceAt } from "../sketches/01-epicycles/fourier.js";

const TAU = Math.PI * 2;
const TERMS = 18;
const DRAW = 2300;
const HOLD = 1400;
const FADE = 520;
const CYCLE = DRAW + HOLD + FADE;

function underline(n = 80) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    pts.push({ x: t, y: 0.5 + 0.24 * Math.sin(t * Math.PI * 2.2) * (1 - 0.5 * t) });
  }
  return pts;
}

function cssColor(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
}

const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

export class Pen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.eps = epicyclesFromPoints(underline());
    this.guidePts = underline(64);
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.ink = cssColor("--ember", "#ff6f1c");
    this.inkDeep = cssColor("--ember-ink", "#b8430a");
    this.dpr = 1;
    this.w = 0;
    this.h = 0;
    this.raf = 0;
    this.visible = true;
    this.start = 0;
    this.lastT = 0;
    this.pts = [];
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.max(1, Math.round(this.w * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.h * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.pts = [];
    if (this.reduce) {
      this.drawStatic();
      return;
    }
    this.start = performance.now() - this.lastT;
    this.loop();
  }

  point(t) {
    const p = traceAt(this.eps, t, TERMS);
    const pad = this.h * 0.7;
    return { x: pad + p.x * (this.w - pad * 2), y: p.y * this.h };
  }

  path(list) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(list[0].x, list[0].y);
    for (let i = 1; i < list.length; i++) c.lineTo(list[i].x, list[i].y);
  }

  guide() {
    const c = this.ctx;
    c.fillStyle = "rgb(27 29 48 / 0.16)";
    const pad = this.h * 0.7;
    for (let i = 0; i < this.guidePts.length; i += 2) {
      const g = this.guidePts[i];
      c.beginPath();
      c.arc(pad + g.x * (this.w - pad * 2), g.y * this.h, 1, 0, TAU);
      c.fill();
    }
  }

  inkStroke(alpha) {
    if (this.pts.length < 2) return;
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.strokeStyle = this.ink;
    c.lineWidth = 2.25;
    c.lineCap = "round";
    c.lineJoin = "round";
    this.path(this.pts);
    c.stroke();
    c.globalAlpha = 1;
  }

  pen(t) {
    const c = this.ctx;
    const p = this.point(t);
    c.fillStyle = this.inkDeep;
    c.beginPath();
    c.arc(p.x, p.y, 3.4, 0, TAU);
    c.fill();
    c.strokeStyle = this.ink;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(p.x, p.y, 7, 0, TAU);
    c.stroke();
  }

  drawStatic() {
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);
    this.guide();
    const full = [];
    for (let i = 0; i <= 160; i++) full.push(this.point(i / 160));
    this.pts = full;
    this.inkStroke(1);
  }

  loop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    const step = (now) => {
      if (!this.visible) {
        this.raf = 0;
        return;
      }
      const t = (now - this.start) % CYCLE;
      if (t < this.lastT) this.pts = [];
      this.lastT = t;
      this.ctx.clearRect(0, 0, this.w, this.h);
      this.guide();
      if (t < DRAW) {
        this.pts.push(this.point(easeInOut(t / DRAW)));
        this.pen(easeInOut(t / DRAW));
      }
      const alpha = t > DRAW + HOLD ? 1 - (t - DRAW - HOLD) / FADE : 1;
      this.inkStroke(alpha);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  setVisible(v) {
    if (this.reduce || v === this.visible) return;
    this.visible = v;
    if (v) {
      this.start = performance.now() - this.lastT;
      this.loop();
    }
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
  }
}
