const TAU = Math.PI * 2;

function rgbOf(name, fallback) {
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

export function palette() {
  return {
    paper: rgbOf("--paper", "250,249,245"),
    ink: rgbOf("--ink", "25,23,16"),
    faint: rgbOf("--ink-faint", "111,108,99"),
    accent: rgbOf("--ember", "232,89,12"),
    accentInk: rgbOf("--ember-ink", "143,44,4"),
  };
}

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.eps = [];
    this.samples = null;
    this.count = 48;
    this.speed = 0.25;
    this.showDots = true;
    this.paused = false;
    this.tt = 0;
    this.maxAge = 1.6;
    this.recording = true;
    this.trail = [];
    this.pen = null;
    this.stroke = null;
    this.clock = null;
    this.last = performance.now();
    this.k = palette();
    this.box = { width: 0, height: 0 };
    this.ro = new ResizeObserver((entries) => {
      for (const e of entries) this.resize(e.contentRect.width, e.contentRect.height);
    });
    this.ro.observe(canvas.parentElement);
    this.resize(canvas.parentElement.clientWidth, canvas.parentElement.clientHeight);
    this._frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this._frame);
  }

  resize(w, h) {
    if (!w || !h || w < 10 || h < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.scale = Math.min(w, h) * 0.37;
    this.cx = w / 2;
    this.cy = h * 0.47;
    this.trail = [];
    this.pen = null;
    if (this.onResize) this.onResize();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }

  setEpicycles(eps, samples) {
    this.eps = eps;
    this.samples = samples;
    this.trail = [];
    this.pen = null;
  }

  setStroke(pts) {
    this.stroke = pts;
  }

  setClock(ctx) {
    if (ctx) this.clock = { ctx, t0: ctx.currentTime, tt0: this.tt };
    else this.clock = null;
    this.last = performance.now();
  }

  anchor() {
    if (this.clock) {
      this.clock.t0 = this.clock.ctx.currentTime;
      this.clock.tt0 = this.tt;
    }
  }

  setCount(n) {
    this.count = n;
    this.pen = null;
  }

  setSpeed(s) {
    this.anchor();
    this.speed = s;
  }

  clearInk() {
    this.trail = [];
    this.pen = null;
  }

  frame(now) {
    if (this.clock) {
      this.tt = this.clock.tt0 + (this.clock.ctx.currentTime - this.clock.t0) * this.speed;
    } else {
      const dt = this.paused ? 0 : Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.tt += dt * this.speed;
    }
    this.draw();
    this.raf = requestAnimationFrame(this._frame);
  }

  chain() {
    let x = this.cx;
    let y = this.cy;
    const ctx = this.ctx;
    const t = this.tt % 1;
    const n = Math.min(this.count, this.eps.length);
    ctx.lineWidth = 1.1;
    for (let i = 0; i < n; i++) {
      const e = this.eps[i];
      const a = TAU * e.freq * t + e.phase;
      const r = e.amp * this.scale;
      const nx = x + r * Math.cos(a);
      const ny = y + r * Math.sin(a);
      if (r > 0.7) {
        ctx.strokeStyle = `rgba(${this.k.accentInk},0.15)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${this.k.accent},0.5)`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
      }
      x = nx;
      y = ny;
    }
    return { x, y };
  }

  drawTrail() {
    const ctx = this.ctx;
    const tr = this.trail;
    const now = this.tt;
    const age = this.maxAge;
    while (tr.length && now - tr[0].tt > age) tr.shift();
    if (tr.length < 2) return;
    const alphaOf = (p) => Math.pow(Math.max(0, 1 - (now - p.tt) / age), 1.5);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const passes = [
      { w: 7, a: 0.13, c: this.k.accent },
      { w: 2.2, a: 0.95, c: this.k.ink },
    ];
    for (const pass of passes) {
      ctx.lineWidth = pass.w;
      let i = 0;
      while (i < tr.length - 1) {
        const a0 = alphaOf(tr[i]) * pass.a;
        ctx.strokeStyle = `rgba(${pass.c},${a0.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(tr[i].x, tr[i].y);
        let j = i + 1;
        while (j < tr.length && !tr[j].b && Math.abs(alphaOf(tr[j]) * pass.a - a0) < 0.045) {
          ctx.lineTo(tr[j].x, tr[j].y);
          j++;
        }
        ctx.stroke();
        i = j;
      }
    }
  }

  draw() {
    const { ctx, w, h, dpr } = this;
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;

    ctx.fillStyle = `rgb(${this.k.paper})`;
    ctx.fillRect(0, 0, w, h);
    const wash = ctx.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, this.scale * 2.6);
    wash.addColorStop(0, `rgba(${this.k.accent},0.05)`);
    wash.addColorStop(1, `rgba(${this.k.accent},0)`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    if (this.showDots && this.samples) {
      ctx.fillStyle = `rgba(${this.k.faint},0.55)`;
      for (const s of this.samples) {
        ctx.beginPath();
        ctx.arc(this.cx + s.x * this.scale, this.cy + s.y * this.scale, 1.2, 0, TAU);
        ctx.fill();
      }
    }

    const tip = this.chain();
    if (this.recording) {
      this.trail.push({ x: tip.x, y: tip.y, tt: this.tt, b: this.pen === null });
    }
    this.pen = tip;
    this.drawTrail();

    if (this.stroke && this.stroke.length > 1) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = `rgba(${this.k.ink},0.6)`;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(this.stroke[0].x, this.stroke[0].y);
      for (let i = 1; i < this.stroke.length; i++) ctx.lineTo(this.stroke[i].x, this.stroke[i].y);
      ctx.stroke();
      const last = this.stroke[this.stroke.length - 1];
      ctx.fillStyle = `rgba(${this.k.accent},0.95)`;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 3.4, 0, TAU);
      ctx.fill();
    }

    const g = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 18);
    g.addColorStop(0, `rgba(${this.k.accent},0.28)`);
    g.addColorStop(1, `rgba(${this.k.accent},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 18, 0, TAU);
    ctx.fill();
    ctx.fillStyle = `rgba(${this.k.accent},0.96)`;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 3.4, 0, TAU);
    ctx.fill();
  }
}
