// Fully synthesized ambience (no audio files): icy wind, a soft drone pad,
// UI ticks on hover/click and a chime when an image finishes.
export function createSound() {
  let ctx = null;
  let master = null;
  let on = false;
  let windGain, bp, rumble, padGain, noiseBuf;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // --- wind: looping noise through a wandering band-pass ---
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; // brown-ish noise
      d[i] = last * 3.5;
    }
    noiseBuf = buf;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.8;
    windGain = ctx.createGain();
    windGain.gain.value = 0.35;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 320;
    lfo.connect(lfoAmt).connect(bp.frequency);
    noise.connect(bp).connect(windGain).connect(master);
    noise.start();
    lfo.start();

    // --- pad: detuned sines on a cold open fifth ---
    const pad = ctx.createGain();
    pad.gain.value = 0.05;
    padGain = pad;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    pad.connect(lp).connect(master);
    [110, 110.6, 164.8, 220.3, 329.6].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      const trem = ctx.createOscillator();
      trem.frequency.value = 0.05 + i * 0.03;
      const tremAmt = ctx.createGain();
      tremAmt.gain.value = 0.35;
      trem.connect(tremAmt).connect(g.gain);
      o.connect(g).connect(pad);
      o.start();
      trem.start();
    });

    // --- tunnel: a low, slowly beating hum that only rises inside the ring tunnel ---
    rumble = ctx.createGain();
    rumble.gain.value = 0;
    const rlp = ctx.createBiquadFilter();
    rlp.type = 'lowpass';
    rlp.frequency.value = 220;
    rumble.connect(rlp).connect(master);
    [55, 55.4, 82.5].forEach((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.3;
      o.connect(g).connect(rumble);
      o.start();
    });
  }

  // a filtered noise burst whose band sweeps up and back down: air rushing past
  function whoosh(vol = 0.16, dur = 1.3) {
    if (!on || !ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(260, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(380, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 2);
    src.stop(t + dur + 0.05);
  }

  // glassy, slightly inharmonic partials: ice or crystal being touched
  function ice(vol = 0.035) {
    if (!on || !ctx) return;
    const base = 1800 + Math.random() * 900;
    [1, 1.53, 2.31, 3.07].forEach((r, i) => setTimeout(() => tone(base * r, 0.6 + Math.random() * 0.5, vol / (1 + i * 0.6)), i * (20 + Math.random() * 40)));
  }

  function tone(freq, dur = 0.12, vol = 0.08, type = 'sine') {
    if (!on || !ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    get on() { return on; },
    enable() {
      if (!ctx) build();
      ctx.resume();
      on = true;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 2.5);
    },
    disable() {
      on = false;
      if (!ctx) return;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
    },
    hover() { tone(2400 + Math.random() * 600, 0.05, 0.025, 'square'); },
    click() { tone(880, 0.09, 0.07, 'triangle'); tone(1320, 0.12, 0.04); },
    chime() {
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 1.4, 0.05), i * 90));
    },
    busy() { tone(220, 0.4, 0.04, 'triangle'); },
    whoosh,
    ice,
    // called every frame or so: wind follows scroll speed, the tunnel hums
    motion(speed, stage) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const s = Math.min(speed, 3);
      windGain.gain.setTargetAtTime(0.28 + s * 0.3, t, 0.25);
      bp.frequency.setTargetAtTime(480 + s * 380, t, 0.3);
      rumble.gain.setTargetAtTime(stage === 3 ? 0.07 + s * 0.04 : 0, t, 0.6);
      padGain.gain.setTargetAtTime(stage === 3 ? 0.025 : 0.05, t, 0.8);
    },
  };
}
