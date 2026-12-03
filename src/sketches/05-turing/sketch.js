import "./sketch.css";
import { makeWorld, step, stats, setPreset, reset, paintAt, gridH, PRESETS, STEPS_BASE } from "./engine.js";
import { Scene } from "./scene.js";

export function mount(root) {
  root.innerHTML = `
    <div class="sk-wrap">
      <figure class="sk-stage enter" style="--i:5">
        <div class="sk-view"><canvas class="sk-canvas" aria-label="Reaction-diffusion pattern growing on paper as you paint the seed chemical"></canvas></div>
        <figcaption class="sk-hint">two chemicals chase each other — paint the page to seed the pattern</figcaption>
      </figure>
      <aside class="sk-bar enter" style="--i:6" aria-label="Sketch controls">
        <div class="sk-sec">
          <p class="sk-label">recipe</p>
          <div class="sk-presets">
            ${PRESETS.map(
              (p) =>
                `<button class="sk-preset${p.id === "mitosis" ? " on" : ""}" type="button" data-id="${p.id}" title="${p.blurb}">${p.id}</button>`,
            ).join("")}
          </div>
        </div>
        <div class="sk-sec">
          <p class="sk-label">machine</p>
          <label class="sk-ctl">speed <input class="sk-speed" type="range" min="0.5" max="3" step="0.25" value="1"> <output class="sk-speed-out">1.00×</output></label>
          <label class="sk-ctl">brush <input class="sk-brush" type="range" min="2" max="12" step="1" value="6"> <output class="sk-brush-out">6</output></label>
        </div>
        <div class="sk-sec">
          <p class="sk-label">controls</p>
          <div class="sk-row">
            <button class="sk-pause" type="button" aria-pressed="false">pause</button>
            <button class="sk-reset" type="button">reset</button>
          </div>
        </div>
        <p class="sk-readout"></p>
      </aside>
    </div>`;

  const canvas = root.querySelector(".sk-canvas");
  const speedIn = root.querySelector(".sk-speed");
  const speedOut = root.querySelector(".sk-speed-out");
  const brushIn = root.querySelector(".sk-brush");
  const brushOut = root.querySelector(".sk-brush-out");
  const pauseBtn = root.querySelector(".sk-pause");
  const resetBtn = root.querySelector(".sk-reset");
  const readout = root.querySelector(".sk-readout");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = { paused: false, reduced: reduce };
  const vseed = new URLSearchParams(location.search).get("vseed");
  const seed = vseed ? parseInt(vseed, 10) >>> 0 : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  const view = canvas.parentElement;
  const gh = gridH(view.clientWidth, view.clientHeight);
  const world = makeWorld(seed, "mitosis", gh);
  const scene = new Scene(canvas, gh);

  let dead = false;
  let last = null;
  let lastHud = 0;
  let fps = 60;

  const stepsFor = () => Math.max(2, Math.round(STEPS_BASE * +speedIn.value));

  function syncPause() {
    pauseBtn.textContent = params.paused ? "play" : "pause";
    pauseBtn.setAttribute("aria-pressed", String(params.paused));
  }

  function syncPresets() {
    for (const b of root.querySelectorAll(".sk-preset")) {
      const on = b.dataset.id === world.preset;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
  }

  function hud() {
    const s = stats(world);
    readout.innerHTML = `recipe <b>${world.preset}</b> · step <b>${world.step.toLocaleString("en-US")}</b><br>coat <b>${(s.cover * 100).toFixed(1)}</b>% · life <b>${s.life.toExponential(1)}</b><br>fps <b>${fps.toFixed(0)}</b> · seed <b>${world.seed}</b>`;
  }

  function frame(ts) {
    if (dead) return;
    if (last == null) last = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    if (dt > 0) fps = fps * 0.9 + (1 / dt) * 0.1;
    last = ts;
    if (!params.paused) step(world, stepsFor());
    scene.raster(world);
    scene.render(world, params);
    if (ts - lastHud > 250) {
      lastHud = ts;
      hud();
    }
    requestAnimationFrame(frame);
  }

  function paintFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const gx = ((e.clientX - r.left) / r.width) * world.w;
    const gy = ((e.clientY - r.top) / r.height) * world.h;
    paintAt(world, gx, gy, +brushIn.value);
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    paintFromEvent(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons) paintFromEvent(e);
  });

  speedIn.addEventListener("input", () => {
    speedOut.textContent = `${(+speedIn.value).toFixed(2)}×`;
  });

  brushIn.addEventListener("input", () => {
    brushOut.textContent = brushIn.value;
  });

  pauseBtn.addEventListener("click", (e) => {
    params.paused = !params.paused;
    syncPause();
    e.currentTarget.blur();
  });

  resetBtn.addEventListener("click", (e) => {
    reset(world);
    e.currentTarget.blur();
  });

  for (const b of root.querySelectorAll(".sk-preset")) {
    b.addEventListener("click", (e) => {
      setPreset(world, b.dataset.id);
      syncPresets();
      hud();
      e.currentTarget.blur();
    });
  }

  const onKey = (e) => {
    if (e.target && /INPUT|BUTTON/.test(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      params.paused = !params.paused;
      syncPause();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "r") reset(world);
    else if (k >= "1" && k <= "5") {
      setPreset(world, PRESETS[+k - 1].id);
      syncPresets();
      hud();
    }
  };
  window.addEventListener("keydown", onKey);

  if (reduce) {
    let guard = 0;
    while (world.step < 1500 && guard++ < 400) step(world, 16);
    params.paused = true;
    syncPause();
  }

  syncPause();
  syncPresets();
  hud();
  requestAnimationFrame(frame);

  return () => {
    dead = true;
    window.removeEventListener("keydown", onKey);
    scene.destroy();
    root.innerHTML = "";
  };
}
