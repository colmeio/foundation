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
    shotH: 750,
    mount: null,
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
    status: "live",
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
    status: "live",
    shot: shot04,
    shotW: 1200,
    shotH: 750,
    mount: null,
  },
];

export const byId = (id) => sketches.find((s) => s.id === id) || null;
