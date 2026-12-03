import "./sketch.css";
import { Scene } from "./scene.js";
import { ZOOM_MIN, ZOOM_MAX, TOTAL } from "./engine.js";

export function mount(root) {
  root.innerHTML = `
    <div class="sk-wrap">
      <figure class="sk-stage enter" style="--i:5">
        <div class="sk-view"><canvas class="sk-canvas" aria-label="Ulam prime spiral turning slowly as a galaxy of violet stars on paper"></canvas></div>
        <figcaption class="sk-hint">every prime a star — scroll to zoom, drag to steer the spin</figcaption>
      </figure>
      <aside class="sk-bar enter" style="--i:6" aria-label="Sketch controls">
        <div class="sk-sec">
          <p class="sk-label">machine</p>
          <label class="sk-ctl">spin <input class="sk-spin" type="range" min="0" max="2.5" step="0.05" value="1"> <output class="sk-spin-out">1.00×</output></label>
        </div>
        <div class="sk-sec">
          <p class="sk-label">controls</p>
          <div class="sk-row">
            <button class="sk-pause" type="button" aria-pressed="false">pause</button>
            <button class="sk-dust on" type="button" aria-pressed="true" title="the dust disc — fourteen thousand motes turning slower than the stars">dust</button>
            <button class="sk-trails on" type="button" aria-pressed="true" title="stars leave fading streaks as the galaxy turns">trails</button>
          </div>
        </div>
        <p class="sk-readout"></p>
      </aside>
    </div>`;

  const canvas = root.querySelector(".sk-canvas");
  const scene = new Scene(canvas);
  const spinIn = root.querySelector(".sk-spin");
  const spinOut = root.querySelector(".sk-spin-out");
  const pauseBtn = root.querySelector(".sk-pause");
  const dustBtn = root.querySelector(".sk-dust");
  const trailsBtn = root.querySelector(".sk-trails");
  const readout = root.querySelector(".sk-readout");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = { paused: false, dust: true, trails: !reduce, reduced: reduce, enter: 0 };
  const st = { t: reduce ? 20 : 0, speed: reduce ? 0 : 1, userZoom: 1, spinOff: 0, frames: 0 };

  let dead = false;
  let last = null;
  let lastHud = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  const tStart = performance.now();

  function syncPause() {
    pauseBtn.textContent = params.paused ? "play" : "pause";
    pauseBtn.setAttribute("aria-pressed", String(params.paused));
  }

  function syncDust() {
    dustBtn.classList.toggle("on", params.dust);
    dustBtn.setAttribute("aria-pressed", String(params.dust));
  }

  function syncTrails() {
    trailsBtn.classList.toggle("on", params.trails);
    trailsBtn.setAttribute("aria-pressed", String(params.trails));
  }

  function hud() {
    readout.innerHTML = `<b>${scene.primeCount.toLocaleString("en-US")}</b> primes · π(${TOTAL.toLocaleString("en-US")})<br>zoom <b>${st.userZoom.toFixed(2)}×</b> · spin <b>${st.speed.toFixed(2)}×</b><br>t <b>${st.t.toFixed(1)}</b> s`;
  }

  function frame(ts) {
    if (dead) return;
    if (last == null) last = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (!params.paused && st.speed > 0) st.t += dt * st.speed;
    params.enter = params.reduced ? 1 : Math.min(1, (ts - tStart) / 900);
    const running = !params.paused && st.speed > 0;
    if (running || scene.dirty || st.frames === 0) {
      scene.render(st, params);
      st.frames++;
      scene.dirty = false;
    }
    if (ts - lastHud > 250) {
      lastHud = ts;
      hud();
    }
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    st.userZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, st.userZoom * Math.exp(-e.deltaY * 0.0012)));
    scene.dirty = true;
  }, { passive: false });

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    st.spinOff += (e.clientX - lastX) * 0.0032;
    st.userZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, st.userZoom + (lastY - e.clientY) * 0.0016));
    lastX = e.clientX;
    lastY = e.clientY;
    scene.dirty = true;
  });

  const endDrag = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  spinIn.addEventListener("input", () => {
    st.speed = +spinIn.value;
    spinOut.textContent = `${st.speed.toFixed(2)}×`;
  });

  pauseBtn.addEventListener("click", (e) => {
    params.paused = !params.paused;
    syncPause();
    e.currentTarget.blur();
  });

  dustBtn.addEventListener("click", (e) => {
    params.dust = !params.dust;
    scene.dirty = true;
    syncDust();
    e.currentTarget.blur();
  });

  trailsBtn.addEventListener("click", (e) => {
    params.trails = !params.trails;
    scene.dirty = true;
    syncTrails();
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
    if (k === "d") {
      params.dust = !params.dust;
      scene.dirty = true;
      syncDust();
    } else if (k === "t") {
      params.trails = !params.trails;
      scene.dirty = true;
      syncTrails();
    }
  };
  window.addEventListener("keydown", onKey);

  if (reduce) {
    spinIn.value = "0";
    st.speed = 0;
    spinOut.textContent = "0.00×";
    syncTrails();
  }

  syncPause();
  syncDust();
  syncTrails();
  hud();
  requestAnimationFrame(frame);

  return () => {
    dead = true;
    window.removeEventListener("keydown", onKey);
    scene.destroy();
    root.innerHTML = "";
  };
}
