// Heads-up display and screens: title menu, race HUD (position, lap, item
// slot, minimap, standings), countdown, banners, pause/help and results.
// Buttons are rebuilt every frame into ui.buttons for the pointer handler.

import { VIEW_W, VIEW_H, LAPS, ORDINALS, ITEMS, formatTime, clamp } from './config.js';
import { SAMPLES_LIST, ALLEY } from './track.js';
import { drawItemIcon, roundRect } from './render.js';
import { forwardSpeed } from './karts.js';

const PANEL = 'rgba(16,16,36,0.78)';
const INK = '#f6efdd';
const GOLD = '#ffb52e';

function panel(ctx, x, y, w, h, r = 16) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,107,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}

function button(ctx, ui, id, x, y, w, h, label, primary = false) {
  ui.buttons.push({ id, x, y, w, h });
  const hover = ui.pointer.x >= x && ui.pointer.x <= x + w &&
    ui.pointer.y >= y && ui.pointer.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#ffc95e' : GOLD) : (hover ? 'rgba(70,70,110,0.95)' : 'rgba(40,40,72,0.92)');
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = primary ? '#7a3b00' : 'rgba(255,196,107,0.5)';
  ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = primary ? '#4a2800' : INK;
  ctx.font = `bold ${Math.min(26, h * 0.46)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

// Track outline for the minimap / menu map, fitted into a box.
const BOUNDS = (() => {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const sm of SAMPLES_LIST) {
    minX = Math.min(minX, sm.x); maxX = Math.max(maxX, sm.x);
    minY = Math.min(minY, sm.y); maxY = Math.max(maxY, sm.y);
  }
  return { minX, minY, maxX, maxY };
})();

export function drawTrackMap(ctx, x, y, w, h, karts = null, showAlley = true) {
  const scale = Math.min(w / (BOUNDS.maxX - BOUNDS.minX), h / (BOUNDS.maxY - BOUNDS.minY));
  const ox = x + (w - (BOUNDS.maxX - BOUNDS.minX) * scale) / 2;
  const oy = y + (h - (BOUNDS.maxY - BOUNDS.minY) * scale) / 2;
  const px = (wx) => ox + (wx - BOUNDS.minX) * scale;
  const py = (wy) => oy + (wy - BOUNDS.minY) * scale;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  SAMPLES_LIST.forEach((sm, i) => (i === 0 ? ctx.moveTo(px(sm.x), py(sm.y)) : ctx.lineTo(px(sm.x), py(sm.y))));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(242,234,216,0.9)'; ctx.lineWidth = Math.max(5, 168 * scale); ctx.stroke();
  ctx.strokeStyle = '#454b66'; ctx.lineWidth = Math.max(3.5, 150 * scale); ctx.stroke();
  if (showAlley) {
    ctx.beginPath();
    ALLEY.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p[0]), py(p[1])) : ctx.lineTo(px(p[0]), py(p[1]))));
    ctx.strokeStyle = 'rgba(255,196,107,0.75)';
    ctx.lineWidth = Math.max(2, 60 * scale);
    ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
  // Start line tick.
  const s0 = SAMPLES_LIST[0];
  ctx.fillStyle = '#fff6e0';
  ctx.fillRect(px(s0.x) - 3, py(s0.y) - 3, 6, 6);
  if (karts) {
    for (const kart of karts) {
      ctx.fillStyle = kart.racer.body;
      ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
      ctx.lineWidth = kart.isPlayer ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(px(kart.x), py(kart.y), kart.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }
}

function drawStandings(ctx, race, x, y, compact) {
  const order = [...race.karts].sort((a, b) => a.position - b.position);
  panel(ctx, x, y, compact ? 168 : 196, order.length * 24 + 14, 12);
  ctx.font = 'bold 14.5px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  order.forEach((kart, i) => {
    const ry = y + 19 + i * 24;
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 18, ry, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? GOLD : INK;
    ctx.textAlign = 'left';
    ctx.fillText(`${kart.position}. ${kart.isPlayer ? 'YOU' : kart.racer.name}`, x + 32, ry);
    if (kart.finished) {
      ctx.fillStyle = '#9fe8c0'; ctx.textAlign = 'right';
      ctx.fillText('FIN', x + (compact ? 156 : 184), ry);
    }
  });
}

function drawItemSlot(ctx, ui, race) {
  const player = race.karts[0];
  const x = 26, y = VIEW_H - 132, size = 96;
  ui.buttons.push({ id: 'item', x, y, w: size, h: size });
  panel(ctx, x, y, size, size, 18);
  const shown = player.rouletteT > 0 ? player.rouletteShown : player.item;
  if (shown) {
    if (player.rouletteT > 0) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
      roundRect(ctx, x + 3, y + 3, size - 6, size - 6, 15); ctx.stroke();
    }
    drawItemIcon(ctx, shown, x + size / 2, y + size / 2 - 6, 58);
    ctx.fillStyle = INK;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ITEMS[shown].short, x + size / 2, y + size - 16);
  } else {
    ctx.fillStyle = 'rgba(246,239,221,0.4)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('NO ITEM', x + size / 2, y + size / 2 - 8);
    ctx.font = '12.5px system-ui, sans-serif';
    ctx.fillText('grab a box', x + size / 2, y + size / 2 + 14);
  }
  ctx.fillStyle = 'rgba(246,239,221,0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('E / click to use', x + 2, y + size + 16);
}

export function drawHud(ctx, race, ui, time) {
  ui.buttons.length = 0;
  const player = race.karts[0];

  if (race.state === 'menu') return drawMenu(ctx, race, ui, time);

  // Position + lap, top left.
  panel(ctx, 22, 20, 196, 108, 16);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const ordinal = ORDINALS[player.position - 1];
  ctx.fillText(ordinal, 38, 62);
  const ordinalW = ctx.measureText(ordinal).width;
  ctx.fillStyle = 'rgba(246,239,221,0.8)';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('/ 8', 46 + ordinalW, 78);
  ctx.fillStyle = INK;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`Lap ${Math.min(player.lap, LAPS)}/${LAPS}`, 38, 108);

  drawStandings(ctx, race, 22, 140, true);

  // Timer, top centre.
  panel(ctx, VIEW_W / 2 - 118, 20, 236, 64, 14);
  ctx.fillStyle = INK;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(race.time), VIEW_W / 2, 44);
  ctx.fillStyle = 'rgba(246,239,221,0.75)';
  ctx.font = '14px system-ui, sans-serif';
  const lapNow = race.state === 'race' ? race.time - player.lapStart : 0;
  ctx.fillText(`lap ${formatTime(lapNow)}   best ${formatTime(player.bestLap)}`, VIEW_W / 2, 70);

  // Minimap, top right, plus pause/mute buttons under it.
  panel(ctx, VIEW_W - 248, 20, 226, 178, 16);
  drawTrackMap(ctx, VIEW_W - 238, 30, 206, 158, race.karts);
  button(ctx, ui, 'pause', VIEW_W - 248, 208, 108, 42, race.paused ? '▶ Resume' : '❚❚ Pause');
  button(ctx, ui, 'mute', VIEW_W - 130, 208, 108, 42, ui.muted ? '🔇 Muted' : '🔊 Sound');

  drawItemSlot(ctx, ui, race);

  // Speed + drift charge, bottom right.
  const kmh = Math.round(Math.abs(forwardSpeed(player)) * 0.36);
  panel(ctx, VIEW_W - 212, VIEW_H - 112, 186, 86, 16);
  ctx.fillStyle = player.boostT > 0 ? GOLD : INK;
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW_W - 92, VIEW_H - 78);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(246,239,221,0.8)';
  ctx.fillText('km/h', VIEW_W - 40, VIEW_H - 66);
  if (player.drift.active || player.drift.tier > 0) {
    const frac = clamp(player.drift.charge / 1.6, 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, VIEW_W - 196, VIEW_H - 46, 154, 12, 6); ctx.fill();
    ctx.fillStyle = ['#6fd3e7', '#2ec4b6', GOLD, '#e84a5f'][player.drift.tier];
    if (frac > 0) { roundRect(ctx, VIEW_W - 196, VIEW_H - 46, 154 * frac, 12, 6); ctx.fill(); }
    ctx.fillStyle = INK; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('DRIFT', VIEW_W - 196, VIEW_H - 56);
  }

  // Controls hint, bottom centre.
  ctx.fillStyle = 'rgba(246,239,221,0.62)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows drive · Space drift · E item · R reset · P pause · H help · hold mouse to steer',
    VIEW_W / 2, VIEW_H - 18);

  // Banner (final lap, lap times, item hits).
  if (race.banner && race.banner.t > 0) {
    const a = clamp(race.banner.t, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = race.banner.colour ?? GOLD;
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,10,26,0.85)'; ctx.lineWidth = 8;
    ctx.strokeText(race.banner.text, VIEW_W / 2, 150);
    ctx.fillText(race.banner.text, VIEW_W / 2, 150);
    if (race.banner.sub) {
      ctx.fillStyle = INK; ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.strokeText(race.banner.sub, VIEW_W / 2, 184);
      ctx.fillText(race.banner.sub, VIEW_W / 2, 184);
    }
    ctx.globalAlpha = 1;
  }

  if (player.wrongWay && race.state === 'race' && Math.floor(time * 3) % 2 === 0) {
    ctx.fillStyle = '#e84a5f';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,10,26,0.85)'; ctx.lineWidth = 8;
    ctx.strokeText('⚠ WRONG WAY', VIEW_W / 2, 250);
    ctx.fillText('⚠ WRONG WAY', VIEW_W / 2, 250);
  }

  if (race.state === 'countdown') {
    const n = Math.ceil(race.countdownT);
    const label = race.countdownT > 0.15 ? String(Math.min(3, n)) : 'GO!';
    const pulse = 1 + 0.25 * (race.countdownT % 1);
    ctx.save();
    ctx.translate(VIEW_W / 2, 300); ctx.scale(pulse, pulse);
    ctx.fillStyle = label === 'GO!' ? '#7be495' : GOLD;
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(10,10,26,0.9)'; ctx.lineWidth = 14;
    ctx.strokeText(label, 0, 0); ctx.fillText(label, 0, 0);
    ctx.restore();
    ctx.fillStyle = INK; ctx.font = 'bold 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Lantern Bay Grand Prix — 3 laps, first across the line wins', VIEW_W / 2, 392);
  }

  if (race.state === 'finished') drawResults(ctx, race, ui);
  if (race.paused && race.state !== 'finished') drawPause(ctx, race, ui);
  if (race.help) drawHelp(ctx, ui);
}

function drawMenu(ctx, race, ui, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(14,12,34,0.55)');
  grad.addColorStop(1, 'rgba(14,12,34,0.82)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  panel(ctx, 56, 48, 560, 624, 22);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('LANTERN BAY', 92, 112);
  ctx.fillText('GRAND PRIX', 92, 168);
  ctx.fillStyle = INK;
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Eight karts, three laps of a dusk harbour town.', 92, 214);
  ctx.fillText('Drift the lighthouse hairpin, thread the market', 92, 240);
  ctx.fillText('alley shortcut, and cross the line first.', 92, 266);

  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('CONTROLS', 92, 312);
  ctx.fillStyle = INK; ctx.font = '16.5px system-ui, sans-serif';
  const lines = [
    'Drive — WASD / arrow keys (or hold mouse, lean to steer)',
    'Drift — hold Space while steering, release for a boost',
    'Item — E / F, or click the item slot',
    'Reset kart — R      Pause — P      Mute — M      Help — H',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 92, 342 + i * 27));

  ctx.font = 'bold 17px system-ui, sans-serif'; ctx.fillStyle = GOLD;
  ctx.fillText('ITEMS IN THE LANTERN BOXES', 92, 468);
  Object.keys(ITEMS).forEach((key, i) => {
    const x = 118 + i * 128, y = 522;
    drawItemIcon(ctx, key, x, y, 46);
    ctx.fillStyle = INK; ctx.font = 'bold 13.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ITEMS[key].short, x, y + 40);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = 'rgba(246,239,221,0.8)'; ctx.font = '14.5px system-ui, sans-serif';
  ctx.fillText('Trailing racers draw stronger items. Hits spin exactly once.', 92, 584);

  button(ctx, ui, 'start', 92, 604, 300, 54, '🏁  START RACE', true);
  ctx.fillStyle = 'rgba(246,239,221,0.75)'; ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('or press Enter', 412, 632);

  // Circuit map card.
  panel(ctx, 660, 48, 564, 452, 22);
  ctx.fillStyle = GOLD; ctx.font = 'bold 21px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('THE CIRCUIT', 692, 84);
  drawTrackMap(ctx, 692, 104, 500, 330, race.karts);
  ctx.fillStyle = INK; ctx.font = '15.5px system-ui, sans-serif';
  ctx.fillText('Waterfront tram straight → canal bridge → lighthouse hairpin', 692, 458);
  ctx.fillText('→ market esses → western S-bend. Dashed gold: the alley.', 692, 482);

  // Grid card.
  panel(ctx, 660, 520, 564, 152, 22);
  ctx.fillStyle = GOLD; ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('ON THE GRID', 692, 550);
  race.karts.forEach((kart, i) => {
    const x = 692 + (i % 4) * 138, y = 592 + Math.floor(i / 4) * 40;
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 9, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? GOLD : INK;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(kart.isPlayer ? 'YOU' : kart.racer.name, x + 26, y);
  });
}

function drawResults(ctx, race, ui) {
  ctx.fillStyle = 'rgba(12,10,30,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = race.karts[0];
  panel(ctx, VIEW_W / 2 - 330, 58, 660, 604, 24);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const won = player.position === 1;
  ctx.fillStyle = won ? GOLD : INK;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(won ? '🏆 YOU WIN!' : `FINISHED ${ORDINALS[player.position - 1]}`, VIEW_W / 2, 116);
  // Stars: 3 for a win, 2 for a podium, 1 for finishing.
  const stars = player.position === 1 ? 3 : player.position <= 3 ? 2 : 1;
  ctx.font = '40px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), VIEW_W / 2, 168);
  ctx.fillStyle = INK; ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(`Your time ${formatTime(player.finishTime)}   ·   best lap ${formatTime(player.bestLap)}`, VIEW_W / 2, 206);

  const order = [...race.karts].sort((a, b) => a.position - b.position);
  order.forEach((kart, i) => {
    const y = 252 + i * 40;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,181,46,0.18)';
      roundRect(ctx, VIEW_W / 2 - 290, y - 18, 580, 36, 10); ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 258, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? GOLD : INK;
    ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${kart.position}.  ${kart.isPlayer ? 'YOU' : kart.racer.name}`, VIEW_W / 2 - 236, y);
    ctx.textAlign = 'right';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'racing…', VIEW_W / 2 + 262, y);
    ctx.textAlign = 'center';
  });
  button(ctx, ui, 'again', VIEW_W / 2 - 170, 592, 340, 52, '🏁  RACE AGAIN', true);
}

function drawPause(ctx, race, ui) {
  ctx.fillStyle = 'rgba(12,10,30,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 220, 220, 440, 280, 22);
  ctx.fillStyle = INK; ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', VIEW_W / 2, 282);
  button(ctx, ui, 'resume', VIEW_W / 2 - 150, 322, 300, 50, '▶  Resume', true);
  button(ctx, ui, 'restart', VIEW_W / 2 - 150, 386, 300, 50, '↺  Restart race');
}

function drawHelp(ctx, ui) {
  ctx.fillStyle = 'rgba(12,10,30,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 380, 84, 760, 552, 22);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD; ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('HOW TO RACE', VIEW_W / 2 - 330, 132);
  ctx.fillStyle = INK; ctx.font = '18px system-ui, sans-serif';
  const lines = [
    '• Drive with WASD / arrows, or hold the mouse and lean.',
    '• Hold Space while steering to drift. Sparks turn teal → gold →',
    '  red as the charge builds; release for a mini-boost.',
    '• Lantern boxes give one item (E / click to use). The further',
    '  back you run, the stronger the item you draw.',
    '• Teal chevron pads boost. Cobbles off the kerbs are slow,',
    '  and the town wall beyond them is slower.',
    '• The dashed alley on the minimap cuts the western S-bend —',
    '  narrow, crate-strewn, with a bonus item box inside.',
    '• R resets your kart to the racing line. P pauses, M mutes.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2 - 330, 182 + i * 32));
  Object.keys(ITEMS).forEach((key, i) => {
    const x = VIEW_W / 2 - 300 + i * 180, y = 540;
    drawItemIcon(ctx, key, x, y, 44);
    ctx.fillStyle = INK; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(ITEMS[key].label, x, y + 42);
    ctx.textAlign = 'left';
  });
  button(ctx, ui, 'closeHelp', VIEW_W / 2 - 110, 612 - 28, 220, 44, 'Close (H)', true);
}
