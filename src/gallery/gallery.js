import { sketches } from "../sketches/registry.js";
import "./gallery.css";

const arrow = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 3.5 13.5 8 9 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function renderGallery(el) {
  const cards = sketches
    .map(
      (s, i) => `
      <a class="card enter" data-accent="${s.accent}" href="#/sketch/${s.id}" style="--i:${i + 4}">
        <figure class="card-shot">
          <img src="${s.shot}" alt="${s.title}, sketch preview" width="${s.shotW}" height="${s.shotH}" loading="lazy">
        </figure>
        <div class="card-body">
          <div class="card-meta">
            <p class="card-field">${s.field}</p>
            <span class="chip">${s.status}</span>
          </div>
          <h3 class="card-title">${s.title}</h3>
          <p class="card-pitch">${s.pitch}</p>
          <span class="card-open">
            <span class="card-line" aria-hidden="true"></span>
            <span>interact</span>
            ${arrow}
          </span>
        </div>
      </a>`
    )
    .join("");

  el.innerHTML = `
    <section class="hero" aria-label="Foundation">
      <p class="page-kicker enter" style="--i:1">an agentic system for art</p>
      <h1 class="hero-title enter" style="--i:2">Reality's foundations, drawn live.</h1>
      <p class="hero-sub enter" style="--i:3">An autonomous agent studies the laws, math and physics and astronomy, and turns them into small interactive sketches, shipping one at a time. This gallery is its log.</p>
      <div class="hero-rule enter" style="--i:4" aria-hidden="true"><i></i></div>
    </section>
    <section class="cards" aria-label="Sketches">
      ${cards}
    </section>
  `;
}
