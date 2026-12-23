// Items: boxes on the racing line, a short roulette, then one of four
// readable tools. Trailing racers draw stronger items (see ITEM_WEIGHTS),
// which is where the comebacks come from. Every hit spins exactly once.

import { ITEM_KEYS, ITEM_WEIGHTS, DRIVE } from './config.js';
import { pointAt, ITEM_ROWS, BOOST_PADS, TRACK_LENGTH, ALLEY } from './track.js';

export function createItemField() {
  const boxes = [];
  for (const row of ITEM_ROWS) {
    for (const lateral of row.laterals) {
      const p = pointAt(row.frac * TRACK_LENGTH, lateral);
      boxes.push({ x: p.x, y: p.y, active: true, respawnT: 0, phase: boxes.length * 0.9 });
    }
  }
  // One box inside the alley: the shortcut pays twice if you thread it.
  boxes.push({ x: ALLEY[2][0], y: ALLEY[2][1], active: true, respawnT: 0, phase: 2.2, alley: true });
  const pads = BOOST_PADS.map((pad) => {
    const p = pointAt(pad.frac * TRACK_LENGTH, pad.lateral);
    return { x: p.x, y: p.y, angle: p.angle, cooldown: 0 };
  });
  return { boxes, pads, oils: [], fireworks: [] };
}

export function rollItem(position, rng) {
  const weights = ITEM_WEIGHTS[Math.max(0, Math.min(7, position - 1))];
  let roll = rng();
  for (let i = 0; i < ITEM_KEYS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ITEM_KEYS[i];
  }
  return ITEM_KEYS[ITEM_KEYS.length - 1];
}

// Advance boxes, pads, oils and fireworks; apply pickups and hits.
// events: onPickup, onItemReady, onSpin(kart, cause), onShieldBlock, onPad
export function updateItems(field, race, dt, rng, events) {
  for (const box of field.boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
      continue;
    }
    for (const kart of race.karts) {
      if (kart.finished || kart.item || kart.rouletteT > 0) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < DRIVE.kartRadius + 20) {
        box.active = false; box.respawnT = 6;
        kart.rouletteT = 0.95;
        kart.pendingItem = rollItem(kart.position, rng);
        events.onPickup?.(kart);
        break;
      }
    }
  }

  for (const kart of race.karts) {
    if (kart.rouletteT > 0) {
      kart.rouletteT -= dt;
      kart.rouletteShown = ITEM_KEYS[Math.floor(race.time * 11 + kart.index) % ITEM_KEYS.length];
      if (kart.rouletteT <= 0) {
        kart.item = kart.pendingItem; kart.pendingItem = null;
        kart.rouletteShown = null;
        events.onItemReady?.(kart);
      }
    }
  }

  for (const pad of field.pads) {
    pad.cooldown = Math.max(0, pad.cooldown - dt);
    for (const kart of race.karts) {
      if (kart.padCooldown > 0) continue;
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 44) {
        kart.boostT = Math.max(kart.boostT, 0.95);
        kart.padCooldown = 1.2;
        events.onPad?.(kart);
      }
    }
  }
  for (const kart of race.karts) kart.padCooldown = Math.max(0, (kart.padCooldown ?? 0) - dt);

  // Oil: dropped behind, lives 25 s, spins the first rival who touches it.
  for (let i = field.oils.length - 1; i >= 0; i--) {
    const oil = field.oils[i];
    oil.age += dt;
    if (oil.age > 25) { field.oils.splice(i, 1); continue; }
    for (const kart of race.karts) {
      if (kart.index === oil.owner || kart.spinT > 0 || kart.invulnT > 0) continue;
      if (Math.hypot(kart.x - oil.x, kart.y - oil.y) < 30) {
        field.oils.splice(i, 1);
        hitKart(kart, 'oil', events);
        break;
      }
    }
  }

  // Seeker fireworks home on their target and burst on contact.
  for (let i = field.fireworks.length - 1; i >= 0; i--) {
    const fw = field.fireworks[i];
    fw.age += dt;
    const target = race.karts[fw.target];
    const dx = target.x - fw.x, dy = target.y - fw.y;
    const dist = Math.hypot(dx, dy);
    const desired = Math.atan2(dy, dx);
    let turn = desired - fw.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    fw.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
    fw.speed = Math.min(620, fw.speed + 700 * dt);
    fw.x += Math.cos(fw.angle) * fw.speed * dt;
    fw.y += Math.sin(fw.angle) * fw.speed * dt;
    if (dist < 34) {
      field.fireworks.splice(i, 1);
      if (target.spinT <= 0 && target.invulnT <= 0) hitKart(target, 'firework', events);
      events.onFireworkBurst?.(fw);
    } else if (fw.age > 7) {
      field.fireworks.splice(i, 1);
      events.onFireworkBurst?.(fw);
    }
  }
}

// One hit, one spin — unless a bubble shield eats it.
export function hitKart(kart, cause, events) {
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    kart.invulnT = 1.2;
    events.onShieldBlock?.(kart, cause);
    return false;
  }
  kart.spinT = 0.95;
  kart.boostT = 0;
  kart.invulnT = 1.6;
  events.onSpin?.(kart, cause);
  return true;
}

// Fire the held item. Returns the item key used, or null.
export function useItem(field, race, kart, events) {
  if (!kart.item || kart.spinT > 0) return null;
  const item = kart.item;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (item === 'boost') {
    kart.boostT = Math.max(kart.boostT, 1.7);
    kart.vx += fx * 90; kart.vy += fy * 90; // immediate kick, then the burn
  } else if (item === 'shield') {
    kart.shieldT = 7;
  } else if (item === 'oil') {
    field.oils.push({ x: kart.x - fx * 40, y: kart.y - fy * 40, owner: kart.index, age: 0 });
  } else if (item === 'firework') {
    // Target: the kart directly ahead in the standings, else the leader.
    const ahead = race.karts
      .filter((k) => k.index !== kart.index && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0]
      ?? race.karts.filter((k) => k.index !== kart.index).sort((a, b) => b.progress - a.progress)[0];
    field.fireworks.push({
      x: kart.x + fx * 34, y: kart.y + fy * 34, angle: kart.angle,
      speed: 330, target: ahead.index, owner: kart.index, age: 0,
    });
  }
  events.onUseItem?.(kart, item);
  return item;
}
