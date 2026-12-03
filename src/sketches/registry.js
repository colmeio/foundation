import shot01 from "./01-epicycles/shot.jpg";
import shot02 from "./02-laplace/shot.jpg";
import shot03 from "./03-voronoi/shot.jpg";
import shot04 from "./04-ulam/shot.jpg";

export const sketches = [
  {
    id: "01-epicycles",
    title: "Epicycles",
    field: "Fourier analysis",
    pitch: "A pen rides circles that ride circles — and when the drawing is done, it plays back as a chord.",
    concept: "Any closed line is a sum of rotating circles. Draw enough of them, one riding the next, and their tips trace the line exactly — that is a Fourier series.",
    accent: "ember",
    status: "live",
    shot: shot01,
    shotW: 1200,
    shotH: 900,
    mount: () => import("./01-epicycles/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "A pen is riding a chain of circles, and the line it leaves behind is a drawing — a butterfly, a heart, any closed line at all. Each circle sits on the rim of the one before it and spins at its own speed; the pen is the last rim in the chain. With enough circles the pen retraces the original line exactly. The faint dots are the original samples, shown only so you can see what the machine is aiming at — it never looks at them again while drawing.",
      how: "This is a Fourier series, performed instead of derived. Any closed curve can be written as a sum of rotating arrows — one term per circle. When a line arrives, the machine measures it and works out each circle's size and starting angle; that measuring step is the Fourier transform. Then it just lets the circles spin and follows the tip. Fewer circles give a loose, wobbly impression; more circles snap the drawing into focus — try the slider.",
      sound:
        "Turn sound on and the drawing becomes a chord. Every circle in the chain is one oscillator: the pen's horizontal motion feeds your left ear, its vertical motion your right, and the tempo slider sets the pitch — a faster pen is a higher tone. What you hear is literally the same sum of circles, played through air instead of ink. It starts only when you press the button, and the button turns it off again.",
      play:
        "Draw on the canvas and the machine rebuilds your line from circles. Open strokes are retraced backwards so they close without a seam. The side bar tunes the machine: circles trades fidelity for abstraction, tempo sets the pace, target dots show the samples. Keyboard: space pauses, s toggles sound, number keys load lines — 1–5 are the presets, 6 becomes your line once you have drawn one.",
    },
  },
  {
    id: "02-laplace",
    title: "Laplace Resonance",
    field: "Orbital mechanics",
    pitch: "Three orbits locked in rhythm, like Io, Europa and Ganymede — resonance as a music machine.",
    concept: "Gravity can lock three orbits into a strict beat: for every lap the inner body takes, the outer ones take exactly two and four. The pattern repeats forever, like a bar of music written by Newton.",
    accent: "tide",
    status: "live",
    shot: shot02,
    shotW: 1496,
    shotH: 1124,
    mount: () => import("./02-laplace/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "Three moons circle Jupiter in a strict 4 : 2 : 1 lock — Io laps four times for every single lap of Ganymede, Europa exactly two. The outer ring is a clock face and Ganymede is its hand: one full orbit is one bar. Every time two moons meet, a beam fires from Jupiter through the pair, and the meeting is stamped on the ring where the hand stands. Six meetings per bar, always the same six moments — gravity keeping time.",
      how: "The three real Galilean moons sit in this exact lock, and it holds because of one bookkeeping rule: the relation λIo − 3λEuropa + 2λGanymede = 180° never drifts. In the sketch the two inner moons run free and the rule quietly steers Ganymede so the sum stays pinned — which is why meetings can only happen at fixed moments and fixed places. Press co-rotate to sit on Ganymede and the spinning sky stops: Io sprints three laps, Europa one, and every meeting happens at the same few doorways. Add eccentricity and the orbits stop being circles — the meetings keep their count but their timing leans, the way a swung triplet leans in music. The small sequencer in the side bar is the bar written out: one row per pair, one column per step, the playhead sweeping live.",
      sound:
        "Turn sound on and the rhythm becomes audible. Each meeting is a mallet strike — the inner moon — on a resonator — the outer one: Io lands a bright tick, Europa an ice bell, and the once-a-bar Europa–Ganymede meeting is the deep downbeat. What you hear is the same schedule the beams show, nothing added. It starts only when you press the button, and the button turns it off again.",
      play:
        "The side bar tunes the machine: tempo sets Io's period and the whole bar breathes with it; libration lets the Laplace angle sway and the marks on the ring wobble; eccentricity swings the triplets' timing. Mute any pair to hear what its line alone contributes, toggle trails, or sit on Ganymede with co-rotate and watch the pattern hold still. Keyboard: space toggles sound, 1 2 3 mute the pairs, t trails, f co-rotate, p pause.",
    },
  },
  {
    id: "03-voronoi",
    title: "Voronoi Gravity",
    field: "Computational geometry",
    pitch: "Seeds fall and split the plane into cells — every border sits exactly between two neighbors.",
    concept: "Drop points on a plane and give each one the territory closer to it than to any other: the result is a Voronoi tessellation. Let the seeds fall under gravity and the cells collide, merge and settle like sand.",
    accent: "moss",
    status: "live",
    shot: shot03,
    shotW: 1496,
    shotH: 1122,
    mount: () => import("./03-voronoi/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "Seeds rain from the top of the plane and fall until each reaches its own resting spot. The instant a seed lands it becomes a site, and every point of the plane closer to it than to any other site takes its tint — so a mineral mosaic crystallizes one cell at a time. The darker seams are the borders where two cells meet: every point on a seam sits exactly between its two neighbors. When the plane is full it holds for a moment, dissolves, and grows again — the whole life of a crystal, on a loop.",
      how:
        "This is a Voronoi tessellation built the brute-force way: for every dot of a coarse grid, walk the list of landed seeds and keep the one with the smallest squared distance — no square roots needed. A second pass compares each dot with its left and upper neighbor; a different owner means the dot sits on a border, which is what draws the seams. The rain is honest physics: velocity grows with gravity every tick, is capped at terminal speed, and each seed drifts sideways and bounces softly off the walls. The grid is only 160 dots wide, but it is drawn with smoothing off, so every dot becomes a crisp crystal facet. The whole tessellation is recomputed only when a seed lands — between landings it costs nothing.",
      play:
        "Click anywhere on the plane to drop a seed exactly there — it falls from the top and claims its cell around that spot. The side bar tunes the machine: gravity makes the rain fast or lazy, seeds sets how full the plane gets before it dissolves and regrows. Keyboard: space pauses, r resets the plane, a toggles the automatic rain.",
    },
  },
  {
    id: "04-ulam",
    title: "Ulam Galaxy",
    field: "Number theory",
    pitch: "Count outward in a spiral and mark the primes — a hidden geometry appears, no formula required.",
    concept: "Write the integers in a spiral and highlight the primes: they cluster along unexpected diagonals. Nobody ordered them there — divisibility draws its own galaxy.",
    accent: "nebula",
    status: "in progress",
    shot: shot04,
    shotW: 1200,
    shotH: 750,
    mount: null,
  },
];

export const byId = (id) => sketches.find((s) => s.id === id) || null;
