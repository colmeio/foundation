export const PITCH = 440;
export const MAX = 120;

const WORKLET = `
const TAU = Math.PI * 2;
const PITCH = ${PITCH};
class Additive extends AudioWorkletProcessor {
  constructor() {
    super();
    this.n = 0;
    this.freq = new Float64Array(0);
    this.raw = new Float64Array(0);
    this.amp = new Float64Array(0);
    this.gt = new Float64Array(0);
    this.g = new Float64Array(0);
    this.cr = new Float64Array(0); this.ci = new Float64Array(0);
    this.wr = new Float64Array(0); this.wi = new Float64Array(0);
    this.speed = 0.25;
    this.count = 0;
    this.master = 0;
    this.mt = 0;
    this.port.onmessage = (e) => this.on(e.data);
  }
  gate() {
    const nyq = sampleRate / 2;
    for (let k = 0; k < this.n; k++) {
      const f = Math.abs(this.freq[k]) * this.speed * PITCH;
      const w = (TAU * f) / sampleRate;
      this.wr[k] = Math.cos(w);
      this.wi[k] = Math.sin(w);
      this.amp[k] = this.freq[k] !== 0 && f < nyq ? this.raw[k] : 0;
    }
  }
  targets() {
    let max = 0;
    for (let k = 0; k < this.n; k++) {
      const on = k < this.count && this.amp[k] > 0;
      this.gt[k] = on ? this.amp[k] : 0;
      if (on && this.amp[k] > max) max = this.amp[k];
    }
    this.mt = max > 0 ? 0.35 / max : 0;
  }
  on(m) {
    if (m.kind === 'set') {
      const eps = m.eps;
      const n = (this.n = eps.length);
      this.freq = new Float64Array(n); this.raw = new Float64Array(n);
      this.amp = new Float64Array(n); this.gt = new Float64Array(n); this.g = new Float64Array(n);
      this.cr = new Float64Array(n); this.ci = new Float64Array(n);
      this.wr = new Float64Array(n); this.wi = new Float64Array(n);
      this.speed = m.speed;
      for (let k = 0; k < n; k++) {
        this.freq[k] = eps[k].freq;
        this.raw[k] = eps[k].amp;
      }
      this.gate();
      const t = m.tt - Math.floor(m.tt);
      for (let k = 0; k < n; k++) {
        const ph = eps[k].phase + TAU * eps[k].freq * t * PITCH;
        this.cr[k] = Math.cos(ph);
        this.ci[k] = Math.sin(ph);
      }
      this.count = m.count;
      this.targets();
      this.g.set(this.gt);
    } else if (m.kind === 'speed') {
      this.speed = m.speed;
      this.gate();
      this.targets();
    } else if (m.kind === 'count') {
      this.count = m.count;
      this.targets();
    }
  }
  process(_, outputs) {
    const out = outputs[0];
    const L = out[0];
    const R = out[1] || out[0];
    const n = this.n;
    this.master += (this.mt - this.master) * 0.0005;
    for (let i = 0; i < L.length; i++) {
      let l = 0;
      let r = 0;
      for (let k = 0; k < n; k++) {
        const cr = this.cr[k];
        const ci = this.ci[k];
        const wr = this.wr[k];
        const wi = this.wi[k];
        this.cr[k] = cr * wr - ci * wi;
        this.ci[k] = cr * wi + ci * wr;
        const g = this.g[k] + (this.gt[k] - this.g[k]) * 0.0008;
        this.g[k] = g;
        l += g * cr;
        r += g * ci;
      }
      L[i] = l * this.master;
      R[i] = r * this.master;
    }
    return true;
  }
}
registerProcessor('additive', Additive);
`;

export class Additive {
  constructor() {
    this.ctx = null;
    this.node = null;
    this.ready = null;
    this.on = false;
    this.supported =
      typeof AudioContext !== "undefined" && typeof AudioWorkletNode !== "undefined";
  }

  async enable(scene) {
    if (!this.supported) return false;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext({ latencyHint: "playback" }));
      ctx.resume();
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      this.ready = ctx.audioWorklet.addModule(url).then(() => {
        this.node = new AudioWorkletNode(ctx, "additive", { outputChannelCount: [2] });
        this.master = ctx.createGain();
        this.master.gain.value = 0;
        const tone = ctx.createBiquadFilter();
        tone.type = "lowpass";
        tone.frequency.value = 9000;
        tone.Q.value = 0.5;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.knee.value = 12;
        comp.ratio.value = 6;
        comp.attack.value = 0.005;
        comp.release.value = 0.2;
        this.node.connect(tone);
        tone.connect(this.master);
        this.master.connect(comp);
        comp.connect(ctx.destination);
      });
    }
    await this.ready;
    if (!this.ctx) return false;
    this.sync(scene, "set");
    this.on = true;
    scene.setClock(this.ctx);
    this.setPaused(scene.paused);
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(1, t, 0.03);
    return true;
  }

  disable(scene) {
    if (!this.on) return;
    this.on = false;
    scene.setClock(null);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(0, t, 0.015);
    setTimeout(() => {
      if (!this.on && ctx.state === "running") ctx.suspend();
    }, 150);
  }

  dispose() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.ctx = null;
    this.node = null;
    this.master = null;
    this.ready = null;
    this.on = false;
    try {
      ctx.close();
    } catch {}
  }

  setPaused(p) {
    if (!this.on) return;
    if (p) this.ctx.suspend();
    else this.ctx.resume();
  }

  sync(scene, kind) {
    if (!this.node) return;
    this.node.port.postMessage({
      kind,
      eps: scene.eps.slice(0, MAX),
      speed: scene.speed,
      tt: scene.tt,
      count: Math.min(scene.count, MAX),
    });
  }
}

export { WORKLET };
