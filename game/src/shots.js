// Deterministic staged scenes for screenshots (?shot=grid|drift|items|finish).
// Each one arranges the real race state — karts, items, HUD, particles — and
// freezes it, so the capture is a genuine render of the game, not a mock-up.

import { TRACK_LENGTH, pointAt, nearestOnTrack, ALLEY } from './track.js';

function place(kart, s, lateral, angleOff = 0, speed = 0) {
  const p = pointAt(s, lateral);
  kart.x = p.x; kart.y = p.y;
  kart.angle = p.angle + angleOff;
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.s = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  kart.lateral = lateral;
  return p;
}

function setOrder(race, order) {
  // order: kart indices from 1st to 8th; progress spaced to match.
  order.forEach((kartIndex, i) => {
    const kart = race.karts[kartIndex];
    kart.position = i + 1;
    kart.progress = TRACK_LENGTH * 1.4 - i * 210;
  });
}

export function stageShot(race, name, helpers) {
  const { camera, renderer, setBanner, burst, confetti } = helpers;
  const player = race.karts[0];
  const byName = (n) => race.karts.find((k) => k.racer.name === n);

  if (name === 'grid') {
    race.state = 'countdown';
    race.countdownT = 2.65; // HUD shows "3"
    race.time = 0;
    camera.x = 935; camera.y = 1415; camera.scale = 0.72;
    camera.shake = 0; camera.shakeX = 0; camera.shakeY = 0;
    return { time: 4.2 };
  }

  if (name === 'drift') {
    race.state = 'race';
    race.time = 27.3;
    const apexS = nearestOnTrack(1880, 300).s;
    place(player, apexS - 55, 22, 0.58, 335);
    player.drift = { active: true, dir: -1, charge: 1.42, tier: 2 };
    player.steerVis = -0.9;
    player.item = 'firework';
    player.lap = 2; player.lapStart = 18.9; player.bestLap = 18.9;
    place(byName('MARINA'), apexS + 165, -26, 0.1, 320);
    place(byName('OTTO'), apexS - 215, -34, 0.34, 318);
    byName('OTTO').drift = { active: true, dir: -1, charge: 0.8, tier: 1 };
    place(byName('JUNIPER'), apexS - 300, 38, 0.05, 330);
    place(byName('CASPIAN'), apexS - 470, -12, 0, 325);
    place(byName('PRIMROSE'), apexS - 640, 30, 0, 315);
    place(byName('BRAM'), apexS - 810, -30, 0, 310);
    place(byName('SABLE'), apexS - 990, 8, 0, 300);
    setOrder(race, [1, 0, 2, 3, 4, 5, 6, 7]);
    player.progress = TRACK_LENGTH + apexS - 55;
    // Drift sparks and a skid arc through the hairpin.
    for (let i = 0; i < 30; i++) {
      const back = pointAt(apexS - 55 - i * 5.2, 22 + Math.sin(i * 0.35) * 11);
      renderer.particles.spawn('spark', back.x, back.y,
        -back.tx * 70 + (i % 5 - 2) * 26, -back.ty * 70 + (i % 3 - 1) * 30,
        0.5, 3, i % 3 ? '#ffb52e' : '#6fd3e7');
      if (i > 0) {
        const prev = pointAt(apexS - 55 - (i - 1) * 5.2, 22 + Math.sin((i - 1) * 0.35) * 11);
        renderer.skids.push({ x1: prev.x, y1: prev.y, x2: back.x, y2: back.y, life: 6 });
      }
    }
    setBanner('LAP 2', 'Lap time 0:18.9', '#ffb52e', 2.4);
    camera.x = player.x + 60; camera.y = player.y + 40; camera.scale = 1.0;
    camera.shake = 0; camera.shakeX = 0; camera.shakeY = 0;
    return { time: 9.7 };
  }

  if (name === 'items') {
    race.state = 'race';
    race.time = 43.6;
    // Player threading the alley under a bubble shield, boost in hand.
    const alleyAngle = Math.atan2(ALLEY[3][1] - ALLEY[1][1], ALLEY[3][0] - ALLEY[1][0]);
    player.x = ALLEY[2][0] - 6; player.y = ALLEY[2][1] + 30;
    player.angle = alleyAngle;
    player.vx = Math.cos(alleyAngle) * 350; player.vy = Math.sin(alleyAngle) * 350;
    player.shieldT = 5.5; player.item = 'boost';
    player.lap = 2; player.lapStart = 24.7; player.bestLap = 19.4;
    player.surface = 'alley';
    // Marina ahead at the alley exit, a seeker firework homing on her.
    const marina = byName('MARINA');
    marina.x = ALLEY[3][0] + 26; marina.y = ALLEY[3][1] + 118;
    marina.angle = alleyAngle + 0.25;
    marina.vx = Math.cos(marina.angle) * 330; marina.vy = Math.sin(marina.angle) * 330;
    marina.lap = 2;
    race.field.fireworks.push({
      x: player.x + 58, y: player.y + 218, angle: alleyAngle + 0.12,
      speed: 520, target: marina.index, owner: 0, age: 0.8,
    });
    for (let i = 0; i < 22; i++) {
      renderer.particles.spawn('dot',
        player.x + 58 - i * 4, player.y + 218 - i * 12,
        -30, -50, 0.55, 4.5, i % 2 ? '#ffb52e' : '#e84a5f');
    }
    // Bram behind on boost flames; an oil slick waiting between the crates.
    const bram = byName('BRAM');
    bram.x = ALLEY[1][0] + 14; bram.y = ALLEY[1][1] + 66;
    bram.angle = alleyAngle - 0.08;
    bram.vx = Math.cos(bram.angle) * 470; bram.vy = Math.sin(bram.angle) * 470;
    bram.boostT = 1.4; bram.lap = 2;
    race.field.oils.push({ x: ALLEY[2][0] + 4, y: ALLEY[2][1] - 118, owner: 1, age: 3 });
    // The rest of the pack on the main circuit west of the alley.
    place(byName('OTTO'), nearestOnTrack(430, 1390).s, -20, 0, 320);
    place(byName('JUNIPER'), nearestOnTrack(575, 1130).s, 26, 0, 315);
    place(byName('CASPIAN'), nearestOnTrack(395, 890).s, -14, 0, 310);
    place(byName('PRIMROSE'), nearestOnTrack(545, 565).s, 18, 0, 305);
    place(byName('SABLE'), nearestOnTrack(830, 385).s, -24, 0, 298);
    for (const kart of race.karts) if (kart !== player && kart !== marina && kart !== bram) kart.lap = 2;
    setOrder(race, [1, 2, 0, 6, 3, 4, 5, 7]);
    setBanner('MARKET ALLEY!', 'Shortcut — mind the crates', '#2ec4b6', 2.4);
    camera.x = 645; camera.y = 1105; camera.scale = 0.92;
    camera.shake = 0; camera.shakeX = 0; camera.shakeY = 0;
    return { time: 14.3 };
  }

  if (name === 'finish') {
    race.state = 'race';
    race.time = 57.8;
    place(player, 86, -8, 0, 430);
    player.boostT = 1.1; player.lap = 3; player.lapStart = 38.5;
    player.finished = true; player.finishTime = 57.8;
    player.lapTimes = [19.6, 18.9, 19.3]; player.bestLap = 18.9;
    player.item = null;
    place(byName('MARINA'), -175, 30, 0, 405); byName('MARINA').lap = 3;
    place(byName('OTTO'), -330, -28, 0, 392); byName('OTTO').lap = 3;
    place(byName('JUNIPER'), -520, 14, 0, 385); byName('JUNIPER').lap = 3;
    place(byName('CASPIAN'), -720, -18, 0, 378); byName('CASPIAN').lap = 3;
    place(byName('BRAM'), -940, 26, 0, 370); byName('BRAM').lap = 3;
    place(byName('PRIMROSE'), -1160, -10, 0, 362); byName('PRIMROSE').lap = 3;
    place(byName('SABLE'), -1400, 20, 0, 355); byName('SABLE').lap = 3;
    setOrder(race, [0, 1, 2, 3, 4, 6, 5, 7]);
    player.progress = TRACK_LENGTH * 3 + 86;
    confetti(player.x + 40, player.y, 120);
    burst(player.x, player.y, 24, '#ffb52e', 200);
    setBanner('🏆 YOU WIN!', 'Time 0:57.8 · best lap 0:18.9', '#ffb52e', 3);
    camera.x = player.x + 90; camera.y = player.y - 130; camera.scale = 0.95;
    camera.shake = 0; camera.shakeX = 0; camera.shakeY = 0;
    return { time: 21.5 };
  }

  return null;
}
