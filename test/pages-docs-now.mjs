import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const widths = process.argv[2] ? process.argv[2].split(",").map(Number) : [390, 320, 1440];
const RAW = "https://raw.githubusercontent.com/**";

const snapshot = JSON.parse(readFileSync("src/live/snapshot.json", "utf8"));
const CARDS = (readFileSync("src/sketches/registry.js", "utf8").match(/^\s+id: "/gm) || []).length;
const NOW = Math.floor(Date.now() / 1000);
const fixtureA = JSON.parse(
  JSON.stringify({ ...snapshot, status: "running", ts: NOW, heartbeat: NOW - 300, phase: "3-docs" })
);
fixtureA.last_tick = { ts: NOW - 300, by: "creator", model: "glm-5.4", summary: "FIXTURE-A P3 docs pages shipped." };
const fixtureB = JSON.parse(JSON.stringify(fixtureA));
fixtureB.ts = NOW + 60;
fixtureB.heartbeat = NOW + 60;
fixtureB.last_tick = { ts: NOW + 60, by: "creator", model: "glm-5.4", summary: "FIXTURE-B the tick visibly updates the page." };
const fixtureStopped = JSON.parse(JSON.stringify(fixtureA));
fixtureStopped.status = "stopped";
fixtureStopped.heartbeat = NOW - 20000;

const report = {};
const failures = [];
const fail = (key, msg) => failures.push(key + ": " + msg);

const CORS = { "access-control-allow-origin": "*" };
const fulfillJson = (route, data) => route.fulfill({ json: data, headers: CORS });

const browser = await chromium.launch({
  executablePath: exe,
  args: ["--no-sandbox"],
});

function watch(page, errors) {
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + String(e)));
}

function layoutChecks(page) {
  return page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const doc = document.documentElement;
    const bad = [];
    for (const el of document.querySelectorAll(".toc-link, .now-card, .now-strip, .doc-fig, .now-source, .now-queue li, h1, .page-kicker")) {
      const R = el.getBoundingClientRect();
      if (R.width === 0 && R.height === 0) continue;
      if (R.right > vp.w + 0.5 || R.x < -0.5) bad.push(el.className || el.tagName);
    }
    const buttons = [...document.querySelectorAll(".toc-link")];
    const small = buttons.filter((b) => b.getBoundingClientRect().height < 43.5).map(() => "toc-link");
    return {
      vp,
      hOverflow: doc.scrollWidth > vp.w + 1,
      clipped: bad.length ? bad : "none",
      smallTargets: small.length ? small : "none",
      tocButtons: buttons.length,
      svgCount: document.querySelectorAll(".doc-fig svg").length,
      h2Count: document.querySelectorAll(".doc-section h2").length,
    };
  });
}

async function openDocs(page, errors) {
  watch(page, errors);
  await page.goto(base + "#/docs", { waitUntil: "networkidle" });
  await page.waitForSelector(".doc-section", { timeout: 10000 });
  await page.waitForSelector(".toc-link", { timeout: 10000 });
  await page.waitForTimeout(1600);
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const errors = [];
  const key = "docs-" + W;
  await openDocs(page, errors);
  const m = await layoutChecks(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.title = await page.title();
  m.hash = await page.evaluate(() => location.hash);
  if (m.h2Count !== 11) fail(key, "h2 count " + m.h2Count + " != 11");
  if (m.tocButtons !== 11) fail(key, "toc buttons " + m.tocButtons + " != 11");
  if (m.svgCount !== 4) fail(key, "svg count " + m.svgCount + " != 4");
  if (m.consoleErrors !== "none") fail(key, "console: " + errors.join(" | "));
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, "clipped: " + m.clipped);
  if (m.smallTargets !== "none") fail(key, "touch targets < 44px");
  if (m.hash !== "#/docs") fail(key, "hash changed: " + m.hash);
  const firstSectionTop = await page.evaluate(() => {
    const s = document.querySelector(".doc-section");
    return s ? s.getBoundingClientRect().top : -1;
  });
  if (firstSectionTop < -1 || firstSectionTop > 1700) fail(key, "first section top " + firstSectionTop);
  if (W === 390) {
    await page.screenshot({ path: outDir + "/docs-390.png", fullPage: false });
    const clicked = await page.evaluate(() => {
      const btn = document.querySelectorAll(".toc-link")[4];
      btn.click();
      return btn.dataset.target;
    });
    await page.waitForTimeout(1400);
    const targetTop = await page.evaluate((id) => {
      const s = document.querySelector("#" + CSS.escape(id));
      return s ? s.getBoundingClientRect().top : -999;
    }, clicked);
    if (targetTop < -2 || targetTop > 120) fail(key, "toc scroll did not land: top " + targetTop);
    const hashAfter = await page.evaluate(() => location.hash);
    if (hashAfter !== "#/docs") fail(key, "toc click changed route: " + hashAfter);
    const active = await page.evaluate(() => document.querySelectorAll(".toc-link.active").length);
    if (active !== 1) fail(key, "scroll-spy active links " + active + " != 1");
    const animated = await page.evaluate(() => {
      const el = document.querySelector(".doc-head");
      return getComputedStyle(el).animationName;
    });
    if (animated !== "rise") fail(key, "entrance animation missing: " + animated);
    const penRuns = await page.evaluate(() => {
      const el = document.querySelector(".doc-rule i");
      return el ? getComputedStyle(el).animationName : "none";
    });
    if (penRuns !== "pen") fail(key, "ambient pen animation missing");
  }
  report[key] = m;
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  watch(page, errors);
  await page.goto(base + "#/docs", { waitUntil: "networkidle" });
  await page.waitForSelector(".doc-section", { timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const el = document.querySelector(".doc-head");
    return { duration: getComputedStyle(el).animationDuration, name: getComputedStyle(el).animationName };
  });
  if (parseFloat(m.duration) > 0.001) fail("docs-reduced", "entrance not reduced: " + m.duration);
  if (errors.length) fail("docs-reduced", "console: " + errors.join(" | "));
  report["docs-reduced"] = m;
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  watch(page, errors);
  await page.route(RAW, (route) => fulfillJson(route, fixtureA));
  page.on("request", (r) => { if (r.url().includes("raw.githubusercontent")) console.log("REQ", r.url()); });
  page.on("response", (r) => { if (r.url().includes("raw.githubusercontent")) console.log("RES", r.status()); });
  page.on("requestfailed", (r) => { if (r.url().includes("raw.githubusercontent")) console.log("REQFAIL", r.failure()?.errorText); });
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.waitForSelector(".now-card", { timeout: 10000 });
  try {
    await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-A"), null, { timeout: 15000 });
  } catch (e) {
    console.log("DIAG FEED:", await page.evaluate(() => document.querySelector(".now-feed")?.textContent));
    console.log("DIAG SUMMARY:", await page.evaluate(() => document.querySelector(".now-summary")?.textContent?.slice(0, 90)));
    console.log("DIAG ERRORS:", errors.join(" | "));
    throw e;
  }
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const dot = document.querySelector(".loop-dot");
    return {
      status: document.querySelector(".now-status")?.textContent?.trim() || "",
      feed: document.querySelector(".now-feed")?.textContent?.trim() || "",
      beat: document.querySelector(".now-strip")?.textContent?.replace(/\s+/g, " ") || "",
      phase: document.querySelector(".now-big")?.textContent || "",
      queue: document.querySelectorAll(".now-queue li").length,
      summary: document.querySelector(".now-summary")?.textContent || "",
      headerState: dot?.dataset.state || "",
      headerWord: dot?.querySelector(".loop-word")?.textContent || "",
      day: document.querySelector(".now-day")?.textContent || "",
    };
  });
  m.consoleErrors = errors.length ? errors : "none";
  if (!/running/.test(m.status)) fail("now-live", "status: " + m.status);
  if (m.feed !== "live feed") fail("now-live", "feed chip: " + m.feed);
  if (!/heartbeat/.test(m.beat)) fail("now-live", "beat: " + m.beat);
  if (m.phase !== "3-docs") fail("now-live", "phase: " + m.phase);
  if (m.queue !== snapshot.queue.length) fail("now-live", "queue items " + m.queue + " != " + snapshot.queue.length);
  if (!m.summary.includes("FIXTURE-A")) fail("now-live", "summary: " + m.summary);
  if (m.headerState !== "running" || m.headerWord !== "running") fail("now-live", "dot: " + m.headerState + "/" + m.headerWord);
  if (m.day.length < 5) fail("now-live", "day missing: " + m.day);
  if (m.consoleErrors !== "none") fail("now-live", "console: " + errors.join(" | "));
  report["now-live"] = m;

  await page.unroute(RAW);
  await page.route(RAW, (route) => fulfillJson(route, fixtureB));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  try {
    await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-B"), null, { timeout: 15000 });
  } catch (e) {
    console.log("DIAG-B SUMMARY:", await page.evaluate(() => document.querySelector(".now-summary")?.textContent?.slice(0, 90)));
    console.log("DIAG-B ERRORS:", errors.join(" | "));
    throw e;
  }
  const b = await page.evaluate(() => ({
    summary: document.querySelector(".now-summary")?.textContent || "",
    dotState: document.querySelector(".loop-dot")?.dataset.state || "",
  }));
  if (!b.summary.includes("FIXTURE-B")) fail("now-update", "summary after update: " + b.summary);
  if (b.dotState !== "running") fail("now-update", "dot state after update: " + b.dotState);
  report["now-update"] = b;

  await page.unroute(RAW);
  await page.route(RAW, (route) => route.abort());
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".now-card", { timeout: 10000 });
  await page.waitForFunction(
    () => document.querySelector(".now-feed")?.textContent?.includes("snapshot"),
    null,
    { timeout: 15000 }
  ).catch(async (e) => {
    console.log("DIAG-F FEED:", await page.evaluate(() => document.querySelector(".now-feed")?.textContent));
    console.log("DIAG-F SUMMARY:", await page.evaluate(() => document.querySelector(".now-summary")?.textContent?.slice(0, 90)));
    console.log("DIAG-F NAV:", await page.evaluate(() => performance.getEntriesByType("navigation").map((n) => n.type).join(",")));
    throw e;
  });
  const f = await page.evaluate(() => ({
    feed: document.querySelector(".now-feed")?.textContent?.trim() || "",
    summary: document.querySelector(".now-summary")?.textContent || "",
  }));
  if (!f.feed.includes("as of last deploy")) fail("now-fallback", "feed chip: " + f.feed);
  if (!f.summary || f.summary.length < 20) fail("now-fallback", "snapshot summary missing: " + f.summary);
  const appErrors = errors.filter((e) => !e.includes("net::ERR_FAILED"));
  if (appErrors.length) fail("now-fallback", "console: " + appErrors.join(" | "));
  if (!errors.some((e) => e.includes("net::ERR_FAILED"))) fail("now-fallback", "expected fetch failure did not occur");
  report["now-fallback"] = f;

  await page.unroute(RAW);
  await page.route(RAW, (route) => fulfillJson(route, fixtureStopped));
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(
    () => (document.querySelector(".now-status")?.textContent || "").includes("stopped"),
    null,
    { timeout: 15000 }
  );
  const s = await page.evaluate(() => ({
    status: document.querySelector(".now-status")?.dataset.state || "",
    word: document.querySelector(".loop-word")?.textContent || "",
  }));
  if (s.status !== "stopped" || s.word !== "stopped") fail("now-stopped", "stopped state: " + s.status + "/" + s.word);
  report["now-stopped"] = s;
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  watch(page, errors);
  await page.route(RAW, (route) => fulfillJson(route, fixtureA));
  await page.goto(base + "#/", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const m = await page.evaluate(() => ({
    dotState: document.querySelector(".loop-dot")?.dataset.state || "",
    word: document.querySelector(".loop-word")?.textContent || "",
    cards: document.querySelectorAll(".card").length,
  }));
  if (m.dotState !== "running" || m.word !== "running") fail("gallery-dot", "dot: " + m.dotState + "/" + m.word);
  if (m.cards !== CARDS) fail("gallery-dot", "cards " + m.cards + " != " + CARDS);
  if (errors.length) fail("gallery-dot", "console: " + errors.join(" | "));
  report["gallery-dot"] = m;
  await page.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 2));
console.log("pages-docs-now:", failures.length ? failures.length + " FAILURES" : "ALL CHECKS PASSED");
if (failures.length) {
  for (const f of failures) console.log("FAIL:", f);
  process.exit(1);
}
