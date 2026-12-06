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

async function inked(page, min = 1500) {
  return page.evaluate((min) => {
    const c = document.querySelector(".sk-canvas");
    if (!c) return -1;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (Math.abs(d[i] - 250) + Math.abs(d[i + 1] - 249) + Math.abs(d[i + 2] - 245) > 60) ink++;
    }
    return ink * 4;
  }, min);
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
    const seg = [...document.querySelectorAll(".sk-seg button")];
    const small = seg
      .concat([...document.querySelectorAll(".sk-row button")])
      .filter((b) => b.getBoundingClientRect().height < 43.5)
      .map((b) => b.textContent)
      .concat(
        [...document.querySelectorAll('.sk-ctl input[type="range"]')]
          .filter((b) => b.getBoundingClientRect().height < 43.5)
          .map((b) => "range:" + (b.className || b.type)),
      );
    const row = document.querySelector(".sk-row");
    const rr = row?.getBoundingClientRect();
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const clearR = box(".sk-clear");
    const pauseR = box(".sk-pause");
    const dotsR = box(".sk-dots");
    return {
      vp,
      seg: seg.length,
      segLabels: seg.map((b) => b.textContent),
      readout: document.querySelector(".sk-readout")?.textContent || "",
      row: {
        count: row ? row.querySelectorAll("button").length : 0,
        labels: row ? [...row.querySelectorAll("button")].map((b) => b.textContent) : [],
        clearSpansRow: !!rr && !!clearR && Math.abs(clearR.left - rr.left) < 1 && Math.abs(clearR.right - rr.right) < 1,
        togglesShareRow: !!pauseR && !!dotsR && Math.abs(pauseR.top - dotsR.top) < 1,
        clearBelow: !!clearR && !!pauseR && clearR.top >= pauseR.bottom - 1,
      },
      soundControl: !!document.querySelector(".sk-sound"),
      hearingHeading: [...document.querySelectorAll("h2")].some((h) => /hearing/i.test(h.textContent)),
      hOverflow: doc.scrollWidth > vp.w + 1,
      clipped: bad.length ? bad : "none",
      smallTargets: small.length ? small : "none",
    };
  });
}

async function spyAudio(page) {
  await page.addInitScript(() => {
    window.__audioBuilt = 0;
    for (const k of ["AudioContext", "webkitAudioContext", "OfflineAudioContext"]) {
      const O = window[k];
      if (typeof O !== "function") continue;
      window[k] = new Proxy(O, {
        construct(t, a, n) {
          window.__audioBuilt++;
          return Reflect.construct(t, a, n);
        },
      });
    }
  });
}

async function openSketch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await spyAudio(page);
  await page.goto(base + "#/sketch/01-epicycles", { waitUntil: "networkidle" });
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
  if (m.seg !== 5) fail(key, `seg buttons ${m.seg} != 5`);
  if (m.consoleErrors !== "none") fail(key, `console errors: ${errors.join(" | ")}`);
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, `clipped: ${m.clipped}`);
  if (m.smallTargets !== "none") fail(key, `touch targets < 44px: ${m.smallTargets}`);
  if (m.inkPixels < 1500) fail(key, `canvas not inked (${m.inkPixels} px)`);
  if (m.row.count !== 3) fail(key, `control row has ${m.row.count} buttons, expected 3`);
  if (!m.row.clearSpansRow || !m.row.togglesShareRow || !m.row.clearBelow)
    fail(key, "control row shape: " + JSON.stringify(m.row));
  if (m.soundControl) fail(key, "sound control still present");
  if (m.hearingHeading) fail(key, "What you're hearing block still rendered");
  if (/Hz/.test(m.readout)) fail(key, `Hz in readout: ${m.readout}`);
  report[key] = m;
  if (W === 390) await page.screenshot({ path: `${outDir}/sketch01-390.png` });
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
  await page.waitForSelector(".sk-seg button:nth-child(2)");
  await page.click(".sk-seg button:nth-child(2)");
  await page.waitForTimeout(1400);
  const afterShape = await page.evaluate(() => ({
    readout: document.querySelector(".sk-readout")?.textContent || "",
    segOn: document.querySelector(".sk-seg button.on")?.textContent,
  }));
  if (!/Heart/.test(afterShape.readout) || afterShape.segOn !== "Heart") fail("interact", "shape switch failed");
  await page.fill(".sk-count", "10");
  await page.dispatchEvent(".sk-count", "input");
  await page.waitForTimeout(300);
  const countOut = await page.evaluate(() => document.querySelector(".sk-count-out")?.textContent);
  if (countOut !== "10") fail("interact", `count output ${countOut}`);
  await page.click(".sk-pause");
  const paused = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (paused !== "play") fail("interact", `pause label ${paused}`);
  await page.click(".sk-pause");
  const resumed = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (resumed !== "pause") fail("interact", `resume label ${resumed}`);
  const beforeS = await page.evaluate(() => document.querySelector(".sk-readout")?.textContent);
  await page.keyboard.press("s");
  await page.keyboard.press("S");
  await page.waitForTimeout(250);
  const afterS = await page.evaluate(() => ({
    readout: document.querySelector(".sk-readout")?.textContent,
    pause: document.querySelector(".sk-pause")?.textContent,
    audio: window.__audioBuilt,
  }));
  if (afterS.readout !== beforeS || afterS.pause !== "pause" || afterS.audio !== 0)
    fail("interact", "s key still wired or audio built: " + JSON.stringify(afterS));
  report.silent = afterS;
  await page.click(".sk-clear");
  await page.waitForTimeout(400);
  const cleared = await inked(page, 0);
  const drawn = await inked(page, 0);
  if (drawn > cleared + 100) fail("interact", "ink re-accumulated within 0.4s of clear");
  report.interact = { afterShape, countOut, errors: errors.length ? errors : "none", cleared, drawn };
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
  await spyAudio(page);
  await page.goto(base + "#/sketch/01-epicycles", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForTimeout(900);
  const m = await layout(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.inkPixels = await inked(page);
  m.pauseLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  m.audioBuilt = await page.evaluate(() => window.__audioBuilt);
  if (m.pauseLabel !== "play") fail("reduced-motion", `not paused: ${m.pauseLabel}`);
  if (m.inkPixels < 1500) fail("reduced-motion", `static prefill missing (${m.inkPixels})`);
  if (m.consoleErrors !== "none") fail("reduced-motion", `console errors: ${errors.join(" | ")}`);
  if (m.audioBuilt !== 0) fail("reduced-motion", `audio context built ${m.audioBuilt}x`);
  if (m.row.count !== 3 || !m.row.clearSpansRow) fail("reduced-motion", "control row shape: " + JSON.stringify(m.row));
  await page.click(".sk-pause");
  await page.waitForTimeout(1200);
  m.inkAfterPlay = await inked(page);
  await page.screenshot({ path: `${outDir}/sketch01-reduced-390.png` });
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
