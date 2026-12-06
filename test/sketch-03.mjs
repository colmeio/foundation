import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const widths = process.argv[2] ? process.argv[2].split(",").map(Number) : [390, 320, 1440];

const browser = await chromium.launch({
  executablePath: exe,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const report = {};
const failures = [];
const fail = (key, msg) => failures.push(`${key}: ${msg}`);

async function inked(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    if (!c) return -1;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (Math.abs(d[i] - 246) + Math.abs(d[i + 1] - 247) + Math.abs(d[i + 2] - 255) > 15) ink++;
    }
    return ink * 4;
  });
}

async function seamRuns(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    const W = c.width;
    const H = c.height;
    const gapStats = (ctx, w, h) => {
      const gaps = [];
      let rows = 0;
      for (let y = 20; y < h - 20; y += 5) {
        rows++;
        const d = ctx.getImageData(0, y, w, 1).data;
        let prevEdge = -1;
        for (let px = 1; px < w; px++) {
          const i = px * 4;
          const dd = Math.max(Math.abs(d[i] - d[i - 4]), Math.abs(d[i + 1] - d[i - 3]), Math.abs(d[i + 2] - d[i - 2]));
          if (dd >= 28) {
            if (prevEdge > 0) gaps.push(px - prevEdge);
            prevEdge = px;
          }
        }
      }
      const short = gaps.filter((g) => g <= 3).length;
      return { rows, total: gaps.length, frac: gaps.length ? +((short / gaps.length).toFixed(3)) : 0 };
    };
    const k = Math.max(2, Math.round(W / 160));
    let seedState = 1234;
    const rand = () => {
      seedState = (seedState * 1103515245 + 12345) & 0x7fffffff;
      return seedState / 0x7fffffff;
    };
    const seams = [];
    for (let i = 0; i < 26; i++) {
      const x0 = rand() * W;
      const y0 = 20 + rand() * (H - 40);
      const ang = (0.06 + rand() * 0.5) * (rand() < 0.5 ? 1 : -1);
      seams.push([x0, y0, x0 + Math.cos(ang) * W * 0.9, y0 + Math.sin(ang) * W * 0.9]);
    }
    const synth = (stepped) => {
      const s = document.createElement("canvas");
      s.width = W;
      s.height = H;
      const g = s.getContext("2d");
      g.fillStyle = "rgb(246,247,255)";
      g.fillRect(0, 0, W, H);
      if (!stepped) {
        g.strokeStyle = "rgb(90,95,110)";
        g.lineWidth = 1.5;
        for (const [x0, y0, x1, y1] of seams) {
          g.beginPath();
          g.moveTo(x0, y0);
          g.lineTo(x1, y1);
          g.stroke();
        }
      } else {
        g.fillStyle = "rgb(90,95,110)";
        for (const [x0, y0, x1, y1] of seams) {
          const steps = Math.max(1, Math.ceil(Math.abs(x1 - x0) / k));
          for (let t = 1; t <= steps; t++) {
            const sx = Math.round(x0 + ((x1 - x0) * t) / steps);
            const sy = Math.round((y0 + ((y1 - y0) * t) / steps) / k) * k;
            const px0 = Math.round(x0 + ((x1 - x0) * (t - 1)) / steps);
            const py0 = Math.round((y0 + ((y1 - y0) * (t - 1)) / steps) / k) * k;
            g.fillRect(sx, Math.min(py0, sy), 1, Math.abs(sy - py0) + 1);
            g.fillRect(Math.min(px0, sx), sy, Math.abs(sx - px0) + 1, 1);
          }
        }
      }
      return gapStats(g, W, H);
    };
    const real = gapStats(c.getContext("2d"), W, H);
    const smooth = synth(false);
    const stair = synth(true);
    return {
      ...real,
      k,
      calib: {
        smoothFrac: smooth.frac,
        stairFrac: stair.frac,
        sep: +(smooth.frac - stair.frac).toFixed(3),
      },
    };
  });
}

async function mossPixels(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let moss = 0;
    for (let i = 0; i < d.length; i += 12) {
      if (d[i + 1] - d[i] >= 12 && d[i + 1] - d[i + 2] >= 8 && d[i + 1] >= 140) moss++;
    }
    return moss;
  });
}

async function canvasData(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    return Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data);
  });
}

async function seeds(page) {
  return page.evaluate(() => {
    const r = document.querySelector(".sk-readout")?.textContent || "";
    const m = /(\d+)\/(\d+) seeds/.exec(r);
    return m ? { landed: +m[1], max: +m[2] } : null;
  });
}

async function layout(page) {
  return page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const doc = document.documentElement;
    const sels = ".sk-canvas, .sk-bar button, .sk-ctl input, .sk-ctl output, .sk-hint, .sk-readout, .back, .project h1";
    const bad = [];
    for (const el of document.querySelectorAll(sels)) {
      const R = el.getBoundingClientRect();
      if (R.width === 0 && R.height === 0) continue;
      if (R.right > vp.w + 0.5 || R.x < -0.5 || R.bottom > doc.scrollHeight + 0.5) {
        bad.push(el.className || el.tagName);
      }
    }
    const buttons = [...document.querySelectorAll(".sk-bar button")];
    const small = buttons
      .filter((b) => b.getBoundingClientRect().height < 43.5)
      .map((b) => b.textContent)
      .concat(
        [...document.querySelectorAll('.sk-ctl input[type="range"]')]
          .filter((b) => b.getBoundingClientRect().height < 43.5)
          .map((b) => "range:" + (b.className || b.type)),
      );
    return {
      vp,
      buttons: buttons.length,
      readout: document.querySelector(".sk-readout")?.textContent || "",
      soundHeading: !!document.querySelector(".project-note h2") && [...document.querySelectorAll(".project-note h2")].some((h) => /hearing/.test(h.textContent)),
      hOverflow: doc.scrollWidth > vp.w + 1,
      clipped: bad.length ? bad : "none",
      smallTargets: small.length ? small : "none",
    };
  });
}

async function openSketch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + "?vseed=7#/sketch/03-voronoi", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForTimeout(3400);
  return errors;
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const key = `sketch-${W}`;
  const errors = await openSketch(page);
  const m = await layout(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.inkPixels = await inked(page);
  m.mossPixels = await mossPixels(page);
  m.seamRuns = await seamRuns(page);
  const s = await seeds(page);
  m.seeds = s;
  if (m.buttons !== 3) fail(key, `bar buttons ${m.buttons} != 3`);
  if (!s || s.landed < 4) fail(key, `no growth after 3.4 s (${JSON.stringify(s)})`);
  if (!/seeds/.test(m.readout) || !/phase/.test(m.readout)) fail(key, `readout missing seeds/phase: ${m.readout}`);
  if (m.soundHeading) fail(key, "sound heading rendered for a silent sketch");
  if (m.consoleErrors !== "none") fail(key, `console errors: ${errors.join(" | ")}`);
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, `clipped: ${m.clipped}`);
  if (m.smallTargets !== "none") fail(key, `touch targets < 44px: ${m.smallTargets}`);
  if (m.inkPixels < 1500) fail(key, `canvas not inked (${m.inkPixels} px)`);
  if (m.mossPixels < 300) fail(key, `moss ink missing (${m.mossPixels} px)`);
  if (m.seamRuns.total < 60) fail(key, `seam scan starved (${m.seamRuns.total} gaps over ${m.seamRuns.rows} rows)`);
  if (m.seamRuns.frac < 0.2) fail(key, `seams read as stair-steps, not lines (short-run fraction ${m.seamRuns.frac})`);
  if (m.seamRuns.calib.sep < 0.15) fail(key, `seam metric cannot separate smooth from stair seams at this canvas size (sep ${m.seamRuns.calib.sep}, smooth ${m.seamRuns.calib.smoothFrac} vs stair ${m.seamRuns.calib.stairFrac})`);
  report[key] = m;
  if (W === 390) await page.screenshot({ path: `${outDir}/sketch03-390.png` });
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await openSketch(page);

  await page.click(".sk-auto");
  await page.waitForTimeout(1400);
  const before = await seeds(page);
  if (!before || before.landed < 1) fail("interact", `no seeds after auto-off settle (${JSON.stringify(before)})`);

  await page.click(".sk-canvas", { position: { x: 200, y: 260 } });
  await page.waitForTimeout(1400);
  const after = await seeds(page);
  if (!after || after.landed !== before.landed + 1) fail("interact", `click-drop did not add exactly one seed (${JSON.stringify(before)} → ${JSON.stringify(after)})`);

  const a1 = await canvasData(page);
  await page.waitForTimeout(400);
  const a2 = await canvasData(page);
  if (JSON.stringify(a1) === JSON.stringify(a2)) fail("interact", "canvas frozen while running (no ambient motion)");
  const a1s = JSON.stringify(a1).length;

  await page.click(".sk-pause");
  const pausedLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (pausedLabel !== "play") fail("interact", `pause label ${pausedLabel}`);
  const p1 = await canvasData(page);
  await page.waitForTimeout(500);
  const p2 = await canvasData(page);
  if (JSON.stringify(p1) !== JSON.stringify(p2)) fail("interact", "canvas moved while paused");
  await page.click(".sk-pause");
  const resumedLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (resumedLabel !== "pause") fail("interact", `resume label ${resumedLabel}`);
  report.interact = { before, after, pausedLabel, resumedLabel, motionProbe: a1s, errors: errors.length ? errors : "none" };

  await page.fill(".sk-grav", "2");
  await page.dispatchEvent(".sk-grav", "input");
  const gravOut = await page.evaluate(() => document.querySelector(".sk-grav-out")?.textContent);
  if (gravOut !== "2.00×") fail("interact", `gravity output ${gravOut}`);
  await page.fill(".sk-grav", "1");
  await page.dispatchEvent(".sk-grav", "input");

  await page.fill(".sk-max", "24");
  await page.dispatchEvent(".sk-max", "input");
  await page.waitForTimeout(300);
  const maxOut = await page.evaluate(() => document.querySelector(".sk-max-out")?.textContent);
  const cap = await seeds(page);
  if (maxOut !== "24" || !cap || cap.max !== 24) fail("interact", `capacity output ${maxOut} / ${JSON.stringify(cap)}`);

  await page.click(".sk-auto");
  await page.waitForTimeout(200);
  const autoBack = await page.evaluate(() => {
    const b = document.querySelector(".sk-auto");
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed") };
  });
  if (!autoBack.on || autoBack.pressed !== "true") fail("interact", "auto-drop would not re-enable");

  await page.click(".sk-reset");
  await page.waitForTimeout(400);
  const afterReset = await seeds(page);
  if (!afterReset || afterReset.landed !== 0) fail("interact", `reset did not clear the plane (${JSON.stringify(afterReset)})`);
  await page.waitForTimeout(1700);
  const regrown = await seeds(page);
  if (!regrown || regrown.landed < 1) fail("interact", `auto-rain did not resume after reset (${JSON.stringify(regrown)})`);

  const fade = await page.evaluate(async () => {
    const c = document.querySelector(".sk-canvas");
    const x = c.getContext("2d");
    const st = { frames: 0, maxStep: 0, landings: 0, prevLum: null, prevLanded: null };
    window.__fade = st;
    const tick = () => {
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let s = 0;
      let n = 0;
      for (let k = 0; k < d.length; k += 64) {
        s += 0.3 * d[k] + 0.6 * d[k + 1] + 0.1 * d[k + 2];
        n++;
      }
      const m = /(\d+)\/(\d+) seeds/.exec(document.querySelector(".sk-readout")?.textContent || "");
      const landed = m ? +m[1] : -1;
      if (st.prevLanded !== null && landed > st.prevLanded) st.landings += landed - st.prevLanded;
      st.prevLanded = landed;
      const lum = s / n;
      if (st.prevLum !== null) st.maxStep = Math.max(st.maxStep, Math.abs(lum - st.prevLum));
      st.prevLum = lum;
      st.frames++;
      if (st.frames < 270) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__fade && window.__fade.frames >= 270, null, { timeout: 15000 });
  const fadeStats = await page.evaluate(() => ({ maxStep: +window.__fade.maxStep.toFixed(2), landings: window.__fade.landings, frames: window.__fade.frames }));
  report.landingFade = fadeStats;
  if (fadeStats.landings < 3) fail("landing-fade", `fewer than 3 landings observed in 4.5 s (${fadeStats.landings})`);
  if (fadeStats.maxStep > 2) fail("landing-fade", `plane jumps ${fadeStats.maxStep} luminance in one frame at a landing (continuity broken)`);

  await page.click(".sk-auto");
  await page.waitForTimeout(200);
  const autoState = await page.evaluate(() => {
    const b = document.querySelector(".sk-auto");
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed") };
  });
  if (autoState.on || autoState.pressed !== "false") fail("interact", "auto-drop state wrong after toggle");
  report.sliders = { gravOut, maxOut, afterReset, regrown, autoState };
  if (errors.length) fail("interact", `console errors: ${errors.join(" | ")}`);
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + "#/sketch/03-voronoi", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForTimeout(900);
  const m = await layout(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.inkPixels = await inked(page);
  m.mossPixels = await mossPixels(page);
  m.seamRuns = await seamRuns(page);
  m.pauseLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  m.seeds = await seeds(page);
  if (m.pauseLabel !== "play") fail("reduced-motion", `not paused: ${m.pauseLabel}`);
  if (!m.seeds || m.seeds.landed !== m.seeds.max) fail("reduced-motion", `plane not pre-grown (${JSON.stringify(m.seeds)})`);
  if (m.inkPixels < 1500) fail("reduced-motion", `static scene missing (${m.inkPixels})`);
  if (m.mossPixels < 300) fail("reduced-motion", `static moss ink missing (${m.mossPixels})`);
  if (m.seamRuns.total < 60) fail("reduced-motion", `static seam scan starved (${m.seamRuns.total} gaps over ${m.seamRuns.rows} rows)`);
  if (m.seamRuns.frac < 0.2) fail("reduced-motion", `static seams read as stair-steps (short-run fraction ${m.seamRuns.frac})`);
  if (m.seamRuns.calib.sep < 0.15) fail("reduced-motion", `seam metric cannot separate smooth from stair seams at this canvas size (sep ${m.seamRuns.calib.sep})`);
  if (m.consoleErrors !== "none") fail("reduced-motion", `console errors: ${errors.join(" | ")}`);
  await page.screenshot({ path: `${outDir}/sketch03-reduced-390.png` });
  report["reduced-motion-390"] = m;
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await openSketch(page);
  const r = await page.evaluate(async () => {
    const url = performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .find((n) => /\/assets\/sketch-[^/]+\.js$/.test(n));
    if (!url) return { url: null };
    const mod = await import(url);
    const host = document.createElement("div");
    host.style.cssText = "display:none";
    document.body.appendChild(host);
    const dispose = mod.mount(host);
    await new Promise((res) => setTimeout(res, 400));
    const canvasWidth = host.querySelector(".sk-canvas")?.width || 0;
    dispose();
    host.remove();
    return { url: url.split("/").pop(), canvasWidth };
  });
  if (!r.url) fail("unsized-mount", "voronoi chunk url not found among loaded resources");
  else if (r.canvasWidth !== 300) fail("unsized-mount", `host was not unsized (canvas backing width ${r.canvasWidth}, expected the untouched 300 default)`);
  if (errors.length) fail("unsized-mount", `raster ran before resize: ${errors.join(" | ")}`);
  report.unsizedMount = { ...r, errors: errors.length ? errors : "none" };
  await page.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 1));
if (failures.length) {
  console.error("FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("ALL CHECKS PASSED");
