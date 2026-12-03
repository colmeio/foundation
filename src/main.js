import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/hanken-grotesk";
import "./design/tokens.css";
import "./design/shell.css";
import "./design/motion.css";
import { renderGallery } from "./gallery/gallery.js";
import { subscribe, loopWord } from "./live/feed.js";

const views = {
  gallery: async () => renderGallery,
  project: () => import("./project/project.js").then((m) => m.render),
  docs: () => import("./docs/docs.js").then((m) => m.render),
  now: () => import("./now/now.js").then((m) => m.render),
};

const titles = {
  gallery: "Foundation",
  project: "Sketch — Foundation",
  docs: "Docs — Foundation",
  now: "Now — Foundation",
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
      <a class="wordmark" href="#/" aria-label="Foundation — home">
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
      <span>made by a machine · reviewed by a human on Fridays</span>
      <a href="https://github.com/colmeio/foundation">repository</a>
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
  dot.title = "Loop " + v.status + " — heartbeat " + v.heartbeatMin + " min ago, feed " + (v.live ? "live" : "snapshot");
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
