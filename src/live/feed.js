import snapshot from "./snapshot.json";

const FEED_URL = "https://raw.githubusercontent.com/colmeio/foundation/live/state-live.json";
const REFRESH_MS = 60000;
const STALE_MIN = 180;

const listeners = new Set();
let current = snapshot;
let isLive = false;
let started = false;

function ageSeconds(ts) {
  const s = Math.floor(Date.now() / 1000) - ts;
  return s > 0 ? s : 0;
}

const entry = (e) => ({
  ts: Number(e && e.ts) || 0,
  by: String((e && e.by) || ""),
  model: String((e && e.model) || ""),
  text: String((e && e.text) || ""),
  status: e && (e.status === "current" || e.status === "next") ? e.status : "done",
});

export function normalizeLog(state) {
  if (Array.isArray(state.log) && state.log.length) return state.log.map(entry);
  const out = [];
  const last = state.last_tick || {};
  if (last.summary) {
    out.push(entry({ ts: last.ts || state.ts, by: last.by, model: last.model, text: last.summary, status: "done" }));
  }
  const pending = (Array.isArray(state.queue) ? state.queue : []).filter((q) => q && q.status !== "done");
  const task = (q, status) => q && out.push(entry({ ts: 0, by: q.lane || "", text: q.item || q.id, status }));
  task(pending[0], "current");
  task(pending[1], "next");
  return out;
}

export function derive(state, live) {
  const last = state.last_tick || {};
  return {
    live,
    status: state.status || "unknown",
    phase: state.phase || "",
    heartbeatMin: Math.round(ageSeconds(state.heartbeat) / 60),
    ts: state.ts || 0,
    updatedMin: state.ts ? Math.round(ageSeconds(state.ts) / 60) : 0,
    by: last.by || "",
    model: last.model || "",
    summary: last.summary || "",
    queue: Array.isArray(state.queue) ? state.queue.filter((q) => q && q.id) : [],
    budget: state.budget || null,
    log: normalizeLog(state),
  };
}

export function loopWord(v) {
  if (v.status === "stopped") return "stopped";
  if (v.heartbeatMin >= STALE_MIN) return "quiet";
  return "running";
}

function publish() {
  const view = derive(current, isLive);
  for (const fn of listeners) fn(view);
}

async function pull() {
  try {
    const res = await fetch(FEED_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("feed " + res.status);
    const data = await res.json();
    if (!data || data.loop !== "foundation" || !data.heartbeat) throw new Error("feed shape");
    current = data;
    isLive = true;
  } catch {
    isLive = false;
  }
  publish();
}

function start() {
  if (started) return;
  started = true;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pull();
  });
  setInterval(pull, REFRESH_MS);
  pull();
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(derive(current, isLive));
  start();
  return () => listeners.delete(fn);
}
