import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
await page.goto(base + "?vseed=11#/sketch/03-voronoi", { waitUntil: "networkidle" });
await page.waitForSelector(".sk-canvas");

const grown = await page.waitForFunction(
  () => {
    const r = document.querySelector(".sk-readout")?.textContent || "";
    const m = /(\d+)\/(\d+) seeds/.exec(r);
    return m && +m[1] >= 26;
  },
  null,
  { timeout: 30000, polling: 400 }
);
if (!grown) {
  console.error("plane never reached 26 seeds in 30 s");
  process.exit(1);
}

const color = await page.evaluate(() => {
  const c = document.querySelector(".sk-canvas");
  const x = c.getContext("2d");
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const lum = (i) => 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2];
  const at = (px, py) => {
    const i = (Math.round(py * c.height) * c.width + Math.round(px * c.width)) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  const mossAt = (i) => d[i + 1] - d[i] >= 12 && d[i + 1] - d[i + 2] >= 8 && d[i + 1] >= 140;
  let moss = 0;
  let pale = 0;
  let structure = 0;
  for (let i = 0; i < d.length; i += 12) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (mossAt(i)) moss++;
    if (lum(i) >= 160) pale++;
    const dev = Math.abs(r - 250) + Math.abs(g - 249) + Math.abs(b - 245);
    if (dev >= 12 && dev < 210 && !mossAt(i)) structure++;
  }
  return {
    corners: [at(0.02, 0.02), at(0.98, 0.02), at(0.02, 0.98), at(0.98, 0.98)],
    center: at(0.5, 0.5),
    moss,
    structure,
    pale,
    total: d.length / 12,
  };
});

const stage = await page.$(".sk-view");
await stage.screenshot({ path: "src/sketches/03-voronoi/shot.jpg", type: "jpeg", quality: 82 });
const box = await stage.boundingBox();
await page.screenshot({ path: "/root/foundation-ops/shots/sketch03-1440.png" });
await browser.close();

console.log(JSON.stringify({ color, box }, null, 1));
const ok =
  color.corners.every(([r, g, b]) => 0.3 * r + 0.6 * g + 0.1 * b >= 150) &&
  color.moss > 300 &&
  color.structure > 1500 &&
  color.pale > color.total * 0.5;
console.log(ok ? "DESIGN PROBE PASSED (pale mineral plane, moss family details, seam structure present)" : "DESIGN PROBE FAILED");
process.exit(ok ? 0 : 1);
