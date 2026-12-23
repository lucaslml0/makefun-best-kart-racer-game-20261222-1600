// Lantern Bay Grand Prix — shared constants and the starting grid.
// A dusk harbour-town kart racer: cobbled waterfront, a lighthouse hairpin,
// a canal bridge, market awnings and one alley shortcut worth finding.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const TRACK_WIDTH = 168;          // main circuit, world units
export const ALLEY_WIDTH = 78;           // market-alley shortcut
export const WORLD = { w: 2900, h: 2050 };

// Driving feel, tuned so a clean lap takes roughly nineteen seconds
// (verified headlessly: autopilot laps land at 18.2–19.8 s).
export const DRIVE = {
  accel: 330,          // units / s^2 under power
  brake: 520,
  reverseMax: 130,
  topSpeed: 452,
  boostTop: 640,
  boostAccel: 560,
  drag: 0.32,          // quadratic-ish rolling drag coefficient
  grip: 7.5,           // lateral velocity kill rate, normal driving
  driftGrip: 2.1,      // ...while drifting (the slide)
  steerRate: 2.55,     // rad / s at full lock, speed-scaled
  driftSteerBonus: 1.22,
  offTrackTop: 205,    // cobbles and puddles are slow
  kartRadius: 19,
};

// Eight racers, distinct liveries and temperaments. Index 0 is the player.
export const RACERS = [
  { name: 'YOU',     driver: 'You',     body: '#ffb52e', trim: '#7a3b00', helmet: '#fff3d6', skill: 1.00, aggression: 0.5 },
  { name: 'MARINA',  driver: 'Marina',  body: '#e84a5f', trim: '#6e1220', helmet: '#ffe3e8', skill: 0.985, aggression: 0.8 },
  { name: 'OTTO',    driver: 'Otto',    body: '#2ec4b6', trim: '#0b4f4a', helmet: '#d9fff9', skill: 0.965, aggression: 0.4 },
  { name: 'JUNIPER', driver: 'Juniper', body: '#7bc950', trim: '#2d5a16', helmet: '#efffdc', skill: 0.975, aggression: 0.6 },
  { name: 'CASPIAN', driver: 'Caspian', body: '#4a7de8', trim: '#16295e', helmet: '#dbe7ff', skill: 0.955, aggression: 0.7 },
  { name: 'PRIMROSE',driver: 'Primrose',body: '#c86dd7', trim: '#571a63', helmet: '#f7e3ff', skill: 0.945, aggression: 0.35 },
  { name: 'BRAM',    driver: 'Bram',    body: '#f2762e', trim: '#6e2c07', helmet: '#ffe8d6', skill: 0.935, aggression: 0.9 },
  { name: 'SABLE',   driver: 'Sable',   body: '#5b5f97', trim: '#23233f', helmet: '#e6e7ff', skill: 0.925, aggression: 0.55 },
];

// The four items. `icon` is drawn, never loaded; `blurb` is shown in help.
export const ITEMS = {
  boost:    { label: 'Lantern Boost',   short: 'BOOST',  colour: '#ffb52e', blurb: 'A burst of lantern-flame speed.' },
  shield:   { label: 'Bubble Shield',   short: 'SHIELD', colour: '#6fd3e7', blurb: 'A soap bubble that eats one hit.' },
  oil:      { label: 'Oil Slick',       short: 'OIL',    colour: '#3a3f5c', blurb: 'Drop it behind you. One spin, then gone.' },
  firework: { label: 'Seeker Firework', short: 'SEEKER', colour: '#e84a5f', blurb: 'Homes on the kart ahead. One spin.' },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Comeback weighting: the further back you run, the better the box treats you.
// Rows are race position 1..8, columns follow ITEM_KEYS order.
export const ITEM_WEIGHTS = [
  [0.18, 0.34, 0.38, 0.10],
  [0.24, 0.30, 0.30, 0.16],
  [0.30, 0.26, 0.24, 0.20],
  [0.34, 0.22, 0.18, 0.26],
  [0.36, 0.18, 0.14, 0.32],
  [0.38, 0.14, 0.10, 0.38],
  [0.40, 0.10, 0.08, 0.42],
  [0.42, 0.08, 0.06, 0.44],
];

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// Deterministic RNG (mulberry32) so ?seed= and the staged shots reproduce.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
