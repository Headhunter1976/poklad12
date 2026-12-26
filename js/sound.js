// Dźwięki tworzone kodem (bez plików). Ustawienie głośności pamięta to urządzenie.
const KEY = 'deck12_proto_sound';
let ctx = null, on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* brak zapisu: dźwięk włączony */ }

// Telefon pozwala na dźwięk dopiero po pierwszym dotknięciu.
const wake = () => { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch { ctx = null; } };
addEventListener('pointerdown', wake); addEventListener('keydown', wake);

function tone(freq, at, len, { type = 'triangle', vol = 0.16, to = freq } = {}) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
function noise(at, len, freq, vol = 0.12) {
  const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(ctx.destination); s.start(t);
}
const SOUNDS = {
  tap: () => tone(520, 0, 0.06, { vol: 0.07 }),
  card: () => { noise(0, 0.14, 2400); noise(0.1, 0.1, 3400, 0.08); },
  move: () => { tone(240, 0, 0.09, { to: 180 }); tone(300, 0.13, 0.09, { to: 220 }); },
  spawn: () => tone(150, 0, 0.32, { type: 'sawtooth', to: 95, vol: 0.08 }),
  advance: () => [0, 0.16, 0.32].forEach((t) => tone(110, t, 0.1, { type: 'square', to: 80, vol: 0.06 })),
  goal: () => [0, 0.2, 0.4].forEach((t) => tone(440, t, 0.16, { type: 'square', to: 330, vol: 0.07 })),
  token: () => { tone(880, 0, 0.14); tone(1320, 0.09, 0.22); },
  support: () => { tone(392, 0, 0.12); tone(523, 0.1, 0.18); },
  clear: () => { noise(0, 0.38, 900, 0.16); [392, 494, 587, 784].forEach((f, i) => tone(f, 0.05 + i * 0.07, 0.18)); },
  reward: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.26)),
  say: () => { tone(660, 0, 0.08, { type: 'sine', to: 880, vol: 0.14 }); tone(990, 0.09, 0.1, { type: 'sine', vol: 0.1 }); },
  point: () => { tone(740, 0, 0.09, { type: 'sine', vol: 0.16 }); tone(740, 0.14, 0.09, { type: 'sine', vol: 0.16 }); tone(1110, 0.28, 0.22, { type: 'sine', vol: 0.16 }); },
  turn: () => { tone(587, 0, 0.5, { type: 'sine', vol: 0.22 }); tone(880, 0.2, 0.7, { type: 'sine', vol: 0.22 }); tone(1175, 0.4, 0.8, { type: 'sine', vol: 0.12 }); },
  win: () => [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.3)),
  lose: () => [392, 349, 311, 262].forEach((f, i) => tone(f, i * 0.22, 0.34)),
};
export function play(name) { if (on && ctx?.state === 'running') SOUNDS[name]?.(); }
export const soundOn = () => on;
export function toggleSound() { on = !on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* bez zapisu */ } play('tap'); }
