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
      if (Math.abs(d[i] - 250) + Math.abs(d[i + 1] - 249) + Math.abs(d[i + 2] - 245) > 15) ink++;
    }
    return ink * 4;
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
    const sels = ".sk-canvas, .sk-bar button, .sk-ctl input, .sk-ctl output, .sk-hint, .sk-readout, .back, .project h1, .chip";
    const bad = [];
    for (const el of document.querySelectorAll(sels)) {
      const R = el.getBoundingClientRect();
      if (R.width === 0 && R.height === 0) continue;
      if (R.right > vp.w + 0.5 || R.x < -0.5 || R.bottom > doc.scrollHeight + 0.5) {
        bad.push(el.className || el.tagName);
      }
    }
    const buttons = [...document.querySelectorAll(".sk-bar button")];
    const small = buttons.filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent);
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
  m.pauseLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  m.seeds = await seeds(page);
  if (m.pauseLabel !== "play") fail("reduced-motion", `not paused: ${m.pauseLabel}`);
  if (!m.seeds || m.seeds.landed !== m.seeds.max) fail("reduced-motion", `plane not pre-grown (${JSON.stringify(m.seeds)})`);
  if (m.inkPixels < 1500) fail("reduced-motion", `static scene missing (${m.inkPixels})`);
  if (m.mossPixels < 300) fail("reduced-motion", `static moss ink missing (${m.mossPixels})`);
  if (m.consoleErrors !== "none") fail("reduced-motion", `console errors: ${errors.join(" | ")}`);
  await page.screenshot({ path: `${outDir}/sketch03-reduced-390.png` });
  report["reduced-motion-390"] = m;
  await page.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 1));
if (failures.length) {
  console.error("FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("ALL CHECKS PASSED");
