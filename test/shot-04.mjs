import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
await page.goto(base + "#/sketch/04-ulam", { waitUntil: "networkidle" });
await page.waitForSelector(".sk-canvas");
await page.waitForFunction(() => /primes/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
await page.waitForTimeout(3400);

const color = await page.evaluate(() => {
  const c = document.querySelector(".sk-canvas");
  const x = c.getContext("2d");
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const lum = (i) => 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2];
  const at = (px, py) => {
    const i = (Math.round(py * c.height) * c.width + Math.round(px * c.width)) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  const violetAt = (i) => d[i + 2] >= 150 && d[i + 2] - d[i] >= 20 && d[i + 2] - d[i + 1] >= 8;
  let violet = 0;
  let pale = 0;
  let structure = 0;
  for (let i = 0; i < d.length; i += 12) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (violetAt(i)) violet++;
    if (lum(i) >= 160) pale++;
    const dev = Math.abs(r - 250) + Math.abs(g - 249) + Math.abs(b - 245);
    if (dev >= 12 && dev < 210 && !violetAt(i)) structure++;
  }
  let coreViolet = 0;
  let rimViolet = 0;
  let coreN = 0;
  let rimN = 0;
  for (let y = 0; y < c.height; y += 6) {
    for (let x2 = 0; x2 < c.width; x2 += 6) {
      const dx = x2 / c.width - 0.5;
      const dy = y / c.height - 0.5;
      const rr = Math.hypot(dx, dy);
      const i = (y * c.width + x2) * 4;
      if (rr < 0.1) {
        coreN++;
        if (violetAt(i)) coreViolet++;
      } else if (rr > 0.4 && rr < 0.5) {
        rimN++;
        if (violetAt(i)) rimViolet++;
      }
    }
  }
  return {
    corners: [at(0.02, 0.02), at(0.98, 0.02), at(0.02, 0.98), at(0.98, 0.98)],
    center: at(0.5, 0.5),
    violet,
    structure,
    pale,
    total: d.length / 12,
    coreDensity: +(coreViolet / Math.max(1, coreN)).toFixed(4),
    rimDensity: +(rimViolet / Math.max(1, rimN)).toFixed(4),
  };
});

const stage = await page.$(".sk-view");
await stage.screenshot({ path: "src/sketches/04-ulam/shot.jpg", type: "jpeg", quality: 82 });
const box = await stage.boundingBox();
await page.screenshot({ path: "/root/foundation-ops/shots/sketch04-1440.png" });
await browser.close();

console.log(JSON.stringify({ color, box }, null, 1));
const cornerQuiet = color.corners.every(([r, g, b]) => Math.abs(r - 250) + Math.abs(g - 249) + Math.abs(b - 245) < 70);
const ok =
  color.corners.every(([r, g, b]) => 0.3 * r + 0.6 * g + 0.1 * b >= 150) &&
  cornerQuiet &&
  color.violet > 400 &&
  color.structure > 1500 &&
  color.pale > color.total * 0.5 &&
  color.coreDensity > color.rimDensity * 1.5;
console.log(ok ? "DESIGN PROBE PASSED (pale paper sky, nebula family stars, radial falloff, diagonal structure present)" : "DESIGN PROBE FAILED");
process.exit(ok ? 0 : 1);
