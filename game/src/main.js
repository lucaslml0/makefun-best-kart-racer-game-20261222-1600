// Lantern Bay Grand Prix — race control.
// Eight karts, three laps of a dusk harbour town: drift to charge a boost,
// draw items from lantern boxes (stronger the further back you run), thread
// the market-alley shortcut, and cross the chequered line first.

import { VIEW_W, VIEW_H, LAPS, ITEMS, ORDINALS, makeRng, clamp, formatTime } from './config.js';
import { TRACK_LENGTH, pointAt, gridSlot, gateIndexAt } from './track.js';
import { createKart, updateKart, aiControl, collideKarts, forwardSpeed, speedOf } from './karts.js';
import { createItemField, updateItems, useItem } from './items.js';
import { createRenderer } from './render.js';
import { drawHud } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 20261223) || 1;
const shotName = params.get('shot');

const renderer = createRenderer(canvas, seed);
const audio = createAudio();
const ui = { buttons: [], pointer: { x: 0, y: 0 }, muted: false };

// Grid slots per kart index: the player starts 4th, pole to Marina.
const SLOT_OF = [3, 0, 1, 2, 4, 5, 6, 7];

let race = null;
let camera = { x: 900, y: 1500, scale: 0.62, shakeX: 0, shakeY: 0, shake: 0 };
let viewTime = 0;

function newRace() {
  const karts = SLOT_OF.map((slot, i) => {
    const kart = createKart(i, gridSlot(slot));
    kart.position = slot + 1;
    kart.nextBoundary = TRACK_LENGTH;
    kart.gatesPassed = 0;
    kart.lastGate = gateIndexAt(kart.s);
    kart.padCooldown = 0;
    return kart;
  });
  return {
    state: 'menu', karts, field: createItemField(),
    time: 0, countdownT: 0, lastBeep: 4, banner: null,
    paused: false, help: false, autopilot: false,
    rng: makeRng(seed), finishDelay: 0, startedAt: 0,
  };
}
race = newRace();

function setBanner(text, sub = '', colour = '#ffb52e', dur = 2.4) {
  race.banner = { text, sub, colour, t: dur };
}

function announce(text) { if (statusEl) statusEl.textContent = text; }

// ---- Events from physics / items: particles, sound, banners --------------
const events = {
  onDriftBoost(kart, tier) {
    if (kart.isPlayer) { audio.boost(); setBanner('DRIFT BOOST!', '', '#2ec4b6', 1.1); }
    burst(kart.x, kart.y, 14, '#2ec4b6', 130);
  },
  onTier(kart, tier) {
    if (kart.isPlayer) audio.driftTier(tier);
  },
  onScrape(kart, force) {
    if (kart.isPlayer) {
      audio.scrape();
      camera.shake = Math.min(9, camera.shake + force * 0.02);
    }
    burst(kart.x, kart.y, 6, '#ffd166', 160);
  },
  onBump(a, b, force) {
    if (a.isPlayer || b.isPlayer) {
      audio.bump();
      camera.shake = Math.min(10, camera.shake + force * 0.025);
    }
  },
  onPickup(kart) {
    burst(kart.x, kart.y - 14, 12, '#ffc46b', 110);
    if (kart.isPlayer) audio.pickup();
  },
  onItemReady(kart) {
    if (kart.isPlayer) {
      audio.itemReady();
      setBanner(ITEMS[kart.item].label, ITEMS[kart.item].blurb, '#ffc46b', 1.6);
    }
  },
  onPad(kart) {
    burst(kart.x, kart.y, 10, '#2ec4b6', 120);
    if (kart.isPlayer) audio.boost();
  },
  onUseItem(kart, item) {
    if (item === 'boost') burst(kart.x, kart.y, 16, '#ffb52e', 170);
    if (item === 'shield') burst(kart.x, kart.y, 14, '#6fd3e7', 120);
    if (!kart.isPlayer) return;
    if (item === 'boost') audio.boost();
    else if (item === 'shield') audio.shield();
    else if (item === 'oil') audio.oil();
    else if (item === 'firework') audio.fireworkLaunch();
  },
  onSpin(kart, cause) {
    burst(kart.x, kart.y - 10, 20, '#ffd166', 190);
    if (kart.isPlayer) {
      audio.spin(); camera.shake = 11;
      setBanner(cause === 'oil' ? 'OIL SLICK!' : 'FIREWORK HIT!', 'You spun out', '#e84a5f', 1.8);
    } else if (cause === 'firework' || cause === 'oil') {
      setBanner(`${kart.racer.name} SPUN!`, '', '#7be495', 1.4);
    }
  },
  onShieldBlock(kart) {
    burst(kart.x, kart.y, 18, '#6fd3e7', 170);
    if (kart.isPlayer) { audio.pop(); setBanner('SHIELD BLOCKED IT!', '', '#6fd3e7', 1.6); }
  },
  onFireworkBurst(fw) {
    burst(fw.x, fw.y, 30, '#e84a5f', 260);
    burst(fw.x, fw.y, 18, '#ffd166', 190);
    audio.pop();
  },
};

function burst(x, y, count, colour, speed) {
  for (let i = 0; i < count; i++) {
    const a = race.rng() * Math.PI * 2;
    const v = speed * (0.35 + race.rng() * 0.85);
    renderer.particles.spawn('dot', x, y, Math.cos(a) * v, Math.sin(a) * v,
      0.45 + race.rng() * 0.5, 3 + race.rng() * 4, colour);
  }
}

function confetti(x, y, count) {
  const colours = ['#ffb52e', '#e84a5f', '#2ec4b6', '#7bc950', '#c86dd7', '#fff3d6'];
  for (let i = 0; i < count; i++) {
    renderer.particles.spawn('confetti', x + (race.rng() - 0.5) * 320, y - 60 - race.rng() * 160,
      (race.rng() - 0.5) * 160, -40 - race.rng() * 130,
      1.6 + race.rng() * 1.4, 9 + race.rng() * 7, colours[i % colours.length]);
  }
}

// ---- Race flow -------------------------------------------------------------
function startCountdown() {
  const keepAutopilot = race.autopilot;
  race = newRace();
  race.autopilot = keepAutopilot;
  race.state = 'countdown';
  race.countdownT = 3.4;
  race.lastBeep = 4;
  renderer.particles.clear();
  renderer.skids.length = 0;
  announce('Countdown. Three laps, eight karts.');
}

function updatePositions() {
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
}

function checkLap(kart) {
  const gate = gateIndexAt(kart.s);
  if (gate === (kart.lastGate + 1) % 8) kart.gatesPassed++;
  kart.lastGate = gate;
  if (kart.finished || kart.progress < kart.nextBoundary) return;
  if (kart.gatesPassed < 5) return; // cut the course: the lap does not count yet
  kart.gatesPassed = 0;
  const lapDone = Math.round(kart.nextBoundary / TRACK_LENGTH);
  kart.nextBoundary += TRACK_LENGTH;
  const lapTime = race.time - kart.lapStart;
  kart.lapStart = race.time;
  if (lapDone >= 1) {
    kart.lapTimes.push(lapTime);
    kart.bestLap = Math.min(kart.bestLap, lapTime);
  }
  kart.lap = Math.min(LAPS, lapDone + 1);
  if (lapDone >= LAPS) {
    kart.finished = true;
    kart.finishTime = race.time;
    updatePositions();
    if (kart.isPlayer) {
      race.finishDelay = 1.4;
      confetti(kart.x, kart.y, 130);
      audio.fanfare();
      setBanner(kart.position === 1 ? '🏆 YOU WIN!' : `FINISH ${ORDINALS[kart.position - 1]}!`,
        `Time ${formatTime(kart.finishTime)} · best lap ${formatTime(kart.bestLap)}`,
        kart.position === 1 ? '#ffb52e' : '#f6efdd', 3);
      announce(`Finished ${ORDINALS[kart.position - 1]} in ${formatTime(kart.finishTime)}.`);
    }
  } else if (kart.isPlayer) {
    if (lapDone === LAPS - 1) {
      setBanner('FINAL LAP!', `Lap ${formatTime(lapTime)}`, '#e84a5f', 2.6);
      audio.lap(true);
    } else {
      setBanner(`LAP ${lapDone + 1}`, `Lap time ${formatTime(lapTime)}`, '#ffb52e', 2.2);
      audio.lap(false);
    }
  }
}

function resetPlayerKart() {
  const player = race.karts[0];
  if (race.state !== 'race' || player.finished) return;
  const p = pointAt(player.s, 0);
  player.x = p.x; player.y = p.y;
  player.angle = p.angle;
  player.vx = p.tx * 60; player.vy = p.ty * 60;
  player.spinT = 0; player.drift.active = false;
  burst(player.x, player.y, 12, '#f2ead8', 100);
}

function aiMaybeUseItem(kart, dt) {
  if (!kart.item || kart.spinT > 0) return;
  kart.ai.itemTimer -= dt;
  if (kart.ai.itemTimer > 0) return;
  kart.ai.itemTimer = 1.5 + race.rng() * 3;
  const player = race.karts[0];
  const gapAhead = Math.min(...race.karts.filter((k) => k !== kart && k.progress > kart.progress)
    .map((k) => k.progress - kart.progress), 9999);
  const someoneBehind = race.karts.some((k) => k !== kart &&
    kart.progress - k.progress > 0 && kart.progress - k.progress < 260);
  const use =
    kart.item === 'shield' ? true :
    kart.item === 'boost' ? Math.abs(kart.nearSample?.curvature ?? 0) < 0.0016 :
    kart.item === 'oil' ? someoneBehind || race.rng() < 0.3 :
    kart.item === 'firework' ? gapAhead < 850 : false;
  if (use) useItem(race.field, race, kart, events);
  else if (kart === player) { /* never */ }
}

// ---- Per-frame update ------------------------------------------------------
function update(dt) {
  if (race.banner) race.banner.t -= dt;
  renderer.particles.update(dt);
  for (let i = renderer.skids.length - 1; i >= 0; i--) {
    renderer.skids[i].life -= dt;
    if (renderer.skids[i].life <= 0) renderer.skids.splice(i, 1);
  }
  camera.shake *= Math.exp(-6 * dt);
  camera.shakeX = (race.rng() - 0.5) * camera.shake;
  camera.shakeY = (race.rng() - 0.5) * camera.shake;

  if (race.state === 'menu' || race.paused) { audio.engineOff(); return; }

  if (race.state === 'countdown') {
    race.countdownT -= dt;
    const n = Math.ceil(race.countdownT);
    if (n !== race.lastBeep && n >= 1 && n <= 3) { race.lastBeep = n; audio.beep(false); }
    if (race.countdownT <= 0.15 && race.lastBeep !== 0) { race.lastBeep = 0; audio.beep(true); }
    if (race.countdownT <= 0) {
      race.state = 'race';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      setBanner('GO!', '', '#7be495', 1.2);
    }
    return;
  }

  race.time += dt;
  const player = race.karts[0];

  for (const kart of race.karts) {
    let control;
    if (kart.isPlayer && !race.autopilot && !kart.finished) {
      control = { steer: input.steer, throttle: input.throttle, drift: input.drift, speedFactor: 1 };
    } else {
      control = aiControl(kart, race, dt, race.rng);
      if (kart.isPlayer) control.speedFactor = 1.0; // autopilot drives at full skill
      aiMaybeUseItem(kart, dt);
    }
    const prevX = kart.x, prevY = kart.y;
    updateKart(kart, control, dt, events);
    spawnDrivingParticles(kart, prevX, prevY, dt);
    checkLap(kart);
  }
  collideKarts(race.karts, events);
  updateItems(race.field, race, dt, race.rng, events);
  updatePositions();

  // Firework trails.
  for (const fw of race.field.fireworks) {
    renderer.particles.spawn('dot', fw.x, fw.y, -Math.cos(fw.angle) * 60, -Math.sin(fw.angle) * 60,
      0.4, 4, '#ffb52e');
  }

  if (player.rouletteT > 0 && Math.floor(race.time * 11) !== Math.floor((race.time - dt) * 11)) {
    audio.rouletteTick();
  }
  if (race.state === 'finished') audio.engineOff();
  else audio.engine(clamp(Math.abs(forwardSpeed(player)) / 640, 0, 1), player.drift.active);

  if (race.finishDelay > 0) {
    race.finishDelay -= dt;
    if (race.finishDelay <= 0 && race.state === 'race') race.state = 'finished';
  }
}

function spawnDrivingParticles(kart, prevX, prevY, dt) {
  const speed = speedOf(kart);
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const rearX = kart.x - fx * 17, rearY = kart.y - fy * 17;
  if (kart.drift.active && speed > 150) {
    const colour = ['#f2ead8', '#6fd3e7', '#ffb52e', '#e84a5f'][kart.drift.tier];
    for (const side of [-14, 14]) {
      renderer.particles.spawn('spark', rearX - fy * side, rearY + fx * side,
        -fx * 90 + (race.rng() - 0.5) * 160, -fy * 90 + (race.rng() - 0.5) * 160,
        0.32, 3, colour);
    }
    if (renderer.skids.length < 700) {
      renderer.skids.push({ x1: prevX - fx * 17, y1: prevY - fy * 17, x2: rearX, y2: rearY, life: 6 });
    }
  }
  if (kart.surface === 'off' && speed > 90 && race.rng() < 0.75) {
    renderer.particles.spawn('dust', rearX, rearY,
      -fx * 60 + (race.rng() - 0.5) * 70, -fy * 60 + (race.rng() - 0.5) * 70,
      0.7, 7, 'rgba(190,170,140,0.55)');
  }
  if (kart.boostT > 0 && race.rng() < 0.85) {
    renderer.particles.spawn('dot', rearX, rearY,
      -fx * 240 + (race.rng() - 0.5) * 60, -fy * 240 + (race.rng() - 0.5) * 60,
      0.34, 5, race.rng() > 0.5 ? '#ffb52e' : '#ff9d45');
  }
}

// ---- Camera ----------------------------------------------------------------
function updateCamera(dt) {
  const player = race.karts[0];
  let tx, ty, scale;
  if (race.state === 'menu') {
    tx = 1010; ty = 1490; scale = 0.6;
  } else {
    tx = player.x + player.vx * 0.34;
    ty = player.y + player.vy * 0.34;
    scale = race.state === 'countdown' ? 0.92 : 1.0;
  }
  const k = 1 - Math.exp(-5.5 * dt);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
  camera.scale += (scale - camera.scale) * k;
  camera.x = clamp(camera.x, 320, 2580);
  camera.y = clamp(camera.y, 260, 1790);
}

// ---- Input actions ---------------------------------------------------------
function handleAction(action, point) {
  audio.unlock();
  if (action === 'pointer') {
    ui.pointer = point;
    const hit = ui.buttons.find((b) =>
      point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    if (hit) { handleButton(hit.id); return true; }
    return race.state !== 'race' || race.paused; // menus: no mouse-steer
  }
  if (action === 'confirm') {
    if (race.state === 'menu' || race.state === 'finished') startCountdown();
    else if (race.state === 'race') useItem(race.field, race, race.karts[0], events);
  } else if (action === 'item') {
    if (race.state === 'race' && !race.paused) useItem(race.field, race, race.karts[0], events);
  } else if (action === 'pause') {
    if (race.state === 'race' || race.state === 'countdown') race.paused = !race.paused;
  } else if (action === 'reset') resetPlayerKart();
  else if (action === 'mute') ui.muted = audio.toggleMute();
  else if (action === 'help') race.help = !race.help;
  return true;
}

function handleButton(id) {
  if (id === 'start' || id === 'again' || id === 'restart') startCountdown();
  else if (id === 'item') { if (race.state === 'race' && !race.paused) useItem(race.field, race, race.karts[0], events); }
  else if (id === 'pause') { if (race.state === 'race' || race.state === 'countdown') race.paused = !race.paused; }
  else if (id === 'resume') race.paused = false;
  else if (id === 'mute') ui.muted = audio.toggleMute();
  else if (id === 'closeHelp') race.help = false;
}

const input = createInput(canvas, handleAction);
window.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  ui.pointer = {
    x: (e.clientX - rect.left) / rect.width * VIEW_W,
    y: (e.clientY - rect.top) / rect.height * VIEW_H,
  };
});

// ---- Staged screenshot scenes (?shot=grid|drift|items|finish&seed=1) -------
let frozen = false;
if (shotName) {
  const staged = stageShot(race, shotName, { camera, renderer, setBanner, updatePositions, burst, confetti });
  if (staged) { frozen = true; viewTime = staged.time; }
}

// ---- Main loop -------------------------------------------------------------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) {
    viewTime += dt;
    const steps = 2;
    for (let i = 0; i < steps; i++) update(dt / steps);
    updateCamera(dt);
  }
  renderer.draw(race, camera, viewTime);
  drawHud(renderer.ctx, race, ui, viewTime);
}
requestAnimationFrame(frame);

// Test hooks: headless play-tests drive the real update loop through these.
window.__game = {
  get race() { return race; },
  get camera() { return camera; },
  start: startCountdown,
  setAutopilot(v) { race.autopilot = !!v; },
  giveItem(key) { race.karts[0].item = key; },
  useItem() { return useItem(race.field, race, race.karts[0], events); },
  step(seconds) {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) { update(dt); }
    updateCamera(1);
  },
  summary() {
    const p = race.karts[0];
    return {
      state: race.state, time: race.time,
      player: {
        position: p.position, lap: p.lap, progress: Math.round(p.progress),
        speed: Math.round(speedOf(p)), item: p.item, finished: p.finished,
        finishTime: p.finishTime, bestLap: p.bestLap, lapTimes: p.lapTimes,
        surface: p.surface, x: Math.round(p.x), y: Math.round(p.y),
      },
      order: [...race.karts].sort((a, b) => a.position - b.position)
        .map((k) => `${k.position}:${k.racer.name}`),
      oils: race.field.oils.length, fireworks: race.field.fireworks.length,
      trackLength: Math.round(TRACK_LENGTH),
    };
  },
};
