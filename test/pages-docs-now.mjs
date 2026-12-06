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
fixtureA.log = JSON.parse(JSON.stringify(snapshot.log));
fixtureA.log[1] = { ...fixtureA.log[1], ts: NOW - 300, by: "creator", model: "glm-5.4", text: "FIXTURE-A the live log landed with fifteen ticks of history behind it, redirected by Daniel." };
fixtureA.queue.push({ id: "FIX-HUMAN", item: "FIXTURE queue row that mentions Daniel", status: "queued", tier: "sketch", lane: "finisher" });
const fixtureB = JSON.parse(JSON.stringify(fixtureA));
fixtureB.ts = NOW + 60;
fixtureB.heartbeat = NOW + 60;
fixtureB.log[1] = { ...fixtureB.log[1], ts: NOW + 60, text: "FIXTURE-B the tick visibly updates the page." };
const fixtureStopped = JSON.parse(JSON.stringify(fixtureA));
fixtureStopped.status = "stopped";
fixtureStopped.heartbeat = NOW - 20000;
const fixtureQuiet = JSON.parse(JSON.stringify(fixtureA));
fixtureQuiet.heartbeat = NOW - 20000;
const fixtureOld = JSON.parse(JSON.stringify(fixtureA));
delete fixtureOld.log;
fixtureOld.queue = fixtureOld.queue.map(({ id, status }) => ({ id, status }));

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
    for (const el of document.querySelectorAll(".toc-link, .log-row, .now-block, .now-strip, .doc-fig, .now-source, .now-queue li, h1, .page-kicker")) {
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

const MONTH_RE = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{2} \d{2}Z$/;
const doneA = fixtureA.queue.length - fixtureA.queue.filter((q) => q.status !== "done").length;
const probeNow = (page) => page.evaluate(() => {
  const vp = { w: innerWidth, h: innerHeight };
  const doc = document.documentElement;
  const rows = [...document.querySelectorAll(".log-row")];
  const rect = (el) => el.getBoundingClientRect();
  const cy = (r) => r.top + r.height / 2;
  const current = document.querySelector('.log-row[data-status="current"]');
  const dot = current?.querySelector(".log-dot");
  const time = current?.querySelector(".log-time");
  const text = current?.querySelector(".log-text");
  const cur = current ? { dot: rect(dot), time: rect(time), text: rect(text) } : null;
  const bad = [];
  for (const el of document.querySelectorAll(".log-row, .now-strip, .now-queue li, .now-block, .now-source, h1, .page-kicker")) {
    const R = el.getBoundingClientRect();
    if (!R.width && !R.height) continue;
    if (R.right > vp.w + 0.5 || R.x < -0.5) bad.push(el.className || el.tagName);
  }
  const timeXs = new Set(rows.map((r) => Math.round(rect(r.querySelector(".log-time")).x)));
  const textXs = new Set(rows.map((r) => Math.round(rect(r.querySelector(".log-text")).x)));
  const after = dot ? getComputedStyle(dot, "::after") : null;
  const log = document.querySelector("#now-log");
  const firstDone = rows.find((r) => r.dataset.status === "done");
  return {
    vp,
    hOverflow: doc.scrollWidth > vp.w + 1,
    clipped: bad.length ? bad : "none",
    rows: rows.length,
    statuses: rows.map((r) => r.dataset.status),
    current: current ? current.querySelector(".log-text").textContent : "",
    currentTime: time ? time.textContent : "",
    next: document.querySelector('.log-row[data-status="next"] .log-text')?.textContent || "",
    nextTime: document.querySelector('.log-row[data-status="next"] .log-time')?.textContent || "",
    firstDone: firstDone ? firstDone.querySelector(".log-text").textContent : "",
    doneTimes: rows.filter((r) => r.dataset.status === "done").map((r) => r.querySelector(".log-time").textContent),
    timeXs: [...timeXs],
    textXs: [...textXs],
    dotTimeGap: cur ? Math.abs(cy(cur.dot) - cy(cur.time)) : -1,
    textBelowTime: cur ? cur.text.top > cur.time.bottom - 2 : null,
    textSameLine: cur ? Math.abs(cur.text.top - cur.time.top) < 6 : null,
    dotAnimation: after ? after.animationName : "",
    dotDuration: after ? after.animationDuration : "",
    dotBg: after ? after.backgroundColor : "",
    dotOpacity: after ? after.opacity : "",
    loopState: log?.dataset.loop || "",
    logDuration: log ? getComputedStyle(log).animationDuration : "",
    monoFont: time ? getComputedStyle(time).fontFamily : "",
    doneColor: firstDone ? getComputedStyle(firstDone.querySelector(".log-text")).color : "",
    currentColor: text ? getComputedStyle(text).color : "",
    currentBg: current ? getComputedStyle(current).backgroundColor : "",
    status: document.querySelector(".now-status")?.textContent?.trim() || "",
    statusState: document.querySelector(".now-status")?.dataset.state || "",
    feed: document.querySelector(".now-feed")?.textContent?.trim() || "",
    beat: document.querySelector(".now-strip")?.textContent?.replace(/\s+/g, " ") || "",
    day: document.querySelector(".now-day")?.textContent || "",
    headerState: document.querySelector(".loop-dot")?.dataset.state || "",
    headerWord: document.querySelector(".loop-dot .loop-word")?.textContent || "",
    queueRows: document.querySelectorAll(".now-queue li").length,
    queueCount: document.querySelector(".now-count")?.textContent || "",
    currentMarked: document.querySelectorAll('.now-queue li[data-current="true"]').length,
    emDash: /[—–]/.test(document.querySelector(".now").textContent),
    tickClass: log?.classList.contains("now-tick") || false,
    sr: document.querySelector("#now-sr")?.textContent || "",
    humanLinks: [...document.querySelectorAll(".log-text a, .log-by a, .q-body a")].map((a) => a.getAttribute("href") + "|" + a.textContent),
    humanFixture: {
      doneRow: !!document.querySelector('.log-row[data-status="done"] .log-text a[href="https://colmeio.github.io/"]'),
      queueRow: !!document.querySelector('.q-body a[href="https://colmeio.github.io/"]'),
    },
    humanLinkStyle: (() => {
      const a = document.querySelector(".log-text a");
      if (!a) return null;
      const cs = getComputedStyle(a);
      return { deco: cs.textDecorationLine, color: cs.color, parentColor: getComputedStyle(a.parentElement).color, mono: cs.fontFamily };
    })(),
    unlinkedHuman: (() => {
      const bad = [];
      const w = document.createTreeWalker(document.querySelector(".now"), NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (n.parentElement.closest("a")) continue;
        if (/\bDaniel\b/.test(n.nodeValue)) bad.push(n.nodeValue.trim().slice(0, 40));
      }
      return bad;
    })(),
    footerHuman: (() => {
      const a = document.querySelector(".app-footer .foot-human");
      return a ? a.getAttribute("href") + "|" + a.textContent : "missing";
    })(),
    source: (() => {
      const src = document.querySelector(".now-source");
      const block = document.querySelector(".now-block");
      if (!src || !block) return null;
      const cs = getComputedStyle(src);
      return {
        gap: +(src.getBoundingClientRect().top - block.getBoundingClientRect().bottom).toFixed(1),
        marginTop: cs.marginTop,
        fontSize: cs.fontSize,
        color: cs.color,
        links: src.querySelectorAll("a").length,
        linkColor: getComputedStyle(src.querySelector("a")).color,
      };
    })(),
  };
});
const MOSS = "rgb(60, 201, 106)";
const EMBER = "rgb(255, 111, 28)";
const INK = "rgb(27, 29, 48)";
const INK_FAINT = "rgb(107, 111, 142)";
const INK_SOFT = "rgb(71, 75, 102)";


{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  watch(page, errors);
  await page.route(RAW, (route) => fulfillJson(route, fixtureA));
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.waitForSelector(".log-row", { timeout: 10000 });
  try {
    await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-A"), null, { timeout: 15000 });
  } catch (e) {
    console.log("DIAG FEED:", await page.evaluate(() => document.querySelector(".now-feed")?.textContent));
    console.log("DIAG LOG:", await page.evaluate(() => document.querySelector("#now-log")?.textContent?.slice(0, 200)));
    console.log("DIAG ERRORS:", errors.join(" | "));
    throw e;
  }
  await page.waitForTimeout(600);
  const m = await probeNow(page);
  m.consoleErrors = errors.length ? errors : "none";
  if (!/running/.test(m.status) || m.statusState !== "running") fail("now-live", "status: " + m.status + "/" + m.statusState);
  if (m.feed !== "live feed") fail("now-live", "feed chip: " + m.feed);
  if (!/heartbeat/.test(m.beat)) fail("now-live", "beat: " + m.beat);
  if (m.rows !== fixtureA.log.length) fail("now-live", "rows " + m.rows + " != " + fixtureA.log.length);
  if (m.statuses[0] !== "current" || m.statuses.at(-1) !== "next") fail("now-live", "order: " + m.statuses.join(","));
  if (m.statuses.filter((s) => s === "done").length !== 15) fail("now-live", "done rows != 15");
  if (!m.current.includes("Pentagram") || m.currentTime !== "now") fail("now-live", "current: " + m.currentTime + " " + m.current);
  if (!m.next.includes("#/now redesign") || m.nextTime !== "next") fail("now-live", "next: " + m.nextTime + " " + m.next);
  if (!m.firstDone.includes("FIXTURE-A")) fail("now-live", "first done: " + m.firstDone);
  if (!m.doneTimes.every((t) => MONTH_RE.test(t))) fail("now-live", "done stamps: " + m.doneTimes.slice(0, 3).join(" | "));
  if (m.timeXs.length !== 1 || m.textXs.length !== 1) fail("now-live", "columns misaligned: time " + m.timeXs + " text " + m.textXs);
  if (m.dotTimeGap > 6) fail("now-live", "dot/time vertical gap " + m.dotTimeGap);
  if (m.textBelowTime !== true) fail("now-live", "390: text should sit on its own line under the head");
  if (m.loopState !== "running" || m.dotAnimation !== "log-blink" || m.dotBg !== MOSS) fail("now-live", "current dot: " + m.loopState + "/" + m.dotAnimation + "/" + m.dotBg);
  if (!/mono/i.test(m.monoFont)) fail("now-live", "log not monospace: " + m.monoFont);
  if (m.doneColor !== INK_FAINT || m.currentColor !== INK) fail("now-live", "colors done " + m.doneColor + " current " + m.currentColor);
  if (m.queueRows !== fixtureA.queue.filter((q) => q.status !== "done").length) fail("now-live", "queue rows " + m.queueRows);
  if (m.queueCount !== `${doneA} of ${fixtureA.queue.length} done`) fail("now-live", "queue count: " + m.queueCount);
  if (m.currentMarked !== 1) fail("now-live", "current queue mark " + m.currentMarked);
  if (m.headerState !== "running" || m.headerWord !== "running") fail("now-live", "dot: " + m.headerState + "/" + m.headerWord);
  if (m.day.length < 5) fail("now-live", "day missing: " + m.day);
  if (m.emDash) fail("now-live", "em-dash on the page");
  if (m.hOverflow) fail("now-live", "horizontal overflow");
  if (m.clipped !== "none") fail("now-live", "clipped: " + m.clipped);
  if (m.tickClass) fail("now-live", "flash class on first paint");
  if (m.humanLinks.length < 2 || !m.humanLinks.every((l) => l === "https://colmeio.github.io/|Daniel")) fail("now-live", "human links: " + m.humanLinks.join(" ; "));
  if (!m.humanFixture || !m.humanFixture.doneRow || !m.humanFixture.queueRow) fail("now-live", "fixture human links: " + JSON.stringify(m.humanFixture));
  if (m.unlinkedHuman.length) fail("now-live", "unlinked Daniel on the page: " + m.unlinkedHuman.join(" ; "));
  if (!m.humanLinkStyle || m.humanLinkStyle.deco !== "underline" || m.humanLinkStyle.color !== m.humanLinkStyle.parentColor || !/mono/i.test(m.humanLinkStyle.mono)) fail("now-live", "human link style: " + JSON.stringify(m.humanLinkStyle));
  if (m.footerHuman !== "https://colmeio.github.io/|a human") fail("now-live", "footer human link: " + m.footerHuman);
  if (!m.source || m.source.marginTop !== "48px" || m.source.fontSize !== "14px" || m.source.color !== INK_FAINT || m.source.gap < 44)
    fail("now-live", "footnote under the queue: " + JSON.stringify(m.source));
  if (m.source && (m.source.links !== 3 || m.source.linkColor !== INK_SOFT)) fail("now-live", "footnote links: " + JSON.stringify(m.source));
  if (m.consoleErrors !== "none") fail("now-live", "console: " + errors.join(" | "));
  report["now-live"] = m;
  await page.screenshot({ path: outDir + "/now-390.png", fullPage: true });

  await page.unroute(RAW);
  await page.route(RAW, (route) => fulfillJson(route, fixtureB));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  try {
    await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-B"), null, { timeout: 15000 });
  } catch (e) {
    console.log("DIAG-B LOG:", await page.evaluate(() => document.querySelector("#now-log")?.textContent?.slice(0, 200)));
    console.log("DIAG-B ERRORS:", errors.join(" | "));
    throw e;
  }
  const b = await probeNow(page);
  if (!b.firstDone.includes("FIXTURE-B")) fail("now-update", "log after update: " + b.firstDone);
  if (!b.tickClass) fail("now-update", "flash did not fire on a changed log");
  if (!b.sr.startsWith("Log updated:")) fail("now-update", "live region silent: " + b.sr);
  if (b.rows !== fixtureB.log.length) fail("now-update", "rows after update " + b.rows);
  if (b.headerState !== "running") fail("now-update", "dot state after update: " + b.headerState);
  report["now-update"] = { firstDone: b.firstDone, tickClass: b.tickClass, sr: b.sr, dotState: b.headerState };

  await page.unroute(RAW);
  await page.route(RAW, (route) => route.abort());
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".log-row", { timeout: 10000 });
  await page.waitForFunction(
    () => document.querySelector(".now-feed")?.textContent?.includes("snapshot"),
    null,
    { timeout: 15000 }
  ).catch(async (e) => {
    console.log("DIAG-F FEED:", await page.evaluate(() => document.querySelector(".now-feed")?.textContent));
    throw e;
  });
  const f = await probeNow(page);
  if (!f.feed.includes("as of last deploy")) fail("now-fallback", "feed chip: " + f.feed);
  if (f.rows !== snapshot.log.length) fail("now-fallback", "snapshot rows " + f.rows + " != " + snapshot.log.length);
  if (!f.current || f.currentTime !== "now") fail("now-fallback", "snapshot current: " + f.currentTime + " " + f.current);
  if (f.emDash) fail("now-fallback", "em-dash in fallback");
  const appErrors = errors.filter((e) => !e.includes("net::ERR_FAILED"));
  if (appErrors.length) fail("now-fallback", "console: " + appErrors.join(" | "));
  if (!errors.some((e) => e.includes("net::ERR_FAILED"))) fail("now-fallback", "expected fetch failure did not occur");
  report["now-fallback"] = { feed: f.feed, rows: f.rows, current: f.current };

  await page.unroute(RAW);
  await page.route(RAW, (route) => fulfillJson(route, fixtureStopped));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(
    () => (document.querySelector(".now-status")?.textContent || "").includes("stopped"),
    null,
    { timeout: 15000 }
  );
  const s = await probeNow(page);
  if (s.statusState !== "stopped" || s.headerState !== "stopped" || s.headerWord !== "stopped") fail("now-stopped", "stopped state: " + s.statusState + "/" + s.headerState);
  if (s.loopState !== "stopped" || s.dotAnimation !== "none" || s.dotBg !== EMBER) fail("now-stopped", "stopped dot: " + s.loopState + "/" + s.dotAnimation + "/" + s.dotBg);
  report["now-stopped"] = { loopState: s.loopState, dotAnimation: s.dotAnimation, dotBg: s.dotBg };

  await page.unroute(RAW);
  await page.route(RAW, (route) => fulfillJson(route, fixtureQuiet));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(
    () => (document.querySelector(".now-status")?.textContent || "").includes("quiet"),
    null,
    { timeout: 15000 }
  );
  const q = await probeNow(page);
  if (q.statusState !== "quiet" || q.loopState !== "quiet") fail("now-quiet", "quiet state: " + q.statusState + "/" + q.loopState);
  if (q.dotAnimation !== "none" || Math.abs(parseFloat(q.dotOpacity) - 0.4) > 0.01) fail("now-quiet", "quiet dot: " + q.dotAnimation + "/" + q.dotOpacity);
  report["now-quiet"] = { loopState: q.loopState, dotAnimation: q.dotAnimation, dotOpacity: q.dotOpacity };

  await page.unroute(RAW);
  await page.route(RAW, (route) => fulfillJson(route, fixtureOld));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelectorAll(".log-row").length > 0, null, { timeout: 15000 });
  await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-A"), null, { timeout: 15000 });
  const o = await probeNow(page);
  if (o.rows !== 3 || o.statuses.join(",") !== "done,current,next") fail("now-old-shape", "synthesized log: " + o.statuses.join(","));
  if (o.current !== "P7.4" || o.next !== "P8.1") fail("now-old-shape", "synthesized tasks: " + o.current + " / " + o.next);
  if (!o.firstDone.includes("FIXTURE-A")) fail("now-old-shape", "synthesized done: " + o.firstDone);
  report["now-old-shape"] = { statuses: o.statuses, current: o.current, next: o.next };
  await page.close();
}

for (const W of [320, 1440]) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const errors = [];
  watch(page, errors);
  await page.route(RAW, (route) => fulfillJson(route, fixtureA));
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-A"), null, { timeout: 15000 });
  await page.waitForTimeout(1400);
  const m = await probeNow(page);
  const key = "now-layout-" + W;
  m.consoleErrors = errors.length ? errors : "none";
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, "clipped: " + m.clipped);
  if (m.timeXs.length !== 1 || m.textXs.length !== 1) fail(key, "columns misaligned: " + m.timeXs + " / " + m.textXs);
  if (m.dotTimeGap > 6) fail(key, "dot/time gap " + m.dotTimeGap);
  if (W === 320 && m.textBelowTime !== true) fail(key, "320: text should wrap under the head");
  if (W === 1440 && m.textSameLine !== true) fail(key, "text should share the head line");
  const wantTop = W === 320 ? "48px" : "32px";
  const wantGap = W === 320 ? 44 : 31;
  if (!m.source || m.source.marginTop !== wantTop || m.source.gap < wantGap) fail(key, "footnote under the queue: " + JSON.stringify(m.source));
  if (m.consoleErrors !== "none") fail(key, "console: " + errors.join(" | "));
  report[key] = { vp: m.vp, rows: m.rows, timeX: m.timeXs, textX: m.textXs, dotTimeGap: m.dotTimeGap, textSameLine: m.textSameLine, textBelowTime: m.textBelowTime, source: m.source };
  await page.screenshot({ path: outDir + "/now-" + W + ".png", fullPage: W === 1440 });
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  watch(page, errors);
  await page.route(RAW, (route) => fulfillJson(route, fixtureA));
  await page.goto(base + "#/now", { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.body.innerText.includes("FIXTURE-A"), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const m = await probeNow(page);
  if (parseFloat(m.dotDuration) > 0.001) fail("now-reduced", "blink not reduced: " + m.dotDuration);
  if (parseFloat(m.logDuration) > 0.001) fail("now-reduced", "entrance not reduced: " + m.logDuration);
  if (m.dotBg !== MOSS || m.loopState !== "running") fail("now-reduced", "dot should stay solid moss: " + m.dotBg);
  if (!m.source || m.source.gap < 44) fail("now-reduced", "footnote gap at rest: " + JSON.stringify(m.source));
  if (errors.length) fail("now-reduced", "console: " + errors.join(" | "));
  report["now-reduced"] = { dotDuration: m.dotDuration, logDuration: m.logDuration, dotBg: m.dotBg, source: m.source };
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

