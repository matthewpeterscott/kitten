// Little synthesised sounds: no audio files needed. iPad Safari only plays sound after the first tap.
let ctx = null, master = null, purrNode = null;
let volume = 0.6, enabled = true;

export function setAudio(on, vol) { enabled = on; volume = vol; if (master) master.gain.value = on ? vol : 0; }
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = enabled ? volume : 0; master.connect(ctx.destination);
}
const ready = () => ctx && enabled && ctx.state === 'running';

function noiseBuffer(sec) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// A kitten meow: a voiced glide through two vowel formants.
export function meow(pitch = 1, long = 1) {
  if (!ready()) return;
  const t = ctx.currentTime, dur = 0.55 * long;
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(520 * pitch, t);
  osc.frequency.linearRampToValueAtTime(820 * pitch, t + dur * 0.35);
  osc.frequency.linearRampToValueAtTime(560 * pitch, t + dur);
  const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 5;
  f1.frequency.setValueAtTime(700, t); f1.frequency.linearRampToValueAtTime(1400, t + dur * 0.4); f1.frequency.linearRampToValueAtTime(900, t + dur);
  const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 7; f2.frequency.value = 2600;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.06); g.gain.setValueAtTime(0.35, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(f1); osc.connect(f2); f1.connect(g); f2.connect(g); g.connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

// A purr: low rumble pulsing about 25 times a second.
export function purr(on) {
  if (!ctx) return;
  if (on && !purrNode && ready()) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(2); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
    const am = ctx.createGain(); am.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 24; const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.5;
    lfo.connect(lfoGain); lfoGain.connect(am.gain);
    const out = ctx.createGain(); out.gain.value = 0; out.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 0.4);
    src.connect(lp); lp.connect(am); am.connect(out); out.connect(master);
    src.start(); lfo.start();
    purrNode = { src, lfo, out };
  } else if (!on && purrNode) {
    const p = purrNode; purrNode = null;
    p.out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
    setTimeout(() => { try { p.src.stop(); p.lfo.stop(); } catch { /* stopped */ } }, 600);
  }
}

function burst(freq, q, dur, gain) {
  if (!ready()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur);
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master); src.start(t);
}
export const crunch = () => burst(2200 + Math.random() * 800, 1.2, 0.09, 0.5);
export const lap = () => burst(900 + Math.random() * 300, 6, 0.06, 0.6);
export function pour(kind = 'food') {
  if (!ready()) return;
  for (let i = 0; i < 14; i++) setTimeout(() => (kind === 'food' ? burst(3000 + Math.random() * 1500, 2, 0.05, 0.25) : burst(600 + Math.random() * 400, 3, 0.12, 0.2)), i * 45);
}
export function chime() {
  if (!ready()) return;
  [784, 988, 1175].forEach((f, i) => {
    const t = ctx.currentTime + i * 0.12;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.7);
  });
}
export const pounce = () => burst(400, 1, 0.12, 0.4);
