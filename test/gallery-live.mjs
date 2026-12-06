import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const widths = process.argv[2] ? process.argv[2].split(",").map(Number) : [390, 320, 1440];

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const report = {};
let fails = 0;
let passes = 0;
const ok = (k, m) => {
  passes++;
  report[k] = report[k] || [];
  report[k].push(m);
};
const bad = (k, m) => {
  fails++;
  console.log("FAIL " + k + ": " + m);
};

function collect(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

const inkPixels = (canvas) =>
  canvas.evaluate((c) => {
    const ctx = c.getContext("2d");
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    return n;
  });

const canvasCount = (page) => page.evaluate(() => document.querySelectorAll(".sk-canvas").length);

const snap = (page, id) => page.evaluate((id) => document.querySelector(`.room-stage[data-id="${id}"] canvas.sk-canvas`)?.toDataURL() || "", id);

async function layout(page, W, errors, tag) {
  const m = await page.evaluate(() => {
    const doc = document.documentElement;
    const title = document.querySelector(".hero-title");
    const T = title.getBoundingClientRect();
    const lines = [...document.querySelectorAll(".hero-line")].map((l) => {
      const range = document.createRange();
      range.selectNodeContents(l);
      const rects = [...range.getClientRects()];
      const right = Math.max(...rects.map((r) => r.right));
      return { w: Math.round(Math.max(...rects.map((r) => r.width))), right: Math.round(right), over: right > T.right + 1 };
    });
    const rooms = [...document.querySelectorAll(".card.room")].map((r) => {
      const t = r.querySelector(".room-title");
      const stage = r.querySelector(".room-stage");
      const R = stage.getBoundingClientRect();
      return {
        id: stage.dataset.id,
        title: t.textContent,
        overflow: t.scrollWidth > t.clientWidth + 1,
        stageW: Math.round(R.width),
        stageH: Math.round(R.height),
        enter: r.querySelector(".room-enter").getAttribute("href"),
        labelFirst: r.firstElementChild.classList.contains("room-label"),
      };
    });
    const anims = ["hero-kicker", "hero-title", "hero-sub"].map((c) => {
      const a = document.querySelector("." + c).getAnimations()[0];
      return a ? { c, delay: a.effect.getTiming().delay, dur: a.effect.getTiming().duration } : { c, none: true };
    });
    return {
      vp: { w: innerWidth, h: innerHeight },
      hOverflow: doc.scrollWidth > innerWidth + 1,
      rooms,
      lines,
      atlas: document.querySelectorAll(".atlas-link").length,
      view: document.getElementById("view").dataset.view,
      anims,
      heroTitleFont: getComputedStyle(title).fontFamily.split(",")[0],
      scrollTimeline: CSS.supports("animation-timeline: view()"),
    };
  });
  if (errors.length) bad("layout-" + tag, "console: " + errors.join(" | "));
  if (m.hOverflow) bad("layout-" + tag, W + " horizontal overflow " + m.view);
  if (m.rooms.length !== 6) bad("layout-" + tag, "rooms " + m.rooms.length);
  if (m.atlas !== 6) bad("layout-" + tag, "atlas links " + m.atlas);
  for (const l of m.lines) if (l.over) bad("layout-" + tag, W + " hero line overflow " + JSON.stringify(l));
  for (const r of m.rooms) {
    if (r.overflow) bad("layout-" + tag, W + " title clipped: " + r.title);
    if (r.enter !== "#/sketch/" + r.id) bad("layout-" + tag, "enter href " + r.enter);
    if (!r.labelFirst) bad("layout-" + tag, "label not first in " + r.id);
    if (r.stageW < 200) bad("layout-" + tag, W + " stage too narrow " + r.id + " " + r.stageW);
  }
  const t = m.anims.find((a) => a.c === "hero-title");
  if (!t || t.none) bad("layout-" + tag, "hero title has no entrance animation");
  else if (tag === "reduced-390" ? t.delay !== 0 : t.delay !== 120 || t.dur !== 600) bad("layout-" + tag, "hero title timing " + JSON.stringify(t));
  if (!/Syne/.test(m.heroTitleFont)) bad("layout-" + tag, "title font " + m.heroTitleFont);
  ok("layout-" + tag, W + " " + m.rooms.map((r) => r.stageW + "x" + r.stageH).join(" ") + " lines " + m.lines.map((l) => l.w).join("/") + " view-timeline " + m.scrollTimeline);
  return m;
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const errors = collect(page);
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(2700);
  await layout(page, W, errors, W);
  const pen = await page.$(".hero-pen");
  const box = await pen.boundingBox();
  const ink = await inkPixels(pen);
  if (!box || box.width < 50 || box.height < 8) bad("pen-" + W, "box " + JSON.stringify(box));
  if (ink < 300) bad("pen-" + W, "ink pixels " + ink);
  ok("pen-" + W, "box " + Math.round(box.width) + "x" + Math.round(box.height) + " ink px " + ink);
  await page.screenshot({ path: `${outDir}/gallery-${W}.png`, fullPage: W === 1440 });

  await page.evaluate(() => document.getElementById("room-01-epicycles").scrollIntoView({ block: "center" }));
  await page.waitForTimeout(2600);
  const live1 = await page.evaluate(() => {
    const s = document.querySelector('.room-stage[data-id="01-epicycles"]');
    return { live: s.classList.contains("live"), canvases: document.querySelectorAll(".sk-canvas").length, bar: getComputedStyle(s.querySelector(".sk-bar")).display };
  });
  if (!live1.live || live1.canvases < 1) bad("mount-" + W, "room 1 not live " + JSON.stringify(live1));
  if (live1.canvases > 2) bad("mount-" + W, "too many canvases " + live1.canvases);
  if (live1.bar !== "none") bad("mount-" + W, "bar visible in room");
  ok("mount-" + W, "room 1 live, canvases in DOM " + live1.canvases);
  const a = await snap(page, "01-epicycles");
  await page.waitForTimeout(400);
  const b = await snap(page, "01-epicycles");
  if (!a || a === b) bad("live-" + W, "canvas not animating");
  else ok("live-" + W, "canvas frames differ (" + a.length + " vs " + b.length + " b64 chars)");

  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  const y0 = await page.evaluate(() => scrollY);
  await page.keyboard.press("Space");
  await page.waitForTimeout(500);
  const y1 = await page.evaluate(() => scrollY);
  if (Math.abs(y1 - y0) < 40) bad("keys-" + W, "space did not scroll (" + y0 + " -> " + y1 + ")");
  else ok("keys-" + W, "space scrolls the page with a live room (guard holds)");

  await page.evaluate(() => document.getElementById("room-05-turing").scrollIntoView({ block: "center" }));
  await page.waitForTimeout(2600);
  const live5 = await page.evaluate(() => ({
    five: document.querySelector('.room-stage[data-id="05-turing"]').classList.contains("live"),
    one: !!document.querySelector('.room-stage[data-id="01-epicycles"] .sk-canvas'),
    two: !!document.querySelector('.room-stage[data-id="02-laplace"] .sk-canvas'),
    canvases: document.querySelectorAll(".sk-canvas").length,
  }));
  if (!live5.five) bad("unmount-" + W, "room 5 not live");
  if (live5.one || live5.two) bad("unmount-" + W, "rooms 1/2 still mounted " + JSON.stringify(live5));
  if (live5.canvases > 2) bad("unmount-" + W, "too many canvases " + live5.canvases);
  ok("unmount-" + W, "room 5 live, 1/2 disposed, canvases " + live5.canvases);

  await page.evaluate(() => document.getElementById("room-06-chladni").scrollIntoView({ block: "center" }));
  await page.waitForTimeout(2600);
  const live6 = await page.evaluate(() => ({
    six: document.querySelector('.room-stage[data-id="06-chladni"]').classList.contains("live"),
    five: !!document.querySelector('.room-stage[data-id="05-turing"] .sk-canvas'),
    four: !!document.querySelector('.room-stage[data-id="04-ulam"] .sk-canvas'),
    canvases: document.querySelectorAll(".sk-canvas").length,
    accent: document.getElementById("room-06-chladni").dataset.accent,
  }));
  if (!live6.six) bad("unmount-" + W, "room 6 not live");
  if (live6.four) bad("unmount-" + W, "room 4 still mounted " + JSON.stringify(live6));
  if (live6.canvases > 2) bad("unmount-" + W, "too many canvases at room 6 " + live6.canvases);
  if (live6.accent !== "cobalt") bad("unmount-" + W, "room 6 accent " + live6.accent);
  ok("unmount-" + W, "room 6 live, room 4 disposed, neighbour 5 " + (live6.five ? "live" : "disposed") + ", canvases " + live6.canvases + ", accent " + live6.accent);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  const hash0 = await page.evaluate(() => location.hash);
  await page.click('.atlas-link[data-room="room-03-voronoi"]');
  await page.waitForTimeout(1200);
  const nav = await page.evaluate(() => ({
    hash: location.hash,
    top: Math.round(document.getElementById("room-03-voronoi").getBoundingClientRect().top),
    view: document.getElementById("view").dataset.view,
  }));
  if (nav.hash !== hash0 || nav.view !== "gallery") bad("atlas-" + W, "navigated away " + JSON.stringify(nav));
  else if (nav.top < -4 || nav.top > 600) bad("atlas-" + W, "room 3 not scrolled into view, top " + nav.top);
  else ok("atlas-" + W, "scrolled to room 3 (top " + nav.top + "), hash intact");

  await page.evaluate(() => {
    location.hash = "#/docs";
  });
  await page.waitForTimeout(1400);
  const after = await page.evaluate(() => ({
    canvases: document.querySelectorAll(".sk-canvas").length,
    rooms: document.querySelectorAll(".room").length,
    view: document.getElementById("view").dataset.view,
  }));
  if (after.canvases || after.rooms || after.view !== "docs") bad("cleanup-" + W, JSON.stringify(after));
  else ok("cleanup-" + W, "route change disposes rooms, guard and pen");
  if (errors.length) bad("console-" + W, errors.join(" | "));
  else ok("console-" + W, "zero errors across the whole run");
  await page.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = collect(page);
  await page.goto(base, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await layout(page, "rm", errors, "reduced-390");
  const ink = await inkPixels(await page.$(".hero-pen"));
  if (ink < 300) bad("reduced", "static underline missing, ink " + ink);
  const op = await page.evaluate(() => [...document.querySelectorAll(".hero-title, .hero-sub, .atlas")].map((e) => getComputedStyle(e).opacity));
  if (op.some((o) => o !== "1")) bad("reduced", "hero hidden under reduced motion " + op);
  await page.evaluate(() => document.getElementById("room-02-laplace").scrollIntoView({ block: "center" }));
  await page.waitForTimeout(2000);
  const rm = await page.evaluate(() => ({
    live: document.querySelector('.room-stage[data-id="02-laplace"]').classList.contains("live"),
    hidden: [...document.querySelectorAll(".room-label > *")].some((e) => getComputedStyle(e).opacity !== "1"),
    anims: document.querySelector(".room-title").getAnimations().length,
  }));
  if (!rm.live) bad("reduced", "room 2 not mounted under reduced motion");
  if (rm.hidden) bad("reduced", "a label child is hidden under reduced motion");
  if (rm.anims) bad("reduced", "scroll-driven animation registered under reduced motion");
  ok("reduced", "static pen ink " + ink + ", room 2 live, no label animations");
  if (errors.length) bad("console-reduced", errors.join(" | "));
  await page.close();
  await ctx.close();
}

await browser.close();
report.summary = { passes, fails };
console.log(JSON.stringify(report, null, 1));
process.exit(fails ? 1 : 0);
