import shot01 from "./01-epicycles/shot.jpg";
import shot02 from "./02-laplace/shot.jpg";
import shot03 from "./03-voronoi/shot.jpg";
import shot04 from "./04-ulam/shot.jpg";
import shot05 from "./05-turing/shot.jpg";
import shot06 from "./06-chladni/shot.jpg";

export const sketches = [
  {
    id: "01-epicycles",
    title: "Epicycles",
    pitch: "A pen rides circles that ride circles, and the line it leaves behind is any drawing you like.",
    concept: "Any closed line is a sum of rotating circles. Draw enough of them, one riding the next, and their tips trace the line exactly. That is a Fourier series.",
    accent: "ember",
    shot: shot01,
    shotW: 1200,
    shotH: 900,
    mount: () => import("./01-epicycles/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "A pen is riding a chain of circles, and the line it leaves behind is a drawing: a butterfly, a heart, any closed line at all. Each circle sits on the rim of the one before it and spins at its own speed; the pen is the last rim in the chain. With enough circles the pen retraces the original line exactly. The faint dots are the original samples, shown only so you can see what the machine is aiming at. It never looks at them again while drawing.",
      how: "This is a Fourier series, performed instead of derived. Any closed curve can be written as a sum of rotating arrows: one term per circle. When a line arrives, the machine measures it and works out each circle's size and starting angle; that measuring step is the Fourier transform. Then it just lets the circles spin and follows the tip. Fewer circles give a loose, wobbly impression; more circles snap the drawing into focus. Try the slider.",
      play:
        "Draw on the canvas and the machine rebuilds your line from circles. Open strokes are retraced backwards so they close without a seam. The side bar tunes the machine: circles trades fidelity for abstraction, tempo sets the pace, target dots show the samples. Keyboard: space pauses, number keys load lines, 1 to 5 are the presets and 6 becomes your line once you have drawn one.",
    },
  },
  {
    id: "02-laplace",
    title: "Laplace Resonance",
    pitch: "Three orbits locked in rhythm, like Io, Europa and Ganymede: resonance as a music machine.",
    concept: "Gravity can lock three orbits into a strict beat: for every lap the inner body takes, the outer ones take exactly two and four. The pattern repeats forever, like a bar of music written by Newton.",
    accent: "tide",
    shot: shot02,
    shotW: 1496,
    shotH: 1124,
    mount: () => import("./02-laplace/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "Three moons circle Jupiter in a strict 4 : 2 : 1 lock: Io laps four times for every single lap of Ganymede, Europa exactly two. The outer ring is a clock face and Ganymede is its hand: one full orbit is one bar. Every time two moons meet, a beam fires from Jupiter through the pair, and the meeting is stamped on the ring where the hand stands. Six meetings per bar, always the same six moments. Gravity keeping time.",
      how: "The three real Galilean moons sit in this exact lock, and it holds because of one bookkeeping rule: the relation λIo − 3λEuropa + 2λGanymede = 180° never drifts. In the sketch the two inner moons run free and the rule quietly steers Ganymede so the sum stays pinned, which is why meetings can only happen at fixed moments and fixed places. Press co-rotate to sit on Ganymede and the spinning sky stops: Io sprints three laps, Europa one, and every meeting happens at the same few doorways. Add eccentricity and the orbits stop being circles: the meetings keep their count but their timing leans, the way a swung triplet leans in music. The small sequencer in the side bar is the bar written out: one row per pair, one column per step, the playhead sweeping live.",
      sound:
        "Turn sound on and the rhythm becomes audible. Each meeting is a strike: the inner moon is the mallet, the outer one the resonator. Io lands a bright tick, Europa an ice bell, and the once-a-bar Europa–Ganymede meeting is the deep downbeat. What you hear is the same schedule the beams show, nothing added. It starts only when you press the button, and the button turns it off again.",
      play:
        "The side bar tunes the machine: tempo sets Io's period and the whole bar breathes with it; libration lets the Laplace angle sway and the marks on the ring wobble; eccentricity swings the triplets' timing. Mute any pair to hear what its line alone contributes, toggle trails, or sit on Ganymede with co-rotate and watch the pattern hold still. Keyboard: space toggles sound, 1 2 3 mute the pairs, t trails, f co-rotate, p pause.",
    },
  },
  {
    id: "03-voronoi",
    title: "Voronoi Gravity",
    pitch: "Seeds fall and split the plane into cells: every border sits exactly between two neighbors.",
    concept: "Drop points on a plane and give each one the territory closer to it than to any other: the result is a Voronoi tessellation. Let the seeds fall under gravity and the cells collide, merge and settle like sand.",
    accent: "moss",
    shot: shot03,
    shotW: 1496,
    shotH: 1122,
    mount: () => import("./03-voronoi/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "Seeds rain from the top of the plane and fall until each reaches its own resting spot. The instant a seed lands it becomes a site, and every point of the plane closer to it than to any other site takes its tint, so a mineral mosaic crystallizes one cell at a time. The darker seams are the borders where two cells meet: every point on a seam sits exactly between its two neighbors. When the plane is full it holds for a moment, dissolves, and grows again. The whole life of a crystal, on a loop.",
      how:
        "This is a Voronoi tessellation cut out with imaginary scissors. Each cell starts as the whole plane; for every other seed, the half of the plane that lies closer to that other seed is sliced away along the straight line exactly between the two. What is left is a polygon with straight sides, so every seam is a true straight line, drawn thin and smooth rather than as a staircase of blocks. The rain is honest physics: velocity grows with gravity every tick, is capped at terminal speed, and each seed drifts sideways and bounces softly off the walls. When a seed lands, its new cell fades in over half a second inside the ring that marks the landing. The whole tessellation is recomputed only when a seed lands; between landings it costs nothing.",
      play:
        "Click anywhere on the plane to drop a seed exactly there: it falls from the top and claims its cell around that spot. The side bar tunes the machine: gravity makes the rain fast or lazy, seeds sets how full the plane gets before it dissolves and regrows. Keyboard: space pauses, r resets the plane, a toggles the automatic rain.",
    },
  },
  {
    id: "04-ulam",
    title: "Ulam Galaxy",
    pitch: "Count outward in a spiral and mark the primes: a hidden geometry appears, no formula required.",
    concept: "Write the integers in a spiral and highlight the primes: they cluster along unexpected diagonals. Nobody ordered them there. Divisibility draws its own galaxy.",
    accent: "nebula",
    shot: shot04,
    shotW: 1496,
    shotH: 1124,
    mount: () => import("./04-ulam/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "A spiral of numbers, turning slowly on paper. Start at one in the middle and wind outward in a square spiral of 180,625 integers, then keep only the primes: 16,393 survive, roughly one number in every eleven, and each survivor becomes a star. The stars are not scattered at random. They crowd onto long diagonals, the fossil tracks of hidden formulas, twice as densely as the plane average. The deepest violet gathers at the core and thins to a pale rim, a disc of fourteen thousand dust motes turns a shade slower than the stars behind it, and the axes and main diagonals burn a step brighter. That is where the structure lives.",
      how:
        "Two classical pieces of arithmetic, done once when the page loads. First a sieve of Eratosthenes crosses out every composite up to 180,625; what survives is the prime list. Then an Ulam spiral walks the integers along a square path, so every number owns one cell of a 425 × 425 grid, and the primes are read back through their cells. The diagonals you see are real arithmetic: whole families of quadratic polynomials, like Euler's n² + n + 41, prime for every n from 0 to 39, pin prime after prime onto single diagonal lines. The rest is stagecraft. Stars and dust are baked once into two offscreen images, rotated at different speeds for a cheap parallax, and every random choice that shapes the galaxy is seeded, so the stars and dust you see are the same ones on every visit. It turns only because time is being added to an angle; pause it and nothing is lost.",
      play:
        "The side bar drives the machine. Spin sets how fast time flows: 0 holds the sky perfectly still, 2.5× races it. Dust and trails switch the two layers of the illusion on and off. On the canvas itself the scroll wheel zooms from the full disc down to a close-up of the core, and dragging steers the sky: sideways to spin it, vertically to zoom. Keyboard: space pauses, d toggles dust, t toggles trails.",
    },
  },
  {
    id: "05-turing",
    title: "Turing Garden",
    pitch: "Two chemicals chase each other across the page, and out of the chase spots and stripes grow on their own. Alan Turing's 1952 recipe for animal coats, performed live.",
    concept: "In 1952 Alan Turing asked how a uniform ball of cells paints itself into stripes and spots. His answer needed no painter: two chemicals, one that feeds a pattern and one that starves it, spreading at different speeds. Their push and pull alone breaks the evenness: leopard spots, zebra stripes and coral reefs are what that argument looks like.",
    accent: "coral",
    shot: shot05,
    shotW: 1496,
    shotH: 1124,
    mount: () => import("./05-turing/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "A quiet page, and on it a coat is growing. Five soft seeds of chemical were dropped when you arrived, and wherever the second chemical has caught up with the first, coral blooms. In the mitosis recipe the blooms swell until they split in two, like cells dividing. Then the daughters swell and split again, until the whole page wears leopard spots. Nothing is drawn in advance: the pattern is being computed as you watch, cell by cell, out of a page that started perfectly even.",
      how:
        "This is the Gray–Scott reaction, the cleanest laboratory version of Turing's idea. Every cell of a 192-wide grid holds two numbers: u, the feeder chemical, and v, the coral one. Each step, u turns into v wherever they meet, and the more v is already there the faster it grows, while both are washed away at a steady drip. And u spreads twice as fast as v. That speed mismatch is the entire trick: the fast feeder outruns the slow bloomer, so every lump of coral ends up ringed by the starvation it caused, and the even page breaks into spots on its own. The recipes in the side bar are points on John Pearson's 1993 map of this system: pairs of feed rate and wash rate with names like mitosis, coral and labyrinth. Switching one does not clear the page: the same chemicals simply reorganize under the new rules, spots melting into lanes or lanes dissolving into breathing rings. The grid wraps around its edges like a torus, so patterns leaving one side re-enter the other, and every random choice comes from one seeded generator: the same seed always grows the same coat.",
      play:
        "Paint on the canvas to press your own brush of seed chemical into the page, then watch the coat regrow around it. The side bar steers the chemistry. Recipe picks the regime: mitosis for splitting spots, pulses for solitons that breathe, coral for a slow reef, labyrinth for mazes, worms for restless lanes; speed sets how fast time flows; brush sets your painting width. Keyboard: space pauses, r resets to the five original seeds, 1–5 switch recipes.",
    },
  },
  {
    id: "06-chladni",
    title: "Chladni Plate",
    pitch: "A plate is made to sing and the sand on it runs to the quiet places: standing waves drawn in grains.",
    concept: "In 1787 Ernst Chladni drew a violin bow across a metal plate covered with sand, and the sand jumped into curves. Where the plate shakes the sand is bounced away; where it stands still the sand collects. The curves are a picture of silence: the nodal lines of a standing wave.",
    accent: "cobalt",
    shot: shot06,
    shotW: 1496,
    shotH: 1124,
    mount: () => import("./06-chladni/sketch.js").then((m) => m.mount),
    about: {
      seeing:
        "A square plate with sand scattered evenly over it. Then the hum starts and the grains take off: each one slides toward the nearest quiet line and settles there, and in two seconds the scattered dust has become a drawing of dark curves. The lines are where the plate is not moving. Change the figure and the lines travel: the sand does not snap to the new pattern, it flows there, every grain following the ground as it shifts under it. Drag a finger across the plate and the line is wiped away, then heals.",
      how:
        "A standing wave on a square plate can be written as one short rule. For every point of the plate the rule takes two whole numbers, m and n, and returns how far the plate moves there: the product of two cosines along x and y, minus the same product with the two numbers swapped. Wherever that value crosses zero the plate is still, and those zero crossings are the curves the sand finds. In the sketch every grain reads the slope under it and steps downhill toward the nearest zero, with a little random tumble thrown in, the way real grains bounce on a vibrating plate; near the line the shaking fades, so the grain slows and comes to rest. Two hundred years ago this was a surprise on a brass plate. Here it is computed for every grain sixty times a second. The diagonal through the middle is always a line, because swapping the two numbers flips the sign of the rule. You hear nothing: the sketch is silent on purpose, the singing happens only in the numbers. Every tumble comes from one seeded generator, so the same seed scatters the same dust.",
      play:
        "Drag across the plate to stir the sand off its lines and watch it settle again. The side bar chooses the figure: the presets jump to four classic pairs, and the m and n sliders pick any pair from 1 to 8, with the sand flowing between figures as you move them. Sand sets how many grains are on the plate. Keyboard: space pauses, s scatters, r resets, 1 to 4 pick the presets.",
    },
  },
];

export const byId = (id) => sketches.find((s) => s.id === id) || null;
