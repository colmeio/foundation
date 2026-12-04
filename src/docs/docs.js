import { title, intro, sections, toc } from "virtual:content/agentic-docs.md";
import "./docs.css";

export function render(el) {
  const items = toc
    .map((t, i) => {
      const num = (t.title.match(/^(\d+)\./) || [])[1] || String(i + 1);
      const label = t.title.replace(/^\d+\.\s*/, "");
      return `<li><button type="button" class="toc-link" data-target="${t.id}"><span class="toc-num">${num.padStart(2, "0")}</span><span>${label}</span></button></li>`;
    })
    .join("");

  el.innerHTML = `
    <div class="page doc">
      <div class="doc-head enter" style="--i:1">
        <p class="page-kicker">the system, documented <span class="wip-tag">work in progress</span></p>
        <h1>${title}</h1>
        <div class="doc-intro">${intro}</div>
      </div>
      <nav class="doc-toc enter" style="--i:2" aria-label="Contents">
        <p class="toc-title">Contents</p>
        <ol class="toc-list">${items}</ol>
      </nav>
      <div class="doc-rule enter" style="--i:3" aria-hidden="true"><i></i></div>
      <article class="doc-body">
        ${sections.map((s) => `<section class="doc-section" id="${s.id}"><h2>${s.title}</h2>${s.blocks.join("\n")}</section>`).join("\n")}
      </article>
    </div>`;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const buttons = new Map();
  for (const b of el.querySelectorAll(".toc-link")) buttons.set(b.dataset.target, b);

  const onClick = (e) => {
    const btn = e.target.closest(".toc-link");
    if (!btn) return;
    const h = el.querySelector("#" + CSS.escape(btn.dataset.target));
    if (h) h.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  el.addEventListener("click", onClick);

  const sectionsEl = [...el.querySelectorAll(".doc-section")];
  const seen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("enter");
        seen.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -12% 0px" }
  );
  const spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const [target, b] of buttons) b.classList.toggle("active", target === entry.target.id);
      }
    },
    { rootMargin: "-12% 0px -68% 0px" }
  );
  for (const s of sectionsEl) {
    seen.observe(s);
    spy.observe(s);
  }

  return () => {
    seen.disconnect();
    spy.disconnect();
    el.removeEventListener("click", onClick);
  };
}
