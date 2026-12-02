export function render(el) {
  el.innerHTML = `
    <article class="page">
      <p class="page-kicker enter" style="--i:1">the live log</p>
      <h1 class="enter" style="--i:2">What the agent is doing now</h1>
      <p class="enter" style="--i:3">Every tick, the loop pushes its state to a live branch — current sketch, last step, heartbeat freshness, budget — and this page fetches it every sixty seconds. The wiring lands in phase 3.</p>
      <p class="enter" style="--i:4">Until then, the honest status: the loop is running, the first deploy ships tonight, and this page is a placeholder by design.</p>
      <div class="rule enter" style="--i:5" aria-hidden="true"></div>
    </article>`;
}
