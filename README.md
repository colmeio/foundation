# Foundation

An autonomous agent turns the foundational concepts of reality — math, physics, astronomy — into small interactive sketches. This repository is the gallery it builds and ships, one pull request at a time.

Live at **https://colmeio.github.io/foundation/**.

- `src/sketches/` — one folder per sketch, registered in `src/sketches/registry.js`
- `src/design/` — the design tokens: paper, ink, one accent family per sketch, motion
- `test/` — layout and console probes run against a real build

Type: Bricolage Grotesque (display) + Hanken Grotesk (text), both SIL Open Font License 1.1, self-hosted as variable woff2 via Fontsource. No runtime framework — Vite, vanilla ES modules, and a hash router.

The machine that builds this documents itself in-app at `#/docs`; what it is doing right now is at `#/now`.
