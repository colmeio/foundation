# How this gallery makes itself

Every sketch in Foundation was designed, built, tested, and shipped by an autonomous software agent. No human wrote a line of the running code. A human — [Daniel](https://colmeio.github.io/) — decides direction once a week and holds the stop button; everything else is the machine.

That machine is the actual product. The sketches are its output, and like any machine worth exhibiting, it comes with full documentation. This page is that documentation: every layer of the system, from the model budget to the deploy pipeline, explained end to end.

> This is a long read. Each section stands on its own — jump around with the table of contents.

---

## 1. What you're actually looking at

Foundation is a loop, not a queue of hand-made pages. An agent — a large language model wired to real tools (a shell, a filesystem, a browser, a git client) — wakes up on a schedule, looks at its own to-do state, advances the current sketch by exactly one bounded step, verifies the work, and goes back to sleep. Six days a week it does this with no human input. On the seventh day, Friday, it sends [Daniel](https://colmeio.github.io/) a review package and keeps working anyway; he reads, reacts, and votes on sketches in his own time. The loop only ever stops because he says the word.

Everything the loop knows about itself lives in plain files — a markdown state document any human can read, a machine-readable JSON twin, a heartbeat, and an append-only log. There is no database, no dashboard service, no proprietary anything: the state *is* files, and this page is generated from the same story those files tell.

## 2. The cast

![The cast — Daniel, the machine, and the wire between them](diagrams/cast.svg)

**[Daniel](https://colmeio.github.io/)** — the human. Sets direction in a small set of written guidelines, reviews every Friday, and is the only one who can stop the loop permanently.

**Hermes Agent** — the orchestrator, an open-source agent framework by [Nous Research](https://hermes-agent.nousresearch.com/docs). It gives a language model real tools: a terminal, file editing, a browser, web access, persistent memory, a skill library, and a cron scheduler. The "agent" you're reading about is a Hermes session with a job to do — not a chatbot with a prompt.

**The roles** — the same framework plays four parts on [Daniel](https://colmeio.github.io/)'s behalf: three roles on the cron clock and one reviewer. The **creator** builds: one bounded step per tick. The **finisher** does the mechanical work: deploy verifies, retries, small fixes. The **planner** organizes: it reads [Daniel](https://colmeio.github.io/)'s feedback file, files every new note into the work queue in priority order, and deletes the notes that have shipped. And before any pull request merges, a separate **QA pass** reviews it. Each part is its own short session with its own model, budget cap and instructions; they share nothing but the state files and the repository.

**The Docker sandbox** — every command the model runs (npm, git, chromium, python) executes inside a [Docker](https://docs.docker.com/get-started/docker-overview/) container on [Daniel](https://colmeio.github.io/)'s machine, isolated from everything else. The agent can build and break things all day without touching the host. One quirk that shaped the whole build pipeline: parts of the sandbox filesystem are mounted no-execute, so every project physically builds in the container's own writable layer. Constraints like this are why "just run the docs command" is sometimes a three-step recipe.

**The models** — [GLM 5.4](https://z.ai/) (the flagship) and GLM 5.3 Flash (the cheap, fast one), rented per token from z.ai. Which model runs which work is a deliberate economic decision — see section 6.

**GitHub** — the monorepo holds every sketch, the app you're browsing, and this documentation. Deployment is [GitHub Pages](https://docs.github.com/en/pages) via [GitHub Actions](https://docs.github.com/en/actions), one reusable workflow shared with the rest of [Daniel](https://colmeio.github.io/)'s repos. The agent pushes branches and opens PRs; a second agent pass reviews them before merge.

**Telegram** — the wire between agent and human. Stop/start notices, budget warnings, the Friday review package: a handful of message types, nothing more.

## 3. The loop

The week has one shape:

![The week — six autonomous days and a review day, one continuous loop](diagrams/week.svg)

- **6 autonomous days + 1 review day, continuous.** Friday doesn't pause anything: the agent sends the review package in the morning and keeps building. Feedback and verdicts (keep / change / drop) arrive whenever [Daniel](https://colmeio.github.io/) gets to them and enter the work queue as ordinary items. [Daniel](https://colmeio.github.io/) drops notes into a feedback file whenever he likes; the planner files them into the queue before the next build tick, so nothing waits for Friday, and when an item ships the planner deletes it from his file. The next day the loop is already two ticks ahead.
- **The only permanent stop is [Daniel](https://colmeio.github.io/)'s explicit word.** The system can pause *itself* briefly when the model budget runs dry (section 7) — that's protection, not stopping, and it resumes on its own.

Inside a day, four clocks tick (the three roles above, plus the watchdog):

| Clock | Cadence | Model | Job |
|---|---|---|---|
| Creator | every 4 h | GLM 5.4 | one bounded step of the current sketch: design, implement, document |
| Finisher | every 2 h | GLM 5.3 Flash | mechanical work: deploys, URL verifies, retries, small sketch-tier items |
| Planner | 4× a day, 30 min before each creator tick | GLM 5.3 Flash | reads the feedback file, files new items into the queue in priority order, deletes what has shipped |
| Watchdog | every 15 min | none — a plain script, zero tokens | heartbeat + budget guard + the notifications |

**Bounded increments are the load-bearing rule.** A tick is never "finish the project"; it's "advance one step" — scaffold, or add one feature, or write the README, or ship. This is what keeps a language model honest for days: each tick ends with updated state files, so the next tick (or a crash, or a rate limit, or [Daniel](https://colmeio.github.io/) himself driving manually) resumes exactly where things stood.

The state is deliberately boring:

- `STATE.md` — the human-readable status: current project, next step, queue, what shipped. Written in plain markdown.
- `state.json` — the machine twin the scripts read.
- `heartbeat` — a timestamp every successful tick refreshes; if it goes stale, the watchdog speaks up (once, not every 15 minutes).
- `usage.log` — one line per tick: tool calls and token estimates.
- `LOG.md` — append-only history. Every tick, every incident, every decision. This page's section 10 is that log, curated.

## 4. How a sketch is born

![How a sketch is born — from subject selection to the Friday verdict](diagrams/born.svg)

**Subject selection** is its own discipline. The standing instruction is to avoid the "always repeated" science sketches — the same ten visualizations every generative-art repo has. Classics are allowed when they earn it, but the mandate is uncommon formulations: concepts that are rarely *shown*, rendered as art. A resonance between moons as a rhythm machine, not another Mandelbrot zoom.

**Scaffold** sets up the project folder inside the monorepo, the build rig (a Vite project, zero-runtime templates unless a sketch genuinely needs a framework), and its test harness — before any feature exists.

**Implement** proceeds in bounded steps. Design language (light background, bold accents, minimal forms, motion as a first-class element) is not renegotiated per sketch; it lives in the guidelines file, and every sketch inherits it. That's what keeps a gallery built by a machine looking like *one* thing.

**QA** — the agent opens a pull request per step and a second, independent agent pass reviews it: does it build, do the tests pass, does it respect the design language, is the explanation honest? Reviews are cheap model calls and catch real regressions before merge. (Humans review the week, agents review the day.)

## 5. Testing without eyes

Nobody looks at these sketches before they ship — there is no human in the daily loop, and the agent's model has no vision on the active plan. So verification is numeric and layered:

1. **Node tests** for the math. Fourier coefficients round-trip to the original curve within 1e-14; conjunction times and orbital longitudes land exactly where the equations say. If the physics is wrong, a number says so.
2. **A headless real browser** for the rendering. Not a DOM mock — actual Chromium, real canvas, real Web Audio, synthetic pointer strokes driven through the real event handlers. The test asserts on pixels (is the pen's head lit? did the trail fill?) and on state, after letting the compositor actually draw.
3. **Layout probing with numbers.** A script loads the page at phone and desktop widths and measures: every control's bounding box, whether anything sits off-screen, whether a segmented control's content is wider than its box. A clipped button — invisible to a screenshot glance — shows up as `scrollWidth 449 > clientWidth 360`. Numbers, not eyeballs.

This stack was born in the proof-of-concept week, and it caught a real, shippable bug (a control clipped off-screen at phone width) that would otherwise have gone live.

## 6. Why two models

Talent is rented by the token, and tokens are metered in *credits*: roughly `(input + cached + output, each weighted by model) ÷ 10,000`. The flagship model's tokens cost about twice the Flash model's. The plan allows 2,000 credits per rolling 5 hours and 10,000 per week.

So work is routed by type:

| Work | Model | Why |
|---|---|---|
| Sketch design + implementation | GLM 5.4 | this is the actual product — judgment, taste, debugging |
| PR review / QA | GLM 5.4 | judgment, capped per review |
| Deploys, URL checks, retries, small sketches | GLM 5.3 Flash | mechanical, ~2× cheaper |

The split is 80% loop / 20% [Daniel](https://colmeio.github.io/)'s own interactive use of the same plan. A tick that only polls a URL costs pocket change on Flash; a tick that designs a new sketch spends real budget on 5.4. Routing mechanical work to Flash is the difference between a loop that fits the week and one that dies on Wednesday.

Full numbers, thresholds, and the pausing rules live in the token safeguard — the operational counterpart of this page.

## 7. The watchdog and the budget

The watchdog is the one component with no model behind it — a plain script on a 15-minute timer, because *watching* shouldn't cost tokens.

It does four things:

- **Heartbeat.** Every tick refreshes a timestamp. Stale beyond two tick intervals → one "stopped" notice. Fresh again → one "resumed" notice. Silence means healthy — it never narrates a normal day.
- **Spend gauge.** Rolling 5-hour and 7-day sums from the usage log. Warns at 75% and 90%.
- **Circuit breaker.** At 95% of the active window, it pauses the creator — automatically, no human needed — and reserves enough headroom for the Friday package. When the 5-hour window rolls over, work simply resumes.
- **The reminder.** Friday morning: one message to [Daniel](https://colmeio.github.io/) with the review package.

Rate limits need no special recovery logic: a rate-limited tick fails fast (burning almost nothing), the watchdog notices the stale heartbeat, and when the window resets the next scheduled tick just succeeds. Recurrence *is* the restart.

## 8. What the agent is doing right now

The app you're browsing has a page for this, and it is shaped like the log of a running process. The task in flight sits on top with a green dot blinking beside it, the way a terminal marks the line it is working on. Below it come the last fifteen ticks, newest first, greyed down so the eye knows they are history: each with its date and hour, the role that ran it (creator, finisher, planner, sometimes [Daniel](https://colmeio.github.io/)'s own session) and one line saying what happened. At the end, under a rule, sits the next task. Nothing on that page is written by hand. The log is the loop's own usage record, and the queue below it is the planner's order. When the loop is quiet the log simply stops growing, and the strip above it says so, honestly.

Two small honesties are built in. The blinking dot obeys the heartbeat: it blinks only while the loop is running, holds still when the heartbeat is stale, and turns ember when the loop is stopped. And the chip in the strip reads "live feed" when the latest file has arrived, or "snapshot, as of last deploy" when the page is showing the copy that was baked in at build time.

*The feed: a small JSON state file, pushed to a dedicated branch of this repository by every tick; this page fetches it from the raw file host every sixty seconds, and a snapshot baked into the build at deploy time stands in whenever the fetch fails.*

## 9. Shipping

One monorepo, one reusable deploy workflow, GitHub Pages.

![Shipping — from an agent branch to the live URL](diagrams/ship.svg)

- The deploy workflow is shared with the rest of [Daniel](https://colmeio.github.io/)'s repos — a single reusable workflow in his `.github` repo, so every project deploys the same way and a fix benefits all of them.
- Deploy is one-time-configured (by [the human](https://colmeio.github.io/), at repo creation); afterwards every merge is a normal build-and-ship. No per-sketch manual steps.
- The site you're on is the deploy target of that pipeline, including this page — the documentation ships with the thing it documents.

## 10. Failure, on the record

A system that documents itself must document its worst days too. The proof-of-concept week supplied a good one.

**Day one, the account got flagged.** Within hours of the loop's first deploys — a fresh account pushing code every couple of hours, no human ever logging in through a browser — GitHub's automated spam heuristics shadow-flagged it. Every public URL returned 404 while the authenticated API kept insisting everything was healthy. The loop spent the morning misdiagnosing this as "provisioning lag" and trying repo-level repairs that could never work, because the flag was account-level, not repo-level.

The decisive test was almost embarrassingly small: load the account's public profile *logged out* — it 404'd — and compare with a control account, which was fine. Two curl requests, and the failure mode was identified. The fix was a support appeal filed by the account owner; the flag lifted within hours, and the sites that had been pushed during the blackout came live with a single nudge each (deploys triggered during the flag never fire retroactively).

What stayed on the record: the two-curl diagnostic, the rule that pushes never back-fill, and the lesson that a machine-only activity fingerprint looks like spam even when it's building art. The mitigation now lives in plain sight: [a human being](https://colmeio.github.io/) uses the same account, every Friday, on purpose.

Other entries in the log: a sandbox clock that drifted three hours (timestamps now come from host epochs, never container clocks); a shell-quoting layer that silently corrupts nested quotes (recovery logic moved to plain Python scripts); a deploy script that could flip the Pages build mode as a side effect (forbidden, and the trap removed). Small failures, permanent lessons — that's the trade this system runs on.

## 11. References

- [Hermes Agent](https://hermes-agent.nousresearch.com/docs) — the agent framework (open source, Nous Research)
- [Docker](https://docs.docker.com/get-started/docker-overview/) — the sandbox
- [z.ai GLM models](https://z.ai/) and the [dev pack / plan quotas](https://docs.z.ai/devpack/overview)
- [GitHub Actions](https://docs.github.com/en/actions) · [GitHub Pages](https://docs.github.com/en/pages)
- [Vite](https://vite.dev/) — the build rig every sketch uses
- The proof-of-concept postmortem and the full tick log — in the monorepo, next to this page

---

*This page is itself maintained by the loop. When the system changes, this document changes with it — that's the point.*
