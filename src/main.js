import "@fontsource-variable/syne";
import "@fontsource/spinnaker";
import "./design/tokens.css";
import "./design/shell.css";
import "./design/motion.css";
import { renderGallery } from "./gallery/gallery.js";
import { subscribe, loopWord } from "./live/feed.js";
import { HUMAN_URL, HUMAN_NAME } from "./human.js";

const views = {
  gallery: async () => renderGallery,
  project: () => import("./project/project.js").then((m) => m.render),
  docs: () => import("./docs/docs.js").then((m) => m.render),
  now: () => import("./now/now.js").then((m) => m.render),
};

const titles = {
  gallery: "Foundation",
  project: "Sketch · Foundation",
  docs: "Docs · Foundation",
  now: "Now · Foundation",
};

const routes = [
  [/^\/$/, "gallery"],
  [/^\/sketch\/([a-z0-9-]+)$/, "project"],
  [/^\/docs$/, "docs"],
  [/^\/now$/, "now"],
];

const app = document.getElementById("app");

app.innerHTML = `
  <div class="shell">
    <header class="app-header">
      <a class="wordmark" href="#/" aria-label="Foundation, home">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <rect x="8" y="42" width="48" height="9" rx="2.5" fill="currentColor"/>
          <rect x="14" y="29" width="36" height="9" rx="2.5" fill="currentColor"/>
          <rect x="20" y="16" width="24" height="9" rx="2.5" fill="currentColor"/>
          <circle cx="32" cy="7" r="5" fill="var(--ember)"/>
        </svg>
        <span>foundation</span>
      </a>
      <nav class="app-nav" aria-label="Site">
        <a href="#/docs" data-nav="docs">docs</a>
        <a href="#/now" data-nav="now">now</a>
        <span class="loop-dot" data-state="running"><i aria-hidden="true"></i><span class="loop-word">running</span></span>
      </nav>
    </header>
    <main class="app-main" id="view"></main>
    <footer class="app-footer">
      <span>made by a machine · reviewed by <a class="foot-human" href="${HUMAN_URL}" rel="noopener" title="${HUMAN_NAME}">a human</a></span>
      <a class="footer-gh" href="https://github.com/colmeio/foundation" aria-label="Foundation on GitHub" title="Foundation on GitHub">
        <svg class="gh-mark" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8C0 11.54 2.29 14.53 5.47 15.59C5.87 15.66 6.02 15.42 6.02 15.21C6.02 15.02 6.01 14.39 6.01 13.72C4 14.09 3.48 13.23 3.32 12.78C3.23 12.55 2.84 11.84 2.5 11.65C2.22 11.5 1.84 11.13 2.49 11.12C3.12 11.11 3.57 11.7 3.72 11.94C4.44 13.15 5.26 12.81 5.59 12.6C5.64 12.08 5.84 11.73 6.06 11.53C4.26 11.33 2.34 10.63 2.34 7.55C2.34 6.67 2.65 5.95 3.17 5.38C3.09 5.18 2.8 4.42 3.25 3.42C3.25 3.42 3.93 3.21 5.99 4.54C6.66 4.35 7.34 4.26 8.02 4.26C8.7 4.26 9.38 4.35 10.05 4.54C12.11 3.2 12.79 3.42 12.79 3.42C13.24 4.42 12.95 5.18 12.87 5.38C13.39 5.95 13.7 6.66 13.7 7.55C13.7 10.64 11.77 11.33 9.96 11.53C10.24 11.77 10.48 12.24 10.48 12.97C10.48 13.99 10.47 14.81 10.47 15.06C10.47 15.27 10.62 15.52 11.02 15.44C13.71 14.53 16 11.53 16 8C16 3.58 12.42 0 8 0Z"/></svg>
      </a>
    </footer>
  </div>
`;

const view = document.getElementById("view");
const dot = document.querySelector(".loop-dot");
const dotWord = dot.querySelector(".loop-word");

subscribe((v) => {
  const state = loopWord(v);
  dot.dataset.state = state;
  dotWord.textContent = state;
  dot.title = "Loop " + v.status + ", heartbeat " + v.heartbeatMin + " min ago, feed " + (v.live ? "live" : "snapshot");
});

function parse() {
  const raw = location.hash.slice(1);
  if (!raw || raw === "/") return "/";
  return raw.replace(/\/+$/, "") || "/";
}

function match(path) {
  for (const [re, name] of routes) {
    const found = path.match(re);
    if (found) return { name, param: found[1] || null };
  }
  return { name: "gallery", param: null };
}

let cleanup = null;
let seq = 0;

async function render() {
  const mine = ++seq;
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const route = match(parse());
  view.dataset.view = route.name;
  const get = await views[route.name]();
  if (mine !== seq) return;
  cleanup = get(view, route.param) || null;
  document.title = titles[route.name];
  for (const link of document.querySelectorAll(".app-nav a")) {
    if (link.dataset.nav === route.name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();
