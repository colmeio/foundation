import "./sketch.css";
import { makeWorld, step, spawnAt, setCapacity, resetPlane, BASE_GRAVITY } from "./engine.js";
import { Scene } from "./scene.js";

export function mount(root) {
  root.innerHTML = `
    <div class="sk-wrap">
      <figure class="sk-stage enter" style="--i:5">
        <div class="sk-view"><canvas class="sk-canvas" aria-label="Voronoi tessellation growing as seeds fall and crystallize where they land"></canvas></div>
        <figcaption class="sk-hint">seeds fall and crystallize where they land — click the plane to drop one yourself</figcaption>
      </figure>
      <aside class="sk-bar enter" style="--i:6" aria-label="Sketch controls">
        <div class="sk-sec">
          <p class="sk-label">machine</p>
          <label class="sk-ctl">gravity <input class="sk-grav" type="range" min="0.4" max="2.2" step="0.05" value="1"> <output class="sk-grav-out">1.00×</output></label>
          <label class="sk-ctl">seeds <input class="sk-max" type="range" min="16" max="96" step="4" value="56"> <output class="sk-max-out">56</output></label>
        </div>
        <div class="sk-sec">
          <p class="sk-label">controls</p>
          <div class="sk-row">
            <button class="sk-pause" type="button" aria-pressed="false">pause</button>
            <button class="sk-auto on" type="button" aria-pressed="true" title="the plane rains seeds on its own until it is full, holds, dissolves and grows again">auto-drop</button>
            <button class="sk-reset" type="button">reset</button>
          </div>
        </div>
        <p class="sk-readout"></p>
      </aside>
    </div>`;

  const canvas = root.querySelector(".sk-canvas");
  const scene = new Scene(canvas);
  const gravIn = root.querySelector(".sk-grav");
  const gravOut = root.querySelector(".sk-grav-out");
  const maxIn = root.querySelector(".sk-max");
  const maxOut = root.querySelector(".sk-max-out");
  const pauseBtn = root.querySelector(".sk-pause");
  const autoBtn = root.querySelector(".sk-auto");
  const resetBtn = root.querySelector(".sk-reset");
  const readout = root.querySelector(".sk-readout");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = { paused: false, auto: true, reduced: reduce };
  const vseed = new URLSearchParams(location.search).get("vseed");
  const seed = vseed ? parseInt(vseed, 10) >>> 0 : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  const world = makeWorld(seed);

  let dead = false;
  let last = null;
  let lastHud = 0;

  function syncPause() {
    pauseBtn.textContent = params.paused ? "play" : "pause";
    pauseBtn.setAttribute("aria-pressed", String(params.paused));
  }

  function syncAuto() {
    autoBtn.classList.toggle("on", params.auto);
    autoBtn.setAttribute("aria-pressed", String(params.auto));
    world.auto = params.auto;
  }

  function hud() {
    readout.innerHTML = `<b>${world.sites.length}</b>/${world.max} seeds · <b>${world.falling.length}</b> falling<br>phase <b>${world.phase}</b> · gravity <b>${(+gravIn.value).toFixed(2)}</b>×<br>cycles <b>${world.cycles}</b> · t <b>${world.t.toFixed(1)}</b> s`;
  }

  function frame(ts) {
    if (dead) return;
    if (last == null) last = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (!params.paused) step(world, dt);
    scene.raster(world);
    scene.render(world, params);
    if (ts - lastHud > 250) {
      lastHud = ts;
      hud();
    }
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (params.paused) return;
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const x = (e.clientX - r.left) / r.width;
    const y = Math.min(0.98, Math.max(0.03, (e.clientY - r.top) / r.height));
    spawnAt(world, x, y);
  });

  gravIn.addEventListener("input", () => {
    world.gravity = BASE_GRAVITY * +gravIn.value;
    gravOut.textContent = `${(+gravIn.value).toFixed(2)}×`;
  });

  maxIn.addEventListener("input", () => {
    setCapacity(world, +maxIn.value);
    maxOut.textContent = maxIn.value;
  });

  pauseBtn.addEventListener("click", (e) => {
    params.paused = !params.paused;
    syncPause();
    e.currentTarget.blur();
  });

  autoBtn.addEventListener("click", (e) => {
    params.auto = !params.auto;
    syncAuto();
    e.currentTarget.blur();
  });

  resetBtn.addEventListener("click", (e) => {
    resetPlane(world);
    e.currentTarget.blur();
  });

  const onKey = (e) => {
    if (e.target && /INPUT|BUTTON/.test(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      params.paused = !params.paused;
      syncPause();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "r") resetPlane(world);
    else if (k === "a") {
      params.auto = !params.auto;
      syncAuto();
    }
  };
  window.addEventListener("keydown", onKey);

  if (reduce) {
    const dt = 1 / 60;
    let guard = 0;
    while (world.phase === "growing" && guard++ < 12000) step(world, dt);
    params.paused = true;
    syncPause();
  }

  syncPause();
  syncAuto();
  hud();
  requestAnimationFrame(frame);

  return () => {
    dead = true;
    window.removeEventListener("keydown", onKey);
    scene.destroy();
    root.innerHTML = "";
  };
}
