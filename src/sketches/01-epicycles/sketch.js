import "./sketch.css";
import { SHAPES, normalize } from "./shapes.js";
import { resampleClosed, epicyclesFromPoints, closeStroke, smooth, traceAt } from "./fourier.js";
import { Scene } from "./scene.js";
import { Additive, PITCH } from "./audio.js";

const N = 256;
const MIN_PTS = 6;
const MIN_LEN = 24;
const MIN_STEP = 2;

const YOURS = {
  id: "yours",
  label: "yours",
  disabled: true,
  hint: "drag on the canvas to draw your own line",
};

export function mount(root) {
  root.innerHTML = `
    <div class="sk-wrap">
      <figure class="sk-stage enter" style="--i:5">
        <div class="sk-view"><canvas class="sk-canvas" aria-label="Epicycles canvas — drag to draw your own line"></canvas></div>
        <figcaption class="sk-hint">drag on the canvas to draw your own line</figcaption>
      </figure>
      <aside class="sk-bar enter" style="--i:6" aria-label="Sketch controls">
        <div class="sk-sec">
          <p class="sk-label">line</p>
          <div class="sk-seg"></div>
        </div>
        <div class="sk-sec">
          <p class="sk-label">machine</p>
          <label class="sk-ctl">circles <input class="sk-count" type="range" min="1" max="120" step="1" value="48"> <output class="sk-count-out">48</output></label>
          <label class="sk-ctl">tempo <input class="sk-speed" type="range" min="0.05" max="1" step="0.01" value="0.25"> <output class="sk-speed-out">0.25</output></label>
        </div>
        <div class="sk-sec">
          <p class="sk-label">controls</p>
          <div class="sk-row">
            <button class="sk-pause" type="button" aria-pressed="false">pause</button>
            <button class="sk-dots on" type="button" aria-pressed="true">target dots</button>
            <button class="sk-clear" type="button">clear ink</button>
            <button class="sk-sound" type="button" aria-pressed="false" title="hear the drawing — every circle is an oscillator; x feeds the left channel, y the right; tempo is pitch">sound off</button>
          </div>
        </div>
        <div class="sk-sec">
          <p class="sk-label">spectrum</p>
          <canvas class="sk-spec" title="one bar per partial; lit bars are in the chain right now"></canvas>
        </div>
        <p class="sk-readout"></p>
      </aside>
    </div>`;

  const canvas = root.querySelector(".sk-canvas");
  const scene = new Scene(canvas);
  const audio = new Additive();
  const seg = root.querySelector(".sk-seg");
  const countIn = root.querySelector(".sk-count");
  const countOut = root.querySelector(".sk-count-out");
  const speedIn = root.querySelector(".sk-speed");
  const speedOut = root.querySelector(".sk-speed-out");
  const dotsBtn = root.querySelector(".sk-dots");
  const clearBtn = root.querySelector(".sk-clear");
  const pauseBtn = root.querySelector(".sk-pause");
  const soundBtn = root.querySelector(".sk-sound");
  const spec = root.querySelector(".sk-spec");
  const readout = root.querySelector(".sk-readout");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let shape = SHAPES[0];
  let eps = [];
  let userShape = null;
  let dead = false;
  let ramping = false;
  let rampRaf = 0;

  const catalog = () => (userShape ? [...SHAPES, userShape] : [...SHAPES, YOURS]);

  function rebuildSeg() {
    seg.innerHTML = "";
    for (const s of catalog()) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = s.label;
      b.dataset.shape = s.id;
      b.title = s.hint || "";
      if (s.disabled) b.disabled = true;
      b.addEventListener("click", (e) => {
        load(s);
        e.currentTarget.blur();
      });
      seg.appendChild(b);
    }
  }

  function syncSeg() {
    for (const b of seg.children) b.classList.toggle("on", b.dataset.shape === shape.id);
  }

  function drawSpectrum() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = spec.clientWidth || 220;
    const H = spec.clientHeight || 42;
    spec.width = W * dpr;
    spec.height = H * dpr;
    const x = spec.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    if (!eps.length) return;
    const bw = W / N;
    const max = eps[0].amp || 1;
    eps.forEach((e, i) => {
      const px = (e.freq + N / 2) * bw;
      const h = Math.pow(e.amp / max, 0.6) * H;
      x.fillStyle = i < scene.count ? `rgba(${scene.k.accent},0.9)` : `rgba(${scene.k.faint},0.28)`;
      x.fillRect(px, H - h, Math.max(1, bw - 0.3), h);
    });
  }

  function refresh() {
    const used = eps.slice(0, scene.count);
    const maxF = used.reduce((m, e) => Math.max(m, Math.abs(e.freq)), 0);
    const hz = audio.on ? `<br><b>${Math.round(scene.speed * PITCH)}</b> Hz loop` : "";
    readout.innerHTML = `<b>${scene.count}</b> circles<br><b>${maxF}</b> turns / loop<br><b>${scene.speed.toFixed(2)}</b> loops / s${hz}<br><b>${shape.label}</b>`;
    countOut.textContent = scene.count;
    speedOut.textContent = scene.speed.toFixed(2);
    drawSpectrum();
  }

  function prefillStatic() {
    scene.trail = [];
    const steps = 240;
    const c = Math.min(scene.count, eps.length);
    for (let k = 0; k <= steps; k++) {
      const t = (k / steps) % 1;
      const p = traceAt(eps, t, c);
      scene.trail.push({ x: scene.cx + p.x * scene.scale, y: scene.cy + p.y * scene.scale, tt: t, b: k === 0 });
    }
    scene.tt = 1;
    scene.pen = null;
  }

  function stopRamp() {
    ramping = false;
    if (rampRaf) cancelAnimationFrame(rampRaf);
    rampRaf = 0;
  }

  function startRamp(target) {
    stopRamp();
    if (reduce) {
      scene.setCount(target);
      if (eps.length) prefillStatic();
      refresh();
      return;
    }
    ramping = true;
    scene.recording = false;
    scene.count = 6;
    const t0 = performance.now();
    const step = (now) => {
      if (dead || !ramping) return;
      const u = Math.min(1, (now - t0) / 850);
      const e = 1 - Math.pow(1 - u, 3);
      scene.count = Math.max(1, Math.round(6 + e * (target - 6)));
      if (u < 1) {
        rampRaf = requestAnimationFrame(step);
        return;
      }
      ramping = false;
      rampRaf = 0;
      scene.recording = true;
      scene.setCount(target);
      refresh();
    };
    rampRaf = requestAnimationFrame(step);
  }

  function load(next) {
    shape = next;
    const pts = resampleClosed(shape.points(), N).map((p) => ({ x: p.x, y: -p.y }));
    eps = epicyclesFromPoints(pts);
    scene.setEpicycles(eps, pts);
    syncSeg();
    audio.sync(scene, "set");
    if (reduce) {
      scene.paused = true;
      syncPause();
    }
    startRamp(+countIn.value);
  }

  function syncPause() {
    pauseBtn.textContent = scene.paused ? "play" : "pause";
    pauseBtn.setAttribute("aria-pressed", String(scene.paused));
  }

  function setPaused(p) {
    scene.paused = p;
    audio.setPaused(p);
    syncPause();
  }

  async function toggleSound() {
    if (!audio.supported) return;
    if (audio.on) audio.disable(scene);
    else await audio.enable(scene);
    syncSound();
    refresh();
  }

  function syncSound() {
    soundBtn.classList.toggle("on", audio.on);
    soundBtn.textContent = audio.on ? "sound on" : "sound off";
    soundBtn.setAttribute("aria-pressed", String(audio.on));
    if (!audio.supported) {
      soundBtn.disabled = true;
      soundBtn.title = "AudioWorklet is not available in this browser";
    }
  }

  let stroke = null;

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    const r = canvas.getBoundingClientRect();
    stroke = [{ x: e.clientX - r.left, y: e.clientY - r.top }];
    scene.setStroke(stroke);
    e.preventDefault();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!stroke) return;
    const r = canvas.getBoundingClientRect();
    const q = stroke[stroke.length - 1];
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (Math.hypot(x - q.x, y - q.y) >= MIN_STEP) stroke.push({ x, y });
  });

  function endStroke() {
    if (!stroke) return;
    const pts = stroke;
    stroke = null;
    scene.setStroke(null);
    commit(pts);
  }

  canvas.addEventListener("pointerup", endStroke);
  canvas.addEventListener("pointercancel", endStroke);

  function commit(raw) {
    let len = 0;
    for (let i = 1; i < raw.length; i++) len += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    if (raw.length < MIN_PTS || len < MIN_LEN) return;
    const pts = raw.map((p) => ({ x: (p.x - scene.cx) / scene.scale, y: -(p.y - scene.cy) / scene.scale }));
    const closed = closeStroke(smooth(pts, 2));
    userShape = {
      id: "yours",
      label: "yours",
      points: () => normalize(closed),
      hint: "your line — draw again to replace it",
    };
    rebuildSeg();
    load(userShape);
  }

  countIn.addEventListener("input", () => {
    stopRamp();
    scene.recording = true;
    scene.setCount(+countIn.value);
    audio.sync(scene, "count");
    if (reduce && eps.length) prefillStatic();
    refresh();
  });

  speedIn.addEventListener("input", () => {
    scene.setSpeed(+speedIn.value);
    audio.sync(scene, "speed");
    refresh();
  });

  dotsBtn.addEventListener("click", (e) => {
    scene.showDots = !scene.showDots;
    dotsBtn.classList.toggle("on", scene.showDots);
    dotsBtn.setAttribute("aria-pressed", String(scene.showDots));
    e.currentTarget.blur();
  });

  clearBtn.addEventListener("click", (e) => {
    scene.clearInk();
    if (reduce && eps.length) prefillStatic();
    e.currentTarget.blur();
  });

  pauseBtn.addEventListener("click", (e) => {
    setPaused(!scene.paused);
    e.currentTarget.blur();
  });

  soundBtn.addEventListener("click", async (e) => {
    e.currentTarget.blur();
    await toggleSound();
  });

  const onKey = (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      setPaused(!scene.paused);
      return;
    }
    if (e.key === "s" || e.key === "S") {
      toggleSound();
      return;
    }
    const d = parseInt(e.key, 10);
    const cat = catalog();
    const next = d >= 1 && d <= cat.length ? cat[d - 1] : null;
    if (next && !next.disabled) load(next);
  };
  window.addEventListener("keydown", onKey);

  scene.onResize = () => {
    if (reduce && eps.length && scene.paused) prefillStatic();
  };

  rebuildSeg();
  syncSound();
  load(SHAPES[0]);
  if (reduce) {
    scene.paused = true;
    syncPause();
  }

  return () => {
    dead = true;
    stopRamp();
    window.removeEventListener("keydown", onKey);
    if (audio.on) audio.disable(scene);
    audio.dispose();
    scene.destroy();
    root.innerHTML = "";
  };
}
