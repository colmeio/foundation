import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const widths = [390, 320, 1440];
const SYNE = "Syne Variable";
const SPIN = "Spinnaker";

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let fails = 0;
const check = (label, ok, extra = "") => {
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? "  " + extra : ""}`);
};

async function probe(page) {
  return page.evaluate(async ({ SYNE, SPIN }) => {
    await document.fonts.ready;
    const fam = (sel, root = document) => {
      const el = root.querySelector(sel);
      return el ? getComputedStyle(el).fontFamily.split(",")[0].replace(/"/g, "") : null;
    };
    const canvasPaper = () => {
      const c = document.querySelector(".sk-canvas");
      if (!c) return null;
      const g = c.getContext("2d");
      const d = g.getImageData(2, 2, 1, 1).data;
      return [d[0], d[1], d[2]].join(",");
    };
    return {
      view: document.getElementById("view").dataset.view,
      syneLoaded: document.fonts.check(`800 20px "${SYNE}"`) && document.fonts.check(`600 14px "${SYNE}"`),
      spinnakerLoaded: document.fonts.check(`400 16px "${SPIN}"`),
      bodyFont: getComputedStyle(document.body).fontFamily.split(",")[0].replace(/"/g, ""),
      h1Font: fam(".page h1, .hero-title"),
      h1Weight: (() => {
        const h = document.querySelector(".page h1, .hero-title");
        return h ? getComputedStyle(h).fontWeight : null;
      })(),
      buttonFont: fam("button"),
      metaTags: document.querySelectorAll(".chip, .card-meta, .card-field").length,
      strongFont: fam(".doc-body strong, .sk-readout b"),
      strongWeight: (() => {
        const s = document.querySelector(".doc-body strong, .sk-readout b");
        return s ? getComputedStyle(s).fontWeight : null;
      })(),
      proseFont: fam(".hero-sub, .doc-intro p, .now-lede"),
      ghMark: !!document.querySelector(".app-footer a[aria-label='Foundation on GitHub'] .gh-mark path"),
      ghLabel: document.querySelector(".app-footer a[aria-label='Foundation on GitHub']")?.getAttribute("aria-label"),
      footerText: document.querySelector(".app-footer span")?.textContent,
      wipTags: document.querySelectorAll(".wip-tag").length,
      emDashInChrome: [...document.querySelectorAll("header, footer, nav")].some((el) => /[—–]/.test(el.textContent + (el.title || ""))),
      paper: getComputedStyle(document.body).backgroundColor,
      canvasPaper: canvasPaper(),
      fontFiles: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")).filter((v, i, a) => a.indexOf(v) === i),
    };
  }, { SYNE, SPIN });
}

async function footerProbe(page) {
  return page.evaluate(async () => {
    const a = document.querySelector(".app-footer .foot-human");
    if (!a) return null;
    a.scrollIntoView({ block: "center" });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const r = a.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const hit = (y) => {
      const el = document.elementFromPoint(x, y);
      return !!el && (el === a || a.contains(el));
    };
    const after = getComputedStyle(a, "::after");
    const g = document.querySelector(".footer-gh").getBoundingClientRect();
    const gEl = document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2);
    return {
      href: a.getAttribute("href"),
      text: a.textContent,
      title: a.title,
      h: r.height,
      hitH: r.height - parseFloat(after.top) - parseFloat(after.bottom),
      up: hit(r.top - 12),
      down: hit(r.bottom + 12),
      far: hit(r.top - 24),
      ghCenter: !!gEl && (gEl.classList.contains("gh-mark") || gEl.classList.contains("footer-gh")),
      deco: getComputedStyle(a).textDecorationLine,
      color: getComputedStyle(a).color,
      font: getComputedStyle(a).fontFamily.split(",")[0].replace(/"/g, ""),
      ghBox: [g.width, g.height],
    };
  });
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(2200);
  let r = await probe(page);
  check(`home-${W} fonts loaded`, r.syneLoaded && r.spinnakerLoaded, r.fontFiles.join("+"));
  check(`home-${W} body is Spinnaker / h1 is Syne 800`, r.bodyFont === SPIN && r.h1Font === SYNE && r.h1Weight === "800");
  check(`home-${W} no status chip or field label on the cards`, r.metaTags === 0, String(r.metaTags));
  check(`home-${W} prose voice is Spinnaker`, r.proseFont === SPIN);
  check(`home-${W} GitHub mark present`, r.ghMark && r.ghLabel === "Foundation on GitHub");
  check(`home-${W} footer copy without Friday`, r.footerText === "made by a machine · reviewed by a human", r.footerText);
  const f = await footerProbe(page);
  check(`home-${W} footer links the human to the portfolio`, !!f && f.href === "https://colmeio.github.io/" && f.text === "a human" && f.title === "Daniel Colmenares", f ? `${f.href} ${f.text} ${f.title}` : "missing");
  check(`home-${W} footer link is Spinnaker, ink-soft, underlined`, !!f && f.font === SPIN && f.color === "rgb(71, 75, 102)" && f.deco === "underline", f ? `${f.font}/${f.color}/${f.deco}` : "missing");
  check(`home-${W} footer link hit box >= 44 px around an untouched word box`, !!f && f.hitH >= 44 && f.h < 30 && f.up && f.down && !f.far, f ? `hit ${f.hitH.toFixed(1)} box ${f.h.toFixed(1)} up ${f.up} down ${f.down} far ${f.far}` : "missing");
  check(`home-${W} GitHub mark keeps its 44 px box and its own click`, !!f && f.ghBox[0] === 44 && f.ghBox[1] === 44 && f.ghCenter, f ? f.ghBox.join("x") + " center " + f.ghCenter : "missing");
  check(`home-${W} paper is the cool token`, r.paper === "rgb(246, 247, 255)", r.paper);
  check(`home-${W} no em-dash in chrome`, !r.emDashInChrome);
  check(`home-${W} zero console errors`, errors.length === 0, errors.join(" | "));

  for (const [hash, name, wantWip] of [["#/docs", "docs", 0], ["#/now", "now", 0], ["#/sketch/01-epicycles", "sketch", 0]]) {
    const errs = [];
    page.removeAllListeners("console");
    page.removeAllListeners("pageerror");
    page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForTimeout(1800);
    const q = await probe(page);
    check(`${name}-${W} view`, q.view === (name === "sketch" ? "project" : name));
    check(`${name}-${W} wip tags = ${wantWip}`, q.wipTags === wantWip, String(q.wipTags));
    check(`${name}-${W} no status chip or field label`, q.metaTags === 0, String(q.metaTags));
    check(`${name}-${W} fonts loaded`, q.syneLoaded && q.spinnakerLoaded);
    check(`${name}-${W} zero console errors`, errs.length === 0, errs.join(" | "));
    if (name === "sketch") {
      const px = q.canvasPaper.split(",").map(Number);
      const near = Math.abs(px[0] - 246) <= 6 && Math.abs(px[1] - 247) <= 6 && Math.abs(px[2] - 255) <= 6;
      check(`${name}-${W} canvas re-reads the token paper`, near, q.canvasPaper);
      check(`${name}-${W} sidebar voice is Syne`, q.buttonFont === SYNE && q.strongFont === SYNE && Number(q.strongWeight) >= 600, `${q.buttonFont}/${q.strongFont}/${q.strongWeight}`);
    }
    if (name === "docs") {
      check(`${name}-${W} strong voice is Syne 700`, q.strongFont === SYNE && q.strongWeight === "700");
    }
  }
  await page.close();
}

await browser.close();
console.log(fails ? `\n${fails} FAILED` : "\nALL CHECKS PASSED");
process.exit(fails ? 1 : 0);
