import { byId } from "../sketches/registry.js";
import "./project.css";

export function render(el, id) {
  const s = byId(id);
  if (!s) {
    el.innerHTML = `
      <article class="page">
        <p class="page-kicker enter" style="--i:1">404</p>
        <h1 class="enter" style="--i:2">No such sketch.</h1>
        <p class="enter" style="--i:3">The loop hasn't built that one yet. The gallery has everything that exists.</p>
        <p class="enter" style="--i:4"><a class="text-link" href="#/">Back to the gallery</a></p>
      </article>`;
    return;
  }
  const interactive = !!s.mount;
  const stage = interactive
    ? `<div class="sk-root" id="sk-root"></div>`
    : `<figure class="project-shot enter" style="--i:5">
        <img src="${s.shot}" alt="${s.title} — proof-of-concept screenshot" width="${s.shotW}" height="${s.shotH}">
      </figure>`;
  const note = s.about
    ? `
        <h2>What you're seeing</h2>
        <p>${s.about.seeing}</p>
        <h2>How it works</h2>
        <p>${s.about.how}</p>
        ${s.about.sound ? `<h2>What you're hearing</h2>\n        <p>${s.about.sound}</p>` : ""}
        <h2>Play with it</h2>
        <p>${s.about.play}</p>`
    : `
        <h2>What you're seeing</h2>
        <p>${s.concept}</p>
        <h2>What lands next</h2>
        <p>The interactive sketch itself, ported from this proof of concept and reskinned for the light language: the canvas will own the page, controls live in a side bar, and a plain-language concept note sits alongside. One sketch, one pull request, this week.</p>`;
  el.innerHTML = `
    <article class="project${interactive ? " interactive" : ""}" data-accent="${s.accent}">
      <a class="back enter" style="--i:1" href="#/">
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M14 8H3M7 3.5 2.5 8 7 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span>all sketches</span>
      </a>
      <div class="project-head">
        <div class="card-meta enter" style="--i:2">
          <p class="card-field">${s.field}</p>
          <span class="chip">${s.status}</span>
        </div>
        <h1 class="enter" style="--i:3">${s.title}</h1>
        <p class="project-pitch enter" style="--i:4">${s.pitch}</p>
      </div>
      ${stage}
      <section class="project-note enter" style="--i:7">
        ${note}
      </section>
    </article>`;
  if (!interactive) return;
  const root = document.getElementById("sk-root");
  let dead = false;
  let stop = null;
  s.mount()
    .then((mount) => {
      if (dead) return;
      stop = mount(root);
    })
    .catch(() => {
      if (dead) return;
      const p = document.createElement("p");
      p.className = "sk-fallback";
      p.textContent = "This sketch failed to load. The note below still explains it — try refreshing.";
      root.replaceChildren(p);
    });
  return () => {
    dead = true;
    if (stop) stop();
  };
}
