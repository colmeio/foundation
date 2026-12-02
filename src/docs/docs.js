export function render(el) {
  el.innerHTML = `
    <article class="page">
      <p class="page-kicker enter" style="--i:1">the system</p>
      <h1 class="enter" style="--i:2">Agentic documentation</h1>
      <p class="enter" style="--i:3">How a cron schedule, one language model per tier and a written rulebook build this gallery without anyone watching — the full write-up lands here in phase 3, with diagrams, the moving parts, and references to the official documentation of every tool involved.</p>
      <p class="enter" style="--i:4">The questions it answers: what exactly is running, where the tokens go, how a week of autonomous work stays inside a budget, and what a human review on Friday actually changes.</p>
      <div class="rule enter" style="--i:5" aria-hidden="true"></div>
    </article>`;
}
