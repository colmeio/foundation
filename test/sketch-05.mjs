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

async function coralPixels(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    if (!c) return -1;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 12) {
      if (d[i] >= 130 && d[i] - d[i + 1] >= 35 && d[i] - d[i + 2] >= 20 && d[i + 2] - d[i + 1] >= 5) n++;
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

async function coatPct(page) {
  const r = await readout(page);
  const m = /coat\s*([\d.]+)/.exec(r);
  return m ? +m[1] : -1;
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
  await page.goto(base + "?vseed=1971#/sketch/05-turing", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForFunction(() => /coat/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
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
  m.coralPixels = await coralPixels(page);
  m.readoutText = await readout(page);
  if (m.buttons !== 7) fail(key, `bar buttons ${m.buttons} != 7`);
  if (!/recipe/.test(m.readout) || !/step/.test(m.readout) || !/coat/.test(m.readout)) fail(key, `readout missing fields: ${m.readout}`);
  if (!/mitosis/.test(m.readout)) fail(key, `default recipe not reported: ${m.readout}`);
  if (m.soundHeading) fail(key, "sound heading rendered for a silent sketch");
  if (m.consoleErrors !== "none") fail(key, `console errors: ${errors.join(" | ")}`);
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, `clipped: ${m.clipped}`);
  if (m.smallTargets !== "none") fail(key, `touch targets < 44px: ${m.smallTargets}`);
  if (m.inkPixels < 1500) fail(key, `canvas not inked (${m.inkPixels} px)`);
  if (m.coralPixels < 300) fail(key, `coral ink missing (${m.coralPixels} px)`);
  report[key] = m;
  if (W === 390) await page.screenshot({ path: `${outDir}/sketch05-390.png` });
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

  const coatBefore = await coatPct(page);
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
  const cx = box.x + box.width * 0.5;
  const cy = box.y + box.height * 0.5;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 0; i < 8; i++) {
    await page.mouse.move(cx - 90 + i * 26, cy - 60 + (i % 3) * 55, { steps: 2 });
  }
  await page.mouse.up();
  await page.waitForTimeout(900);
  const coatAfter = await coatPct(page);
  if (coatAfter - coatBefore < 0.5) fail("interact", `painting did not raise coat (${coatBefore} -> ${coatAfter})`);

  const labOn = await page.evaluate(() => {
    const b = document.querySelector('.sk-preset[data-id="labyrinth"]');
    b.click();
    return { on: b.classList.contains("on"), out: document.querySelector(".sk-readout")?.textContent || "" };
  });
  if (!labOn.on) fail("interact", "labyrinth preset not marked on");
  if (!/labyrinth/.test(labOn.out)) fail("interact", `readout after preset ${labOn.out}`);

  await page.fill(".sk-speed", "2");
  await page.dispatchEvent(".sk-speed", "input");
  const speedOut = await page.evaluate(() => document.querySelector(".sk-speed-out")?.textContent);
  if (speedOut !== "2.00×") fail("interact", `speed output ${speedOut}`);
  await page.fill(".sk-brush", "10");
  await page.dispatchEvent(".sk-brush", "input");
  const brushOut = await page.evaluate(() => document.querySelector(".sk-brush-out")?.textContent);
  if (brushOut !== "10") fail("interact", `brush output ${brushOut}`);

  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Space");
  const kbLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (kbLabel !== "play") fail("interact", `space did not pause (${kbLabel})`);
  await page.keyboard.press("Space");

  await page.keyboard.press("2");
  const kbPreset = await page.evaluate(() => document.querySelector(".sk-readout")?.textContent || "");
  if (!/pulses/.test(kbPreset)) fail("interact", `key 2 did not switch recipe (${kbPreset})`);

  if (errors.length) fail("interact", `console errors: ${errors.join(" | ")}`);
  report.interact = { coatBefore, coatAfter, speedOut, brushOut };
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "?vseed=1971#/sketch/05-turing", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForFunction(() => /coat/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 20000 });
  await page.waitForTimeout(800);
  const label = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (label !== "play") fail("reduced", `reduced-motion not paused (${label})`);
  const r1 = await canvasData(page);
  await page.waitForTimeout(700);
  const r2 = await canvasData(page);
  if (JSON.stringify(r1) !== JSON.stringify(r2)) fail("reduced", "canvas moves under reduced motion");
  const coral = await coralPixels(page);
  if (coral < 300) fail("reduced", `precomputed pattern missing (${coral} px)`);
  if (errors.length) fail("reduced", `console errors: ${errors.join(" | ")}`);
  report.reduced = { label, coral };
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
