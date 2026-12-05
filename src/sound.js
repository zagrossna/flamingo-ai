// Fully synthesized ambience (no audio files): icy wind, a soft drone pad,
// UI ticks on hover/click and a chime when an image finishes.
export function createSound() {
  let ctx = null;
  let master = null;
  let on = false;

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
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.8;
    const windGain = ctx.createGain();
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
  };
}
