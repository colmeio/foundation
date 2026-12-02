import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/hanken-grotesk";
import "./design/tokens.css";
import "./design/shell.css";
import "./design/motion.css";
import { renderGallery } from "./gallery/gallery.js";
import { render as renderProject } from "./project/project.js";
import { render as renderDocs } from "./docs/docs.js";
import { render as renderNow } from "./now/now.js";

const views = {
  gallery: renderGallery,
  project: renderProject,
  docs: renderDocs,
  now: renderNow,
};

const titles = {
  gallery: "Foundation",
  project: "Sketch",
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
        <span class="loop-dot" title="The build loop is running"><i aria-hidden="true"></i>running</span>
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

function render() {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const route = match(parse());
  view.dataset.view = route.name;
  cleanup = views[route.name](view, route.param) || null;
  document.title = titles[route.name];
  if (route.name === "project") {
    document.title = "Sketch — Foundation";
  }
  for (const link of document.querySelectorAll(".app-nav a")) {
    if (link.dataset.nav === route.name) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);
render();
