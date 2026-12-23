// Synthesised sound: no audio files, everything is oscillators and noise.
// The context is created on the first user gesture, per browser policy.

export function createAudio() {
  let ctx = null, master = null, engine = null, engineGain = null, engineFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: a sawtooth through a low-pass, pitch follows speed.
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 700;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(engineFilter).connect(engineGain).connect(master);
    engine.start();
    return true;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, { vol = 0.15, freq = 1200, delay = 0 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  return {
    unlock: ensure,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    engine(speedRatio, drifting) {
      if (!ctx || !engine) return;
      engine.frequency.value = 55 + speedRatio * 165 + (drifting ? 18 : 0);
      if (engineFilter) engineFilter.frequency.value = 500 + speedRatio * 1500;
      engineGain.gain.value = muted ? 0 : 0.035 + speedRatio * 0.05;
    },
    engineOff() { if (engineGain) engineGain.gain.value = 0; },
    beep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.22, { type: 'square', vol: 0.12 }); },
    pickup() { tone(660, 0.1, { vol: 0.15 }); tone(990, 0.16, { vol: 0.15, delay: 0.08 }); },
    rouletteTick() { tone(1200, 0.04, { type: 'square', vol: 0.05 }); },
    itemReady() { tone(784, 0.12, { vol: 0.16 }); tone(1175, 0.22, { vol: 0.16, delay: 0.1 }); },
    boost() { noise(0.55, { vol: 0.22, freq: 900 }); tone(220, 0.5, { type: 'sawtooth', vol: 0.08, slide: 520 }); },
    shield() { tone(520, 0.35, { vol: 0.14, slide: 380 }); },
    oil() { tone(300, 0.25, { type: 'triangle', vol: 0.14, slide: -180 }); },
    fireworkLaunch() { noise(0.4, { vol: 0.16, freq: 2400 }); tone(900, 0.4, { vol: 0.07, slide: 900 }); },
    pop() { noise(0.18, { vol: 0.25, freq: 700 }); tone(180, 0.2, { vol: 0.18, slide: -110 }); },
    spin() { tone(700, 0.7, { type: 'triangle', vol: 0.16, slide: -560 }); },
    bump() { noise(0.1, { vol: 0.18, freq: 350 }); },
    scrape() { noise(0.12, { vol: 0.07, freq: 3000 }); },
    driftTier(tier) { tone(500 + tier * 220, 0.14, { type: 'square', vol: 0.08 }); },
    lap(final) {
      tone(659, 0.14, { vol: 0.15 }); tone(880, 0.14, { vol: 0.15, delay: 0.13 });
      if (final) tone(1175, 0.3, { vol: 0.17, delay: 0.26 });
    },
    fanfare() {
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
        tone(f, 0.32, { type: 'triangle', vol: 0.18, delay: i * 0.16 }));
    },
  };
}
