import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const widths = [320, 360, 390, 480, 1440];
const routes = ["#/", "#/docs", "#/now"];
const snapshot = readFileSync(new URL("../src/live/snapshot.json", import.meta.url));

const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
let bad = 0;

for (const route of routes) {
  for (const W of widths) {
    const page = await browser.newPage({ viewport: { width: W, height: 844 } });
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route(/raw\.githubusercontent\.com/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: snapshot }));
    await page.goto(base + route, { waitUntil: "networkidle" });
    await page.waitForTimeout(route === "#/docs" ? 1600 : 900);
    const m = await page.evaluate(() => {
      const vp = { w: innerWidth, h: innerHeight };
      const doc = document.documentElement;
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const R = el.getBoundingClientRect();
        return { x: +R.x.toFixed(1), r: +R.right.toFixed(1), t: +R.top.toFixed(1), b: +R.bottom.toFixed(1), w: +R.width.toFixed(1), h: +R.height.toFixed(1) };
      };
      const wm = rect(".wordmark");
      const nav = rect(".app-nav");
      const hd = rect(".app-header");
      const links = [...document.querySelectorAll(".app-nav a")].map((a) => {
        const R = a.getBoundingClientRect();
        return { t: a.textContent.trim(), w: +R.width.toFixed(1), h: +R.height.toFixed(1), r: +R.right.toFixed(1) };
      });
      const dot = rect(".loop-dot");
      return {
        vp,
        scrollW: doc.scrollWidth,
        hOverflow: doc.scrollWidth > vp.w + 1,
        wm, nav, hd, links, dot,
        oneLine: wm && nav && hd ? (nav.x >= wm.r - 0.5 && hd.h < 90) : null,
        navFits: nav && hd ? nav.r <= vp.w + 0.5 && nav.b <= hd.b + 0.5 : null,
      };
    });
    const flag = (c, msg) => { if (!c) { bad++; console.log("  FAIL " + route + " @" + W + ": " + msg); } };
    flag(errors.length === 0, "console errors: " + errors.join(" | "));
    flag(!m.hOverflow, "h-overflow scrollW=" + m.scrollW + " vp=" + m.vp.w);
    flag(m.oneLine === true, "nav WRAPPED to second line (wm.t=" + (m.wm && m.wm.t) + " nav.t=" + (m.nav && m.nav.t) + ")");
    flag(m.navFits === true, "nav clipped/outside header " + JSON.stringify(m.nav) + " hdr=" + JSON.stringify(m.hd));
    if (W <= 480) {
      for (const l of m.links) flag(l.r <= m.vp.w + 0.5, "link " + l.t + " right " + l.r + " > vp");
      flag(m.dot && m.dot.r <= m.vp.w + 0.5, "loop-dot right " + (m.dot && m.dot.r) + " > vp");
    }
    if (route === "#/" ) console.log(
      route + " @" + W + ": oneLine=" + m.oneLine + " navFits=" + m.navFits +
      " hOverflow=" + m.hOverflow + " wm=" + JSON.stringify(m.wm) +
      " nav=" + JSON.stringify(m.nav) + " links=" + JSON.stringify(m.links) +
      " dot=" + JSON.stringify(m.dot)
    );
    await page.close();
  }
}
await browser.close();
console.log(bad === 0 ? "NAV PROBE: ALL CHECKS PASSED" : "NAV PROBE: " + bad + " FAILURES");
process.exit(bad === 0 ? 0 : 1);
