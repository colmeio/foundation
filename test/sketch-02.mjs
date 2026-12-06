import { chromium } from "playwright";

const exe = process.env.PROBE_CHROME || "/root/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome";
const base = process.env.PROBE_BASE || "http://localhost:4173/";
const outDir = process.env.PROBE_SHOTS || "/root/foundation-ops/shots";
const widths = process.argv[2] ? process.argv[2].split(",").map(Number) : [390, 320, 1440];

const browser = await chromium.launch({
  executablePath: exe,
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
});
const report = {};
const failures = [];
const fail = (key, msg) => failures.push(`${key}: ${msg}`);

async function inked(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    if (!c) return -1;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (Math.abs(d[i] - 250) + Math.abs(d[i + 1] - 249) + Math.abs(d[i + 2] - 245) > 60) ink++;
    }
    return ink * 4;
  });
}

async function tidePixels(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".sk-canvas");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let tide = 0;
    for (let i = 0; i < d.length; i += 12) {
      if (d[i + 2] - d[i] >= 25 && d[i + 2] >= 130 && d[i + 1] >= 110) tide++;
    }
    return tide;
  });
}

async function iconInk(page) {
  return page.evaluate(async () => {
    const paths = [...document.querySelectorAll(".sk-sound svg path")];
    const out = { speaker: 0, "sk-wave": 0, "sk-mute": 0 };
    for (const p of paths) {
      const op = parseFloat(getComputedStyle(p).opacity);
      const key = p.getAttribute("class") || "speaker";
      if (op === 0) continue;
      const img = new Image();
      img.src =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none">${p.outerHTML.replace(/currentColor/g, "#000")}</svg>`);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = 160;
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0, 160, 160);
      const d = x.getImageData(0, 0, 160, 160).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
      out[key] = n;
    }
    return out;
  });
}

async function soundControl(page) {
  return page.evaluate(() => {
    const b = document.querySelector(".sk-sound");
    const svg = b.querySelector("svg");
    const R = b.getBoundingClientRect();
    const S = svg.getBoundingClientRect();
    const op = (sel) => getComputedStyle(b.querySelector(sel)).opacity;
    return {
      w: R.width,
      h: R.height,
      iconW: S.width,
      iconH: S.height,
      offX: Math.abs((S.left + S.right) / 2 - (R.left + R.right) / 2),
      offY: Math.abs((S.top + S.bottom) / 2 - (R.top + R.bottom) / 2),
      name: b.getAttribute("aria-label"),
      text: b.textContent.trim(),
      pressed: b.getAttribute("aria-pressed"),
      on: b.classList.contains("on"),
      svgHidden: svg.getAttribute("aria-hidden"),
      wave: op(".sk-wave"),
      mute: op(".sk-mute"),
      dash: /—|–/.test((b.getAttribute("title") || "") + (b.getAttribute("aria-label") || "")),
      transitionMs: parseFloat(getComputedStyle(b.querySelector(".sk-wave")).transitionDuration) * 1000,
    };
  });
}

async function layout(page) {
  return page.evaluate(() => {
    const vp = { w: innerWidth, h: innerHeight };
    const doc = document.documentElement;
    const sels = ".sk-canvas, .sk-bar button, .sk-ctl input, .sk-ctl output, .sk-hint, .sk-readout, .sk-seq, .sk-dial, .back, .project h1";
    const bad = [];
    for (const el of document.querySelectorAll(sels)) {
      const R = el.getBoundingClientRect();
      if (R.width === 0 && R.height === 0) continue;
      if (R.right > vp.w + 0.5 || R.x < -0.5 || R.bottom > doc.scrollHeight + 0.5) {
        bad.push(el.className || el.tagName);
      }
    }
    const buttons = [...document.querySelectorAll(".sk-bar button")];
    const small = buttons
      .filter((b) => {
        const R = b.getBoundingClientRect();
        return R.height < 43.5 || (b.classList.contains("sk-sound") && R.width < 43.5);
      })
      .map((b) => b.getAttribute("aria-label") || b.textContent)
      .concat(
        [...document.querySelectorAll('.sk-ctl input[type="range"]')]
          .filter((b) => b.getBoundingClientRect().height < 43.5)
          .map((b) => "range:" + (b.className || b.type)),
      );
    return {
      vp,
      buttons: buttons.length,
      pairButtons: document.querySelectorAll(".sk-pair").length,
      readout: document.querySelector(".sk-readout")?.textContent || "",
      hOverflow: doc.scrollWidth > vp.w + 1,
      clipped: bad.length ? bad : "none",
      smallTargets: small.length ? small : "none",
    };
  });
}

function checkSoundControl(key, s, state, fail) {
  const want = state === "on" ? "true" : "false";
  if (s.name !== "sound") fail(key, `sound button accessible name ${JSON.stringify(s.name)}`);
  if (s.text !== "") fail(key, `sound button still shows text ${JSON.stringify(s.text)}`);
  if (s.pressed !== want || s.on !== (state === "on")) fail(key, `sound state ${state}: aria-pressed ${s.pressed} class on ${s.on}`);
  if (s.svgHidden !== "true") fail(key, "sound glyph svg is not aria-hidden");
  if (s.dash) fail(key, "em-dash in sound button label/title");
  if (s.w < 43.5 || s.h < 43.5) fail(key, `sound touch target ${s.w}x${s.h}`);
  if (s.offX > 1 || s.offY > 1) fail(key, `sound glyph off-center ${s.offX.toFixed(1)}x${s.offY.toFixed(1)}`);
  const wave = state === "on" ? 1 : 0;
  if (Math.abs(parseFloat(s.wave) - wave) > 0.01) fail(key, `sound ${state}: wave opacity ${s.wave}`);
  if (Math.abs(parseFloat(s.mute) - (1 - wave)) > 0.01) fail(key, `sound ${state}: mute opacity ${s.mute}`);
}

async function openSketch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + "#/sketch/02-laplace", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForTimeout(3400);
  return errors;
}

for (const W of widths) {
  const page = await browser.newPage({ viewport: { width: W, height: 844 } });
  const key = `sketch-${W}`;
  const errors = await openSketch(page);
  const m = await layout(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.inkPixels = await inked(page);
  m.tidePixels = await tidePixels(page);
  if (m.buttons !== 7) fail(key, `bar buttons ${m.buttons} != 7`);
  if (m.pairButtons !== 3) fail(key, `pair buttons ${m.pairButtons} != 3`);
  if (!/bar/.test(m.readout) || !/φ/.test(m.readout)) fail(key, `readout missing bar/φ: ${m.readout}`);
  if (m.consoleErrors !== "none") fail(key, `console errors: ${errors.join(" | ")}`);
  if (m.hOverflow) fail(key, "horizontal overflow");
  if (m.clipped !== "none") fail(key, `clipped: ${m.clipped}`);
  if (m.smallTargets !== "none") fail(key, `touch targets < 44px: ${m.smallTargets}`);
  if (m.inkPixels < 1500) fail(key, `canvas not inked (${m.inkPixels} px)`);
  if (m.tidePixels < 300) fail(key, `tide ink missing (${m.tidePixels} px)`);
  m.sound = await soundControl(page);
  checkSoundControl(key, m.sound, "off", report, fail);
  m.soundInk = await iconInk(page);
  if (m.soundInk.speaker < 500 || m.soundInk["sk-mute"] < 300) {
    fail(key, `sound glyph ink (off): ${JSON.stringify(m.soundInk)}`);
  }
  report[key] = m;
  if (W === 390) await page.screenshot({ path: `${outDir}/sketch02-390.png` });
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await openSketch(page);

  await page.fill(".sk-lib", "30");
  await page.dispatchEvent(".sk-lib", "input");
  const libOut = await page.evaluate(() => document.querySelector(".sk-lib-out")?.textContent);
  if (libOut !== "30°") fail("interact", `libration output ${libOut}`);

  await page.fill(".sk-ecc", "0.1");
  await page.dispatchEvent(".sk-ecc", "input");
  await page.waitForTimeout(400);
  const eccOut = await page.evaluate(() => document.querySelector(".sk-ecc-out")?.textContent);
  if (eccOut !== "0.100") fail("interact", `ecc output ${eccOut}`);

  const hitsBefore = await page.evaluate(() => {
    const r = document.querySelector(".sk-readout")?.textContent || "";
    const m = /hits (\d+)/.exec(r);
    return m ? +m[1] : -1;
  });
  await page.waitForTimeout(2000);
  const hitsAfter = await page.evaluate(() => {
    const r = document.querySelector(".sk-readout")?.textContent || "";
    const m = /hits (\d+)/.exec(r);
    return m ? +m[1] : -1;
  });
  if (hitsBefore < 0 || hitsAfter <= hitsBefore) fail("interact", `hits counter not advancing (${hitsBefore} → ${hitsAfter})`);

  await page.click(".sk-frame");
  await page.waitForTimeout(300);
  const frameState = await page.evaluate(() => {
    const b = document.querySelector(".sk-frame");
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed"), readout: document.querySelector(".sk-readout")?.textContent || "" };
  });
  if (!frameState.on || frameState.pressed !== "true") fail("interact", "co-rotate toggle state wrong");
  if (!/co-rotating/.test(frameState.readout)) fail("interact", "co-rotate readout missing");
  await page.click(".sk-frame");

  await page.click('.sk-pair[data-pair="IG"]');
  await page.waitForTimeout(200);
  const muted = await page.evaluate(() => {
    const b = document.querySelector('.sk-pair[data-pair="IG"]');
    return { cls: b.classList.contains("muted"), pressed: b.getAttribute("aria-pressed") };
  });
  if (!muted.cls || muted.pressed !== "true") fail("interact", "pair mute state wrong");
  await page.click('.sk-pair[data-pair="IG"]');

  await page.click(".sk-trails");
  await page.waitForTimeout(200);
  const trailsOff = await page.evaluate(() => document.querySelector(".sk-trails")?.classList.contains("on"));
  if (trailsOff) fail("interact", "trails toggle stuck on");
  await page.click(".sk-trails");

  const hitsAtPause = await page.evaluate(() => {
    const r = document.querySelector(".sk-readout")?.textContent || "";
    const m = /hits (\d+)/.exec(r);
    return m ? +m[1] : -1;
  });
  await page.click(".sk-pause");
  await page.waitForTimeout(200);
  const paused = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (paused !== "play") fail("interact", `pause label ${paused}`);
  await page.waitForTimeout(800);
  const stillHits = await page.evaluate(() => {
    const r = document.querySelector(".sk-readout")?.textContent || "";
    const m = /hits (\d+)/.exec(r);
    return m ? +m[1] : -1;
  });
  if (stillHits !== hitsAtPause) fail("interact", `hits advanced while paused (${hitsAtPause} → ${stillHits})`);
  await page.click(".sk-pause");
  const resumed = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (resumed !== "pause") fail("interact", `resume label ${resumed}`);

  const seqInked = await page.evaluate(() => {
    const c = document.querySelector(".sk-seq");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (Math.abs(d[i] - 250) + Math.abs(d[i + 1] - 249) + Math.abs(d[i + 2] - 245) > 50) n++;
    }
    return n * 4;
  });
  if (seqInked < 200) fail("interact", `sequencer not drawn (${seqInked} px)`);

  const dialInked = await page.evaluate(() => {
    const c = document.querySelector(".sk-dial");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) {
      if (Math.abs(d[i] - 250) + Math.abs(d[i + 1] - 249) + Math.abs(d[i + 2] - 245) > 50) n++;
    }
    return n * 4;
  });
  if (dialInked < 200) fail("interact", `dial not drawn (${dialInked} px)`);

  try {
    await page.click(".sk-sound");
    await page.waitForFunction(() => document.querySelector(".sk-sound")?.getAttribute("aria-pressed") === "true", null, { timeout: 8000 });
    await page.waitForTimeout(2200);
    const soundReadout = await page.evaluate(() => document.querySelector(".sk-readout")?.textContent || "");
    const hitsWithSound = /hits (\d+)/.exec(soundReadout)?.[1];
    if (!hitsWithSound) fail("interact", "sound on but no hits readout");
    const onInk = await iconInk(page);
    if (onInk.speaker < 500 || onInk["sk-wave"] < 300) {
      fail("interact", `sound glyph ink (on): ${JSON.stringify(onInk)}`);
    }
    await (await page.$(".sk-sound")).screenshot({ path: `${outDir}/sketch02-sound-on-390.png` });
    const onState = await soundControl(page);
    checkSoundControl("interact", onState, "on", report, fail);
    await page.click(".sk-sound");
    await page.waitForFunction(() => document.querySelector(".sk-sound")?.getAttribute("aria-pressed") === "false", null, { timeout: 8000 });
    await page.waitForTimeout(400);
    const offState = await soundControl(page);
    checkSoundControl("interact", offState, "off", report, fail);
    report.soundToggle = { on: onState, off: offState, inkOn: onInk };
  } catch (e) {
    fail("interact", "sound toggle failed: " + e.message.split("\n")[0]);
  }

  report.interact = { libOut, eccOut, hitsBefore, hitsAfter, seqInked, dialInked, errors: errors.length ? errors : "none" };
  if (errors.length) fail("interact", `console errors: ${errors.join(" | ")}`);
  await page.close();
}

{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base + "#/sketch/02-laplace", { waitUntil: "networkidle" });
  await page.waitForSelector(".sk-canvas", { timeout: 10000 });
  await page.waitForTimeout(900);
  const m = await layout(page);
  m.consoleErrors = errors.length ? errors : "none";
  m.inkPixels = await inked(page);
  m.pauseLabel = await page.evaluate(() => document.querySelector(".sk-pause")?.textContent);
  if (m.pauseLabel !== "play") fail("reduced-motion", `not paused: ${m.pauseLabel}`);
  m.sound = await soundControl(page);
  checkSoundControl("reduced-motion", m.sound, "off", report, fail);
  if (m.sound.transitionMs > 1) fail("reduced-motion", `sound glyph transition still ${m.sound.transitionMs} ms under reduced motion`);
  if (m.inkPixels < 1500) fail("reduced-motion", `static scene missing (${m.inkPixels})`);
  if (m.consoleErrors !== "none") fail("reduced-motion", `console errors: ${errors.join(" | ")}`);
  await page.screenshot({ path: `${outDir}/sketch02-reduced-390.png` });
  report["reduced-motion-390"] = m;
  await page.close();
}

await browser.close();
console.log(JSON.stringify(report, null, 1));
if (failures.length) {
  console.error("FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("ALL CHECKS PASSED");
