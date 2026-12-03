import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
await page.goto(base + "#/sketch/02-laplace", { waitUntil: "networkidle" });
await page.waitForSelector(".sk-canvas");
await page.waitForTimeout(4200);

const color = await page.evaluate(() => {
  const c = document.querySelector(".sk-canvas");
  const x = c.getContext("2d");
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const at = (px, py) => {
    const i = (Math.round(py * c.height) * c.width + Math.round(px * c.width)) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  let tide = 0;
  let light = 0;
  let structure = 0;
  for (let i = 0; i < d.length; i += 12) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (b - r >= 25 && b >= 130 && g >= 110) tide++;
    if (r > 240 && g > 238 && b > 230) light++;
    const dev = Math.abs(r - 250) + Math.abs(g - 249) + Math.abs(b - 245);
    if (dev >= 12 && dev < 210 && !(b - r >= 25 && b >= 130 && g >= 110)) structure++;
  }
  return {
    corners: [at(0.02, 0.02), at(0.98, 0.02), at(0.02, 0.98), at(0.98, 0.98)],
    center: at(0.5, 0.5),
    tide,
    structure,
    light,
    total: d.length / 12,
  };
});

const stage = await page.$(".sk-view");
await stage.screenshot({ path: "src/sketches/02-laplace/shot.jpg", type: "jpeg", quality: 82 });
const box = await stage.boundingBox();
await page.screenshot({ path: "/root/foundation-ops/shots/sketch02-1440.png" });
await browser.close();

console.log(JSON.stringify({ color, box }, null, 1));
const ok =
  color.corners.every(([r, g, b]) => r > 235 && g > 230) &&
  color.tide > 300 &&
  color.structure > 1500 &&
  color.light > color.total * 0.5;
console.log(ok ? "DESIGN PROBE PASSED (light paper, tide family + faint structure present)" : "DESIGN PROBE FAILED");
process.exit(ok ? 0 : 1);
