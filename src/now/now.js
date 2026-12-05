import { subscribe, loopWord } from "../live/feed.js";
import "./now.css";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const ago = (min) => {
  if (min < 1) return "just now";
  if (min < 60) return min + " min ago";
  return Math.round(min / 60) + " h ago";
};

const day = (ts) => (ts ? DAYS[new Date(ts * 1000).getDay()] : "");

const stamp = (ts) => {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return MONTHS[d.getUTCMonth()] + " " + pad(d.getUTCDate()) + " " + pad(d.getUTCHours()) + "Z";
};

const head = (s) => String(s || "").split(" (")[0].trim();

function stripHtml(v) {
  const word = loopWord(v);
  return `
    <span class="now-status" data-state="${word}"><i aria-hidden="true"></i>${word}</span>
    <span>heartbeat ${ago(v.heartbeatMin)}</span>
    <span class="now-feed" data-live="${v.live}">${v.live ? "live feed" : "snapshot, as of last deploy"}</span>
    <span class="now-day">${esc(day(v.ts))}</span>`;
}

function rowHtml(e) {
  const label = e.status === "current" ? "now" : e.status === "next" ? "next" : stamp(e.ts);
  const time = e.ts
    ? `<time class="log-time" datetime="${new Date(e.ts * 1000).toISOString()}">${label}</time>`
    : `<span class="log-time">${label}</span>`;
  const by = e.model ? `<span class="log-by" title="${esc(e.model)}">${esc(e.by)}</span>` : `<span class="log-by">${esc(e.by)}</span>`;
  return `<li class="log-row" data-status="${e.status}"><span class="log-dot" aria-hidden="true"></span>${time}${by}<span class="log-text">${esc(e.text)}</span></li>`;
}

function logHtml(v) {
  return v.log.map(rowHtml).join("");
}

function queueHtml(v, current) {
  const pending = v.queue.filter((q) => q.status !== "done");
  const done = v.queue.length - pending.length;
  return `
    <section class="now-block">
      <h2>the queue <span class="now-count">${done} of ${v.queue.length} done</span></h2>
      <ul class="now-queue">
        ${pending
          .map((q) => {
            const tag = [q.tier, q.lane].filter(Boolean).join(", ");
            const isCurrent = current && current.text === q.item && current.text;
            return `<li${isCurrent ? ` data-current="true"` : ""}><span class="q-id">${esc(q.id)}</span><span class="q-body">${esc(q.item || q.id)}${tag ? `<span class="q-tag">${esc(tag)}</span>` : ""}</span></li>`;
          })
          .join("")}
      </ul>
    </section>`;
}

function budgetHtml(v) {
  const t = (v.budget && v.budget.telemetry) || {};
  const c = (v.budget && v.budget.caps) || {};
  const lines = [];
  if (t.window_pct_at_kickoff != null) {
    lines.push(`<p class="now-note"><b>${esc(t.window_pct_at_kickoff)}%</b> of the weekly quota used${t.as_of ? `, dashboard read ${esc(head(t.as_of))}` : ""}</p>`);
  }
  if (t.credits_used || t.reset) {
    lines.push(`<p class="now-note">${t.credits_used ? `${esc(t.credits_used)} credits` : ""}${t.credits_used && t.reset ? ", " : ""}${t.reset ? `window resets ${esc(head(t.reset))}` : ""}</p>`);
  }
  if (!lines.length) lines.push('<p class="now-note">no budget telemetry recorded</p>');
  if (Object.keys(c).length) {
    lines.push(`<p class="now-note">credit caps per tick: creator ${esc(c.creator)}, finisher ${esc(c.finisher)}, qa ${esc(c.qa)}</p>`);
  }
  return `<section class="now-block"><h2>budget</h2>${lines.join("")}</section>`;
}

export function render(el) {
  el.innerHTML = `
    <article class="page now">
      <p class="page-kicker enter" style="--i:1">the live log <span class="wip-tag">work in progress</span></p>
      <h1 class="enter" style="--i:2">What the agent is doing now</h1>
      <p class="now-lede enter" style="--i:3">The loop's own log, newest first: the task in flight on top, the last fifteen ticks below it, the next task at the end. When the loop is quiet, this page says so, honestly.</p>
      <div class="now-strip enter" style="--i:4" id="now-strip"></div>
      <ol class="now-log enter" style="--i:5" id="now-log" aria-label="Tick log, newest first"></ol>
      <div class="now-meta enter" style="--i:6" id="now-meta"></div>
      <p class="now-source enter" style="--i:7">Fed by <a href="https://raw.githubusercontent.com/colmeio/foundation/live/state-live.json">the loop's state file</a> on the repository's <a href="https://github.com/colmeio/foundation/tree/live">live branch</a>, pushed every tick and fetched here once a minute. The system behind it is documented at <a href="#/docs">#/docs</a>.</p>
      <span class="now-sr" id="now-sr" role="status" aria-atomic="true"></span>
    </article>`;

  const strip = el.querySelector("#now-strip");
  const log = el.querySelector("#now-log");
  const meta = el.querySelector("#now-meta");
  const sr = el.querySelector("#now-sr");
  let first = true;
  let prevLive = false;
  let prevSig = "";

  const signature = (v) =>
    v.log.map((e) => e.status + ":" + e.ts + ":" + e.text).join("|") +
    "#" + v.queue.filter((q) => q.status === "done").length +
    "#" + loopWord(v);

  const paint = (v) => {
    const word = loopWord(v);
    const current = v.log.find((e) => e.status === "current");
    const sig = signature(v);
    strip.innerHTML = stripHtml(v);
    log.dataset.loop = word;
    log.innerHTML = logHtml(v);
    meta.innerHTML = queueHtml(v, current) + budgetHtml(v);
    if (!first && sig !== prevSig) {
      for (const node of [strip, log, meta]) {
        node.classList.remove("now-tick");
        void node.offsetWidth;
        node.classList.add("now-tick");
      }
      if (prevLive && current) sr.textContent = "Log updated: " + current.text;
    }
    prevSig = sig;
    prevLive = v.live;
    first = false;
  };

  const off = subscribe(paint);
  return () => off();
}
