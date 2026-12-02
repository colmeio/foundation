export function resampleClosed(points, n) {
  const m = points.length;
  const cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = points[i];
    const b = points[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const total = cum[m] || 1;
  const out = new Array(n);
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / n;
    while (seg < m - 1 && cum[seg + 1] < target) seg++;
    const a = points[seg];
    const b = points[(seg + 1) % m];
    const len = cum[seg + 1] - cum[seg] || 1;
    const u = (target - cum[seg]) / len;
    out[k] = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }
  return out;
}

export function epicyclesFromPoints(points) {
  const n = points.length;
  const half = Math.floor(n / 2);
  const out = [];
  for (let k = 0; k < n; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const phi = (-2 * Math.PI * k * i) / n;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      re += points[i].x * c - points[i].y * s;
      im += points[i].x * s + points[i].y * c;
    }
    re /= n;
    im /= n;
    out.push({
      freq: k <= half ? k : k - n,
      amp: Math.hypot(re, im),
      phase: Math.atan2(im, re),
    });
  }
  out.sort((a, b) => b.amp - a.amp);
  return out;
}

export function traceAt(eps, t, count) {
  let x = 0;
  let y = 0;
  const n = Math.min(count, eps.length);
  for (let i = 0; i < n; i++) {
    const e = eps[i];
    const a = 2 * Math.PI * e.freq * t + e.phase;
    x += e.amp * Math.cos(a);
    y += e.amp * Math.sin(a);
  }
  return { x, y };
}

export function smooth(points, passes = 1) {
  let p = points;
  for (let _ = 0; _ < passes; _++) {
    const q = p.slice();
    for (let i = 1; i < p.length - 1; i++) {
      q[i] = {
        x: (p[i - 1].x + 2 * p[i].x + p[i + 1].x) / 4,
        y: (p[i - 1].y + 2 * p[i].y + p[i + 1].y) / 4,
      };
    }
    p = q;
  }
  return p;
}

export function closeStroke(points, { snapRatio = 0.2 } = {}) {
  const m = points.length;
  if (m < 2) return points.slice();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const ext = Math.max(maxX - minX, maxY - minY) || 1;
  const a = points[0];
  const b = points[m - 1];
  const gap = Math.hypot(b.x - a.x, b.y - a.y);
  const out = points.slice();
  if (gap <= snapRatio * ext) {
    out.push({ x: a.x, y: a.y });
  } else {
    for (let i = m - 2; i > 0; i--) out.push(points[i]);
  }
  return out;
}
