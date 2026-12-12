// Sound from oscillators only — no audio files, nothing to load.
// A soft step tick, a chime for stars and keys, a low thud for a locked
// gate, an alarm sting when caught, and a small arpeggio at the exit.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, seconds, { type = 'sine', gain = 0.08, slideTo = null, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sfx = {
  step() { tone(190 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.018 }); },
  star() { tone(1180, 0.16, { gain: 0.06 }); tone(1770, 0.22, { gain: 0.045, delay: 0.07 }); },
  key() { tone(740, 0.12, { type: 'triangle', gain: 0.07 }); tone(1108, 0.2, { type: 'triangle', gain: 0.06, delay: 0.09 }); },
  gate() { tone(392, 0.3, { type: 'sawtooth', gain: 0.03, slideTo: 196 }); },
  locked() { tone(140, 0.14, { type: 'square', gain: 0.035 }); tone(118, 0.16, { type: 'square', gain: 0.03, delay: 0.1 }); },
  portal() { tone(320, 0.34, { gain: 0.055, slideTo: 1280 }); },
  caught() { tone(660, 0.16, { type: 'sawtooth', gain: 0.05 }); tone(440, 0.24, { type: 'sawtooth', gain: 0.05, delay: 0.13 }); },
  hint() { tone(880, 0.18, { gain: 0.04, slideTo: 1320 }); },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.07, delay: i * 0.11 }));
    tone(1568, 0.5, { gain: 0.04, delay: 0.46 });
  },
  click() { tone(620, 0.06, { type: 'triangle', gain: 0.04 }); },
};
