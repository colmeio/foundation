import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const ids = ["01-epicycles", "02-laplace", "03-voronoi", "04-ulam", "05-turing", "06-chladni"];

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let pass = 0;
let fail = 0;
const ok = (m) => {
  pass++;
  console.log("ok   " + m);
};
const bad = (m) => {
  fail++;
  console.log("FAIL " + m);
};

async function pixels(page, path) {
  const png = readFileSync(path).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let light = 0;
    let dark = 0;
    let mid = 0;
    const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      if (l > 0.86) light++;
      else if (l < 0.35) dark++;
      else mid++;
    }
    return { light: +(light / n).toFixed(4), dark: +(dark / n).toFixed(4), mid: +(mid / n).toFixed(4) };
  }, png);
}

const artOf = (page, id) =>
  page.evaluate((id) => {
    const c = document.querySelector(`.room-stage[data-id="${id}"] canvas.sk-canvas`);
    if (!c) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let art = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) {
      n++;
      const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
      if (l < 0.86 || sat > 24) art++;
    }
    return { art: +(art / n).toFixed(3), w: c.width, h: c.height };
  }, id);

for (const [W, H, name] of [
  [1440, 900, "gallery-1440"],
  [390, 844, "gallery-390"],
]) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(2800);
  for (const id of ids) {
    await page.evaluate((id) => document.getElementById("room-" + id).scrollIntoView({ block: "center" }), id);
    await page.waitForTimeout(2200);
    if (id === "03-voronoi") {
      await page
        .waitForFunction(
          () => {
            const m = /(\d+)\/(\d+) seeds/.exec(document.querySelector('.room-stage[data-id="03-voronoi"] .sk-readout')?.textContent || "");
            return m && +m[1] >= 6;
          },
          null,
          { timeout: 12000, polling: 250 }
        )
        .catch(() => {});
    }
    const a = await artOf(page, id);
    if (!a) bad(`${name} ${id} not mounted when scrolled into view`);
    else if (a.art < 0.02) bad(`${name} ${id} canvas reads blank: art ${a.art}`);
    else ok(`${name} ${id} canvas ${a.w}x${a.h} carries art on ${a.art} of its pixels`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${outDir}/${name}-full.png`, fullPage: true });
  await page.screenshot({ path: `${outDir}/${name}-fold.png` });
  const full = await pixels(page, `${outDir}/${name}-full.png`);
  const fold = await pixels(page, `${outDir}/${name}-fold.png`);
  if (full.light < 0.7) bad(`${name} paper is not quiet: light ${full.light}`);
  else ok(`${name} paper quiet: light ${full.light} mid ${full.mid} dark ${full.dark}`);
  if (full.dark > 0.02) bad(`${name} too much dark: ${full.dark}`);
  if (fold.light < 0.75) bad(`${name} first viewport not light: ${fold.light}`);
  else ok(`${name} first viewport light ${fold.light}, hero ink dark ${fold.dark}`);

  const dom = await page.evaluate(() => {
    const shadows = [...document.querySelectorAll(".card, .room-stage, .atlas-link, .room-enter, .room-label")].map((e) => getComputedStyle(e).boxShadow).filter((v) => v !== "none");
    const numColors = [...document.querySelectorAll(".room-num")].map((n) => getComputedStyle(n).color);
    const metaTags = document.querySelectorAll(".card-meta, .card-field, .chip").length;
    const anims = ["hero-kicker", "hero-title", "hero-sub", "atlas"].map((c) => {
      const a = document.querySelector("." + c).getAnimations()[0];
      return a ? a.effect.getTiming().delay + "/" + a.effect.getTiming().duration : "none";
    });
    const scroll = document.querySelector("#room-05-turing .room-title").getAnimations()[0];
    return { shadows, numColors, metaTags, anims, scrollTimeline: scroll ? scroll.timeline.constructor.name : "none" };
  });
  if (dom.shadows.length) bad(`${name} drop shadows present: ${dom.shadows.length}`);
  else ok(`${name} no drop shadows on gallery furniture`);
  if (dom.metaTags) bad(`${name} status tag or field label still on the cards: ${dom.metaTags}`);
  else ok(`${name} cards carry number, title, pitch, link and preview only`);
  if (!/ScrollTimeline|ViewTimeline/.test(dom.scrollTimeline)) bad(`${name} room title is not on a scroll timeline: ${dom.scrollTimeline}`);
  else ok(`${name} room titles reveal on a ${dom.scrollTimeline}`);
  ok(`${name} hero cast delay/duration ${dom.anims.join(" ")}`);
  ok(`${name} numeral colors ${[...new Set(dom.numColors)].join(" | ")}`);
  if (errors.length) bad(`${name} console: ${errors.join(" | ")}`);
  else ok(`${name} zero console errors`);
  await page.close();
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
