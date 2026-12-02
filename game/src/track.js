// Cinder Bay Loop — the track's shape, its racing line, and how the game
// measures progress along it. The loop is a closed Catmull-Rom spline through
// eleven hand-placed control points: a long start straight, a fast right-hand
// sweeper, a hairpin, a top straight, an S-curve and a tight left-hander back
// onto the straight. Corners are shaped so braking early pays off.
export const TRACK_WIDTH = 132;
export const TRACK_NAME = 'Cinder Bay Loop';

// Control points in world space (x right, y down). The race runs through them
// in order, starting on the bottom straight heading east.
export const CONTROL_POINTS = [
  [340, 1420],
  [1020, 1480],
  [1760, 1440],
  [2220, 1220],
  [2340, 820],
  [2120, 430],
  [1520, 330],
  [1020, 470],
  [760, 780],
  [470, 1020],
  [330, 1200],
];

const SAMPLES_PER_SPAN = 26;

// Seeded deterministic scatter, so the scenery never changes between runs.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the dense centreline polyline and the scenery that sits around it.
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SPAN; k++) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SPAN));
    }
  }
  // Cumulative distance along the loop, plus a heading per sample.
  const cum = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[samples.length];
  const headings = samples.map((p, i) => {
    const q = samples[(i + 1) % samples.length];
    return Math.atan2(q[1] - p[1], q[0] - p[0]);
  });
  // Curvature at each sample: heading change over the next 60 world units.
  const curve = samples.map((_, i) => {
    const ahead = (i + 8) % samples.length;
    let d = headings[ahead] - headings[i];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return Math.abs(d) / 60;
  });
  return {
    points: samples,
    cum,
    length,
    headings,
    curve,
    decorations: buildDecorations(samples),
    bounds: { minX: 180, minY: 180, maxX: 2500, maxY: 1640 },
  };
}

function buildDecorations(points) {
  const rand = seededRandom(20261202);
  const trees = [];
  const stands = [];
  const tyreStacks = [];
  // Scatter trees well clear of the asphalt.
  for (let tries = 0; tries < 900 && trees.length < 90; tries++) {
    const x = 180 + rand() * 2320;
    const y = 180 + rand() * 1460;
    let clear = true;
    for (let i = 0; i < points.length; i += 6) {
      if (Math.hypot(points[i][0] - x, points[i][1] - y) < TRACK_WIDTH / 2 + 70) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: 16 + rand() * 14, shade: rand() });
  }
  // Tyre stacks guard the outside of the three tightest corners.
  const corners = [52, 130, 205];
  for (const ci of corners) {
    const i = ci % points.length;
    const p = points[i];
    const h = Math.atan2(points[(i + 1) % points.length][1] - p[1], points[(i + 1) % points.length][0] - p[0]);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    for (let k = -2; k <= 2; k++) {
      tyreStacks.push({
        x: p[0] + nx * (TRACK_WIDTH / 2 + 34) + Math.cos(h) * k * 34,
        y: p[1] + ny * (TRACK_WIDTH / 2 + 34) + Math.sin(h) * k * 34,
      });
    }
  }
  // A grandstand and a flag gantry beside the start straight.
  stands.push({ x: 700, y: 1290, w: 420, h: 46 });
  return { trees, stands, tyreStacks };
}

// Distance along the track (0..length) for a point, given a hint index to
// search near first. Returns { index, s, lateral, dist }.
export function nearestOnTrack(track, x, y, hint = 0) {
  const pts = track.points;
  const count = pts.length;
  let best = -1;
  let bestD = Infinity;
  // Coarse sweep every 4th sample, then refine around the winner.
  for (let i = 0; i < count; i += 4) {
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  for (let k = -4; k <= 4; k++) {
    const i = (best + k + count) % count;
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const p = pts[best];
  const h = track.headings[best];
  const lateral = (x - p[0]) * -Math.sin(h) + (y - p[1]) * Math.cos(h);
  return { index: best, s: track.cum[best], lateral, dist: Math.sqrt(bestD) };
}

// A point on the centreline at distance s, with its heading.
export function pointAt(track, s) {
  const len = track.length;
  const wrapped = ((s % len) + len) % len;
  const pts = track.points;
  let lo = 0;
  let hi = pts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const j = (i + 1) % pts.length;
  const span = track.cum[j] === 0 ? len - track.cum[i] : track.cum[j] - track.cum[i];
  const t = span > 0 ? (wrapped - track.cum[i]) / span : 0;
  return {
    x: pts[i][0] + (pts[j][0] - pts[i][0]) * t,
    y: pts[i][1] + (pts[j][1] - pts[i][1]) * t,
    heading: track.headings[i],
    index: i,
  };
}

// How tight the road is a given distance ahead of s (0 = straight).
export function curvatureAhead(track, s, ahead) {
  const at = pointAt(track, s + ahead);
  return track.curve[at.index];
}

// Is a point on the asphalt (inside the track edges)?
export function isOnTrack(track, x, y, hint) {
  const near = nearestOnTrack(track, x, y, hint);
  return near.dist <= TRACK_WIDTH / 2 + 4;
}

// Draw the asphalt, curbs, start line and scenery in world space.
export function drawTrack(ctx, track) {
  const pts = track.points;
  const trace = (offset) => {
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      const h = track.headings[i % pts.length];
      const nx = -Math.sin(h) * offset;
      const ny = Math.cos(h) * offset;
      if (i === 0) ctx.moveTo(p[0] + nx, p[1] + ny);
      else ctx.lineTo(p[0] + nx, p[1] + ny);
    }
  };
  const strokeLoop = (width, style) => {
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  // Shoulder, then asphalt, then a lighter inner band.
  strokeLoop(TRACK_WIDTH + 22, '#c9b98a');
  strokeLoop(TRACK_WIDTH, '#3b4048');
  strokeLoop(TRACK_WIDTH - 14, '#454b56');

  // Red/white curbs on both edges.
  ctx.setLineDash([34, 34]);
  ctx.lineDashOffset = 0;
  trace(TRACK_WIDTH / 2 - 4);
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#d23b2e';
  ctx.stroke();
  trace(-TRACK_WIDTH / 2 + 4);
  ctx.stroke();
  ctx.lineDashOffset = 34;
  trace(TRACK_WIDTH / 2 - 4);
  ctx.strokeStyle = '#f2ede0';
  ctx.stroke();
  trace(-TRACK_WIDTH / 2 + 4);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx, track);
  drawDecorations(ctx, track);
}

function drawStartLine(ctx, track) {
  const p = track.points[0];
  const h = track.headings[0];
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  const half = TRACK_WIDTH / 2;
  const cols = 8;
  const rows = 2;
  const cellW = (half * 2) / cols;
  const cellH = 12;
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(h);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2ede0' : '#16181c';
      ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW + 0.5, cellH + 0.5);
    }
  }
  ctx.restore();
  // "START" painted on the road just past the line.
  ctx.save();
  ctx.translate(p[0] + Math.cos(h) * 90, p[1] + Math.sin(h) * 90);
  ctx.rotate(h);
  ctx.fillStyle = 'rgba(242, 237, 224, 0.85)';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', 0, 0);
  ctx.restore();
}

function drawDecorations(ctx, track) {
  const { trees, stands, tyreStacks } = track.decorations;
  for (const s of stands) {
    ctx.fillStyle = '#8a6d3b';
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.fillStyle = '#e8b34b';
    for (let i = 0; i < 7; i++) {
      ctx.fillRect(s.x + 14 + i * 58, s.y + 8, 34, 30);
    }
  }
  for (const t of tyreStacks) {
    ctx.fillStyle = '#1d1f24';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d44';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const tr of trees) {
    ctx.fillStyle = tr.shade > 0.5 ? '#1f5c2a' : '#276b33';
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(tr.x - tr.r * 0.3, tr.y - tr.r * 0.3, tr.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}
