import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const widths = process.argv[2] ? process.argv[2].split(",").map(Number) : [390, 320, 1440];

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const report = {};

async function collect(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

async function measure(page) {
  return page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const doc = document.documentElement;
    const selectors = "header a, footer a, .card, .chip, .hero-title, .hero-line, .hero-sub, .atlas-link, .room-title, .room-pitch, .room-enter, .room-stage, .room-num, .project h1, .project-shot img, .back, .page h1, .sk-stage, .sk-bar, .sk-canvas, .sk-bar button, .sk-ctl input, .sk-readout";
    const clipped = [...document.querySelectorAll(selectors)]
      .map((el) => {
        const R = el.getBoundingClientRect();
        return {
          id: el.getAttribute("href") || el.className || el.tagName,
          x: Math.round(R.x),
          right: Math.round(R.right),
          y: Math.round(R.y),
          bottom: Math.round(R.bottom),
          clipped: R.right > vp.w + 0.5 || R.x < -0.5,
        };
      })
      .filter((k) => k.clipped)
      .map((k) => k.id);
    const cards = [...document.querySelectorAll(".card")];
    const entranceDone = cards.length > 0 && cards.every((el) => getComputedStyle(el).opacity === "1");
    const dot = document.querySelector(".loop-dot i");
    const dotAnimated = dot ? getComputedStyle(dot).animationName !== "none" : false;
    return {
      vp,
      view: document.getElementById("view").dataset.view,
      cards: cards.length,
      entranceDone,
      dotAnimated,
      scrollW: doc.scrollWidth,
      hOverflow: doc.scrollWidth > vp.w + 1,
      offscreen: clipped.length ? clipped : "none",
    };
  });
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const errors = await collect(page);
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(2600);
  report[`home-${W}`] = await measure(page);
  report[`home-${W}`].consoleErrors = errors.length ? errors : "none";
  await page.screenshot({ path: `${outDir}/home-${W}.png`, fullPage: W === 1440 });

  for (const [hash, name] of [["#/sketch/01-epicycles", "sketch"], ["#/docs", "docs"], ["#/now", "now"]]) {
    const errors2 = [];
    page.removeAllListeners("console");
    page.removeAllListeners("pageerror");
    page.on("console", (m) => {
      if (m.type() === "error") errors2.push(m.text());
    });
    page.on("pageerror", (e) => errors2.push(String(e)));
    await page.evaluate((h) => {
      location.hash = h;
    }, hash);
    await page.waitForTimeout(1800);
    const m = await measure(page);
    m.consoleErrors = errors2.length ? errors2 : "none";
    report[`${name}-${W}`] = m;
    if (W === 390) await page.screenshot({ path: `${outDir}/${name}-${W}.png` });
  }
  await page.close();
}

const rm = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
const rmErrors = await collect(rm);
await rm.goto(base, { waitUntil: "networkidle" });
await rm.waitForTimeout(600);
report["reduced-motion-390"] = await measure(rm);
report["reduced-motion-390"].consoleErrors = rmErrors.length ? rmErrors : "none";
report["reduced-motion-390"].motionKilled =
  (await rm.evaluate(() => {
    const dot = document.querySelector(".loop-dot i");
    return dot ? getComputedStyle(dot).animationDuration : "n/a";
  })) !== "n/a";
await rm.close();

await browser.close();
console.log(JSON.stringify(report, null, 1));
