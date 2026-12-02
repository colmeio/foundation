import assert from "node:assert/strict";
import { resampleClosed, epicyclesFromPoints, traceAt, closeStroke, smooth } from "../src/sketches/01-epicycles/fourier.js";
import { SHAPES, normalize } from "../src/sketches/01-epicycles/shapes.js";
import { WORKLET, PITCH, MAX } from "../src/sketches/01-epicycles/audio.js";

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log("PASS", name);
};

const circle = (m = 40) =>
  Array.from({ length: m }, (_, i) => {
    const a = (i / m) * Math.PI * 2;
    return { x: Math.cos(a), y: Math.sin(a) };
  });

const arc = (m = 30) =>
  Array.from({ length: m }, (_, i) => ({ x: i / m, y: Math.sin((i / m) * Math.PI) }));

t("smooth keeps endpoints and calms the interior", () => {
  const p = Array.from({ length: 40 }, (_, i) => ({ x: i, y: Math.sin(i * 1.7) * 3 + (i % 2 ? 0.4 : -0.4) }));
  const s = smooth(p, 2);
  assert.equal(s.length, p.length);
  assert.deepEqual(s[0], p[0]);
  assert.deepEqual(s.at(-1), p.at(-1));
  const wig = (q) => q.slice(1, -1).reduce((a, pt, i) => a + Math.abs(pt.y - q[i].y), 0);
  assert.ok(wig(s) < wig(p), `wig ${wig(s)} !< ${wig(p)}`);
});

t("closeStroke: snaps when the pen came home", () => {
  const c = circle();
  const out = closeStroke(c);
  assert.equal(out.length, c.length + 1);
  assert.deepEqual(out.at(-1), c[0]);
});

t("closeStroke: retraces an open stroke, both ends kept once", () => {
  const o = arc();
  const out = closeStroke(o);
  assert.equal(out.length, 2 * o.length - 2);
  assert.deepEqual(out[0], o[0]);
  assert.deepEqual(out[o.length], o[o.length - 2]);
  assert.deepEqual(out.at(-1), o[1]);
});

t("closeStroke: a small gap snaps, a wide gap retraces", () => {
  assert.equal(closeStroke(circle().slice(0, 39)).length, 40);
  assert.equal(closeStroke(circle().slice(0, 35)).length, 2 * 35 - 2);
});

t("retraced stroke round-trips the DFT and survives 40 circles", () => {
  const pts = resampleClosed(normalize(closeStroke(smooth(arc(60), 1))), 256);
  const eps = epicyclesFromPoints(pts);
  let maxErr = 0;
  for (let k = 0; k < 256; k++) {
    const p = traceAt(eps, k / 256, 256);
    maxErr = Math.max(maxErr, Math.hypot(p.x - pts[k].x, p.y - pts[k].y));
  }
  assert.ok(maxErr < 1e-9, "maxErr " + maxErr);
  let e40 = 0;
  for (let k = 0; k < 128; k++) {
    const p = traceAt(eps, k / 256, 40);
    e40 = Math.max(e40, Math.hypot(p.x - pts[k].x, p.y - pts[k].y));
  }
  assert.ok(e40 < 0.15, "e40 " + e40);
});

t("presets still normalise into the frame (y up, <= 0.95 half-extent)", () => {
  for (const s of SHAPES) {
    const pts = s.points();
    const ext = Math.max(...pts.map((p) => Math.abs(p.x)), ...pts.map((p) => Math.abs(p.y)));
    assert.ok(ext <= 0.9501 && ext > 0.9, `${s.id} ext ${ext}`);
  }
});

t("worklet source parses and registers", () => {
  new Function(WORKLET);
  assert.ok(WORKLET.includes("registerProcessor('additive'"));
  assert.ok(!WORKLET.includes("${"), "unresolved template");
});

t("pitch: 0.25 loops/s gives a 110 Hz loop tone", () => {
  assert.equal(0.25 * PITCH, 110);
});

t("partials cap matches the circles slider ceiling", () => {
  assert.equal(MAX, 120);
});

console.log(`\n${n} tests passed`);
