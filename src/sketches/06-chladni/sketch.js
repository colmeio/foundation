import "./sketch.css";
import { makeWorld, step, settle, scatterAll, setMode, setGrains, stir, PRESETS, DEFAULTS, MODE_MAX, GRAINS_MIN, GRAINS_MAX } from "./engine.js";
import { Scene } from "./scene.js";

export function mount(root) {
  root.innerHTML = `
    <div class="sk-wrap">
      <figure class="sk-stage enter" style="--i:5">
        <div class="sk-view"><canvas class="sk-canvas" aria-label="Square plate with sand settling into a Chladni standing-wave figure"></canvas></div>
        <figcaption class="sk-hint">the plate hums and the sand runs to its quiet lines: drag across it to stir</figcaption>
      </figure>
      <aside class="sk-bar enter" style="--i:6" aria-label="Sketch controls">
        <div class="sk-sec">
          <p class="sk-label">figure</p>
          <div class="sk-presets">
            ${PRESETS.map((p) => `<button class="sk-preset${p.id === "1-2" ? " on" : ""}" type="button" data-id="${p.id}" aria-pressed="${p.id === "1-2"}">${p.m} · ${p.n}</button>`).join("")}
          </div>
        </div>
        <div class="sk-sec">
          <p class="sk-label">machine</p>
          <label class="sk-ctl">mode m <input class="sk-m" type="range" min="1" max="${MODE_MAX}" step="1" value="${DEFAULTS.m}"> <output class="sk-m-out">${DEFAULTS.m}</output></label>
          <label class="sk-ctl">mode n <input class="sk-n" type="range" min="1" max="${MODE_MAX}" step="1" value="${DEFAULTS.n}"> <output class="sk-n-out">${DEFAULTS.n}</output></label>
          <label class="sk-ctl">sand <input class="sk-grains" type="range" min="${GRAINS_MIN}" max="${GRAINS_MAX}" step="500" value="${DEFAULTS.grains}"> <output class="sk-grains-out">${DEFAULTS.grains.toLocaleString("en-US")}</output></label>
        </div>
        <div class="sk-sec">
          <p class="sk-label">controls</p>
          <div class="sk-row">
            <button class="sk-pause" type="button" aria-pressed="false">pause</button>
            <button class="sk-scatter" type="button">scatter</button>
          </div>
        </div>
        <p class="sk-readout"></p>
      </aside>
    </div>`;

  const canvas = root.querySelector(".sk-canvas");
  const mIn = root.querySelector(".sk-m");
  const mOut = root.querySelector(".sk-m-out");
  const nIn = root.querySelector(".sk-n");
  const nOut = root.querySelector(".sk-n-out");
  const grainsIn = root.querySelector(".sk-grains");
  const grainsOut = root.querySelector(".sk-grains-out");
  const pauseBtn = root.querySelector(".sk-pause");
  const scatterBtn = root.querySelector(".sk-scatter");
  const readout = root.querySelector(".sk-readout");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = { paused: false, reduced: reduce };
  const vseed = new URLSearchParams(location.search).get("vseed");
  const seed = vseed ? parseInt(vseed, 10) >>> 0 : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  const world = makeWorld(seed);
  const scene = new Scene(canvas);

  let dead = false;
  let last = null;
  let lastHud = 0;
  let fps = 60;
  let dirty = true;

  function syncPause() {
    pauseBtn.textContent = params.paused ? "play" : "pause";
    pauseBtn.setAttribute("aria-pressed", String(params.paused));
  }

  function syncPresets() {
    const id = `${world.mt}-${world.nt}`;
    for (const b of root.querySelectorAll(".sk-preset")) {
      const on = b.dataset.id === id;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
    mIn.value = world.mt;
    nIn.value = world.nt;
    mOut.textContent = world.mt;
    nOut.textContent = world.nt;
  }

  function hud() {
    readout.innerHTML = `mode <b>${world.mt}, ${world.nt}</b> · sand <b>${world.count.toLocaleString("en-US")}</b><br>quiet <b>${Math.round(world.quiet * 100)}</b>% · fps <b>${fps.toFixed(0)}</b> · seed <b>${world.seed}</b>`;
  }

  function changeMode(m, n) {
    setMode(world, m, n);
    syncPresets();
    if (params.reduced) settle(world);
    dirty = true;
    hud();
  }

  function scatter() {
    scatterAll(world);
    if (params.reduced) settle(world);
    dirty = true;
    hud();
  }

  function reset() {
    setGrains(world, DEFAULTS.grains);
    grainsIn.value = DEFAULTS.grains;
    grainsOut.textContent = DEFAULTS.grains.toLocaleString("en-US");
    changeMode(DEFAULTS.m, DEFAULTS.n);
    scatter();
  }

  function frame(ts) {
    if (dead) return;
    if (last == null) last = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    if (dt > 0) fps = fps * 0.9 + (1 / dt) * 0.1;
    last = ts;
    if (!params.paused) step(world, dt);
    if (!params.paused || dirty) {
      scene.render(world);
      dirty = false;
    }
    if (ts - lastHud > 250) {
      lastHud = ts;
      hud();
    }
    requestAnimationFrame(frame);
  }

  function stirFromEvent(e) {
    const p = scene.toPlate(e.clientX, e.clientY);
    if (p.u < -0.05 || p.u > 1.05 || p.v < -0.05 || p.v > 1.05) return;
    stir(world, Math.min(1, Math.max(0, p.u)), Math.min(1, Math.max(0, p.v)), 0.09);
    if (params.reduced) settle(world);
    dirty = true;
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    stirFromEvent(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.buttons) stirFromEvent(e);
  });

  mIn.addEventListener("input", () => changeMode(+mIn.value, world.nt));
  nIn.addEventListener("input", () => changeMode(world.mt, +nIn.value));
  grainsIn.addEventListener("input", () => {
    const c = setGrains(world, +grainsIn.value);
    grainsIn.value = c;
    grainsOut.textContent = c.toLocaleString("en-US");
    if (params.reduced) settle(world);
    dirty = true;
    hud();
  });

  pauseBtn.addEventListener("click", (e) => {
    params.paused = !params.paused;
    dirty = true;
    syncPause();
    if (e.detail > 0) e.currentTarget.blur();
  });
  scatterBtn.addEventListener("click", (e) => {
    scatter();
    if (e.detail > 0) e.currentTarget.blur();
  });

  for (const b of root.querySelectorAll(".sk-preset")) {
    b.addEventListener("click", (e) => {
      const p = PRESETS.find((q) => q.id === b.dataset.id);
      changeMode(p.m, p.n);
      if (e.detail > 0) e.currentTarget.blur();
    });
  }

  const onKey = (e) => {
    if (e.target && /INPUT|BUTTON/.test(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      params.paused = !params.paused;
      dirty = true;
      syncPause();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "s") scatter();
    else if (k === "r") reset();
    else if (k >= "1" && k <= String(PRESETS.length)) {
      const p = PRESETS[+k - 1];
      changeMode(p.m, p.n);
    }
  };
  window.addEventListener("keydown", onKey);

  if (reduce) {
    settle(world);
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
    root.innerHTML = "";
  };
}
