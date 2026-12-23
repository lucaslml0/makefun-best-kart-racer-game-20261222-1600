// Rendering: the harbour town is pre-rendered once to an offscreen canvas
// (water, cobbles, buildings, awnings, lighthouse, canal bridge, kerbs),
// then each frame draws that, the dynamic props, karts and particles.

import { VIEW_W, VIEW_H, WORLD, TRACK_WIDTH, ALLEY_WIDTH, makeRng, clamp } from './config.js';
import { SAMPLES_LIST, TRACK_LENGTH, ALLEY, ALLEY_CRATES, pointAt, nearestOnTrack, alleyInfo, gridSlot, GATE_COUNT } from './track.js';

const DUSK = {
  waterDeep: '#173a5e', water: '#1f4d73', waterLight: '#2a648c',
  land: '#4a4258', landDark: '#3e3850', cobble: '#554c66',
  asphalt: '#3b4054', asphaltLight: '#464c63',
  kerbRed: '#d64550', kerbWhite: '#f2ead8',
  alley: '#6b5a4e', alleyEdge: '#8a7358',
  lantern: '#ffc46b', lanternHot: '#ff9d45',
};

function strokePath(ctx, pts, close = false) {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x ?? p[0], p.y ?? p[1]) : ctx.lineTo(p.x ?? p[0], p.y ?? p[1])));
  if (close) ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function buildTown(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');

  // Harbour water with dusk sparkle.
  const waterGrad = ctx.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  waterGrad.addColorStop(0, DUSK.water);
  waterGrad.addColorStop(0.55, DUSK.waterDeep);
  waterGrad.addColorStop(1, '#122c49');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.strokeStyle = 'rgba(150,200,235,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 260; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h, r = 8 + rng() * 26;
    ctx.beginPath(); ctx.arc(x, y, r, rng() * 2, rng() * 2 + 1.1); ctx.stroke();
  }

  // The town landmass: a cobbled island the circuit wraps around.
  ctx.fillStyle = DUSK.land;
  roundRect(ctx, 105, 95, WORLD.w - 210, WORLD.h - 190, 150); ctx.fill();
  ctx.strokeStyle = '#6e5f4a'; ctx.lineWidth = 10;
  roundRect(ctx, 105, 95, WORLD.w - 210, WORLD.h - 190, 150); ctx.stroke();
  // Cobble speckle.
  for (let i = 0; i < 5200; i++) {
    const x = 120 + rng() * (WORLD.w - 240), y = 110 + rng() * (WORLD.h - 220);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,230,190,0.05)' : 'rgba(0,0,0,0.10)';
    ctx.beginPath(); ctx.arc(x, y, 2.5 + rng() * 4, 0, Math.PI * 2); ctx.fill();
  }
  // Canal cutting in from the east harbour; the circuit bridges it.
  ctx.fillStyle = DUSK.water;
  ctx.fillRect(2140, 985, WORLD.w - 2140, 185);
  ctx.fillStyle = 'rgba(150,200,235,0.20)';
  for (let i = 0; i < 40; i++) ctx.fillRect(2160 + rng() * 700, 1000 + rng() * 155, 26 + rng() * 40, 3);
  ctx.fillStyle = '#6e5f4a';
  ctx.fillRect(2140, 978, WORLD.w - 2140, 9);
  ctx.fillRect(2140, 1168, WORLD.w - 2140, 9);

  // Buildings: muted dusk roofs with lit windows, kept clear of the circuit.
  const roofs = ['#5d4a63', '#6b4a52', '#4c5468', '#71563f', '#54455e', '#63465a'];
  let placed = 0, guard = 0;
  while (placed < 210 && guard++ < 3400) {
    const x = 190 + rng() * (WORLD.w - 380), y = 180 + rng() * (WORLD.h - 360);
    const w = 46 + rng() * 72, h = 38 + rng() * 60;
    if (nearestOnTrack(x, y).dist < TRACK_WIDTH / 2 + 128) continue;
    if (alleyInfo(x, y).dist < ALLEY_WIDTH / 2 + 102) continue;
    if (x > 2080 && y > 920 && y < 1240) continue;              // canal
    if (Math.hypot(x - 1885, y - 165) < 190) continue;          // lighthouse green
    ctx.save();
    ctx.translate(x, y); ctx.rotate((rng() - 0.5) * 0.35);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(ctx, -w / 2 + 6, -h / 2 + 8, w, h, 7); ctx.fill();
    ctx.fillStyle = roofs[Math.floor(rng() * roofs.length)];
    roundRect(ctx, -w / 2, -h / 2, w, h, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-w / 2 + 5, 0); ctx.lineTo(w / 2 - 5, 0); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 5, -h / 4); ctx.lineTo(w / 2 - 5, -h / 4);
    ctx.moveTo(-w / 2 + 5, h / 4); ctx.lineTo(w / 2 - 5, h / 4);
    ctx.stroke();
    if (rng() > 0.45) { // chimney with a wisp of dusk smoke colour
      ctx.fillStyle = '#3a3247';
      ctx.fillRect(w / 4, -h / 3, 9, 9);
    }
    for (let i = 0; i < 7; i++) {
      if (rng() < 0.45) continue;
      ctx.fillStyle = rng() > 0.3 ? 'rgba(255,196,107,0.9)' : 'rgba(190,225,255,0.85)';
      ctx.fillRect(-w / 2 + 8 + rng() * (w - 18), -h / 2 + 7 + rng() * (h - 16), 6, 8);
    }
    ctx.restore();
    placed++;
  }

  // Lighthouse green + tower at the hairpin.
  ctx.fillStyle = '#39513f';
  ctx.beginPath(); ctx.arc(1885, 165, 128, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#45634c';
  ctx.beginPath(); ctx.arc(1885, 165, 104, 0, Math.PI * 2); ctx.fill();

  // Market alley surface (the shortcut), cobbled and narrow.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokePath(ctx, ALLEY);
  ctx.strokeStyle = DUSK.alleyEdge; ctx.lineWidth = ALLEY_WIDTH + 16; ctx.stroke();
  strokePath(ctx, ALLEY);
  ctx.strokeStyle = DUSK.alley; ctx.lineWidth = ALLEY_WIDTH; ctx.stroke();
  for (let i = 0; i < 340; i++) {
    const seg = Math.floor(rng() * (ALLEY.length - 1));
    const t = rng();
    const x = ALLEY[seg][0] + (ALLEY[seg + 1][0] - ALLEY[seg][0]) * t + (rng() - 0.5) * (ALLEY_WIDTH - 14);
    const y = ALLEY[seg][1] + (ALLEY[seg + 1][1] - ALLEY[seg][1]) * t + (rng() - 0.5) * (ALLEY_WIDTH - 14);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,220,170,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.beginPath(); ctx.arc(x, y, 3 + rng() * 4, 0, Math.PI * 2); ctx.fill();
  }

  // Main circuit: red-white kerbs, then asphalt, then a centre guide line.
  const centrePts = SAMPLES_LIST;
  strokePath(ctx, centrePts, true);
  ctx.strokeStyle = DUSK.kerbWhite; ctx.lineWidth = TRACK_WIDTH + 38; ctx.stroke();
  strokePath(ctx, centrePts, true);
  ctx.strokeStyle = DUSK.kerbRed; ctx.lineWidth = TRACK_WIDTH + 38;
  ctx.setLineDash([46, 46]); ctx.stroke(); ctx.setLineDash([]);
  strokePath(ctx, centrePts, true);
  ctx.strokeStyle = DUSK.asphalt; ctx.lineWidth = TRACK_WIDTH; ctx.stroke();
  strokePath(ctx, centrePts, true);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = TRACK_WIDTH - 44; ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    centrePts.forEach((sm, i) => {
      const x = sm.x + sm.nx * side * (TRACK_WIDTH / 2 - 7);
      const y = sm.y + sm.ny * side * (TRACK_WIDTH / 2 - 7);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(242,234,216,0.55)'; ctx.lineWidth = 4; ctx.stroke();
  }
  // Centre dashes.
  strokePath(ctx, centrePts, true);
  ctx.strokeStyle = 'rgba(255,214,140,0.28)'; ctx.lineWidth = 5;
  ctx.setLineDash([30, 42]); ctx.stroke(); ctx.setLineDash([]);

  // Tram tracks along the waterfront straight.
  for (const off of [-34, 34]) {
    for (const rail of [-7, 7]) {
      ctx.beginPath();
      for (let s = -520; s <= 760; s += 26) {
        const p = pointAt(s, off + rail);
        s === -520 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(190,200,220,0.5)'; ctx.lineWidth = 3; ctx.stroke();
    }
  }

  // Canal bridge rails where the circuit crosses the water.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let started = false;
    for (const sm of SAMPLES_LIST) {
      if (sm.x > 2260 && sm.y > 960 && sm.y < 1200) {
        const x = sm.x + sm.nx * side * (TRACK_WIDTH / 2 + 8);
        const y = sm.y + sm.ny * side * (TRACK_WIDTH / 2 + 8);
        started ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        started = true;
      }
    }
    ctx.strokeStyle = '#8a7358'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3; ctx.stroke();
  }

  // Checkpoint gates: striped posts and a faint line every eighth of a lap.
  for (let g = 1; g < GATE_COUNT; g++) {
    const p = pointAt(g / GATE_COUNT * TRACK_LENGTH, 0);
    for (const side of [-1, 1]) {
      const x = p.x + p.nx * side * (TRACK_WIDTH / 2 + 16);
      const y = p.y + p.ny * side * (TRACK_WIDTH / 2 + 16);
      ctx.fillStyle = g % 2 ? '#2ec4b6' : '#ffc46b';
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(p.x - p.nx * TRACK_WIDTH / 2, p.y - p.ny * TRACK_WIDTH / 2);
    ctx.lineTo(p.x + p.nx * TRACK_WIDTH / 2, p.y + p.ny * TRACK_WIDTH / 2);
    ctx.strokeStyle = 'rgba(255,196,107,0.20)'; ctx.lineWidth = 6; ctx.stroke();
  }

  // Grid slots.
  for (let i = 0; i < 8; i++) {
    const slot = gridSlot(i);
    ctx.save(); ctx.translate(slot.x, slot.y); ctx.rotate(slot.angle);
    ctx.strokeStyle = 'rgba(255,246,224,0.75)'; ctx.lineWidth = 4;
    ctx.strokeRect(-26, -22, 52, 44);
    ctx.restore();
  }

  // Chequered start/finish line.
  const start = pointAt(0, 0);
  ctx.save(); ctx.translate(start.x, start.y); ctx.rotate(start.angle);
  const rows = 8, cols = 3, cellW = 15, cellH = TRACK_WIDTH / rows;
  for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
    ctx.fillStyle = (r + col) % 2 ? '#16182a' : '#f6f0dd';
    ctx.fillRect(-cellW * cols / 2 + col * cellW, -TRACK_WIDTH / 2 + r * cellH, cellW, cellH);
  }
  ctx.restore();

  // Market awnings flanking the northern straight and the alley mouth.
  const awningCols = [['#d64550', '#f2ead8'], ['#2ec4b6', '#f2ead8'], ['#f2762e', '#ffe8d6'], ['#7bc950', '#efffdc']];
  function awning(x, y, angle, ci) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fillRect(-28, -11, 60, 28);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = awningCols[ci % awningCols.length][i % 2];
      ctx.fillRect(-31 + i * 10.5, -14, 10.5, 28);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    ctx.strokeRect(-31, -14, 63, 28);
    ctx.restore();
  }
  let ai2 = 0;
  for (let frac = 0.495; frac < 0.705; frac += 0.016) {
    for (const side of [-1, 1]) {
      if (rng() < 0.22) continue;
      const p = pointAt(frac * TRACK_LENGTH, side * (TRACK_WIDTH / 2 + 56));
      awning(p.x, p.y, p.angle, ai2++);
    }
  }
  for (let i = 0; i < ALLEY.length - 1; i++) {
    for (const t of [0.25, 0.65]) {
      const x = ALLEY[i][0] + (ALLEY[i + 1][0] - ALLEY[i][0]) * t;
      const y = ALLEY[i][1] + (ALLEY[i + 1][1] - ALLEY[i][1]) * t;
      const ang = Math.atan2(ALLEY[i + 1][1] - ALLEY[i][1], ALLEY[i + 1][0] - ALLEY[i][0]);
      for (const side of [-1, 1]) {
        awning(x - Math.sin(ang) * side * (ALLEY_WIDTH / 2 + 44),
               y + Math.cos(ang) * side * (ALLEY_WIDTH / 2 + 44), ang, ai2++);
      }
    }
  }

  // Alley crates (solid obstacles — thread between them).
  for (const crate of ALLEY_CRATES) {
    ctx.save(); ctx.translate(crate.x, crate.y); ctx.rotate(0.4);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-crate.r + 4, -crate.r + 6, crate.r * 2, crate.r * 2);
    ctx.fillStyle = '#9a6b3f'; ctx.fillRect(-crate.r, -crate.r, crate.r * 2, crate.r * 2);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 4;
    ctx.strokeRect(-crate.r, -crate.r, crate.r * 2, crate.r * 2);
    ctx.beginPath();
    ctx.moveTo(-crate.r, -crate.r); ctx.lineTo(crate.r, crate.r);
    ctx.moveTo(crate.r, -crate.r); ctx.lineTo(-crate.r, crate.r);
    ctx.stroke();
    ctx.restore();
  }

  // Lantern strings strung across the circuit.
  for (const frac of [0.02, 0.11, 0.24, 0.33, 0.44, 0.56, 0.66, 0.78, 0.9]) {
    const p = pointAt(frac * TRACK_LENGTH, 0);
    const ax = p.x - p.nx * (TRACK_WIDTH / 2 + 34), ay = p.y - p.ny * (TRACK_WIDTH / 2 + 34);
    const bx = p.x + p.nx * (TRACK_WIDTH / 2 + 34), by = p.y + p.ny * (TRACK_WIDTH / 2 + 34);
    ctx.strokeStyle = 'rgba(20,16,30,0.7)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(p.x, p.y + 16, bx, by); ctx.stroke();
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * p.x + t * t * bx;
      const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * (p.y + 16) + t * t * by;
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 21);
      glow.addColorStop(0, 'rgba(255,196,107,0.85)');
      glow.addColorStop(1, 'rgba(255,157,69,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i % 2 ? DUSK.lantern : DUSK.lanternHot;
      ctx.beginPath(); ctx.ellipse(x, y + 5, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Start gantry: posts and a banner over the line.
  const g = pointAt(26, 0);
  for (const side of [-1, 1]) {
    const x = g.x + g.nx * side * (TRACK_WIDTH / 2 + 20);
    const y = g.y + g.ny * side * (TRACK_WIDTH / 2 + 20);
    ctx.fillStyle = '#23233f';
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = DUSK.lantern;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.angle);
  ctx.fillStyle = '#23233f';
  roundRect(ctx, -24, -TRACK_WIDTH / 2 - 24, 48, TRACK_WIDTH + 48, 12); ctx.fill();
  ctx.strokeStyle = DUSK.lantern; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffe9bd';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN BAY GRAND PRIX', 0, 1);
  ctx.restore(); ctx.restore();

  // Lighthouse tower (the rotating beam is drawn live).
  ctx.save(); ctx.translate(1885, 165);
  for (let r = 46; r > 12; r -= 12) {
    ctx.fillStyle = (r / 12) % 2 ? '#e8e2d2' : '#d64550';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#23233f';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  return c;
}

// ---- Particles ------------------------------------------------------------
export function createParticles() {
  const pool = [];
  return {
    spawn(kind, x, y, vx, vy, life, size, colour) {
      if (pool.length > 900) pool.shift();
      pool.push({ kind, x, y, vx, vy, life, maxLife: life, size, colour, rot: Math.random() * 6.28 });
    },
    update(dt) {
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.life -= dt;
        if (p.life <= 0) { pool.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.exp(-1.6 * dt); p.vy *= Math.exp(-1.6 * dt);
        if (p.kind === 'confetti') { p.vy += 130 * dt; p.rot += dt * 7; }
        if (p.kind === 'dust') { p.size += dt * 16; }
      }
    },
    draw(ctx) {
      for (const p of pool) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.colour;
        if (p.kind === 'confetti') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else if (p.kind === 'spark') {
          ctx.strokeStyle = p.colour; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? 1 : a), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
    clear() { pool.length = 0; },
    get count() { return pool.length; },
  };
}

// ---- Item icons (drawn, shared by world boxes and the HUD slot) -----------
export function drawItemIcon(ctx, key, x, y, size) {
  ctx.save(); ctx.translate(x, y);
  const s = size / 2;
  if (key === 'boost') {
    ctx.fillStyle = '#ffb52e';
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.62, s * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a3b00'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.34, s * 0.85, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7a3b00';
    ctx.fillRect(-s * 0.34, -s * 1.02, s * 0.68, s * 0.2);
    ctx.fillRect(-s * 0.34, s * 0.82, s * 0.68, s * 0.2);
  } else if (key === 'shield') {
    ctx.fillStyle = 'rgba(111,211,231,0.45)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#bdeef9'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.42, s * 0.2, s * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'oil') {
    ctx.fillStyle = '#23233f';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.25, s * 0.85, s * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.55, -s * 0.1, s * 0.42, s * 0.3);
    ctx.quadraticCurveTo(0, s * 0.62, -s * 0.42, s * 0.3);
    ctx.quadraticCurveTo(-s * 0.55, -s * 0.1, 0, -s); ctx.fill();
    ctx.fillStyle = 'rgba(150,170,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-s * 0.28, s * 0.18, s * 0.22, s * 0.1, -0.5, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'firework') {
    ctx.save(); ctx.rotate(-0.7);
    ctx.fillStyle = '#e84a5f';
    roundRect(ctx, -s * 0.3, -s * 0.55, s * 0.6, s * 1.25, s * 0.18); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.55); ctx.lineTo(0, -s * 1.05); ctx.lineTo(s * 0.3, -s * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(-s * 0.3, -s * 0.1, s * 0.6, s * 0.22);
    ctx.restore();
    ctx.strokeStyle = '#ffb52e'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-s * 0.55, s * 0.75);
    ctx.quadraticCurveTo(-s * 0.15, s * 0.45, s * 0.1, s * 0.8); ctx.stroke();
  }
  ctx.restore();
}

function drawKart(ctx, kart, time) {
  const { body, trim, helmet } = kart.racer;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(3, 6, 27, 19, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);

  // Boost flames.
  if (kart.boostT > 0) {
    const flick = 0.8 + 0.35 * Math.sin(time * 42 + kart.index * 2.4);
    for (const side of [-8, 8]) {
      const grad = ctx.createLinearGradient(-20, side, -20 - 44 * flick, side);
      grad.addColorStop(0, 'rgba(255,240,190,0.95)');
      grad.addColorStop(0.4, 'rgba(255,157,69,0.85)');
      grad.addColorStop(1, 'rgba(232,74,95,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-19, side - 6); ctx.lineTo(-20 - 46 * flick, side); ctx.lineTo(-19, side + 6);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (front pair steers).
  ctx.fillStyle = '#15151f';
  for (const [wx, wy, front] of [[15, -17, 1], [15, 17, 1], [-15, -18, 0], [-15, 18, 0]]) {
    ctx.save(); ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    roundRect(ctx, -8, -5, 16, 10, 4); ctx.fill();
    ctx.fillStyle = '#3c3f52'; ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#15151f';
    ctx.restore();
  }

  // Body: tapered nose, side pods, rear spoiler.
  ctx.fillStyle = trim;
  roundRect(ctx, -24, -19, 12, 38, 4); ctx.fill();            // spoiler
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(27, 0);
  ctx.quadraticCurveTo(24, -13, 10, -15);
  ctx.lineTo(-14, -16);
  ctx.quadraticCurveTo(-22, -14, -22, 0);
  ctx.quadraticCurveTo(-22, 14, -14, 16);
  ctx.lineTo(10, 15);
  ctx.quadraticCurveTo(24, 13, 27, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.quadraticCurveTo(16, -6, 4, -6);
  ctx.lineTo(4, 6); ctx.quadraticCurveTo(16, 6, 26, 0);
  ctx.closePath(); ctx.fill();
  // Number roundel.
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath(); ctx.arc(-8, 0, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#23233f';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.index + 1), -8, 0.5);
  // Seat + driver helmet.
  ctx.fillStyle = '#23233f';
  ctx.beginPath(); ctx.ellipse(3, 0, 10, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(5, 0, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(5, 0, 7.6, -0.5, 0.9); ctx.lineTo(5, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1b2a44';
  roundRect(ctx, 8.5, -5, 5, 10, 2.5); ctx.fill();            // visor

  // Bubble shield.
  if (kart.shieldT > 0) {
    ctx.fillStyle = 'rgba(111,211,231,0.20)';
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(189,238,249,0.9)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-13, -17, 9, 4.5, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Spin stars.
  if (kart.spinT > 0) {
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + i * 2.1;
      const x = kart.x + Math.cos(a) * 24, y = kart.y - 20 + Math.sin(a) * 7;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillRect(-5, -1.8, 10, 3.6); ctx.fillRect(-1.8, -5, 3.6, 10);
      ctx.restore();
    }
  }

  // Name tag.
  ctx.font = 'bold 12.5px system-ui, sans-serif';
  const label = kart.isPlayer ? 'YOU' : kart.racer.name;
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,181,46,0.92)' : 'rgba(18,18,36,0.66)';
  roundRect(ctx, kart.x - w / 2, kart.y - 46, w, 19, 9); ctx.fill();
  ctx.fillStyle = kart.isPlayer ? '#4a2800' : '#f2ead8';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, kart.x, kart.y - 36);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffb52e';
    ctx.beginPath();
    ctx.moveTo(kart.x - 8, kart.y - 58 + bob);
    ctx.lineTo(kart.x + 8, kart.y - 58 + bob);
    ctx.lineTo(kart.x, kart.y - 48 + bob);
    ctx.closePath(); ctx.fill();
  }
}

export function createRenderer(canvas, seed) {
  const ctx = canvas.getContext('2d');
  const town = buildTown(seed);
  const particles = createParticles();
  const skids = [];

  function draw(race, camera, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = DUSK.waterDeep;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.translate(VIEW_W / 2 + camera.shakeX, VIEW_H / 2 + camera.shakeY);
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-camera.x, -camera.y);

    ctx.drawImage(town, 0, 0);

    // Lighthouse beam sweeping the hairpin.
    const beamA = time * 0.45;
    const beam = ctx.createRadialGradient(1885, 165, 10, 1885, 165, 430);
    beam.addColorStop(0, 'rgba(255,233,168,0.30)');
    beam.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(1885, 165);
    ctx.arc(1885, 165, 430, beamA - 0.16, beamA + 0.16);
    ctx.closePath(); ctx.fill();

    // Skid marks.
    ctx.strokeStyle = 'rgba(10,10,18,0.5)';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const skid of skids) {
      ctx.globalAlpha = clamp(skid.life / 6, 0, 0.75);
      ctx.beginPath(); ctx.moveTo(skid.x1, skid.y1); ctx.lineTo(skid.x2, skid.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Oil slicks.
    for (const oil of race.field.oils) {
      ctx.fillStyle = 'rgba(18,18,38,0.88)';
      ctx.beginPath(); ctx.ellipse(oil.x, oil.y, 30, 23, oil.x * 0.01, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(120,140,255,0.35)';
      ctx.beginPath(); ctx.ellipse(oil.x - 9, oil.y - 6, 13, 6, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(232,74,95,0.30)';
      ctx.beginPath(); ctx.ellipse(oil.x + 10, oil.y + 7, 9, 4.5, 0.4, 0, Math.PI * 2); ctx.fill();
    }

    // Boost pads: pulsing chevrons.
    for (const pad of race.field.pads) {
      ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
      const pulse = 0.65 + 0.35 * Math.sin(time * 6 + pad.x * 0.01);
      ctx.fillStyle = `rgba(46,196,182,${0.30 + pulse * 0.25})`;
      roundRect(ctx, -34, -40, 68, 80, 10); ctx.fill();
      ctx.strokeStyle = `rgba(140,255,240,${pulse})`; ctx.lineWidth = 5; ctx.lineJoin = 'round';
      for (const off of [-18, 4]) {
        ctx.beginPath();
        ctx.moveTo(off - 10, -26); ctx.lineTo(off + 12, 0); ctx.lineTo(off - 10, 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Item boxes: spinning lantern crates.
    for (const box of race.field.boxes) {
      if (!box.active) continue;
      const bob = Math.sin(time * 3.2 + box.phase) * 4;
      ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(time * 2 + box.phase) * 0.22);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
      glow.addColorStop(0, 'rgba(255,196,107,0.55)');
      glow.addColorStop(1, 'rgba(255,157,69,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffcf7a';
      roundRect(ctx, -17, -17, 34, 34, 8); ctx.fill();
      ctx.strokeStyle = '#a8641c'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(168,100,28,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(17, 0);
      ctx.moveTo(0, -17); ctx.lineTo(0, 17); ctx.stroke();
      ctx.fillStyle = '#7a3b00';
      ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }

    // Seeker fireworks in flight.
    for (const fw of race.field.fireworks) {
      ctx.save(); ctx.translate(fw.x, fw.y); ctx.rotate(fw.angle);
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 34);
      glow.addColorStop(0, 'rgba(255,120,120,0.8)');
      glow.addColorStop(1, 'rgba(232,74,95,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
      drawItemIcon(ctx, 'firework', 0, 0, 34);
      ctx.restore();
    }

    // Karts, back to front.
    const sorted = [...race.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) drawKart(ctx, kart, time);

    particles.draw(ctx);

    // Dusk vignette.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vig.addColorStop(0, 'rgba(20,12,40,0)');
    vig.addColorStop(1, 'rgba(20,12,40,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  return { ctx, draw, particles, skids, town };
}

export { roundRect };
