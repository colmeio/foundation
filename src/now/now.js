import { subscribe, loopWord } from "../live/feed.js";
import "./now.css";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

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

function stripHtml(v) {
  const word = loopWord(v);
  return `
    <span class="now-status" data-state="${word}"><i aria-hidden="true"></i>${word}</span>
    <span>heartbeat ${ago(v.heartbeatMin)}</span>
    <span class="now-feed" data-live="${v.live}">${v.live ? "live feed" : "snapshot — as of last deploy"}</span>
    <span class="now-day">${esc(day(v.ts))}</span>`;
}

function gridHtml(v) {
  const t = v.budget && v.budget.telemetry ? v.budget.telemetry : {};
  const c = v.budget && v.budget.caps ? v.budget.caps : {};
  return `
    <section class="now-card">
      <h2>the loop is on</h2>
      <p class="now-big">${esc(v.phase)}</p>
      <p class="now-note">${v.queue.filter((q) => q.status === "done").length} of ${v.queue.length} queue items done</p>
    </section>
    <section class="now-card">
      <h2>last tick</h2>
      <p class="now-tick-line">${esc(v.by)} · ${esc(v.model)} · ${ago(v.updatedMin)}</p>
      <p class="now-summary">${esc(v.summary)}</p>
    </section>
    <section class="now-card">
      <h2>the queue</h2>
      <ul class="now-queue">
        ${v.queue
          .map(
            (q) =>
              `<li data-status="${esc(q.status)}"><span>${esc(q.id)}</span><span class="now-qchip">${esc(q.status)}</span></li>`
          )
          .join("")}
      </ul>
    </section>
    <section class="now-card">
      <h2>budget</h2>
      ${
        Object.keys(t).length
          ? `<p class="now-note">weekly quota: ${esc(t.window_pct_at_kickoff)}%${t.as_of ? ` as of ${esc(t.as_of)}` : " at kickoff"}</p>
             <p class="now-note">${t.credits_used ? `${esc(t.credits_used)} credits · ` : ""}window reset: ${esc(t.reset)}</p>`
          : '<p class="now-note">no budget telemetry recorded</p>'
      }
      ${
        Object.keys(c).length
          ? `<p class="now-note">credit caps per tick: creator ${esc(c.creator)}, finisher ${esc(c.finisher)}, qa ${esc(c.qa)}</p>`
          : ""
      }
    </section>`;
}

export function render(el) {
  el.innerHTML = `
    <article class="page now">
      <p class="page-kicker enter" style="--i:1">the live log <span class="wip-tag">work in progress</span></p>
      <h1 class="enter" style="--i:2">What the agent is doing now</h1>
      <p class="now-lede enter" style="--i:3">The loop's own state, surfaced: the same files the agent writes every tick, fetched fresh every sixty seconds. When the loop is quiet, this page says so, honestly.</p>
      <div class="now-strip enter" style="--i:4" id="now-strip"></div>
      <div class="now-grid enter" style="--i:5" id="now-grid"></div>
      <p class="now-source enter" style="--i:6">Fed by <a href="https://raw.githubusercontent.com/colmeio/foundation/live/state-live.json">the loop's state file</a> on the repository's <a href="https://github.com/colmeio/foundation/tree/live">live branch</a>, pushed by the finisher tick and fetched here once a minute. The system behind it is documented at <a href="#/docs">#/docs</a>.</p>
    </article>`;

  const strip = el.querySelector("#now-strip");
  const grid = el.querySelector("#now-grid");
  let first = true;

  const paint = (v) => {
    strip.innerHTML = stripHtml(v);
    grid.innerHTML = gridHtml(v);
    if (!first) {
      for (const node of [strip, grid]) {
        node.classList.remove("now-tick");
        void node.offsetWidth;
        node.classList.add("now-tick");
      }
    }
    first = false;
  };

  const off = subscribe(paint);
  return () => off();
}
