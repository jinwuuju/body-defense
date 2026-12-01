// Tiny WebAudio synth. No audio files.
let ac: AudioContext | null = null;
let muted = false;
const last: Record<string, number> = {};

export function setMuted(m: boolean): void { muted = m; }
export function unlockAudio(): void {
  try {
    if (!ac) { const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; ac = new C(); }
    if (ac.state === 'suspended') void ac.resume();
  } catch { ac = null; }
}
function tone(freq: number, dur: number, type: OscillatorType, vol: number, to = 0, delay = 0): void {
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay, o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (to > 0) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(gn); gn.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
export function buzz(ms: number): void { try { if (!muted && navigator.vibrate) navigator.vibrate(ms); } catch { /* unsupported */ } }

/** Minimum gap between two plays of the same sound (ms), so fast units never machine-gun a sound. */
const GAP: Record<string, number> = { hit: 45, kill: 30, zap: 80, boom: 80, erad: 80, ppi: 80, endo: 80, land: 60, crunch: 35, coin: 45, multi: 150, combo: 250, thump: 90 };
let noiseBuf: AudioBuffer | null = null;
/** Short band-passed noise: crumbles, splashes and puffs. */
function noise(dur: number, vol: number, freq: number, q: number, delay = 0): void {
  if (!ac || muted) return;
  if (!noiseBuf) { const len = Math.floor(ac.sampleRate * 0.3), d = (noiseBuf = ac.createBuffer(1, len, ac.sampleRate)).getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
  const t0 = ac.currentTime + delay, src = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  gn.gain.setValueAtTime(vol, t0); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(gn); gn.connect(ac.destination); src.start(t0); src.stop(t0 + dur + 0.02);
}

export function sfx(name: string, n = 0): void {
  if (!ac || muted) return;
  const now = performance.now(), gap = GAP[name] ?? 20;
  if (now - (last[name] || 0) < gap) return;
  last[name] = now;
  switch (name) {
    case 'hit': tone(520 + Math.random() * 120, 0.04, 'square', 0.018); break;
    case 'crit': tone(880, 0.08, 'square', 0.04, 1320); break;
    // n is the combo: each kill in a streak sounds a little higher; a slight random detune keeps it from droning
    case 'kill': { const j = 0.97 + Math.random() * 0.06; tone((300 + Math.min(20, n) * 28) * j, 0.09, 'triangle', 0.06, (620 + Math.min(20, n) * 40) * j); break; }
    // kill layer by kind of enemy: 0 virus pop, 1 bacteria squish, 2 grain crumble, 3 liquid splash, 4 puff, 5 paper
    case 'crunch':
      if (n === 0) tone(1000 + Math.random() * 300, 0.05, 'sine', 0.05, 1900);
      else if (n === 1) { tone(260, 0.09, 'triangle', 0.06, 120); noise(0.05, 0.035, 700, 2); }
      else if (n === 2) noise(0.07, 0.07, 1700, 0.8);
      else if (n === 3) { noise(0.08, 0.05, 2600, 1.5); tone(720, 0.05, 'sine', 0.03, 300); }
      else if (n === 4) noise(0.12, 0.045, 500, 0.7);
      else noise(0.06, 0.05, 4000, 1);
      break;
    // a coin lands in the counter (n 1 = a gacha coin)
    case 'coin': tone(n ? 1320 : 1760 + Math.random() * 120, 0.035, 'square', 0.018); tone(n ? 1980 : 2640, 0.05, 'triangle', 0.02, 0, 0.03); break;
    case 'multi': [784, 988, 1175, 1568].slice(0, Math.max(2, Math.min(4, n - 1))).forEach((f, i) => tone(f, 0.08, 'triangle', 0.05, 0, i * 0.045)); break;
    case 'combo': [523, 659, 784, 1047, 1319, 1568].slice(0, 2 + Math.min(4, n)).forEach((f, i) => tone(f, 0.09, 'triangle', 0.05, 0, i * 0.05)); break;
    case 'thump': tone(150, 0.12, 'sine', 0.12, 55); break;
    case 'summon': tone(420 + n * 110, 0.1, 'square', 0.05, 640 + n * 150); if (n >= 2) tone(900 + n * 120, 0.16, 'triangle', 0.05, 0, 0.08); if (n >= 3) [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.18, 'triangle', 0.05, 0, 0.16 + i * 0.06)); break;
    case 'land': tone(170 + n * 40, 0.09, 'sine', 0.09 + n * 0.02, 70); break;
    case 'zap': tone(1500, 0.07, 'sawtooth', 0.025, 260); break;
    case 'boom': tone(120, 0.22, 'sine', 0.13, 42); tone(90, 0.1, 'square', 0.025, 40); break;
    // stage 2 legendary landings: eradication pops twice, the acid reducer thunks and clicks shut, the endoscope pings
    case 'erad': tone(520, 0.08, 'square', 0.04, 880); tone(330, 0.16, 'triangle', 0.06, 660, 0.05); break;
    case 'ppi': tone(140, 0.14, 'sine', 0.12, 70); tone(1400, 0.05, 'square', 0.03, 0, 0.06); break;
    case 'endo': tone(1760, 0.09, 'sine', 0.05, 2400); tone(220, 0.12, 'sine', 0.08, 110); break;
    // gacha: n is the tier rolled for
    case 'gRoll': for (let i = 0; i < 7; i++) tone(480 + i * 85 + n * 60, 0.045, 'square', 0.03, 0, i * 0.07); break;
    case 'gWin': [523, 659, 784, 1047, 1319, 1568].slice(0, 2 + n).forEach((f, i) => tone(f, 0.14 + n * 0.03, 'triangle', 0.07, 0, i * 0.06)); if (n >= 3) tone(2093, 0.45, 'sine', 0.05, 0, (2 + n) * 0.06); break;
    case 'gLose': tone(330, 0.12, 'square', 0.035, 220); tone(196, 0.24, 'triangle', 0.05, 130, 0.1); break;
    case 'ready': [784, 1175, 1568].forEach((f, i) => tone(f, 0.12, 'triangle', 0.05, 0, i * 0.07)); break;
    case 'cut': tone(110, 0.6, 'sawtooth', 0.045, 880); tone(60, 0.8, 'sine', 0.13, 38, 0.6); [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.32, 'triangle', 0.06, 0, 0.6 + i * 0.05)); break;
    case 'merge': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.06)); break;
    case 'mythic': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.07, 0, i * 0.08)); break;
    case 'boss': tone(160, 0.5, 'sawtooth', 0.07, 80); tone(170, 0.5, 'sawtooth', 0.05, 90, 0.25); break;
    case 'bossDie': [784, 659, 523, 392, 1047].forEach((f, i) => tone(f, 0.25, 'square', 0.06, 0, i * 0.09)); break;
    case 'skill': tone(220, 0.25, 'sawtooth', 0.05, 110); break;
    case 'ok': tone(660, 0.1, 'triangle', 0.07); tone(990, 0.18, 'triangle', 0.07, 0, 0.09); break;
    case 'bad': tone(200, 0.22, 'sawtooth', 0.06, 110); break;
    case 'block': tone(1200, 0.06, 'triangle', 0.04, 900); break;
    case 'miss': tone(1700, 0.05, 'sine', 0.012, 2400); break;
    case 'abx': tone(300, 0.3, 'sawtooth', 0.06, 900); break;
    case 'click': tone(700, 0.03, 'square', 0.03); break;
    case 'upgrade': tone(500, 0.08, 'square', 0.05, 1000); break;
    case 'clear': tone(784, 0.1, 'triangle', 0.06); tone(1047, 0.2, 'triangle', 0.06, 0, 0.1); break;
    case 'wave': tone(392, 0.12, 'square', 0.04); break;
    case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, 0, i * 0.12)); break;
    case 'over': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.05, 0, i * 0.16)); break;
  }
}
