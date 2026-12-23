// Kart physics and rival AI. Driving is velocity-based: grip kills the
// sideways component of velocity, drifting relaxes that grip so the kart
// slides, and releasing a charged drift pays out a mini-boost.

import { DRIVE, RACERS, TRACK_WIDTH, ALLEY_WIDTH, clamp, angleWrap } from './config.js';
import { pointAt, nearestOnTrack, alleyInfo, surfaceAt, ALLEY, ALLEY_CRATES, TRACK_LENGTH } from './track.js';

const ALLEY_ENTRY_S = nearestOnTrack(ALLEY[0][0], ALLEY[0][1]).s;
const ALLEY_EXIT_S = nearestOnTrack(ALLEY[ALLEY.length - 1][0], ALLEY[ALLEY.length - 1][1]).s;

export function createKart(index, slot) {
  const racer = RACERS[index];
  return {
    index, racer, isPlayer: index === 0,
    x: slot.x, y: slot.y, vx: 0, vy: 0, angle: slot.angle,
    steerVis: 0, throttleVis: 0,
    drift: { active: false, dir: 0, charge: 0, tier: 0 },
    boostT: 0, spinT: 0, shieldT: 0, invulnT: 0,
    item: null, rouletteT: 0, rouletteShown: null,
    s: slot.s, lateral: 0, progress: slot.s, lap: 1,
    lapStart: 0, lapTimes: [], bestLap: Infinity,
    finished: false, finishTime: 0, position: index + 1,
    surface: 'track', wrongWay: false, scrapeT: 0,
    ai: {
      phase: index * 1.7, itemTimer: 2 + index, alley: false, alleyWp: 0,
      wander: 0, stuckT: 0,
    },
  };
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
}
export function speedOf(kart) { return Math.hypot(kart.vx, kart.vy); }

// control: {steer -1..1, throttle -1..1, drift bool, speedFactor}
// events: callbacks {onDriftBoost(kart,tier), onTier(kart,tier), onScrape(kart)}
export function updateKart(kart, control, dt, events) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;
  kart.steerVis = control.steer;
  kart.throttleVis = control.throttle;
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.invulnT = Math.max(0, kart.invulnT - dt);
  kart.scrapeT = Math.max(0, kart.scrapeT - dt);

  if (kart.spinT > 0) {
    // A hit spins the kart exactly once: one full turn, then control returns.
    kart.spinT -= dt;
    kart.angle += dt * Math.PI * 2 / 0.95;
    fwd *= Math.exp(-2.6 * dt);
    lat *= Math.exp(-2.6 * dt);
    kart.drift.active = false; kart.drift.charge = 0; kart.drift.tier = 0;
  } else {
    const drift = kart.drift;
    if (!drift.active && control.drift && Math.abs(control.steer) > 0.25 && fwd > 195) {
      drift.active = true; drift.dir = Math.sign(control.steer);
      drift.charge = 0; drift.tier = 0;
    }
    if (drift.active) {
      if (!control.drift || fwd < 115) {
        if (drift.tier > 0) {
          kart.boostT = Math.max(kart.boostT, 0.5 + drift.tier * 0.42);
          events.onDriftBoost?.(kart, drift.tier);
        }
        drift.active = false; drift.charge = 0; drift.tier = 0;
      } else {
        drift.charge += dt * (1.0 + 0.5 * Math.abs(control.steer));
        const tier = drift.charge > 1.6 ? 3 : drift.charge > 0.95 ? 2 : drift.charge > 0.45 ? 1 : 0;
        if (tier > drift.tier) { drift.tier = tier; events.onTier?.(kart, tier); }
      }
    }

    // Steering: full lock only bites once rolling, and eases off at top speed.
    const speedFactor = clamp(Math.abs(fwd) / 150, 0, 1) *
      (1 - 0.28 * clamp(Math.abs(fwd) / DRIVE.boostTop, 0, 1));
    let turn = control.steer * DRIVE.steerRate * speedFactor;
    if (drift.active) {
      const lean = 0.66 + 0.42 * control.steer * drift.dir;
      turn = drift.dir * DRIVE.steerRate * DRIVE.driftSteerBonus * speedFactor * lean;
    }
    if (fwd < -5) turn = -turn; // reversing flips the wheel
    kart.angle = angleWrap(kart.angle + turn * dt);

    // Power along the nose.
    const boosting = kart.boostT > 0;
    const top = (boosting ? DRIVE.boostTop : DRIVE.topSpeed) *
      (control.speedFactor ?? 1) * (kart.surface === 'off' ? DRIVE.offTrackTop / DRIVE.topSpeed : 1);
    if (control.throttle > 0) {
      fwd += (boosting ? DRIVE.boostAccel : DRIVE.accel) * control.throttle * dt;
      if (drift.active) fwd += DRIVE.accel * 0.38 * dt; // keep the slide alive
    } else if (control.throttle < 0) {
      fwd += (fwd > 12 ? -DRIVE.brake : -DRIVE.accel * 0.55) * -control.throttle * dt;
      fwd = Math.max(fwd, -DRIVE.reverseMax);
    }
    if (boosting && fwd < DRIVE.boostTop) fwd += DRIVE.boostAccel * 0.55 * dt;
    // Drag and the soft top-speed cap.
    fwd -= fwd * DRIVE.drag * dt * (kart.surface === 'off' ? 2.6 : 1);
    if (fwd > top) fwd -= (fwd - top) * Math.min(1, 3.2 * dt);

    // Grip: the sideways slide dies fast normally, slowly in a drift.
    const grip = drift.active ? DRIVE.driftGrip : DRIVE.grip;
    lat *= Math.exp(-grip * dt);
  }

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  collideWithWorld(kart, dt, events);
  updateProgress(kart, dt);
}

// Kerb, verge, then a wall: beyond the verge the town pushes back.
function collideWithWorld(kart, dt, events) {
  const surf = surfaceAt(kart.x, kart.y);
  kart.surface = surf.kind;
  kart.nearSample = surf.near.sample;
  if (surf.kind === 'off') {
    const alleyDist = surf.alley ? surf.alley.dist : Infinity;
    const limit = TRACK_WIDTH / 2 + 48;
    if (surf.near.dist > limit && alleyDist > ALLEY_WIDTH / 2 + 42) {
      const sm = surf.near.sample;
      const dx = kart.x - sm.x, dy = kart.y - sm.y;
      const d = Math.hypot(dx, dy) || 1;
      kart.x = sm.x + dx / d * limit;
      kart.y = sm.y + dy / d * limit;
      const outward = (kart.vx * dx + kart.vy * dy) / d;
      if (outward > 0) {
        kart.vx -= dx / d * outward * 1.25;
        kart.vy -= dy / d * outward * 1.25;
        if (outward > 90 && kart.scrapeT <= 0) {
          kart.scrapeT = 0.35;
          events.onScrape?.(kart, outward);
        }
      }
    }
  }
  for (const crate of ALLEY_CRATES) {
    const dx = kart.x - crate.x, dy = kart.y - crate.y;
    const d = Math.hypot(dx, dy);
    const min = crate.r + DRIVE.kartRadius - 4;
    if (d > 0.01 && d < min) {
      kart.x = crate.x + dx / d * min;
      kart.y = crate.y + dy / d * min;
      const into = (kart.vx * dx + kart.vy * dy) / d;
      if (into < 0) { kart.vx -= dx / d * into * 1.4; kart.vy -= dy / d * into * 1.4; }
      if (kart.scrapeT <= 0) { kart.scrapeT = 0.35; events.onScrape?.(kart, 120); }
    }
  }
}

// Progress along the lap, unwrapped. The per-frame clamp means a shortcut
// across the infield (or a spin onto a neighbouring straight) can never
// teleport a kart's race position.
function updateProgress(kart, dt) {
  const near = nearestOnTrack(kart.x, kart.y);
  let delta = near.s - kart.s;
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  const maxStep = speedOf(kart) * dt + 14;
  kart.progress += clamp(delta, -maxStep, maxStep);
  kart.s = near.s;
  kart.lateral = near.lateral;
  const tangentDot = kart.vx * near.sample.tx + kart.vy * near.sample.ty;
  kart.wrongWay = tangentDot < -70 && speedOf(kart) > 90;
}

// Kart-to-kart bumps: soft circles, momentum shared, nobody spins from a tap.
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = DRIVE.kartRadius * 2 - 3;
      if (d < 0.01 || d >= min) continue;
      const nx = dx / d, ny = dy / d, push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
        if (-rel > 85) events.onBump?.(a, b, -rel);
      }
    }
  }
}

// ---- Rival AI -------------------------------------------------------------
// Follow a racing line (apex offsets from curvature), brake for the hairpin,
// drift when skilled, dodge oil, sometimes take the alley, mild rubber-band.
export function aiControl(kart, race, dt, rng) {
  const ai = kart.ai;
  const speed = speedOf(kart);
  const control = { steer: 0, throttle: 1, drift: false, speedFactor: kart.racer.skill };

  // Mild rubber-banding around the player keeps the pack honest but close.
  const gap = race.karts[0].progress - kart.progress;
  control.speedFactor *= clamp(1 + gap * 0.00003, 0.96, 1.04);

  // Alley decision, made once per lap as the entrance approaches.
  const toEntry = ((ALLEY_ENTRY_S - kart.s) + TRACK_LENGTH) % TRACK_LENGTH;
  if (!ai.alley && toEntry < 420 && toEntry > 60 && kart.surface !== 'alley') {
    if (rng() < 0.16 + kart.racer.aggression * 0.22) { ai.alley = true; ai.alleyWp = 0; }
    else ai.alley = false;
  }
  if (ai.alley) {
    const wp = ALLEY[Math.min(ai.alleyWp, ALLEY.length - 1)];
    const dx = wp[0] - kart.x, dy = wp[1] - kart.y;
    if (Math.hypot(dx, dy) < 95 && ai.alleyWp < ALLEY.length - 1) ai.alleyWp++;
    if (ai.alleyWp >= ALLEY.length - 1 && Math.hypot(dx, dy) < 130) ai.alley = false;
    const diff = angleWrap(Math.atan2(dy, dx) - kart.angle);
    control.steer = clamp(diff * 2.4, -1, 1);
    control.throttle = Math.abs(diff) > 0.85 && speed > 250 ? -0.4 : 0.92;
    return control;
  }

  // Racing line: aim ahead, offset toward the inside of the coming bend,
  // with a per-rival wander so the pack does not run on rails.
  ai.wander += dt;
  const lookahead = 105 + speed * 0.52;
  const ahead = pointAt(kart.s + lookahead, 0);
  let offset = clamp(-ahead.curvature * 5200, -48, 48) +
    Math.sin(ai.wander * 0.35 + ai.phase) * 17 * kart.racer.aggression;
  // Dodge oil slicks sitting on the line.
  for (const oil of race.field.oils) {
    const dx = oil.x - kart.x, dy = oil.y - kart.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 175) {
      const relLat = dx * ahead.nx + dy * ahead.ny;
      if (Math.abs(relLat - offset) < 52) offset += (offset >= relLat ? 58 : -58);
    }
  }
  offset = clamp(offset, -58, 58);
  const target = pointAt(kart.s + lookahead, offset);
  const diff = angleWrap(Math.atan2(target.y - kart.y, target.x - kart.x) - kart.angle);
  control.steer = clamp(diff * 2.3, -1, 1);

  // Corner speed from the sharpest curvature in the braking zone.
  let worst = 0;
  for (const probe of [130, 230, 340]) {
    worst = Math.max(worst, Math.abs(pointAt(kart.s + probe, 0).curvature));
  }
  const cornerTop = DRIVE.topSpeed * clamp(1.18 - worst * 155, 0.4, 1.02);
  const fwd = forwardSpeed(kart);
  control.throttle = fwd < cornerTop ? 1 : fwd > cornerTop + 55 ? -0.75 : 0.15;
  control.drift = worst > 0.0029 && speed > 265 && kart.racer.skill > 0.95 &&
    Math.abs(control.steer) > 0.55;
  if (kart.drift.active) control.drift = kart.drift.charge < 1.15;

  // Unstick: if barely moving while racing, point at the line and go.
  if (speed < 26 && race.state === 'race') {
    ai.stuckT += dt;
    if (ai.stuckT > 1.6) {
      const p = pointAt(kart.s + 60, 0);
      kart.angle = p.angle; ai.stuckT = 0;
    }
  } else ai.stuckT = 0;
  return control;
}

export { ALLEY_ENTRY_S, ALLEY_EXIT_S };
