import "./sketch.css";
import { MOONS, PAIRS, BAR, STEPS, longitudes, trueLongitudes, detectConjunctions, laplaceAngle, nextConjunction, barEvents } from "./engine.js";
import { Scene } from "./scene.js";
import { Synth } from "./audio.js";

const DEG = 180 / Math.PI;

export function mount(root) {
  root.innerHTML = `
    <div class="sk-wrap">
      <figure class="sk-stage enter" style="--i:5">
        <div class="sk-view"><canvas class="sk-canvas" aria-label="Laplace resonance canvas — three moons locked in a 4 to 2 to 1 rhythm"></canvas></div>
        <figcaption class="sk-hint">the outer ring is the clock and Ganymede is its hand — every beam is a conjunction</figcaption>
      </figure>
      <aside class="sk-bar enter" style="--i:6" aria-label="Sketch controls">
        <div class="sk-sec">
          <p class="sk-label">machine</p>
          <label class="sk-ctl">tempo <input class="sk-period" type="range" min="0.5" max="4" step="0.05" value="1"> <output class="sk-period-out">1.00 s</output></label>
          <label class="sk-ctl">libration <input class="sk-lib" type="range" min="0" max="40" step="1" value="8"> <output class="sk-lib-out">8°</output></label>
          <label class="sk-ctl">eccentricity <input class="sk-ecc" type="range" min="0" max="0.12" step="0.005" value="0"> <output class="sk-ecc-out">0.000</output></label>
        </div>
        <div class="sk-sec">
          <p class="sk-label">controls</p>
          <div class="sk-row">
            <button class="sk-pause" type="button" aria-pressed="false">pause</button>
            <button class="sk-trails on" type="button" aria-pressed="true">trails</button>
            <button class="sk-frame" type="button" aria-pressed="false" title="sit on Ganymede — the sky stops rotating and the meetings happen at fixed doorways">co-rotate</button>
            <button class="sk-sound" type="button" aria-pressed="false" aria-label="sound" title="every conjunction is a strike: the inner moon is the mallet and the outer one the resonator. It starts only when you press the button"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false"><path d="M2 6.5h2.25L7.5 3.25v9.5L4.25 9.5H2z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path class="sk-wave" d="M9.75 6.25a1.75 1.75 0 0 1 0 3.5M12 5a3 3 0 0 1 0 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="sk-mute" d="M10.25 6l4 4M14.25 6l-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
          </div>
        </div>
        <div class="sk-sec">
          <p class="sk-label">voices</p>
          <div class="sk-voices"></div>
        </div>
        <div class="sk-sec">
          <p class="sk-label">bar · one orbit of Ganymede</p>
          <canvas class="sk-seq" title="the bar as a step sequencer — one row per pair, 48 steps, the playhead sweeps live"></canvas>
        </div>
        <div class="sk-sec">
          <p class="sk-label">laplace angle φ</p>
          <canvas class="sk-dial" title="φ minus 180 degrees — the resonance breathing around its lock"></canvas>
        </div>
        <p class="sk-readout"></p>
      </aside>
    </div>`;

  const canvas = root.querySelector(".sk-canvas");
  const scene = new Scene(canvas);
  const synth = new Synth(MOONS);
  const periodIn = root.querySelector(".sk-period");
  const periodOut = root.querySelector(".sk-period-out");
  const libIn = root.querySelector(".sk-lib");
  const libOut = root.querySelector(".sk-lib-out");
  const eccIn = root.querySelector(".sk-ecc");
  const eccOut = root.querySelector(".sk-ecc-out");
  const pauseBtn = root.querySelector(".sk-pause");
  const trailsBtn = root.querySelector(".sk-trails");
  const frameBtn = root.querySelector(".sk-frame");
  const soundBtn = root.querySelector(".sk-sound");
  const voices = root.querySelector(".sk-voices");
  const seq = root.querySelector(".sk-seq");
  const dial = root.querySelector(".sk-dial");
  const readout = root.querySelector(".sk-readout");

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = {
    period: 1,
    libration: (8 * Math.PI) / 180,
    ecc: 0,
    sound: false,
    trails: true,
    frame: false,
    muted: { IE: false, EG: false, IG: false },
    paused: false,
  };

  const lib = () => ({ ampl: params.libration });
  const ecc = () => ({ e: params.ecc });

  let simT = 0;
  let prev = trueLongitudes(-1e-9, lib(), ecc());
  let last = null;
  let hits = 0;
  let dead = false;
  let seqBar = -1;
  let seqDirty = true;
  let seqGrid = { IE: [], EG: [], IG: [] };
  const hist = new Array(240).fill(0);

  const pairDot = {};
  for (const p of PAIRS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sk-pair";
    b.dataset.pair = p.id;
    b.setAttribute("aria-pressed", "false");
    const dot = document.createElement("i");
    dot.className = "sk-dot";
    dot.style.background = `rgb(${scene.pairs[p.id]})`;
    pairDot[p.id] = dot;
    const span = document.createElement("span");
    span.textContent = p.label;
    b.append(dot, span);
    b.addEventListener("click", (e) => {
      togglePair(p.id);
      e.currentTarget.blur();
    });
    voices.appendChild(b);
  }

  function step(dt) {
    if (params.paused) return;
    const ds = dt / params.period;
    const now = trueLongitudes(simT + ds, lib(), ecc());
    simT += ds;
    for (const e of detectConjunctions(prev, now)) {
      const tEv = simT - ds + e.frac * ds;
      const hand = prev[2] + (now[2] - prev[2]) * e.frac;
      scene.flash(e, hand, tEv, params.frame);
      if (params.sound && !params.muted[e.pair]) synth.hit(e.pair, e.frac * dt);
      hits++;
    }
    hist.push(((laplaceAngle(simT, lib()) - Math.PI) * DEG));
    hist.shift();
    scene.update(ds, now, longitudes(simT, lib()), params, simT);
    prev = now;
  }

  function rebuildSeq() {
    const barStart = Math.floor(simT / BAR) * BAR;
    const ev = barEvents(barStart, lib(), ecc());
    seqGrid = { IE: [], EG: [], IG: [] };
    for (const e of ev) {
      const col = Math.min(STEPS - 1, Math.max(0, Math.floor(((e.t - barStart) / BAR) * STEPS)));
      seqGrid[e.pair].push(col);
    }
    seqBar = barStart;
    seqDirty = false;
  }

  function drawSeq() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = seq.clientWidth || 220;
    const H = seq.clientHeight || 64;
    seq.width = W * dpr;
    seq.height = H * dpr;
    const x = seq.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    const barStart = Math.floor(simT / BAR) * BAR;
    if (barStart !== seqBar || seqDirty) rebuildSeq();
    const barPos = ((simT - barStart) + BAR) % BAR;
    const playCol = (barPos / BAR) * STEPS;
    const cw = W / STEPS;
    const rowH = H / 3;
    x.strokeStyle = `rgba(${scene.k.hairline},1)`;
    x.lineWidth = 1;
    for (let b = 1; b < 4; b++) {
      x.beginPath();
      x.moveTo(b * 12 * cw, 3);
      x.lineTo(b * 12 * cw, H - 3);
      x.stroke();
    }
    PAIRS.forEach((p, r) => {
      const y = r * rowH;
      for (const col of seqGrid[p.id]) {
        const past = col < playCol - 0.5;
        let al = past ? 0.95 : 0.38;
        if (params.muted[p.id]) al *= 0.3;
        x.fillStyle = `rgba(${scene.pairs[p.id]},${al})`;
        x.fillRect(col * cw + 0.5, y + 4, Math.max(1.5, cw - 1.2), rowH - 8);
      }
    });
    x.strokeStyle = `rgba(${scene.k.ink},0.55)`;
    x.beginPath();
    x.moveTo(playCol * cw, 1);
    x.lineTo(playCol * cw, H - 1);
    x.stroke();
  }

  function drawDial() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = dial.clientWidth || 220;
    const H = dial.clientHeight || 46;
    dial.width = W * dpr;
    dial.height = H * dpr;
    const x = dial.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    const ampl = Math.max(4, params.libration * DEG);
    x.lineWidth = 1;
    x.strokeStyle = `rgba(${scene.k.faint},0.4)`;
    x.beginPath();
    x.moveTo(0, H / 2);
    x.lineTo(W, H / 2);
    x.stroke();
    x.setLineDash([2, 5]);
    for (const s of [-1, 1]) {
      x.beginPath();
      x.moveTo(0, H / 2 - s * (H / 2 - 4));
      x.lineTo(W, H / 2 - s * (H / 2 - 4));
      x.stroke();
    }
    x.setLineDash([]);
    const Y = (v) => H / 2 - (v / ampl) * (H / 2 - 4);
    x.strokeStyle = `rgb(${scene.k.tide})`;
    x.lineWidth = 2;
    x.lineJoin = "round";
    x.beginPath();
    for (let i = 0; i < hist.length; i++) {
      const px = (i / (hist.length - 1)) * W;
      i ? x.lineTo(px, Y(hist[i])) : x.moveTo(px, Y(hist[i]));
    }
    x.stroke();
    x.fillStyle = `rgb(${scene.k.tide})`;
    x.beginPath();
    x.arc(W - 2, Y(hist[hist.length - 1]), 3, 0, Math.PI * 2);
    x.fill();
    x.lineWidth = 1;
  }

  function hud() {
    const bar = ((simT % BAR) + BAR) % BAR;
    const step = Math.floor((bar / BAR) * STEPS) % STEPS;
    const phi = 180 + hist[hist.length - 1];
    const nx = nextConjunction(simT, lib(), ecc(), params.muted);
    const nxTxt = nx
      ? `next ${PAIRS.find((p) => p.id === nx.pair).label} · <b>${((nx.t - simT) * params.period).toFixed(2)}</b> s`
      : "—";
    readout.innerHTML = `<b>${Math.floor(bar) + 1}</b>/4 bar · <b>${String(step).padStart(2, "0")}</b>/48 steps<br>φ <b>${phi.toFixed(1)}°</b> · hits <b>${hits}</b><br>${nxTxt}<br>${params.frame ? "co-rotating with Ganymede" : "inertial sky"} · e <b>${params.ecc.toFixed(3)}</b>`;
  }

  function frame(ts) {
    if (dead) return;
    if (last == null) last = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
    last = ts;
    step(dt);
    scene.render(simT, params);
    drawSeq();
    drawDial();
    hud();
    requestAnimationFrame(frame);
  }

  function syncPause() {
    pauseBtn.textContent = params.paused ? "play" : "pause";
    pauseBtn.setAttribute("aria-pressed", String(params.paused));
  }

  function setPaused(p) {
    params.paused = p;
    syncPause();
  }

  function togglePair(id) {
    params.muted[id] = !params.muted[id];
    const b = voices.querySelector(`[data-pair="${id}"]`);
    b.classList.toggle("muted", params.muted[id]);
    b.setAttribute("aria-pressed", String(params.muted[id]));
  }

  function syncSound() {
    soundBtn.classList.toggle("on", params.sound);
    soundBtn.setAttribute("aria-pressed", String(params.sound));
    if (!synth.supported) {
      soundBtn.disabled = true;
      soundBtn.title = "Web Audio is not available in this browser";
    }
  }

  async function toggleSound() {
    if (!synth.supported) return;
    if (params.sound) {
      synth.disable();
      params.sound = false;
    } else {
      params.sound = await synth.enable();
    }
    syncSound();
  }

  periodIn.addEventListener("input", () => {
    params.period = +periodIn.value;
    periodOut.textContent = `${params.period.toFixed(2)} s`;
  });

  libIn.addEventListener("input", () => {
    params.libration = (+libIn.value * Math.PI) / 180;
    libOut.textContent = `${libIn.value}°`;
    scene.clearMarks();
    seqDirty = true;
  });

  eccIn.addEventListener("input", () => {
    params.ecc = +eccIn.value;
    eccOut.textContent = params.ecc.toFixed(3);
    scene.clearMarks();
    seqDirty = true;
  });

  pauseBtn.addEventListener("click", (e) => {
    setPaused(!params.paused);
    e.currentTarget.blur();
  });

  trailsBtn.addEventListener("click", (e) => {
    params.trails = !params.trails;
    trailsBtn.classList.toggle("on", params.trails);
    trailsBtn.setAttribute("aria-pressed", String(params.trails));
    if (params.trails) scene.clearMarks();
    e.currentTarget.blur();
  });

  frameBtn.addEventListener("click", (e) => {
    params.frame = !params.frame;
    frameBtn.classList.toggle("on", params.frame);
    frameBtn.setAttribute("aria-pressed", String(params.frame));
    scene.clearMarks();
    e.currentTarget.blur();
  });

  soundBtn.addEventListener("click", async (e) => {
    e.currentTarget.blur();
    await toggleSound();
  });

  const onKey = (e) => {
    if (e.target && /INPUT|BUTTON/.test(e.target.tagName)) return;
    if (e.code === "Space") {
      e.preventDefault();
      toggleSound();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "p") setPaused(!params.paused);
    else if (k === "t") trailsBtn.click();
    else if (k === "f") frameBtn.click();
    else if (e.key === "1") togglePair("IE");
    else if (e.key === "2") togglePair("EG");
    else if (e.key === "3") togglePair("IG");
  };
  window.addEventListener("keydown", onKey);

  if (reduce) {
    const dt = 1 / 60;
    const frames = Math.round((BAR + 0.6) * 60);
    for (let i = 0; i < frames; i++) step(dt);
    for (let i = 0; i < hist.length; i++) {
      hist[i] = (laplaceAngle(simT - (hist.length - i) * (1 / 60), lib()) - Math.PI) * DEG;
    }
    params.paused = true;
    syncPause();
  }

  syncSound();
  requestAnimationFrame(frame);

  return () => {
    dead = true;
    window.removeEventListener("keydown", onKey);
    synth.dispose();
    scene.destroy();
    root.innerHTML = "";
  };
}
