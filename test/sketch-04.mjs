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

async function violetPixels(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    if (!c) return -1;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 12) {
      if (d[i + 2] >= 150 && d[i + 2] - d[i] >= 20 && d[i + 2] - d[i + 1] >= 8) n++;
    }
    return n;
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
  await page.goto(base + "#/sketch/04-ulam", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForFunction(() => /primes/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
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
  m.violetPixels = await violetPixels(page);
  m.readoutText = await readout(page);
  if (m.buttons !== 3) fail(key, `bar buttons ${m.buttons} != 3`);
  if (!/primes/.test(m.readout) || !/zoom/.test(m.readout)) fail(key, `readout missing primes/zoom: ${m.readout}`);
  if (!/16,393/.test(m.readout)) fail(key, `prime count not reported: ${m.readout}`);
  if (m.soundHeading) fail(key, "sound heading rendered for a silent sketch");
  if (m.consoleErrors !== "none") fail(key, `console errors: ${errors.join(" | ")}`);
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, `clipped: ${m.clipped}`);
  if (m.smallTargets !== "none") fail(key, `touch targets < 44px: ${m.smallTargets}`);
  if (m.inkPixels < 1500) fail(key, `canvas not inked (${m.inkPixels} px)`);
  if (m.violetPixels < 400) fail(key, `nebula ink missing (${m.violetPixels} px)`);
  report[key] = m;
  if (W === 390) await page.screenshot({ path: `${outDir}/sketch04-390.png` });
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

  const r0 = await readout(page);
  const zoomBefore = /zoom\s*([\d.]+)×/.exec(r0)?.[1];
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

  await page.fill(".sk-spin", "0.5");
  await page.dispatchEvent(".sk-spin", "input");
  const spinOut = await page.evaluate(() => document.querySelector(".sk-spin-out")?.textContent);
  if (spinOut !== "0.50×") fail("interact", `spin output ${spinOut}`);
  await page.fill(".sk-spin", "1");
  await page.dispatchEvent(".sk-spin", "input");

  const box = await page.locator(".sk-canvas").boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.wheel(0, -320);
  await page.waitForTimeout(300);
  const r1 = await readout(page);
  const zoomAfter = /zoom\s*([\d.]+)×/.exec(r1)?.[1];
  if (!zoomAfter || zoomAfter === zoomBefore) fail("interact", `wheel zoom did not register (${zoomBefore} → ${zoomAfter})`);

  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + 90, box.y + box.height * 0.5 - 70, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const r2 = await readout(page);
  const zoomDragged = /zoom\s*([\d.]+)×/.exec(r2)?.[1];
  if (!zoomDragged || zoomDragged === zoomAfter) fail("interact", `drag zoom did not register (${zoomAfter} → ${zoomDragged})`);

  await page.click(".sk-dust");
  await page.waitForTimeout(900);
  const dustState = await page.evaluate(() => {
    const b = document.querySelector(".sk-dust");
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed") };
  });
  if (dustState.on || dustState.pressed !== "false") fail("interact", "dust toggle would not switch off");
  const vOff = await violetPixels(page);
  await page.click(".sk-dust");
  await page.waitForTimeout(900);
  const dustBack = await page.evaluate(() => document.querySelector(".sk-dust")?.classList.contains("on"));
  const vOn = await violetPixels(page);
  if (!dustBack) fail("interact", "dust toggle would not switch back on");
  if (!(vOn > vOff + 400)) fail("interact", `dust layer invisible (violet ${vOff} → ${vOn})`);

  await page.click(".sk-trails");
  await page.waitForTimeout(200);
  const trailsState = await page.evaluate(() => {
    const b = document.querySelector(".sk-trails");
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed") };
  });
  if (trailsState.on || trailsState.pressed !== "false") fail("interact", "trails toggle would not switch off");
  await page.click(".sk-trails");
  await page.waitForTimeout(200);
  const trailsBack = await page.evaluate(() => document.querySelector(".sk-trails")?.classList.contains("on"));
  if (!trailsBack) fail("interact", "trails toggle would not switch back on");

  await page.keyboard.press("d");
  await page.waitForTimeout(200);
  const keyDust = await page.evaluate(() => document.querySelector(".sk-dust")?.classList.contains("on"));
  if (keyDust) fail("interact", "keyboard d did not toggle dust off");
  await page.keyboard.press("d");
  await page.keyboard.press("t");
  await page.waitForTimeout(200);
  const keyTrails = await page.evaluate(() => document.querySelector(".sk-trails")?.classList.contains("on"));
  if (keyTrails) fail("interact", "keyboard t did not toggle trails off");
  await page.keyboard.press("t");
  await page.keyboard.press("Space");
  await page.waitForTimeout(200);
  const keyPause = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (keyPause !== "play") fail("interact", `keyboard space did not pause (${keyPause})`);
  await page.keyboard.press("Space");

  report.interact = { zoomBefore, zoomAfter, zoomDragged, pausedLabel, resumedLabel, spinOut, vOff, vOn, errors: errors.length ? errors : "none" };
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
  await page.goto(base + "#/sketch/04-ulam", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForFunction(() => /primes/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const m = await layout(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.inkPixels = await inked(page);
  m.violetPixels = await violetPixels(page);
  m.trailsOn = await page.evaluate(() => document.querySelector(".sk-trails")?.classList.contains("on"));
  m.spinOut = await page.evaluate(() => document.querySelector(".sk-spin-out")?.textContent);
  const s1 = await canvasData(page);
  await page.waitForTimeout(700);
  const s2 = await canvasData(page);
  m.static = JSON.stringify(s1) === JSON.stringify(s2);
  if (m.trailsOn) fail("reduced-motion", "trails enabled under reduced motion");
  if (m.spinOut !== "0.00×") fail("reduced-motion", `spin not zeroed (${m.spinOut})`);
  if (!m.static) fail("reduced-motion", "canvas animates under reduced motion");
  if (m.inkPixels < 1500) fail("reduced-motion", `static scene missing (${m.inkPixels})`);
  if (m.violetPixels < 400) fail("reduced-motion", `static nebula ink missing (${m.violetPixels})`);
  if (m.consoleErrors !== "none") fail("reduced-motion", `console errors: ${errors.join(" | ")}`);
  await page.screenshot({ path: `${outDir}/sketch04-reduced-390.png` });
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
