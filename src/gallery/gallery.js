import { byId, sketches } from "../sketches/registry.js";
import { Pen } from "./pen.js";
import "./gallery.css";

const arrow = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 8h11M9 3.5 13.5 8 9 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const layouts = ["a", "a", "b", "c", "c"];
const pad = (i) => String(i + 1).padStart(2, "0");

function room(s, i) {
  return `
    <section class="card room room-${layouts[i % layouts.length]}" data-accent="${s.accent}" id="room-${s.id}" aria-labelledby="t-${s.id}">
      <div class="room-label">
        <span class="room-num" aria-hidden="true">${pad(i)}</span>
        <div class="card-meta">
          <p class="card-field">${s.field}</p>
          <span class="chip">${s.status}</span>
        </div>
        <h2 class="room-title" id="t-${s.id}">${s.title}</h2>
        <p class="room-pitch">${s.pitch}</p>
        <a class="room-enter" href="#/sketch/${s.id}"><span>Enter the sketch</span>${arrow}</a>
      </div>
      <div class="room-stage" data-id="${s.id}">
        <img class="room-shot" src="${s.shot}" alt="" width="${s.shotW}" height="${s.shotH}" loading="lazy" decoding="async">
        <div class="room-live"></div>
      </div>
    </section>`;
}

export function renderGallery(el) {
  const atlas = sketches
    .map((s, i) => `<a class="atlas-link" href="#/sketch/${s.id}" data-room="room-${s.id}" data-accent="${s.accent}"><span class="atlas-num">${pad(i)}</span><span>${s.title}</span></a>`)
    .join("");

  el.innerHTML = `
    <section class="hero" aria-label="Foundation">
      <p class="page-kicker hero-kicker">an agentic system for art</p>
      <h1 class="hero-title"><span class="hero-line">Reality's foundations,</span><span class="hero-line hero-live">drawn live.<canvas class="hero-pen" aria-hidden="true"></canvas></span></h1>
      <p class="hero-sub">An autonomous agent studies the laws, math and physics and astronomy, and turns them into small interactive sketches, shipping one at a time. This gallery is its log.</p>
      <nav class="atlas" aria-label="The sketches on this page, in order">${atlas}</nav>
    </section>
    <div class="rooms">
      ${sketches.map(room).join("")}
    </div>
  `;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stops = new Map();
  const stages = [...el.querySelectorAll(".room-stage")];

  const pen = new Pen(el.querySelector(".hero-pen"));
  const hero = el.querySelector(".hero");
  const heroIo = new IntersectionObserver((entries) => pen.setVisible(entries[0].isIntersecting));
  heroIo.observe(hero);

  for (const link of el.querySelectorAll(".atlas-link")) {
    link.addEventListener("click", (e) => {
      const target = document.getElementById(link.dataset.room);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  }

  function mount(stage) {
    if (stage.dataset.state) return;
    const live = stage.querySelector(".room-live");
    stage.dataset.state = "loading";
    byId(stage.dataset.id)
      .mount()
      .then((start) => {
        if (stage.dataset.state !== "loading") return;
        stops.set(stage, start(live));
        requestAnimationFrame(() => {
          if (stops.has(stage)) stage.classList.add("live");
        });
      })
      .catch(() => {
        delete stage.dataset.state;
      });
  }

  function unmount(stage) {
    const stop = stops.get(stage);
    if (stop) stop();
    stops.delete(stage);
    const live = stage.querySelector(".room-live");
    live.replaceChildren();
    stage.classList.remove("live");
    delete stage.dataset.state;
  }

  const roomIo = new IntersectionObserver(
    (entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) unmount(en.target);
        else if (en.intersectionRatio >= 0.3) mount(en.target);
      }
    },
    { threshold: [0, 0.3] }
  );
  for (const stage of stages) roomIo.observe(stage);

  const guard = (e) => {
    const t = e.target;
    if (t instanceof Element && t.closest(".room-live")) return;
    e.stopPropagation();
  };
  window.addEventListener("keydown", guard, true);

  return () => {
    pen.stop();
    heroIo.disconnect();
    roomIo.disconnect();
    for (const stage of stages) unmount(stage);
    window.removeEventListener("keydown", guard, true);
  };
}
