const TAU = Math.PI * 2;

export function normalize(pts) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const s = 1.9 / Math.max(maxX - minX, maxY - minY);
  return pts.map((p) => ({ x: (p.x - cx) * s, y: (p.y - cy) * s }));
}

function param(fn, steps = 1600) {
  const pts = [];
  for (let i = 0; i < steps; i++) pts.push(fn((TAU * i) / steps));
  return normalize(pts);
}

export const SHAPES = [
  {
    id: "butterfly",
    label: "Butterfly",
    points: () =>
      param((t) => {
        const r = Math.exp(Math.sin(t)) - 2 * Math.cos(4 * t) + Math.pow(Math.sin((2 * t - Math.PI) / 24), 5);
        return { x: r * Math.sin(t), y: r * Math.cos(t) };
      }),
  },
  {
    id: "heart",
    label: "Heart",
    points: () =>
      param((t) => ({
        x: 16 * Math.pow(Math.sin(t), 3),
        y: 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t),
      })),
  },
  {
    id: "infinity",
    label: "Infinity",
    points: () =>
      param((t) => {
        const d = 1 + Math.sin(t) * Math.sin(t);
        return { x: Math.cos(t) / d, y: (Math.sin(t) * Math.cos(t)) / d };
      }),
  },
  {
    id: "star",
    label: "Pentagram",
    points: () => {
      const v = [];
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k * TAU) / 5;
        v.push({ x: Math.cos(a), y: Math.sin(a) });
      }
      const order = [0, 2, 4, 1, 3];
      const pts = [];
      for (let i = 0; i < 5; i++) {
        const a = v[order[i]];
        const b = v[order[(i + 1) % 5]];
        for (let j = 0; j < 80; j++) {
          const u = j / 80;
          pts.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
        }
      }
      return normalize(pts);
    },
  },
  {
    id: "trefoil",
    label: "Trefoil",
    points: () =>
      param((t) => ({
        x: Math.sin(t) + 2 * Math.sin(2 * t),
        y: Math.cos(t) - 2 * Math.cos(2 * t),
      })),
  },
];
