import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
await page.goto(base + "?vseed=1971#/sketch/05-turing", { waitUntil: "networkidle" });
await page.waitForSelector(".sk-canvas");
await page.waitForFunction(() => /coat/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
await page.waitForTimeout(6800);
await page.click(".sk-pause");
await page.waitForTimeout(250);

const color = await page.evaluate(() => {
  const c = document.querySelector(".sk-canvas");
  const x = c.getContext("2d");
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const lum = (i) => 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2];
  const coralAt = (i) => d[i] >= 130 && d[i] - d[i + 1] >= 35 && d[i] - d[i + 2] >= 20 && d[i + 2] - d[i + 1] >= 5;
  const at = (px, py) => {
    const i = (Math.round(py * c.height) * c.width + Math.round(px * c.width)) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  let coral = 0;
  let paper = 0;
  let structure = 0;
  let dark = 0;
  const quad = [0, 0, 0, 0];
  let total = 0;
  for (let i = 0; i < d.length; i += 12) {
    total++;
    const dev = Math.abs(d[i] - 250) + Math.abs(d[i + 1] - 249) + Math.abs(d[i + 2] - 245);
    if (dev < 26) paper++;
    if (dev >= 26 && dev < 210) structure++;
    if (lum(i) < 90) dark++;
    if (coralAt(i)) coral++;
  }
  for (let y = 0; y < c.height; y += 7) {
    for (let x2 = 0; x2 < c.width; x2 += 7) {
      const i = (y * c.width + x2) * 4;
      if (!coralAt(i)) continue;
      const q = (y > c.height / 2 ? 2 : 0) + (x2 > c.width / 2 ? 1 : 0);
      quad[q]++;
    }
  }
  return {
    corners: [at(0.02, 0.02), at(0.98, 0.02), at(0.02, 0.98), at(0.98, 0.98)],
    coral,
    structure,
    paper,
    dark,
    total,
    quad,
  };
});

const stage = await page.$(".sk-view");
await stage.screenshot({ path: "src/sketches/05-turing/shot.jpg", type: "jpeg", quality: 82 });
const box = await stage.boundingBox();
await page.screenshot({ path: "/root/foundation-ops/shots/sketch05-1440.png" });
await browser.close();

console.log(JSON.stringify({ color, box }, null, 1));
const ok =
  color.coral > 1200 &&
  color.structure > 1500 &&
  color.paper > color.total * 0.35 &&
  color.dark < color.total * 0.08 &&
  color.quad.every((q) => q > 100) &&
  color.corners.every(([r, g, b]) => 0.3 * r + 0.6 * g + 0.1 * b >= 120);
console.log(ok ? "DESIGN PROBE PASSED (pale paper majority, coral family coat, spots in every quadrant, no flooding, no heavy dark)" : "DESIGN PROBE FAILED");
process.exit(ok ? 0 : 1);
