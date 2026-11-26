// Canvas renderer and game feel: hit flash, hit-stop, screen shake, damage numbers, particles, rings.
import { pixelText, textWidth, type Ctx } from '../art/pixel';
import { TIER_COLOR, TIER_NAME, UNIT } from '../data/defs';
import { COLS, H, PX0, PY0, ROWS, W, capOf, cellCenter, type Ev, type Sim } from '../core/sim';
import { US, background, enemySprite, unitSprite } from './sprites';
import { buzz, sfx } from './audio';

interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; size: number; grav: number; }
interface Float { x: number; y: number; vy: number; life: number; max: number; txt: string; col: string; size: number; kr: boolean; }
interface Shot { x0: number; y0: number; x1: number; y1: number; life: number; max: number; col: string; w: number; }
interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; col: string; w: number; }
export interface View {
  t: number; shake: number; stop: number; slow: number; flash: number; flashCol: string;
  parts: Part[]; floats: Float[]; shots: Shot[]; rings: Ring[]; kick: number[][]; pop: number[];
  sel: number; zone: number; bg: HTMLCanvasElement | null; bgZone: number; goldBump: number;
}
export function newView(): View {
  return {
    t: 0, shake: 0, stop: 0, slow: 0, flash: 0, flashCol: '#ffffff', parts: [], floats: [], shots: [], rings: [],
    kick: Array.from({ length: COLS * ROWS }, () => [0, 0, 0]), pop: new Array<number>(COLS * ROWS).fill(0),
    sel: -1, zone: 0, bg: null, bgZone: -1, goldBump: 0,
  };
}

const KIND_COL: Record<string, string> = { dust: '#a8998a', pm: '#6d6875', pollen: '#f2cf4a', smoke: '#b3b3be', cold: '#7fcf7a', flu: '#e0607f', bact: '#58b8c8', resist: '#9a7ae0', asthma: '#e8615a', wrong: '#f7f0de' };
const SHOT_COL: Record<string, string> = { hair: '#8a5a34', mucus: '#bfe06a', cilia: '#ffb3c6', cough: '#e3f4ff', macro: '#b08be0', neutro: '#ffffff', anti: '#f2c14e', abx: '#ef6a6a', avx: '#6c8df0', esc: '#ffb3c6', memory: '#ffe27a', guard: '#8fc0ff' };
const FONT = 'px system-ui, -apple-system, sans-serif';

function ring(v: View, x: number, y: number, r0: number, r1: number, life: number, col: string, w: number): void {
  if (v.rings.length < 60) v.rings.push({ x, y, r0, r1, life, max: life, col, w });
}
function burst(v: View, x: number, y: number, n: number, col: string, speed: number): void {
  for (let i = 0; i < n && v.parts.length < 260; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.65), life = 0.25 + Math.random() * 0.35;
    v.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life, max: life, col, size: Math.random() < 0.3 ? 2 : 1, grav: 160 });
  }
}
function coins(v: View, x: number, y: number, n: number): void {
  for (let i = 0; i < n && v.parts.length < 260; i++) {
    const life = 0.5 + Math.random() * 0.3;
    v.parts.push({ x, y, vx: (Math.random() - 0.5) * 50, vy: -70 - Math.random() * 50, life, max: life, col: i % 2 ? '#f1cf8b' : '#ffe9a8', size: 2, grav: 260 });
  }
  v.goldBump = 0.25;
}
function text(v: View, x: number, y: number, txt: string, col: string, size: number): void {
  v.floats.push({ x, y, vy: -18, life: 0.9, max: 0.9, txt, col, size, kr: true });
}
function num(v: View, x: number, y: number, n: number, col: string, size: number): void {
  v.floats.push({ x, y, vy: -26, life: 0.6, max: 0.6, txt: String(n), col, size, kr: false });
}

export function feed(v: View, ev: Ev): void {
  switch (ev.t) {
    case 'summon': case 'merge': case 'mythic': {
      if (ev.cell < 0) break;
      const p = cellCenter(ev.cell), col = TIER_COLOR[ev.tier], big = ev.tier >= 3 || ev.t !== 'summon';
      v.pop[ev.cell] = 0.35;
      ring(v, p.x, p.y, 4, big ? 28 : 16, 0.35, col, 2);
      burst(v, p.x, p.y, big ? 18 : 8, col, 55);
      if (ev.t !== 'summon') { ring(v, p.x, p.y, 2, 36, 0.5, '#ffffff', 1); v.shake = Math.max(v.shake, 2); }
      if (ev.tier >= 3) {
        v.flash = 0.25; v.flashCol = col; v.shake = Math.max(v.shake, ev.tier >= 4 ? 6 : 3.5); v.stop = Math.max(v.stop, 0.09);
        text(v, p.x, p.y - 14, TIER_NAME[ev.tier] + '!', col, 9); buzz(30);
      }
      sfx(ev.t === 'summon' ? 'summon' : ev.t, ev.tier);
      break;
    }
    case 'shot': {
      v.kick[ev.cell][ev.k] = 0.12;
      const col = SHOT_COL[ev.id] || '#ffffff';
      if (ev.all) ring(v, ev.x0, ev.y0, 6, ev.range, 0.3, col, 1);
      else {
        if (v.shots.length < 140) v.shots.push({ x0: ev.x0, y0: ev.y0 - 4, x1: ev.x1, y1: ev.y1, life: 0.09, max: 0.09, col, w: UNIT[ev.id].tier >= 3 ? 2 : 1 });
        if (ev.aoe) ring(v, ev.x1, ev.y1, 3, ev.aoe, 0.28, col, 2);
      }
      break;
    }
    case 'hit': {
      const strong = ev.crit || ev.eff === 2;
      if (strong || v.floats.length < 26) num(v, ev.x + (Math.random() - 0.5) * 8, ev.y - 7, ev.d, ev.crit ? '#ff9f43' : ev.eff === 2 ? '#ffe066' : '#ffffff', ev.crit ? 2 : 1);
      burst(v, ev.x, ev.y, ev.crit ? 4 : 1, '#ffffff', 34);
      if (ev.crit) { v.shake = Math.max(v.shake, ev.boss ? 2.2 : 1.3); sfx('crit'); } else sfx('hit');
      break;
    }
    case 'kill': {
      const col = KIND_COL[ev.kind] || '#ffffff';
      burst(v, ev.x, ev.y, ev.boss ? 50 : ev.elite ? 20 : 9, col, ev.boss ? 95 : 58);
      ring(v, ev.x, ev.y, 2, ev.boss ? 46 : ev.r + 8, ev.boss ? 0.6 : 0.25, '#ffffff', ev.boss ? 3 : 1);
      coins(v, ev.x, ev.y, ev.boss ? 14 : ev.elite ? 5 : 1);
      if (ev.boss) { v.shake = 9; v.flash = 0.4; v.flashCol = '#ffffff'; v.stop = 0.22; v.slow = 0.9; text(v, W / 2, 100, '격파!', '#ffe066', 16); sfx('bossDie'); buzz(120); }
      else { sfx('kill', ev.combo); if (ev.elite) { v.shake = Math.max(v.shake, 3); v.stop = Math.max(v.stop, 0.05); } }
      if (ev.combo >= 10 && ev.combo % 5 === 0) text(v, W / 2, 34, ev.combo + ' 콤보', '#7fdcca', 9);
      break;
    }
    case 'block': text(v, PX0 + 12, PY0 - 14, '차단', '#7fdcca', 6); ring(v, PX0, PY0, 2, 10, 0.25, '#7fdcca', 1); sfx('block'); break;
    case 'noeff': text(v, ev.x, ev.y - 13, '무효', '#c9c2d6', 6); sfx('noeff'); break;
    case 'eat': text(v, ev.x, ev.y - 9, '꿀꺽', '#d6b8ff', 6); break;
    case 'fade': burst(v, ev.x, ev.y, 5, '#b3b3be', 20); break;
    case 'skill': text(v, ev.x, ev.y - 20, ev.text, '#ff8f84', 8); ring(v, ev.x, ev.y, 6, 30, 0.4, '#ff5a6a', 2); v.shake = Math.max(v.shake, 2.5); sfx('skill'); break;
    case 'spawn': if (ev.boss) { v.shake = 6; v.flash = 0.3; v.flashCol = '#ff5a5a'; sfx('boss'); buzz(80); } break;
    case 'abx':
      if (ev.ok) { ring(v, W / 2, 110, 10, 130, 0.5, '#ff8a8a', 3); v.flash = 0.18; v.flashCol = '#ffb0a8'; v.shake = Math.max(v.shake, 3); sfx('abx'); }
      else { text(v, W / 2, 104, '오남용!', '#ff8f84', 11); sfx('bad'); }
      break;
    case 'resist': v.shake = Math.max(v.shake, 4); break;
    case 'zone': v.zone = ev.z; break;
    case 'clear': text(v, W / 2, 112, '+' + ev.bonus + ' G', '#f1cf8b', 9); sfx('clear'); break;
    case 'upgrade': v.flash = 0.12; v.flashCol = '#7fdcca'; sfx('upgrade'); break;
    case 'sell': case 'move': sfx('click'); break;
    case 'wave': sfx('wave'); break;
    case 'over': v.shake = 6; sfx(ev.win ? 'win' : 'over'); break;
  }
}

function label(g: Ctx, x: number, y: number, txt: string, col: string, size: number): void {
  g.font = 'bold ' + size + FONT; g.textAlign = 'center'; g.lineJoin = 'round';
  g.lineWidth = Math.max(1.4, size / 4); g.strokeStyle = '#22151d'; g.strokeText(txt, x, y);
  g.fillStyle = col; g.fillText(txt, x, y);
}

const OFF: number[][][] = [[], [[0, 0]], [[-5, 0], [5, 0]], [[0, -4], [-5, 2], [5, 2]]];
function drawCells(g: Ctx, sim: Sim, v: View, dt: number): void {
  for (let i = 0; i < sim.cells.length; i++) {
    if (v.pop[i] > 0) v.pop[i] -= dt;
    const c = sim.cells[i], p = cellCenter(i);
    if (i === v.sel) { g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(p.x - 11, p.y - 11, 22, 22); }
    if (!c) continue;
    const u = UNIT[c.id];
    g.globalAlpha = 0.65; g.fillStyle = TIER_COLOR[u.tier];
    g.beginPath(); g.ellipse(p.x, p.y + 8, 9.5, 3.2, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    const pop = v.pop[i] > 0 ? 1 + 0.45 * Math.sin((v.pop[i] / 0.35) * Math.PI) : 1, off = OFF[c.n];
    for (let k = 0; k < c.n; k++) {
      const kk = v.kick[i][k];
      if (kk > 0) v.kick[i][k] = kk - dt;
      const q = kk > 0 ? kk / 0.12 : 0, f = Math.floor(v.t * 2.2 + i * 0.37 + k * 0.5) % 2;
      g.save();
      g.translate(p.x + off[k][0], p.y + 9 + off[k][1]);
      g.scale(pop * (1 + 0.22 * q), pop * (1 - 0.22 * q));
      g.drawImage(unitSprite(c.id, f), -US / 2, -US + 1);
      g.restore();
    }
    if (u.tier === 4) {
      for (let k = 0; k < 3; k++) { const a = v.t * 2.4 + k * 2.1; g.fillStyle = k % 2 ? '#fff3b0' : '#ffffff'; g.fillRect(Math.round(p.x + Math.cos(a) * 10), Math.round(p.y - 2 + Math.sin(a) * 6), 1, 1); }
    }
    if (c.n === 3 && u.tier < 3) {
      const by = p.y - 14 + Math.round(Math.sin(v.t * 6) * 1.5);
      g.fillStyle = '#22151d'; g.fillRect(p.x - 3, by - 3, 7, 5);
      g.fillStyle = '#fff3b0'; g.fillRect(p.x - 2, by, 5, 1); g.fillRect(p.x - 1, by - 1, 3, 1); g.fillRect(p.x, by - 2, 1, 1);
    }
  }
  const sc = v.sel >= 0 ? sim.cells[v.sel] : null;
  if (sc && UNIT[sc.id].dmg > 0) {
    const p = cellCenter(v.sel);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.6; g.setLineDash([2, 2]);
    g.beginPath(); g.arc(p.x, p.y, UNIT[sc.id].range, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  }
}

function drawEnemies(g: Ctx, sim: Sim, v: View): void {
  const list = sim.enemies.slice().sort((a, b) => a.y - b.y);
  for (const e of list) {
    const r = e.def.r, f = Math.floor(v.t * 4 + e.uid) % 2, spr = enemySprite(e.def.id, r, f, e.flash > 0);
    const bob = e.def.boss ? Math.sin(v.t * 3) * 1.5 : Math.sin(v.t * 9 + e.uid) * 0.8;
    const sq = e.flash > 0 ? 0.84 : 1, born = Math.min(1, e.age / 0.25);
    g.save(); g.translate(e.x, e.y + bob); g.scale(born * (2 - sq), born * sq); g.drawImage(spr, -spr.width / 2, -spr.height / 2); g.restore();
    const ex = Math.round(e.x), ey = Math.round(e.y);
    if (e.slowT > 0) { g.fillStyle = '#bfe06a'; g.fillRect(ex - 2, ey + r + 1, 4, 1); }
    if (e.markT > 0) { g.fillStyle = '#f2c14e'; g.fillRect(ex - 1, ey - r - 7, 3, 1); g.fillRect(ex, ey - r - 6, 1, 2); }
    if (!e.def.boss && e.hp < e.max) {
      const w = r * 2;
      g.fillStyle = '#2b2233'; g.fillRect(ex - r - 1, ey - r - 4, w + 2, 3);
      g.fillStyle = e.def.elite ? '#ffb347' : '#ff6b6b'; g.fillRect(ex - r, ey - r - 3, Math.max(1, Math.round((w * e.hp) / e.max)), 1);
    }
    if (e.label) label(g, e.x, e.y - r - 6, '오답 ' + e.label, '#ffd0d0', 5);
  }
}

function drawFx(g: Ctx, v: View, dt: number): void {
  for (const s of v.shots) {
    s.life -= dt;
    const t = 1 - Math.max(0, s.life) / s.max, t0 = Math.max(0, t - 0.4);
    g.strokeStyle = s.col; g.lineWidth = s.w;
    g.beginPath(); g.moveTo(s.x0 + (s.x1 - s.x0) * t0, s.y0 + (s.y1 - s.y0) * t0); g.lineTo(s.x0 + (s.x1 - s.x0) * t, s.y0 + (s.y1 - s.y0) * t); g.stroke();
  }
  v.shots = v.shots.filter(s => s.life > 0);
  for (const r of v.rings) {
    r.life -= dt;
    const t = 1 - Math.max(0, r.life) / r.max, e = 1 - (1 - t) * (1 - t);
    g.globalAlpha = Math.max(0, 1 - t); g.strokeStyle = r.col; g.lineWidth = r.w;
    g.beginPath(); g.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, Math.PI * 2); g.stroke();
  }
  v.rings = v.rings.filter(r => r.life > 0);
  for (const p of v.parts) {
    p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    g.globalAlpha = Math.max(0, Math.min(1, (p.life / p.max) * 2)); g.fillStyle = p.col;
    g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  v.parts = v.parts.filter(p => p.life > 0);
  for (const f of v.floats) {
    f.life -= dt; f.y += f.vy * dt; f.vy *= 0.94;
    g.globalAlpha = Math.max(0, Math.min(1, f.life / (f.max * 0.4)));
    if (f.kr) label(g, f.x, f.y, f.txt, f.col, f.size);
    else {
      const x = Math.round(f.x - (textWidth(f.txt) * f.size) / 2), y = Math.round(f.y);
      pixelText(g, f.txt, x + 1, y + 1, '#22151d', f.size); pixelText(g, f.txt, x, y, f.col, f.size);
    }
  }
  v.floats = v.floats.filter(f => f.life > 0);
  g.globalAlpha = 1;
}

function drawBoss(g: Ctx, sim: Sim): void {
  const b = sim.enemies.find(e => e.def.boss);
  if (!b) return;
  const x = 40, w = 110, y = 5, fill = Math.max(0, Math.round((w * b.hp) / b.max));
  g.fillStyle = '#22151d'; g.fillRect(x - 1, y - 1, w + 2, 7);
  g.fillStyle = '#5a1626'; g.fillRect(x, y, w, 5);
  g.fillStyle = '#ff5a6a'; g.fillRect(x, y, fill, 5);
  g.fillStyle = '#ffb0b8'; g.fillRect(x, y, fill, 1);
  label(g, x + w / 2, y + 15, b.def.name, '#ffffff', 7);
  if (b.def.id === 'bossAsthma' && sim.enemies.some(e => e.def.kind === 'pollen' || e.def.kind === 'smoke')) label(g, x + w / 2, y + 23, '유발 요인이 있어 피해 절반', '#ffd0a0', 5);
}

export function draw(g: Ctx, sim: Sim | null, v: View, dt: number, scale: number): void {
  v.t += dt;
  if (v.goldBump > 0) v.goldBump -= dt;
  if (!v.bg || v.bgZone !== v.zone) { v.bg = background(v.zone); v.bgZone = v.zone; }
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#1d1a2c'; g.fillRect(0, 0, W, H);
  g.save();
  if (v.shake > 0.05) {
    g.translate(Math.round((Math.random() - 0.5) * 2 * v.shake), Math.round((Math.random() - 0.5) * 2 * v.shake));
    v.shake = Math.max(0, v.shake - dt * 22);
  }
  g.drawImage(v.bg, 0, 0);
  if (sim) { drawCells(g, sim, v, dt); drawEnemies(g, sim, v); }
  drawFx(g, v, dt);
  if (sim) drawBoss(g, sim);
  g.restore();
  if (sim && !sim.over) {
    const ratio = sim.enemies.length / capOf(sim);
    if (ratio > 0.6) {
      const a = Math.min(1, (ratio - 0.6) / 0.4) * (0.24 + 0.14 * Math.sin(v.t * 7));
      g.fillStyle = 'rgba(255,50,60,' + a.toFixed(3) + ')';
      g.fillRect(0, 0, W, 5); g.fillRect(0, H - 5, W, 5); g.fillRect(0, 5, 5, H - 10); g.fillRect(W - 5, 5, 5, H - 10);
    }
  }
  if (v.flash > 0) { g.globalAlpha = Math.min(0.55, v.flash * 2); g.fillStyle = v.flashCol; g.fillRect(0, 0, W, H); g.globalAlpha = 1; v.flash -= dt; }
}
