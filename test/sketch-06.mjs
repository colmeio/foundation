import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const widths = process.argv[2] ? process.argv[2].split(",").map(Number) : [390, 320, 1440];
const url = base + "?vseed=1971#/sketch/06-chladni";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const report = {};
const failures = [];
const fail = (key, msg) => failures.push(`${key}: ${msg}`);

async function pixels(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    if (!c) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let cobalt = 0;
    let dark = 0;
    let light = 0;
    let mass = 0;
    let total = 0;
    let minX = c.width;
    let maxX = -1;
    let minY = c.height;
    let maxY = -1;
    const quad = [0, 0, 0, 0];
    for (let y = 0; y < c.height; y += 3) {
      for (let x = 0; x < c.width; x += 3) {
        const i = (y * c.width + x) * 4;
        total++;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (b - r > 40 && b > 120) {
          cobalt++;
          quad[(y > c.height / 2 ? 2 : 0) + (x > c.width / 2 ? 1 : 0)]++;
        }
        const lum = 0.3 * r + 0.6 * g + 0.1 * b;
        if (lum < 90) dark++;
        if (lum > 225) light++;
        mass += 255 - lum;
        if (r === 255 && g === 255 && b === 255) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return { w: c.width, h: c.height, cobalt, dark, light, mass: Math.round(mass), total, quad, plate: { w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2 / c.width, cy: (minY + maxY) / 2 / c.height } };
  });
}

async function canvasData(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    return Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data);
  });
}

async function readout(page) {
  return page.evaluate(() => document.querySelector(".sk-readout")?.textContent || "");
}

async function quietPct(page) {
  const m = /quiet\s*(\d+)%/.exec(await readout(page));
  return m ? +m[1] : -1;
}

async function layout(page) {
  return page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const doc = document.documentElement;
    const sels = ".sk-canvas, .sk-bar button, .sk-ctl input, .sk-ctl output, .sk-hint, .sk-readout, .back, .project h1, .project-note";
    const bad = [];
    for (const el of document.querySelectorAll(sels)) {
      const R = el.getBoundingClientRect();
      if (R.width === 0 && R.height === 0) continue;
      if (R.right > vp.w + 0.5 || R.x < -0.5 || R.bottom > doc.scrollHeight + 0.5) bad.push(el.className || el.tagName);
    }
    const buttons = [...document.querySelectorAll(".sk-bar button")];
    const small = buttons
      .filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5)
      .map((b) => b.textContent)
      .concat(
        [...document.querySelectorAll('.sk-ctl input[type="range"]')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => "range:" + b.className),
      );
    const presets = [...document.querySelectorAll(".sk-preset")].map((b) => {
      const R = b.getBoundingClientRect();
      return { t: Math.round(R.top), w: Math.round(R.width), h: Math.round(R.height), x: Math.round(R.left) };
    });
    const rows = [...new Set(presets.map((p) => p.t))].length;
    return {
      vp,
      buttons: buttons.length,
      hOverflow: doc.scrollWidth > vp.w + 1,
      clipped: bad.length ? bad : "none",
      smallTargets: small.length ? small : "none",
      presetRows: rows,
      presetMinW: Math.min(...presets.map((p) => p.w)),
      accent: document.querySelector(".project").dataset.accent,
      onColor: getComputedStyle(document.querySelector(".sk-preset.on")).color,
      rangeColor: getComputedStyle(document.querySelector(".sk-m")).accentColor,
      soundHeading: [...document.querySelectorAll(".project-note h2")].some((h) => /hearing/.test(h.textContent)),
      hint: document.querySelector(".sk-hint").textContent,
      emDash: [...document.querySelectorAll(".sk-wrap, .project-note, .project-head")].some((el) => /—|–/.test(el.textContent)),
    };
  });
}

function watch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

async function openSketch(page) {
  const errors = watch(page);
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForFunction(() => /quiet/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
  await page.waitForTimeout(3600);
  return errors;
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const key = `sketch-${W}`;
  const errors = await openSketch(page);
  const m = await layout(page);
  const p = await pixels(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.readoutText = await readout(page);
  m.pixels = p;
  if (m.buttons !== 6) fail(key, `bar buttons ${m.buttons} != 6`);
  if (!/mode 1, 2/.test(m.readoutText) || !/sand 7,000/.test(m.readoutText) || !/quiet/.test(m.readoutText) || !/fps/.test(m.readoutText) || !/seed 1971/.test(m.readoutText)) fail(key, `readout missing fields: ${m.readoutText}`);
  if (m.soundHeading) fail(key, "sound heading rendered for a silent sketch");
  if (m.emDash) fail(key, "em-dash in sketch chrome or project prose");
  if (m.consoleErrors !== "none") fail(key, `console errors: ${errors.join(" | ")}`);
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, `clipped: ${m.clipped}`);
  if (m.smallTargets !== "none") fail(key, `touch targets < 44px: ${m.smallTargets}`);
  if (m.accent !== "cobalt") fail(key, `accent ${m.accent}`);
  if (m.onColor !== "rgb(26, 60, 199)") fail(key, `preset on color ${m.onColor}`);
  if (m.rangeColor !== "rgb(47, 91, 255)") fail(key, `range accent ${m.rangeColor}`);
  if (m.presetRows !== 2) fail(key, `presets form ${m.presetRows} rows, want a 2 x 2 grid`);
  if (m.presetMinW < 60) fail(key, `preset button too narrow ${m.presetMinW}`);
  if (p.cobalt < p.total * 0.005) fail(key, `figure ink missing (${p.cobalt} of ${p.total})`);
  if (p.dark > p.total * 0.08) fail(key, `ink flooding (${p.dark} of ${p.total})`);
  if (p.light < p.total * 0.6) fail(key, `paper is not the majority (${p.light} of ${p.total})`);
  if (p.quad.some((q) => q < 10)) fail(key, `figure missing from a quadrant ${JSON.stringify(p.quad)}`);
  if (Math.abs(p.plate.w - p.plate.h) > 4) fail(key, `plate is not square ${p.plate.w} x ${p.plate.h}`);
  if (Math.abs(p.plate.cx - 0.5) > 0.02 || Math.abs(p.plate.cy - 0.5) > 0.02) fail(key, `plate off centre ${p.plate.cx} ${p.plate.cy}`);
  report[key] = m;
  if (W === 390) await page.screenshot({ path: `${outDir}/sketch06-390.png`, fullPage: true });
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = watch(page);
  await openSketch(page);

  const a1 = await canvasData(page);
  await page.waitForTimeout(400);
  const a2 = await canvasData(page);
  if (JSON.stringify(a1) === JSON.stringify(a2)) fail("interact", "canvas frozen while running (no ambient motion)");

  await page.click(".sk-pause");
  const pausedLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (pausedLabel !== "play") fail("interact", `pause label ${pausedLabel}`);
  await page.waitForTimeout(300);
  const p1 = await canvasData(page);
  await page.waitForTimeout(600);
  const p2 = await canvasData(page);
  if (JSON.stringify(p1) !== JSON.stringify(p2)) fail("interact", "canvas moved while paused");
  await page.click(".sk-pause");
  const resumedLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (resumedLabel !== "pause") fail("interact", `resume label ${resumedLabel}`);

  const box = await page.locator(".sk-canvas").boundingBox();
  const before = await pixels(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 0; i < 10; i++) {
    await page.mouse.move(cx - 120 + i * 24, cy - 50 + (i % 4) * 32, { steps: 2 });
  }
  await page.mouse.up();
  const stirred = await pixels(page);
  if (Math.abs(stirred.cobalt - before.cobalt) < 1) fail("interact", `drag stir left the ink unchanged (${before.cobalt} -> ${stirred.cobalt})`);
  await page.waitForTimeout(3000);
  const healed = await quietPct(page);
  if (healed < 90) fail("interact", `sand did not heal after stirring (quiet ${healed}%)`);

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("s");
  await page.waitForTimeout(350);
  const scattered = await quietPct(page);
  if (scattered > 60) fail("interact", `s did not scatter the sand (quiet ${scattered}%)`);
  await page.waitForTimeout(3200);
  const resettled = await quietPct(page);
  if (resettled < 90) fail("interact", `sand did not resettle after scatter (quiet ${resettled}%)`);

  const pre = await page.evaluate(() => {
    const b = document.querySelector('.sk-preset[data-id="1-5"]');
    b.click();
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed"), m: document.querySelector(".sk-m").value, n: document.querySelector(".sk-n").value, out: document.querySelector(".sk-readout")?.textContent || "" };
  });
  if (!pre.on || pre.pressed !== "true") fail("interact", "preset 1-5 not marked on");
  if (pre.m !== "1" || pre.n !== "5") fail("interact", `sliders not synced to the preset (${pre.m}, ${pre.n})`);
  if (!/mode 1, 5/.test(pre.out)) fail("interact", `readout after preset ${pre.out}`);
  const othersOff = await page.evaluate(() => [...document.querySelectorAll(".sk-preset")].filter((b) => b.getAttribute("aria-pressed") === "true").length);
  if (othersOff !== 1) fail("interact", `${othersOff} presets pressed, want 1`);

  await page.fill(".sk-m", "4");
  await page.dispatchEvent(".sk-m", "input");
  const mState = await page.evaluate(() => ({ out: document.querySelector(".sk-readout")?.textContent || "", shown: document.querySelector(".sk-m-out").textContent }));
  if (!/mode 4, 5/.test(mState.out) || mState.shown !== "4") fail("interact", `m slider ${JSON.stringify(mState)}`);
  await page.waitForTimeout(3000);
  const heavy = await pixels(page);

  await page.fill(".sk-grains", "4000");
  await page.dispatchEvent(".sk-grains", "input");
  const gState = await page.evaluate(() => ({ out: document.querySelector(".sk-readout")?.textContent || "", shown: document.querySelector(".sk-grains-out").textContent }));
  if (!/sand 4,000/.test(gState.out) || gState.shown !== "4,000") fail("interact", `sand slider ${JSON.stringify(gState)}`);
  await page.waitForTimeout(2500);
  const lighter = await pixels(page);
  if (!(lighter.mass < heavy.mass * 0.9)) fail("interact", `fewer grains did not lighten the figure (ink mass ${heavy.mass} -> ${lighter.mass})`);

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Space");
  const kbLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (kbLabel !== "play") fail("interact", `space did not pause (${kbLabel})`);
  await page.keyboard.press("Space");

  await page.keyboard.press("2");
  const kbPreset = await readout(page);
  if (!/mode 1, 3/.test(kbPreset)) fail("interact", `key 2 did not switch preset (${kbPreset})`);

  await page.keyboard.press("r");
  const kbReset = await readout(page);
  if (!/mode 1, 2/.test(kbReset) || !/sand 7,000/.test(kbReset)) fail("interact", `r did not reset (${kbReset})`);

  await page.focus(".sk-scatter");
  await page.keyboard.press("Enter");
  const keptFocus = await page.evaluate(() => document.activeElement?.className || "");
  if (keptFocus !== "sk-scatter") fail("interact", `keyboard activation dropped focus (now on ${keptFocus})`);

  if (errors.length) fail("interact", `console errors: ${errors.join(" | ")}`);
  report.interact = { healed, scattered, resettled, mState, gState, keptFocus, mass7000: heavy.mass, mass4000: lighter.mass };
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = watch(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForFunction(() => /quiet/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 20000 });
  await page.waitForTimeout(800);
  const label = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (label !== "play") fail("reduced", `reduced-motion not paused (${label})`);
  const r1 = await canvasData(page);
  await page.waitForTimeout(700);
  const r2 = await canvasData(page);
  if (JSON.stringify(r1) !== JSON.stringify(r2)) fail("reduced", "canvas moves under reduced motion");
  const px = await pixels(page);
  if (px.cobalt < px.total * 0.005) fail("reduced", `pre-settled figure missing (${px.cobalt} of ${px.total})`);
  await page.click(".sk-preset[data-id='2-3']");
  await page.waitForTimeout(300);
  const r3 = await canvasData(page);
  if (JSON.stringify(r1) === JSON.stringify(r3)) fail("reduced", "preset click did not change the figure");
  await page.waitForTimeout(600);
  const r4 = await canvasData(page);
  if (JSON.stringify(r3) !== JSON.stringify(r4)) fail("reduced", "figure animates after a preset change under reduced motion");
  if (errors.length) fail("reduced", `console errors: ${errors.join(" | ")}`);
  report.reduced = { label, cobalt: px.cobalt };
  await page.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 1));
if (failures.length) {
  for (const f of failures) console.log("FAIL " + f);
  console.log(`${failures.length} FAILURES`);
  process.exit(1);
}
console.log("ALL CHECKS PASSED");
