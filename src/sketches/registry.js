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
    status: "in progress",
    shot: shot02,
    shotW: 1200,
    shotH: 822,
    mount: null,
  },
  {
    id: "03-voronoi",
    title: "Voronoi Gravity",
    field: "Computational geometry",
    pitch: "Seeds fall and split the plane into cells — every border sits exactly between two neighbors.",
    concept: "Drop points on a plane and give each one the territory closer to it than to any other: the result is a Voronoi tessellation. Let the seeds fall under gravity and the cells collide, merge and settle like sand.",
    accent: "moss",
    status: "in progress",
    shot: shot03,
    shotW: 1200,
    shotH: 822,
    mount: null,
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
