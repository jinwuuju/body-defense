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

export function sfx(name: string, n = 0): void {
  if (!ac || muted) return;
  const now = performance.now(), gap = name === 'hit' ? 45 : name === 'kill' ? 30 : 20;
  if (now - (last[name] || 0) < gap) return;
  last[name] = now;
  switch (name) {
    case 'hit': tone(520 + Math.random() * 120, 0.04, 'square', 0.018); break;
    case 'crit': tone(880, 0.08, 'square', 0.04, 1320); break;
    case 'kill': tone(300 + Math.min(20, n) * 28, 0.09, 'triangle', 0.06, 620 + Math.min(20, n) * 40); break;
    case 'summon': tone(420 + n * 110, 0.1, 'square', 0.05, 640 + n * 150); if (n >= 2) tone(900 + n * 120, 0.16, 'triangle', 0.05, 0, 0.08); break;
    case 'merge': [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 0, i * 0.06)); break;
    case 'mythic': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, 'triangle', 0.07, 0, i * 0.08)); break;
    case 'boss': tone(160, 0.5, 'sawtooth', 0.07, 80); tone(170, 0.5, 'sawtooth', 0.05, 90, 0.25); break;
    case 'bossDie': [784, 659, 523, 392, 1047].forEach((f, i) => tone(f, 0.25, 'square', 0.06, 0, i * 0.09)); break;
    case 'skill': tone(220, 0.25, 'sawtooth', 0.05, 110); break;
    case 'ok': tone(660, 0.1, 'triangle', 0.07); tone(990, 0.18, 'triangle', 0.07, 0, 0.09); break;
    case 'bad': tone(200, 0.22, 'sawtooth', 0.06, 110); break;
    case 'block': tone(1200, 0.06, 'triangle', 0.04, 900); break;
    case 'noeff': tone(150, 0.08, 'square', 0.03); break;
    case 'abx': tone(300, 0.3, 'sawtooth', 0.06, 900); break;
    case 'click': tone(700, 0.03, 'square', 0.03); break;
    case 'upgrade': tone(500, 0.08, 'square', 0.05, 1000); break;
    case 'clear': tone(784, 0.1, 'triangle', 0.06); tone(1047, 0.2, 'triangle', 0.06, 0, 0.1); break;
    case 'wave': tone(392, 0.12, 'square', 0.04); break;
    case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, 0, i * 0.12)); break;
    case 'over': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.05, 0, i * 0.16)); break;
  }
}
