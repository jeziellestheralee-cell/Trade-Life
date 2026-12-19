// Trade Life board geometry: a winding sea route from START (top) to FINISH (bottom).
// Pure drawing maths, no game rules. The route is a smooth curve through the waypoints
// below; the 100 spaces are placed at equal distances along it.

export const VIEW = { w: 1200, h: 1640 };

// Waypoints of the route, START first. Edit these to reshape the board.
// arc(): points around an island, so the route loops round it.
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const WAYPOINTS = [
  [110, 95], [330, 70], [560, 120], [790, 75], [1010, 110], [1110, 220], [1000, 300], [780, 280], [560, 300],
  ...arc(400, 420, 130, -80, -360, 9),           // first loop, round an island
  [700, 440], [900, 410], [1090, 470], [1110, 620], [960, 700], [760, 660], [560, 710], [360, 670], [170, 730], [100, 880],
  [230, 980], [450, 940], [640, 980],
  ...arc(850, 1080, 130, -150, 150, 10),         // second loop, round the lighthouse
  [600, 1230], [420, 1190], [230, 1250], [120, 1380], [260, 1500], [480, 1470], [700, 1530], [900, 1500], [1080, 1560],
];

function catmull(pts, perSeg = 40) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// Returns the route path and the centre of every space (n = 1..count).
export function layout(count) {
  const pts = catmull(WAYPOINTS);
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = acc[acc.length - 1];
  const step = total / (count - 1);
  const spots = [];
  let j = 0;
  for (let n = 0; n < count; n++) {
    const d = n * step;
    while (j < acc.length - 2 && acc[j + 1] < d) j++;
    const seg = acc[j + 1] - acc[j] || 1, t = (d - acc[j]) / seg;
    const [ax, ay] = pts[j], [bx, by] = pts[j + 1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    spots.push({ x: ax + dx * t, y: ay + dy * t, nx: -dy / len, ny: dx / len });
  }
  const d = 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L');
  return { d, spots, step };
}
