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
    tickAt: last.ts || 0,
    summary: last.summary || "",
    queue: Array.isArray(state.queue) ? state.queue : [],
    budget: state.budget || null,
    site: state.site || "",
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
