import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const preset = process.argv[2] || "1-2";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, deviceScaleFactor: 2 });
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base + "?vseed=1971#/sketch/06-chladni", { waitUntil: "networkidle" });
await page.waitForSelector(".sk-canvas");
await page.waitForFunction(() => /quiet/.test(document.querySelector(".sk-readout")?.textContent || ""), null, { timeout: 15000 });
await page.waitForTimeout(4200);
if (preset !== "1-2") {
  await page.click(`.sk-preset[data-id="${preset}"]`);
  await page.waitForTimeout(3200);
}
await page.click(".sk-pause");
await page.waitForTimeout(250);

const color = await page.evaluate(() => {
  const c = document.querySelector(".sk-canvas");
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const lum = (i) => 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2];
  const cobaltAt = (i) => d[i + 2] - d[i] > 40 && d[i + 2] > 120;
  const at = (px, py) => {
    const i = (Math.round(py * c.height) * c.width + Math.round(px * c.width)) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  };
  let cobalt = 0;
  let paper = 0;
  let structure = 0;
  let dark = 0;
  const quad = [0, 0, 0, 0];
  let total = 0;
  for (let i = 0; i < d.length; i += 12) {
    total++;
    const l = lum(i);
    if (l > 225) paper++;
    if (l <= 225 && l > 90) structure++;
    if (l < 90) dark++;
    if (cobaltAt(i)) cobalt++;
  }
  for (let y = 0; y < c.height; y += 7) {
    for (let x = 0; x < c.width; x += 7) {
      const i = (y * c.width + x) * 4;
      if (!cobaltAt(i)) continue;
      quad[(y > c.height / 2 ? 2 : 0) + (x > c.width / 2 ? 1 : 0)]++;
    }
  }
  const cols = 72;
  const rows = 30;
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let q = 0; q < cols; q++) {
      let sum = 0;
      let n = 0;
      for (let y = Math.floor((r * c.height) / rows); y < Math.floor(((r + 1) * c.height) / rows); y += 3) {
        for (let x = Math.floor((q * c.width) / cols); x < Math.floor(((q + 1) * c.width) / cols); x += 3) {
          sum += lum((y * c.width + x) * 4);
          n++;
        }
      }
      const m = sum / n;
      line += m < 150 ? "#" : m < 215 ? "+" : m < 240 ? "." : " ";
    }
    lines.push(line);
  }
  return { w: c.width, h: c.height, corners: [at(0.02, 0.02), at(0.5, 0.02), at(0.98, 0.02), at(0.02, 0.98), at(0.98, 0.98)], cobalt, structure, paper, dark, total, quad, ascii: lines };
});

const stage = await page.$(".sk-view");
await stage.screenshot({ path: "src/sketches/06-chladni/shot.jpg", type: "jpeg", quality: 82 });
const box = await stage.boundingBox();
await page.screenshot({ path: "/root/foundation-ops/shots/sketch06-1440.png", fullPage: true });
await browser.close();

console.log(`canvas ${color.w}x${color.h} stage ${Math.round(box.width)}x${Math.round(box.height)}`);
console.log(color.ascii.join("\n"));
const { ascii, ...rest } = color;
console.log(JSON.stringify(rest));
const ok =
  errors.length === 0 &&
  color.cobalt > 1200 &&
  color.structure > 1500 &&
  color.paper > color.total * 0.55 &&
  color.dark < color.total * 0.08 &&
  color.quad.every((q) => q > 50) &&
  color.corners.every(([r, g, b]) => 0.3 * r + 0.6 * g + 0.1 * b >= 150);
if (errors.length) console.log("console errors: " + errors.join(" | "));
console.log(ok ? `DESIGN PROBE PASSED (preset ${preset}: pale paper majority, cobalt figure in every quadrant, no flooding, quiet corners)` : "DESIGN PROBE FAILED");
process.exit(ok ? 0 : 1);
