export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

const VOICES = {
  IE: { body: "Europa", dur: 0.35, strike: 2600, q: 1, gain: 0.8 },
  EG: { body: "Ganymede", dur: 1.6, strike: 900, q: 0.8, gain: 1, sub: true },
  IG: { body: "Io", dur: 0.18, strike: 4200, q: 1.6, gain: 0.6 },
};

export class Synth {
  constructor(moons = []) {
    this.moons = moons;
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.count = 0;
    this.dead = false;
  }

  get supported() {
    return !!(globalThis.AudioContext || globalThis.webkitAudioContext);
  }

  build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    const n = Math.round(this.ctx.sampleRate * 0.12);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    this.noise = buf;
  }

  async enable() {
    if (!this.supported || this.dead) return false;
    if (!this.ctx) this.build();
    if (this.ctx.state === "suspended") await this.ctx.resume();
    if (this.dead || !this.ctx || !this.master) return false;
    return this.ctx.state === "running";
  }

  disable() {
    if (this.ctx && this.ctx.state === "running") this.ctx.suspend();
  }

  hit(pairId, delay = 0) {
    if (this.dead || !this.ctx || this.ctx.state !== "running" || !this.master) return false;
    const v = VOICES[pairId];
    const moon = this.moons.find((m) => m.name === v?.body);
    if (!v || !moon) return false;
    const t0 = this.ctx.currentTime + Math.max(0, delay);
    this.strike(t0, v);
    this.tone(t0, midiToFreq(moon.midi), v.dur, v.gain, !!v.sub);
    this.count++;
    return true;
  }

  strike(t, v) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = v.strike;
    bp.Q.value = v.q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.13);
  }

  tone(t, f, dur, gain, sub) {
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);

    const o2 = this.ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = f * 2.76;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0, t);
    g2.gain.linearRampToValueAtTime(gain * 0.12, t + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.35);
    o2.connect(g2);
    g2.connect(this.master);

    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);

    if (sub) {
      const s = this.ctx.createOscillator();
      s.type = "triangle";
      s.frequency.value = f / 2;
      const gs = this.ctx.createGain();
      gs.gain.setValueAtTime(0, t);
      gs.gain.linearRampToValueAtTime(gain * 0.35, t + 0.01);
      gs.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.8);
      s.connect(gs);
      gs.connect(this.master);
      s.start(t);
      s.stop(t + dur);
    }
  }

  dispose() {
    this.dead = true;
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {}
    }
    this.ctx = null;
    this.master = null;
    this.noise = null;
  }
}
