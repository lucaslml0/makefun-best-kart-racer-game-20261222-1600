// The Lantern Bay circuit: a closed Catmull-Rom centreline through a dusk
// harbour town, plus the market-alley shortcut that cuts the western S-bend.
// Geometry only — drawing lives in render.js, driving in karts.js.

import { TRACK_WIDTH, ALLEY_WIDTH, clamp, angleWrap } from './config.js';

// Control points, clockwise from the start/finish line on the waterfront.
// East is the canal bridge, north-east the lighthouse hairpin, north the
// market, west the S-bend the alley shortcuts, south the tram straight.
const CONTROL = [
  [900, 1630],   // start / finish, heading east
  [1400, 1650],
  [1850, 1600],
  [2240, 1430],  // waterfront sweep
  [2430, 1080],  // canal bridge
  [2330, 720],
  [2140, 510],   // lighthouse hairpin, in
  [1880, 300],   // lighthouse hairpin, apex
  [1560, 360],   // hairpin out
  [1390, 610],   // market esses, dip
  [1130, 440],
  [830, 385],    // market straight
  [545, 565],
  [395, 890],    // western S-bend
  [575, 1130],
  [430, 1390],
  [590, 1560],
];

const SAMPLES = 720;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = [];
  const n = CONTROL.length;
  const per = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmull(p0, p1, p2, p3, j / per));
  }
  // Arc lengths, tangents, normals, curvature.
  const m = pts.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < m; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % m];
    const seg = Math.hypot(nx - x, ny - y);
    samples.push({ x, y, s: length, seg });
    length += seg;
  }
  for (let i = 0; i < m; i++) {
    const prev = samples[(i - 1 + m) % m], cur = samples[i], next = samples[(i + 1) % m];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    cur.tx = tx; cur.ty = ty;
    cur.nx = -ty; cur.ny = tx;              // left-hand normal
    cur.angle = Math.atan2(ty, tx);
  }
  for (let i = 0; i < m; i++) {
    const a = samples[(i - 6 + m) % m], b = samples[(i + 6) % m];
    const span = ((b.s - a.s) + length) % length || 1;
    samples[i].curvature = angleWrap(b.angle - a.angle) / span; // rad per unit
  }
  return { samples, length };
}

const centre = buildCentreline();
export const TRACK_LENGTH = centre.length;
export const SAMPLES_LIST = centre.samples;

// The market alley: a narrow cobbled cut inside the western S-bend.
// It rejoins before the tram straight, so checkpoints still count in order.
export const ALLEY = [
  [478, 712], [585, 905], [668, 1115], [712, 1325], [655, 1522],
];
export const ALLEY_CRATES = [
  { x: 618, y: 1002, r: 21 }, { x: 700, y: 1218, r: 21 }, { x: 655, y: 1430, r: 19 },
];

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  const cx = ax + dx * t, cy = ay + dy * t;
  return { dist: Math.hypot(px - cx, py - cy), x: cx, y: cy, t };
}

export function alleyInfo(x, y) {
  let best = null;
  for (let i = 0; i < ALLEY.length - 1; i++) {
    const d = distToSegment(x, y, ALLEY[i][0], ALLEY[i][1], ALLEY[i + 1][0], ALLEY[i + 1][1]);
    if (!best || d.dist < best.dist) best = { ...d, seg: i };
  }
  return best;
}

// Nearest centreline sample: brute force over 720 points is cheap at 8 karts
// and avoids window-tracking bugs when a kart takes the alley or spins.
export function nearestOnTrack(x, y) {
  let best = null, bestD2 = Infinity;
  for (const sm of SAMPLES_LIST) {
    const dx = x - sm.x, dy = y - sm.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = sm; }
  }
  const lateral = (x - best.x) * best.nx + (y - best.y) * best.ny;
  return { sample: best, s: best.s, lateral, dist: Math.sqrt(bestD2) };
}

export function pointAt(s, lateral = 0) {
  const wrapped = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  // Binary search the sample at or before s, then interpolate.
  let lo = 0, hi = SAMPLES_LIST.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SAMPLES_LIST[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = SAMPLES_LIST[lo];
  const b = SAMPLES_LIST[(lo + 1) % SAMPLES_LIST.length];
  const t = a.seg > 0 ? clamp((wrapped - a.s) / a.seg, 0, 1) : 0;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  return {
    x: x + a.nx * lateral, y: y + a.ny * lateral,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    angle: a.angle, curvature: a.curvature,
  };
}

// Is a point on drivable surface (main track or alley)?
export function surfaceAt(x, y) {
  const near = nearestOnTrack(x, y);
  if (near.dist <= TRACK_WIDTH / 2) return { kind: 'track', near };
  const alley = alleyInfo(x, y);
  if (alley.dist <= ALLEY_WIDTH / 2) return { kind: 'alley', near, alley };
  return { kind: 'off', near, alley };
}

// Checkpoint gates every eighth of a lap; crossing them in order is what
// makes a lap count, so cutting across the infield never pays.
export const GATE_COUNT = 8;
export function gateIndexAt(s) {
  return Math.floor((((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH) / TRACK_LENGTH * GATE_COUNT) % GATE_COUNT;
}

// Item-box rows and boost pads, as lap fractions with lateral offsets.
export const ITEM_ROWS = [
  { frac: 0.045, laterals: [-46, 0, 46] },
  { frac: 0.205, laterals: [-40, 40] },
  { frac: 0.365, laterals: [-46, 0, 46] },
  { frac: 0.525, laterals: [-40, 40] },
  { frac: 0.685, laterals: [-46, 0, 46] },
  { frac: 0.845, laterals: [-40, 40] },
];
export const BOOST_PADS = [
  { frac: 0.135, lateral: 0 }, { frac: 0.455, lateral: -24 },
  { frac: 0.765, lateral: 24 }, { frac: 0.924, lateral: 0 }, // last pad: run to the line
];

// Grid slots behind the line: two abreast, four rows, pole on the inside.
export function gridSlot(index) {
  const row = Math.floor(index / 2);
  const side = index % 2 === 0 ? -40 : 40;
  const s = -58 - row * 82; // a little air between rows so nobody clips at GO
  const p = pointAt(s, side);
  return { x: p.x, y: p.y, angle: p.angle, s };
}
