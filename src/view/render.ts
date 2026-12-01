// Canvas renderer and game feel: tier looks, per-unit attack effects, hit flash, hit-stop, shake, numbers, particles, cut-ins.
import { mix, pixelText, textWidth, type Ctx } from '../art/pixel';
import { ALL_RECIPES, ENEMY, QUIPS, TIER_COLOR, TIER_NAME, UNIT, stageOf, type Kind } from '../data/defs';
import { COLS, LOOP, PX0, PX1, PY0, PY1, ROWS, capOf, cellCenter, pathPos, type Ev, type Sim } from '../core/sim';
import { MAP_H, MAP_W, type Layout } from './layout';
import { UNIT_FEET, buildScene, enemySprite, mapOf, mapSprite, unitFlash, unitSprite } from './sprites';
import { TIER_LOOK, auraBack, glow, halo, hue, orbs, plate, rays, sparkle } from './tiers';
import { buzz, sfx } from './audio';

interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; size: number; grav: number; line: boolean; }
/** pop: how much bigger a number starts before it settles (strong hits pop, chip damage does not). */
interface Float { x: number; y: number; vy: number; life: number; max: number; txt: string; col: string; size: number; kr: boolean; pop: number; }
/** A piece of a broken enemy: a rectangle of its own sprite that spins away and falls. */
interface Shard { spr: HTMLCanvasElement; sx: number; sy: number; sw: number; sh: number; x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number; max: number; }
/** A coin from a kill: it pops up, then flies into the gold counter (gem: a gacha coin into the coin counter). */
interface Loot { x: number; y: number; vx: number; vy: number; t: number; gem: boolean; done: boolean; }
/** z is the tier of the unit that made the effect: it scales the landing. */
interface Fx { k: string; x0: number; y0: number; x1: number; y1: number; t: number; d: number; col: string; n: number; z: number; }
interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; col: string; w: number; }
interface Ghost { id: string; r: number; x: number; y: number; t: number; }
interface Decal { x: number; y: number; t: number; d: number; col: string; }
interface Mote { x: number; y: number; v: number; }
export interface Intro { kind: 'run' | 'zone' | 'boss' | 'mythic'; t: number; d: number; z: number; id: string; from?: number[][]; }
export interface View {
  t: number; shake: number; stop: number; slow: number; flash: number; flashCol: string;
  parts: Part[]; floats: Float[]; fx: Fx[]; rings: Ring[]; ghosts: Ghost[]; decals: Decal[]; motes: Mote[];
  kick: number[][]; kdx: number[][]; kdy: number[][]; pop: number[]; drop: number[]; lastStop: number;
  /** last 「회피」 pop, so a crowd of misses stays readable */ lastMiss: number;
  recoil: Map<number, number[]>; bubbles: Map<number, { text: string; t: number }>;
  /** stage drawn: scene, anatomy map and cut-ins */ stage: string;
  sel: number; zone: number; scene: HTMLCanvasElement | null; sceneKey: string; goldBump: number; intro: Intro | null; comboPop: number;
  /** Unit being dragged: source cell, pointer in board space, and the cell under it (-1 off the grid). */
  drag: { from: number; x: number; y: number; to: number } | null;
  /** Equipped skin accessory per unit id. */
  skins: Record<string, string>;
  shards: Shard[]; loot: Loot[];
  /** health bars: the lagging chunk that shows the damage just dealt, per enemy and for the boss */
  trail: Map<number, number>; bossTrail: number;
  /** kills in the last moment (multi-kill pop), recent kill heat (lighter effects when many die at once), counter bumps */
  multi: { n: number; last: number; x: number; y: number }; heat: number; coinBump: number;
  /** where the gold and coin counters sit, in board space (set by the HUD); coins fly there */
  goldAt: { x: number; y: number } | null; coinAt: { x: number; y: number } | null;
}

export function newView(stage = 'airway'): View {
  const grid = (): number[][] => Array.from({ length: COLS * ROWS }, () => [0, 0, 0]);
  return {
    t: 0, shake: 0, stop: 0, slow: 0, flash: 0, flashCol: '#ffffff', parts: [], floats: [], fx: [], rings: [], ghosts: [], decals: [], motes: [],
    kick: grid(), kdx: grid(), kdy: grid(), pop: new Array<number>(COLS * ROWS).fill(0), drop: new Array<number>(COLS * ROWS).fill(0), lastStop: -9, lastMiss: -9,
    recoil: new Map(), bubbles: new Map(), sel: -1, zone: 0, stage, scene: null, sceneKey: '', goldBump: 0, intro: null, comboPop: 0, drag: null, skins: {},
    shards: [], loot: [], trail: new Map(), bossTrail: 1, multi: { n: 0, last: -9, x: 0, y: 0 }, heat: 0, coinBump: 0, goldAt: null, coinAt: null,
  };
}
const KIND_COL: Record<string, string> = { dust: '#a8998a', pm: '#6d6875', pollen: '#f2cf4a', smoke: '#b3b3be', cold: '#7fcf7a', flu: '#e0607f', bact: '#58b8c8', resist: '#9a7ae0', asthma: '#e8615a', wrong: '#f7f0de',
  food: '#d9a066', salt: '#f2f2f6', acid: '#9bd35a', germ: '#f0a050', nsaid: '#f4c8dc', hp: '#d0a84a', hpres: '#9a7ae0', ulcer: '#c0404a' };
const FONT = 'px system-ui, -apple-system, sans-serif';
const TAU = Math.PI * 2;
/** Melee units lunge at the target; everything else recoils. */
const LUNGE: Record<string, number> = { hair: 3.5, cilia: 3, macro: 4, les: 3.5 };
/** Kill sound layer by kind: 0 virus pop, 1 bacteria squish, 2 grain crumble, 3 liquid splash, 4 puff, 5 paper. */
const KIND_SND: Record<string, number> = { cold: 0, flu: 0, bact: 1, resist: 1, germ: 1, hp: 1, hpres: 1, dust: 2, pm: 2, pollen: 2, salt: 2, food: 2, acid: 3, smoke: 4, nsaid: 4, wrong: 5 };
/** Kinds that do not break into pieces (they splash or blow away) and kinds that leave no stain. */
const NO_SHARD = ['smoke', 'acid'], NO_SPLAT = ['smoke', 'nsaid', 'wrong'];
const SHARD_CAP = 90, LOOT_CAP = 60, MULTI_GAP = 0.22;
/** Combo counts that get a pop, and the colour of a streak: it climbs the tier colours as the combo grows. */
const MILESTONES = [10, 20, 30, 50, 75, 100];
function comboCol(c: number): string { return c >= 100 ? 'hsl(330,100%,72%)' : c >= 50 ? TIER_COLOR[4] : c >= 30 ? TIER_COLOR[3] : c >= 20 ? TIER_COLOR[2] : c >= 10 ? TIER_COLOR[1] : '#7fdcca'; }
/** Idle effect of support units (no attack): a pulse ring, or particles drifting up from the unit. */
const SUPPORT_FX: Record<string, { per: number; pulse: string; n: number; dx: number; col: string }> = {
  mask: { per: 2.6, pulse: '', n: 2, dx: 4, col: '#bfe9ff' },
  vax: { per: 2.2, pulse: '#6cc5f0', n: 0, dx: 0, col: '' },
  ics: { per: 1.5, pulse: '', n: 6, dx: 6, col: '#bff3ea' },
  habit: { per: 2.6, pulse: '', n: 2, dx: 4, col: '#d6dcff' },
  screen: { per: 2.2, pulse: '#7fdcca', n: 0, dx: 0, col: '' },
};

const PART_CAP = 420;

function ring(v: View, x: number, y: number, r0: number, r1: number, life: number, col: string, w: number): void {
  if (v.rings.length < 90) v.rings.push({ x, y, r0, r1, life, max: life, col, w });
}

function burst(v: View, x: number, y: number, n: number, col: string, speed: number, grav = 160, line = false): void {
  for (let i = 0; i < n && v.parts.length < PART_CAP; i++) {
    const a = Math.random() * TAU, s = speed * (0.35 + Math.random() * 0.65), life = 0.22 + Math.random() * 0.34;
    v.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (grav > 0 ? 20 : 0), life, max: life, col, size: Math.random() < 0.3 ? 2 : 1, grav, line });
  }
}

/** Coins pop out of a kill, bounce up and fly into the counter one after another. */
function loot(v: View, x: number, y: number, n: number, gem = false): void {
  for (let i = 0; i < n && v.loot.length < LOOT_CAP; i++) v.loot.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: -70 - Math.random() * 50, t: -i * 0.035, gem, done: false });
}

/** The enemy breaks into pieces of its own sprite, so every enemy breaks in its own colours. Bosses break into more. */
function shatter(v: View, ev: Ev): void {
  if (NO_SHARD.includes(ev.kind)) return;
  const spr = enemySprite(ev.id, ev.r, 0), w = spr.width, h = spr.height, n = ev.boss ? 4 : ev.elite ? 3 : 2;
  const cw = Math.ceil(w / n), ch = Math.ceil(h / n), sp = (ev.big ? 100 : 62) * (ev.boss ? 1.4 : 1), life = ev.boss ? 0.8 : 0.5;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const sw = Math.min(cw, w - i * cw), sh = Math.min(ch, h - j * ch);
    if (v.shards.length >= SHARD_CAP) return;
    if (sw <= 0 || sh <= 0) continue;
    const ox = (i + 0.5) * cw - w / 2, oy = (j + 0.5) * ch - h / 2, a = Math.atan2(oy, ox) + (Math.random() - 0.5) * 0.7, s = sp * (0.6 + Math.random() * 0.6);
    v.shards.push({ spr, sx: i * cw, sy: j * ch, sw, sh, x: ev.x + ox, y: ev.y + oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 45, rot: 0, vr: (Math.random() - 0.5) * 16, life, max: life });
  }
}

/** Several kills inside a fraction of a second become one pop: a ring, a count and a chord. */
function multiPop(v: View, x: number, y: number, n: number): void {
  const col = n >= 8 ? TIER_COLOR[4] : n >= 5 ? TIER_COLOR[3] : '#ffe066';
  ring(v, x, y, 2, 14 + n * 2, 0.3, col, 1.5);
  v.floats.push({ x, y: y - 14, vy: -14, life: 0.8, max: 0.8, txt: n + '킬!', col, size: 7 + Math.min(4, n - 3), kr: true, pop: 0.5 });
  sfx('multi', n);
}

function text(v: View, x: number, y: number, txt: string, col: string, size: number, pop = 0): void {
  v.floats.push({ x, y, vy: -18, life: 0.9, max: 0.9, txt, col, size, kr: true, pop });
}

function num(v: View, x: number, y: number, n: number, col: string, size: number, pop = 0): void {
  v.floats.push({ x, y, vy: -30, life: 0.6, max: 0.6, txt: String(n), col, size, kr: false, pop });
}

function fx(v: View, k: string, x0: number, y0: number, x1: number, y1: number, d: number, col: string, n = 0, delay = 0, z = 0): void {
  if (v.fx.length < 220) v.fx.push({ k, x0, y0, x1, y1, t: -delay, d, col, n, z });
}

/** Hit-stop is rate limited so a fast mythic does not stutter the game. */
function hitStop(v: View, s: number): void {
  if (s > 0 && v.t - v.lastStop > 0.6) { v.stop = Math.max(v.stop, s); v.lastStop = v.t; }
}

/** Hero and up flash at the hand when they fire. */
function muzzle(v: View, x: number, y: number, z: number): void {
  if (z < 2) return;
  ring(v, x, y, 1, 2.5 + z, 0.12, TIER_COLOR[z], 1);
  burst(v, x, y, Math.max(0, z - 2), z >= 4 ? '#ffffff' : TIER_COLOR[z], 36, 0, true);
}

function shotFx(v: View, ev: Ev): void {
  const z = UNIT[ev.id] ? UNIT[ev.id].tier : 0, T = TIER_LOOK[z];
  const sx = ev.x0, sy = ev.y0 + 9 - 12 * T.scale - T.hover, x = ev.x1, y = ev.y1;
  muzzle(v, sx, sy, z);
  switch (ev.id) {
    case 'hair': fx(v, 'slash', sx, sy, x, y, 0.14, '#8a5a34', 0, 0, z); break;
    case 'mucus': fx(v, 'glob', sx, sy, x, y, 0.2, '#bfe06a', 0, 0, z); break;
    case 'cilia': fx(v, 'sweep', ev.x0, ev.y0, x, y, 0.17, '#ffb3c6', 0, 0, z); break;
    case 'cough': fx(v, 'cone', sx, sy, x, y, 0.2, '#e3f4ff', ev.aoe, 0, z); break;
    case 'macro': fx(v, 'chomp', sx, sy, x, y, 0.18, '#c9a6ff', 0, 0, z); break;
    case 'neutro': fx(v, 'pellet', sx, sy, x, y, 0.08, '#f3eaff', 0, 0, z); break;
    case 'anti': fx(v, 'ythrow', sx, sy, x, y, 0.16, '#f2c14e', 0, 0, z); break;
    case 'abx': fx(v, 'capsule', sx, sy, x, y, 0.17, '#ef6a6a', 0, 0, z); break;
    case 'avx': fx(v, 'beam', sx, sy, x, y, 0.24, '#8fb0ff', 0, 0, z); sfx('zap'); break;
    case 'esc':
      fx(v, 'conveyor', ev.x0, ev.y0, x, y, 0.36, '#ffb3c6', ev.range, 0, z);
      break;
    case 'memory': fx(v, 'bolt', sx, sy, x, y, 0.2, '#ffe27a', 0, 0, z); sfx('zap'); break;
    case 'guard': fx(v, 'slam', sx, sy, x, y, 0.24, '#8fc0ff', ev.aoe, 0, z); break;
    // stage 2: esophagus and stomach
    case 'saliva': fx(v, 'drip', sx, sy, x, y, 0.2, '#a9dcf5', 0, 0, z); break;
    case 'peri': fx(v, 'ripple', ev.x0, ev.y0, x, y, 0.16, '#ff9f96', 0, 0, z); break;
    case 'gmucus': fx(v, 'coat', sx, sy, x, y, 0.22, '#eef3fb', 0, 0, z); break;
    case 'gacid': fx(v, 'acidball', sx, sy, x, y, 0.22, '#9bd35a', ev.aoe, 0, z); break;
    case 'iga': fx(v, 'dimer', sx, sy, x, y, 0.16, '#62c9b8', 0, 0, z); break;
    case 'les': fx(v, 'clamp', sx, sy, x, y, 0.16, '#e07a86', 0, 0, z); break;
    case 'lympho': fx(v, 'spark', sx, sy, x, y, 0.09, '#a99cff', 0, 0, z); break;
    case 'erad': fx(v, 'combo', sx, sy, x, y, 0.18, '#4fbf7a', 0, 0, z); break;
    case 'ppi': fx(v, 'lockon', sx, sy, x, y, 0.2, '#8f9cff', 0, 0, z); break;
    case 'endo': fx(v, 'scope', sx, sy, x, y, 0.22, '#bff3ff', 0, 0, z); break;
    case 'antireflux': fx(v, 'tide', ev.x0, ev.y0, x, y, 0.36, '#ffb3bd', ev.range, 0, z); break;
    case 'mucwall': fx(v, 'wall', sx, sy, x, y, 0.22, '#eef3fb', 0, 0, z); break;
    case 'hpguard': fx(v, 'seal', sx, sy, x, y, 0.24, '#5fc28a', ev.aoe, 0, z); break;
    // a unit without its own effect still fires something in its tier colour (docs/GUIDE.md asks for a custom one)
    default: fx(v, 'pellet', sx, sy, x, y, 0.1, TIER_COLOR[z], 0, 0, z);
  }
}

function impact(v: View, f: Fx): void {
  const x = f.x1, y = f.y1, z = f.z, T = TIER_LOOK[z];
  switch (f.k) {
    case 'glob': if (v.decals.length < 40) v.decals.push({ x, y, t: 0, d: 1.1, col: '#a9cf52' }); burst(v, x, y, 5, '#bfe06a', 32); break;
    case 'cone': ring(v, x, y, 3, f.n, 0.25, '#e3f4ff', 2); burst(v, x, y, 7, '#ffffff', 55, 0); break;
    case 'ythrow': burst(v, x, y, 5, '#f2c14e', 36, 0); ring(v, x, y, 9, 2, 0.2, '#ffe9a8', 1); break;
    case 'capsule':
      burst(v, x, y, 9, '#ef6a6a', 62); burst(v, x, y, 5, '#fff6ee', 50, 0, true); ring(v, x, y, 2, 13, 0.24, '#ffb0a8', 2);
      fx(v, 'star', x, y, x, y, 0.14, '#ffc8c0', 0, 0, z); sfx('boom');
      break;
    case 'drop':
      burst(v, x, y, 9, f.col, 60); burst(v, x, y, 4, '#fff6ee', 40); ring(v, x, y, 2, 15, 0.3, '#ffffff', 2);
      fx(v, 'star', x, y, x, y, 0.14, '#ffc8c0', 0, 0, 3); v.shake = Math.max(v.shake, 2.5);
      return;
    case 'beam': ring(v, x, y, 1, 9, 0.2, f.col, 1.5); burst(v, x, y, 6, '#dfe8ff', 55, 0, true); break;
    case 'bolt': burst(v, x, y, 6, '#ffe27a', 75, 0, true); ring(v, x, y, 2, 12, 0.2, '#fff3b0', 1.5); fx(v, 'star', x, y, x, y, 0.16, '#ffe27a', 0, 0, z); break;
    case 'chomp': burst(v, x, y, 4, '#c9a6ff', 34); break;
    case 'slash': burst(v, x, y, 3, '#c9a27a', 34); break;
    case 'pellet': burst(v, x, y, z >= 2 ? 3 : 1, '#ffffff', 40, 0, true); break;
    case 'slam':
      ring(v, x, y, 3, 6 + f.n * 0.7, 0.28, '#ffffff', 1.5); ring(v, x, y, 2, 4 + f.n * 0.5, 0.22, f.col, 2); burst(v, x, y, 8, '#cfe3ff', 70);
      fx(v, 'star', x, y, x, y, 0.18, '#ffffff', 0, 0, z); sfx('boom');
      break;
    case 'land':
      ring(v, x, y, 3, 8 + z * 4, 0.28, TIER_COLOR[z], z >= 3 ? 2 : 1);
      burst(v, x, y, 3 + z * 3, z >= 3 ? '#ffffff' : TIER_COLOR[z], 30 + z * 12, 60);
      if (z >= 3) v.shake = Math.max(v.shake, 1 + z * 0.6);
      sfx('land', z);
      return;
    case 'drip': burst(v, x, y, 5, '#bfe6ff', 34); ring(v, x, y, 1, 6, 0.18, '#eaf8ff', 1); break;
    case 'ripple': ring(v, x, y, 8, 2, 0.16, '#ffb3a8', 1.5); burst(v, x, y, 3, '#ffd0c8', 30, 0); break;
    case 'coat': if (v.decals.length < 40) v.decals.push({ x, y, t: 0, d: 1.1, col: '#e3e9f4' }); burst(v, x, y, 4, '#f4f7fc', 28); break;
    case 'acidball': ring(v, x, y, 2, Math.max(8, f.n), 0.24, '#b5e36e', 1.5); burst(v, x, y, 8, '#9bd35a', 55); burst(v, x, y, 4, '#e8ffc0', 30, -60); break;
    case 'dimer': burst(v, x, y, 5, '#62c9b8', 36, 0); ring(v, x, y, 8, 2, 0.18, '#d9fff6', 1); break;
    case 'clamp': burst(v, x, y, 6, '#e07a86', 40, 0, true); ring(v, x, y, 10, 3, 0.18, '#ffd0d6', 1.5); break;
    case 'spark': burst(v, x, y, 2, '#d7d0ff', 40, 0, true); break;
    case 'combo':
      burst(v, x, y, 8, '#4fbf7a', 60); burst(v, x, y, 5, '#fff6ee', 50, 0, true); ring(v, x, y, 2, 13, 0.24, '#bff0d0', 2);
      fx(v, 'star', x, y, x, y, 0.14, '#d0ffe0', 0, 0, z); sfx('erad');
      break;
    case 'lockon': ring(v, x, y, 2, 11, 0.22, '#c8d0ff', 1.5); burst(v, x, y, 6, '#8f9cff', 50, 0, true); fx(v, 'star', x, y, x, y, 0.14, '#e0e6ff', 0, 0, z); sfx('ppi'); break;
    case 'scope': ring(v, x, y, 1, 10, 0.2, '#ffffff', 1.5); burst(v, x, y, 6, '#bff3ff', 55, 0, true); fx(v, 'star', x, y, x, y, 0.16, '#fff3b0', 0, 0, z); sfx('endo'); break;
    case 'wall': burst(v, x, y, 7, '#eef3fb', 50); ring(v, x, y, 3, 12, 0.24, '#c9d6ea', 1.5); fx(v, 'star', x, y, x, y, 0.16, '#ffffff', 0, 0, z); sfx('boom'); break;
    case 'seal': ring(v, x, y, 2, 4 + f.n * 0.5, 0.22, f.col, 2); burst(v, x, y, 8, '#bff0d0', 65); fx(v, 'star', x, y, x, y, 0.18, '#ffffff', 0, 0, z); sfx('boom'); break;
    case 'conveyor': case 'sweep': case 'tide': break;
    default: return; // pillar, rays, star, pulse, shield: no landing
  }
  // the higher the tier, the bigger every landing
  if (z >= 2) ring(v, x, y, 1, 3 + z * 1.8, 0.16, TIER_COLOR[z], 1);
  if (z >= 3) {
    v.shake = Math.max(v.shake, T.shake);
    if (!OWN_STAR.includes(f.k)) fx(v, 'star', x, y, x, y, 0.12, TIER_COLOR[z], 0, 0, z);
  }
  hitStop(v, T.stop);
}

/** Landings that already draw their own star flash. */
const OWN_STAR = ['capsule', 'bolt', 'slam', 'combo', 'lockon', 'scope', 'wall', 'seal'];

function deathFx(v: View, ev: Ev): void {
  const x = ev.x, y = ev.y, col = KIND_COL[ev.kind] || '#ffffff';
  switch (ev.kind) {
    case 'cold': burst(v, x, y, 8, '#4f9e58', 75, 0, true); burst(v, x, y, 5, col, 40); break;
    case 'flu': burst(v, x, y, 8, '#8a3a9a', 80, 0, true); burst(v, x, y, 6, col, 45); break;
    case 'bact': case 'resist': burst(v, x - 3, y, 5, col, 40); burst(v, x + 3, y, 5, '#bfeef5', 40); break;
    case 'dust': burst(v, x, y, 9, col, 40, 320); break;
    case 'pm': burst(v, x, y, 6, col, 70, 0); break;
    case 'pollen': burst(v, x, y, 7, col, 60, 0, true); burst(v, x, y, 4, '#fff3b0', 30); break;
    case 'smoke': burst(v, x, y, 8, col, 22, -90); break;
    case 'wrong': burst(v, x, y, 10, col, 50, 60); burst(v, x, y, 5, '#e0475a', 40); break;
    case 'food': burst(v, x, y, 9, col, 40, 300); burst(v, x, y, 3, '#6cbf4a', 30, 200); break;
    case 'salt': burst(v, x, y, 8, '#ffffff', 45, 200, true); break;
    case 'acid': burst(v, x, y, 6, col, 60, 0); burst(v, x, y, 3, '#e8ffc0', 24, -60); break;
    case 'germ': burst(v, x - 3, y, 5, col, 40); burst(v, x + 3, y, 5, '#ffe0b8', 40); break;
    case 'nsaid': burst(v, x - 2, y, 4, '#f4eef4', 40, 200); burst(v, x + 2, y, 4, col, 40, 200); break;
    case 'hp': case 'hpres': burst(v, x, y, 8, col, 50, 0, true); burst(v, x, y, 4, '#fff3c4', 30); break;
    default: burst(v, x, y, 10, col, 55);
  }
}

/** A unit lands on the board: it drops in, squashes, and the higher the tier the bigger the show. */
function arrive(v: View, ev: Ev): void {
  const p = cellCenter(ev.cell), z = ev.tier as number, col = TIER_COLOR[z], T = TIER_LOOK[z], top = p.y + 9 - 20 * T.scale - T.hover, myth = ev.t === 'mythic';
  v.drop[ev.cell] = 0.18; v.pop[ev.cell] = 0.53;
  fx(v, 'land', p.x, p.y, p.x, p.y + 8, 0.001, col, 0, 0.18, z);
  if (z >= 1 || ev.t !== 'summon') fx(v, 'pillar', p.x, p.y, p.x, p.y + 8, 0.28 + 0.1 * z, col, 0, 0, z);
  if (ev.t === 'merge') {
    for (let k = 0; k < 12 && v.parts.length < PART_CAP; k++) {
      const a = (k / 12) * TAU;
      v.parts.push({ x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, vx: -Math.cos(a) * 90, vy: -Math.sin(a) * 90, life: 0.2, max: 0.2, col: k % 2 ? '#ffffff' : col, size: 1, grav: 0, line: true });
    }
  }
  if (z >= 1) text(v, p.x, top - 4, TIER_NAME[z] + (z >= 3 ? '!' : ''), col, 5 + z * 1.6);
  if (z >= 2) { fx(v, 'rays', p.x, p.y, p.x, p.y - 2, 0.5 + 0.2 * z, col, 0, 0.12, z); burst(v, p.x, p.y, 6 + z * 3, col, 55 + z * 10); }
  if (z >= 3) {
    if (!myth) { v.flash = 0.22; v.flashCol = col; }
    v.shake = Math.max(v.shake, z >= 4 ? 4 : 3); v.stop = Math.max(v.stop, 0.08);
    burst(v, p.x, p.y, 10, '#ffffff', 85, 0, true); buzz(z >= 4 ? 60 : 30);
  }
  if (!myth) sfx(ev.t, z);
}

export function feed(v: View, ev: Ev): void {
  switch (ev.t) {
    case 'summon': case 'merge': if (ev.cell >= 0) arrive(v, ev); break;
    case 'mythic':
      if (ev.cell < 0) break;
      v.intro = { kind: 'mythic', t: 0, d: 2.3, z: v.zone, id: ev.id, from: ev.from || [] };
      arrive(v, ev); sfx('cut'); buzz(90);
      break;
    case 'shot': {
      const dx = ev.x1 - ev.x0, dy = ev.y1 - ev.y0, len = Math.hypot(dx, dy) || 1;
      v.kick[ev.cell][ev.k] = 0.14; v.kdx[ev.cell][ev.k] = dx / len; v.kdy[ev.cell][ev.k] = dy / len;
      if (!ev.all && !ev.aoe) v.recoil.set(ev.tu, [dx / len, dy / len, 0.12]);
      shotFx(v, ev);
      break;
    }
    case 'hit': {
      const z = Math.min(4, ev.z ?? 1), strong = ev.crit || ev.eff === 2;
      // numbers: chip damage up to 20 on screen, strong hits up to 40, crits up to 60, so late waves stay readable
      if (v.floats.length < (ev.crit ? 60 : strong ? 40 : 20)) num(v, ev.x + (Math.random() - 0.5) * 8, ev.y - 8, ev.d, ev.crit ? '#ff9f43' : ev.eff === 2 ? '#ffe066' : ev.eff === 0 ? '#aaa3bb' : z >= 4 ? '#ffc8dc' : '#ffffff', ev.crit ? 2 : TIER_LOOK[z].digits, ev.crit ? 0.9 : ev.eff === 2 ? 0.5 : z >= 3 ? 0.35 : 0);
      // hit sparks leave room under the particle cap for kills, which matter more
      if (v.parts.length < 300) burst(v, ev.x, ev.y, (ev.crit ? 5 : 1) + (z >= 3 ? 1 : 0), ev.eff === 2 ? '#ffe9a8' : z >= 3 ? TIER_COLOR[z] : '#ffffff', 36 + z * 8, 0, ev.crit || z >= 3);
      if (ev.crit) { v.shake = Math.max(v.shake, ev.boss ? 2.2 : 1.3); ring(v, ev.x, ev.y, 1, 8, 0.16, '#ff9f43', 1); sfx('crit'); } else sfx('hit');
      break;
    }
    case 'kill': {
      v.recoil.delete(ev.uid); v.bubbles.delete(ev.uid); v.trail.delete(ev.uid);
      // many kills at once: lighter effects (half the shards, one coin) so the board stays readable
      v.heat += 1;
      const busy = v.heat > 7 && !ev.boss && !ev.elite;
      if (v.ghosts.length < 40) v.ghosts.push({ id: ev.id, r: ev.r, x: ev.x, y: ev.y, t: 0 });
      deathFx(v, ev);
      if (!busy || Math.random() < 0.5) shatter(v, ev);
      if (!NO_SPLAT.includes(ev.kind) && v.decals.length < 40) v.decals.push({ x: ev.x, y: ev.y + ev.r * 0.4, t: 0, d: 1.2, col: mix(KIND_COL[ev.kind] || '#ffffff', '#22151d', 0.3) });
      ring(v, ev.x, ev.y, 2, ev.boss ? 50 : ev.r + 9, ev.boss ? 0.6 : 0.24, '#ffffff', ev.boss ? 3 : 1);
      loot(v, ev.x, ev.y, ev.boss ? 12 : ev.elite ? 5 : busy ? 1 : Math.min(3, 1 + Math.floor(ev.gold / 4)));
      if (ev.boss) loot(v, ev.x, ev.y, 2, true); else if (ev.elite) loot(v, ev.x, ev.y, 1, true);
      // overkill: one blow far bigger than the health left gets a white streak burst and a thump
      if (ev.big && !ev.boss) { burst(v, ev.x, ev.y, 6, '#ffffff', 110, 0, true); ring(v, ev.x, ev.y, 1, ev.r + 14, 0.18, '#fff3c4', 1.5); sfx('thump'); }
      if (!ev.boss) {
        const m = v.multi;
        if (v.t - m.last > MULTI_GAP) { m.n = 0; m.x = 0; m.y = 0; }
        m.n++; m.x += ev.x; m.y += ev.y; m.last = v.t;
      }
      const mi = MILESTONES.indexOf(ev.combo);
      if (mi >= 0 || (ev.combo > 100 && ev.combo % 50 === 0)) {
        const lv = mi >= 0 ? mi : MILESTONES.length;
        text(v, 90, 44, ev.combo + ' 콤보!', comboCol(ev.combo), 8 + Math.min(4, lv), 0.6); sfx('combo', lv); v.comboPop = 0.3;
      }
      if (ev.boss) {
        v.shake = 9; v.flash = 0.4; v.flashCol = '#ffffff'; v.stop = 0.22; v.slow = 1;
        for (let i = 0; i < 6; i++) fx(v, 'boom', 0, 0, ev.x + (Math.random() - 0.5) * 30, ev.y + (Math.random() - 0.5) * 26, 0.05, KIND_COL[ev.kind] || '#ffffff', 0, 0.08 + i * 0.11);
        text(v, 90, 104, '격파!', '#ffe066', 16); sfx('bossDie'); buzz(120);
      } else { sfx('kill', ev.combo); sfx('crunch', KIND_SND[ev.kind] ?? 2); if (ev.elite) { v.shake = Math.max(v.shake, 3); v.stop = Math.max(v.stop, 0.05); text(v, ev.x, ev.y - 14, '코인 +1', '#7fdcca', 6); } }
      if (ev.combo >= 5) v.comboPop = Math.max(v.comboPop, 0.18);
      break;
    }
    case 'gamble': if (ev.ok && ev.tier >= 3) text(v, 90, 96, TIER_NAME[ev.tier] + ' 획득!', TIER_COLOR[ev.tier], 13); break;
    case 'block': fx(v, 'shield', 0, 0, PX0, PY0 - 6, 0.3, '#7fdcca'); text(v, PX0 + 14, PY0 - 14, '차단', '#7fdcca', 6); sfx('block'); break;
    case 'miss': {
      // a dodge: the enemy sidesteps and a grey 「회피」 pops (rate limited; misses on an enemy the unit does not work on show more often)
      const dx = ev.x - ev.x0, dy = ev.y - ev.y0, len = Math.hypot(dx, dy) || 1;
      v.recoil.set(ev.uid, [-dy / len, dx / len, 0.12]);
      if (v.t - v.lastMiss > (ev.off ? 0.06 : 0.14) && v.floats.length < 28) { v.lastMiss = v.t; text(v, ev.x + (Math.random() - 0.5) * 6, ev.y - 11, '회피', ev.off ? '#cfc8de' : '#ece8f4', 6); sfx('miss'); }
      break;
    }
    case 'ready': { const p = cellCenter(ev.cell); text(v, p.x, p.y - 16, ev.text, '#7fdcca', 7, 0.4); ring(v, p.x, p.y, 3, 16, 0.4, '#7fdcca', 1.5); sfx('upgrade'); break; }
    case 'eat': text(v, ev.x, ev.y - 9, '꿀꺽', '#d6b8ff', 6); ring(v, ev.x, ev.y, 8, 1, 0.18, '#c9a6ff', 2); break;
    case 'fade': burst(v, ev.x, ev.y, 6, '#b3b3be', 20, -80); break;
    case 'skill': text(v, ev.x, ev.y - 22, ev.text, '#ff8f84', 8); ring(v, ev.x, ev.y, 6, 32, 0.4, '#ff5a6a', 2); v.shake = Math.max(v.shake, 2.5); sfx('skill'); break;
    case 'spawn': if (ev.boss) { v.shake = 6; v.flash = 0.3; v.flashCol = '#ff5a5a'; sfx('boss'); buzz(80); } break;
    case 'abx':
      if (ev.ok) {
        const er = ev.unit === 'erad';
        (ev.pts as number[][]).forEach((p, i) => fx(v, 'drop', p[0] + 14, p[1] - 70, p[0], p[1], 0.22, er ? '#4fbf7a' : '#ef6a6a', 0, Math.min(0.3, i * 0.03), 3));
        v.flash = 0.16; v.flashCol = er ? '#b8f0cc' : '#ffb0a8'; sfx('abx');
      } else { text(v, 90, 104, '오남용!', '#ff8f84', 11); v.shake = Math.max(v.shake, 2); sfx('bad'); }
      break;
    case 'resist': v.shake = Math.max(v.shake, 4); break;
    case 'zone': v.zone = ev.z; break;
    case 'clear': text(v, 90, 112, '+' + ev.bonus + ' G', '#f1cf8b', 9); if (ev.coin) { text(v, 90, 124, '코인 +' + ev.coin, '#7fdcca', 7); loot(v, 90, 118, ev.coin, true); } sfx('clear'); break;
    case 'upgrade': v.flash = 0.12; v.flashCol = '#7fdcca'; sfx('upgrade'); break;
    case 'sell': case 'move': sfx('click'); break;
    case 'wave': sfx('wave'); break;
    case 'over': v.shake = 6; sfx(ev.win ? 'win' : 'over'); break;
  }
}
function label(g: Ctx, x: number, y: number, txt: string, col: string, size: number, align: CanvasTextAlign = 'center'): void {
  g.font = 'bold ' + size + FONT; g.textAlign = align; g.lineJoin = 'round';
  g.lineWidth = Math.max(1.4, size / 4); g.strokeStyle = '#22151d'; g.strokeText(txt, x, y);
  g.fillStyle = col; g.fillText(txt, x, y);
}
function box(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  if (typeof g.roundRect === 'function') g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  g.fill();
}
function bubble(g: Ctx, minX: number, maxX: number, x: number, y: number, txt: string, size: number): void {
  g.font = 'bold ' + size + FONT;
  const w = g.measureText(txt).width + size * 1.6, h = size * 2.1, by = y - h;
  const bx = Math.max(minX, Math.min(maxX - w, x - w / 2));
  g.fillStyle = '#22151d'; box(g, bx - 1, by - 1, w + 2, h + 2, h / 2 + 1);
  g.beginPath(); g.moveTo(x - 3.5, by + h); g.lineTo(x, by + h + 5); g.lineTo(x + 4, by + h); g.fill();
  g.fillStyle = '#fffaf0'; box(g, bx, by, w, h, h / 2);
  g.beginPath(); g.moveTo(x - 2, by + h - 0.6); g.lineTo(x, by + h + 3); g.lineTo(x + 2.5, by + h - 0.6); g.fill();
  g.fillStyle = '#22151d'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, bx + w / 2, by + h / 2 + size * 0.06);
  g.textBaseline = 'alphabetic';
}
function oval(g: Ctx, x: number, y: number, rx: number, ry: number): void { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); }

/** Living airway: flow marks drifting along the loop and cilia waving on the walls. */
function lumenAnim(g: Ctx, v: View): void {
  const t = 9;
  g.fillStyle = 'rgba(120,60,76,0.24)';
  for (let k = 0; k < 22; k++) {
    const s = (k * (LOOP / 22) + v.t * 12) % LOOP, p = pathPos(s), q = pathPos(s + 2);
    const dx = Math.sign(Math.round(q.x - p.x)), dy = Math.sign(Math.round(q.y - p.y)), x = Math.round(p.x), y = Math.round(p.y);
    g.fillRect(x, y, 1, 1); g.fillRect(x - dx - dy, y - dy + dx, 1, 1); g.fillRect(x - dx + dy, y - dy - dx, 1, 1);
  }
  if (v.stage === 'stomach') { peristalsis(g, v); return; }
  if (v.zone >= 3) return;
  g.fillStyle = 'rgba(204,100,132,0.85)';
  const ox0 = PX0 - t + 1, ox1 = PX1 + t - 2, oy0 = PY0 - t + 1, oy1 = PY1 + t - 2, ix0 = PX0 + t, ix1 = PX1 - t - 1, iy0 = PY0 + t, iy1 = PY1 - t - 1;
  for (let x = ox0 + 2; x < ox1; x += 3) {
    const w = Math.sin(v.t * 5 - x * 0.3) > 0 ? 1 : 0;
    if (x > PX0 + t) g.fillRect(x + w, oy0, 1, 2);
    g.fillRect(x - w, oy1 - 1, 1, 2);
    if (x > ix0 && x < ix1) { g.fillRect(x + w, iy0 - 2, 1, 2); g.fillRect(x - w, iy1 + 1, 1, 2); }
  }
  for (let y = oy0 + 2; y < oy1; y += 3) {
    const w = Math.sin(v.t * 5 - y * 0.3) > 0 ? 1 : 0;
    g.fillRect(ox0, y - w, 2, 1); g.fillRect(ox1 - 1, y + w, 2, 1);
    if (y > iy0 && y < iy1) { g.fillRect(ix0 - 2, y - w, 2, 1); g.fillRect(ix1 + 1, y + w, 2, 1); }
  }
}

/** Living gut: a peristaltic squeeze travels along both walls of the loop. */
function peristalsis(g: Ctx, v: View): void {
  g.fillStyle = 'rgba(150,56,70,0.5)';
  for (let s = 0; s < LOOP; s += 3) {
    const k = Math.sin(v.t * 2.6 - s * 0.05);
    if (k < 0.6) continue;
    const p = pathPos(s), q = pathPos(s + 1), dx = Math.sign(Math.round(q.x - p.x)), dy = Math.sign(Math.round(q.y - p.y)), o = k > 0.9 ? 7 : 8;
    const x = Math.round(p.x), y = Math.round(p.y), w = dx !== 0 ? 2 : 1, h = dy !== 0 ? 2 : 1;
    g.fillRect(x - dy * o, y + dx * o, w, h); g.fillRect(x + dy * o, y - dx * o, w, h);
  }
}

const OFF: number[][][] = [[], [[0, 0]], [[-5, 0], [5, 0]], [[0, -4], [-5, 2], [5, 2]]];

/** Draws a unit with its feet at (x, y). flash whitens it (attack charge), shine 0..1 runs a light sweep across it. */
function drawUnit(g: Ctx, id: string, f: number, x: number, y: number, sx: number, sy: number, flash: number, shine: number, acc = ''): void {
  const spr = unitSprite(id, f, acc), ax = Math.floor(spr.width / 2), feet = Number(spr.dataset.feet) || UNIT_FEET;
  g.save();
  g.translate(x, y); g.scale(sx, sy);
  g.drawImage(spr, -ax, -feet);
  if (flash > 0.01) { g.globalAlpha *= Math.min(1, flash); g.drawImage(unitFlash(id, f, acc), -ax, -feet); }
  else if (shine >= 0 && shine < 1) {
    const bx = -16 + shine * 32;
    g.beginPath(); g.moveTo(bx, -UNIT_FEET - 2); g.lineTo(bx + 6, -UNIT_FEET - 2); g.lineTo(bx - 2, 3); g.lineTo(bx - 8, 3); g.closePath(); g.clip();
    g.globalAlpha *= 0.7; g.drawImage(unitFlash(id, f, acc), -ax, -feet);
  }
  g.restore();
}

function drawCells(g: Ctx, sim: Sim, v: View, dt: number): void {
  const present = new Set<Kind>(sim.enemies.map(e => e.def.kind));
  for (let i = 0; i < sim.cells.length; i++) {
    if (v.pop[i] > 0) v.pop[i] -= dt;
    if (v.drop[i] > 0) v.drop[i] -= dt;
    const c = sim.cells[i], p = cellCenter(i);
    if (!c) continue;
    const u = UNIT[c.id], z = u.tier, T = TIER_LOOK[z], col = TIER_COLOR[z], ready = c.n === 3 && z < 3, tt = v.t + i * 0.37;
    const faded = !!v.drag && v.drag.from === i;
    if (ready) { g.fillStyle = 'rgba(255,226,122,' + (0.22 + 0.14 * Math.sin(v.t * 6)).toFixed(3) + ')'; g.fillRect(p.x - 11, p.y - 11, 22, 22); }
    plate(g, z, p.x, p.y + 8.2, tt, col);
    const hover = T.hover * (0.6 + 0.4 * Math.sin(tt * 2.2)), body = p.y + 9 - 10 * T.scale - hover;
    if (!faded) { auraBack(g, z, p.x, body, tt, col); orbs(g, z, p.x, body, tt, false); }
    const pp = v.pop[i], pop = pp > 0 && pp <= 0.35 ? 1 + 0.45 * Math.sin((pp / 0.35) * Math.PI) : 1;
    const dropY = v.drop[i] > 0 ? -Math.pow(v.drop[i] / 0.18, 2) * 30 : 0;
    const off = OFF[c.n], lunge = LUNGE[c.id] || 0, shine = z >= 3 && !faded ? (tt % 2.6) / 0.42 : -1;
    for (let k = 0; k < c.n; k++) {
      const kk = v.kick[i][k];
      if (kk > 0) v.kick[i][k] = kk - dt;
      const q = kk > 0 ? kk / 0.14 : 0, ph = v.t * 2 + i * 0.7 + k * 1.3, f = Math.floor(v.t * 2.2 + i * 0.37 + k * 0.5) % 2;
      let ix = 0, iy = 0, sx = 1, sy = 1;
      switch (c.id) {
        case 'mucus': sy = 1 + 0.07 * Math.sin(ph * 2.2); sx = 2 - sy; break;
        case 'cough': iy = -Math.abs(Math.sin(ph * 1.6)) * 1.2; break;
        case 'macro': sx = 1 + 0.06 * Math.sin(ph * 1.5); sy = 2 - sx; break;
        case 'neutro': ix = Math.sin(ph * 9) * 0.4; break;
        case 'anti': case 'memory': iy = Math.sin(ph * 1.6); break;
        case 'esc': sx = 1 + 0.04 * Math.sin(ph * 3); break;
        case 'saliva': case 'gmucus': sy = 1 + 0.06 * Math.sin(ph * 2.2); sx = 2 - sy; break;
        case 'peri': sx = 1 + 0.08 * Math.sin(ph * 2); sy = 2 - sx; break;
        case 'gacid': ix = Math.sin(ph * 7) * 0.3; break;
        case 'les': case 'mucwall': sx = 1 + 0.05 * Math.sin(ph * 1.6); break;
        case 'lympho': ix = Math.sin(ph * 8) * 0.35; break;
        case 'iga': case 'erad': case 'hpguard': iy = Math.sin(ph * 1.6); break;
        case 'antireflux': sy = 1 + 0.05 * Math.sin(ph * 3); break;
        default: iy = Math.sin(ph * 1.3) * 0.5;
      }
      if (q > 0) {
        if (lunge) { const m = Math.sin(q * Math.PI) * lunge; ix += v.kdx[i][k] * m; iy += v.kdy[i][k] * m; }
        else { ix -= v.kdx[i][k] * (1.8 + z * 0.4) * q; iy -= v.kdy[i][k] * (1.8 + z * 0.4) * q; }
      }
      const S = T.scale * pop;
      if (faded) g.globalAlpha = 0.3;
      drawUnit(g, c.id, f, p.x + off[k][0] + ix, p.y + 9 + off[k][1] + iy - hover + dropY, S * sx * (1 + 0.2 * q), S * sy * (1 - 0.2 * q), z >= 2 ? q * 0.55 : 0, shine, v.skins[c.id] || '');
      g.globalAlpha = 1;
    }
    if (!faded) { orbs(g, z, p.x, body, tt, true); if (T.halo) halo(g, z, p.x, p.y + 9 - 21 * T.scale - hover - 1 + dropY, tt); }
    if (dt > 0 && T.ambient > 0 && v.parts.length < 260 && Math.random() < T.ambient * dt) {
      const a = Math.random() * TAU, r = 4 + Math.random() * 6;
      v.parts.push({ x: p.x + Math.cos(a) * r, y: p.y + 6 + Math.sin(a) * 2, vx: (Math.random() - 0.5) * 6, vy: -14 - Math.random() * 16, life: 0.9, max: 0.9, col: z >= 4 ? hue(v.t * 80 + Math.random() * 120) : Math.random() < 0.4 ? '#ffffff' : col, size: z >= 4 && Math.random() < 0.3 ? 2 : 1, grav: -6, line: false });
    }
    if (dt > 0 && u.dmg <= 0) {
      const S = SUPPORT_FX[c.id] || SUPPORT_FX.mask;
      if ((v.t + i * 0.41) % S.per < dt) {
        if (S.pulse) fx(v, 'pulse', 0, 0, p.x, p.y, 0.6, S.pulse, 15);
        else for (let j = 0; j < S.n; j++) v.parts.push({ x: p.x + S.dx, y: p.y - 4, vx: 6 + Math.random() * 14, vy: -6 - Math.random() * 10, life: 0.8, max: 0.8, col: S.col, size: Math.random() < 0.4 ? 2 : 1, grav: -14, line: false });
      }
    }
    // charge bar under units that need time on the board: a vaccine before it works, a controller until full strength
    const wait = sim.st.buffs.find(b => b.unit === c.id && b.delay)?.delay || u.steady;
    if (wait && c.age < wait && !faded) { g.fillStyle = '#22151d'; g.fillRect(p.x - 8, p.y + 10, 16, 3); g.fillStyle = '#7fdcca'; g.fillRect(p.x - 7, p.y + 11, Math.round(14 * Math.min(1, c.age / wait)), 1); }
    if (u.weak && present.has(u.weak)) { g.fillStyle = u.weak === 'smoke' ? 'rgba(150,150,166,0.9)' : 'rgba(244,190,214,0.95)'; const by = p.y - 13 + Math.round(Math.sin(v.t * 3 + i)); g.fillRect(p.x + 4, by, 4, 2); g.fillRect(p.x + 5, by - 1, 2, 1); }
    if (ready) {
      const by = p.y - 14 + Math.round(Math.sin(v.t * 6) * 1.5);
      g.fillStyle = '#22151d'; g.fillRect(p.x - 3, by - 3, 7, 5);
      g.fillStyle = '#ffe27a'; g.fillRect(p.x - 2, by, 5, 1); g.fillRect(p.x - 1, by - 1, 3, 1); g.fillRect(p.x, by - 2, 1, 1);
    }
  }
  if (v.sel >= 0) {
    const p = cellCenter(v.sel), k = 9 + Math.round(Math.sin(v.t * 8)), sc = sim.cells[v.sel];
    g.fillStyle = '#ffffff';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.fillRect(p.x + sx * k - (sx > 0 ? 3 : 0), p.y + sy * k, 4, 1); g.fillRect(p.x + sx * k, p.y + sy * k - (sy > 0 ? 3 : 0), 1, 4); }
    if (sc && UNIT[sc.id].dmg > 0) {
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 0.6; g.setLineDash([2, 2]); g.lineDashOffset = -v.t * 8;
      g.beginPath(); g.arc(p.x, p.y, UNIT[sc.id].range, 0, TAU); g.stroke(); g.setLineDash([]);
    }
  }
}
/** Drag-to-move: the picked-up unit follows the pointer; the drop cell shows stack (gold) or swap/empty and the reach from there. */
function drawDrag(g: Ctx, sim: Sim, v: View): void {
  const d = v.drag, c = d ? sim.cells[d.from] : null;
  if (!d || !c) return;
  const u = UNIT[c.id];
  if (d.to >= 0 && d.to !== d.from) {
    const p = cellCenter(d.to), t = sim.cells[d.to], stack = !!t && t.id === c.id && t.n + c.n <= 3, k = 10;
    g.fillStyle = stack ? 'rgba(255,226,122,0.3)' : t ? 'rgba(127,207,255,0.25)' : 'rgba(255,255,255,0.16)';
    g.fillRect(p.x - 11, p.y - 11, 22, 22);
    g.fillStyle = stack ? '#ffe27a' : '#ffffff';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.fillRect(p.x + sx * k - (sx > 0 ? 3 : 0), p.y + sy * k, 4, 1); g.fillRect(p.x + sx * k, p.y + sy * k - (sy > 0 ? 3 : 0), 1, 4); }
    if (u.dmg > 0) {
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 0.6; g.setLineDash([2, 2]); g.lineDashOffset = -v.t * 8;
      g.beginPath(); g.arc(p.x, p.y, u.range, 0, TAU); g.stroke(); g.setLineDash([]);
    }
  }
  const x = Math.round(d.x), y = Math.round(d.y), off = OFF[c.n], f = Math.floor(v.t * 6) % 2;
  g.globalAlpha = 0.35; g.fillStyle = '#22151d'; oval(g, x, y + 10, 9, 3); g.globalAlpha = 1;
  const S = TIER_LOOK[u.tier].scale;
  for (let k = 0; k < c.n; k++) drawUnit(g, c.id, f, x + off[k][0], y + 4 + off[k][1], S, S, 0, -1, v.skins[c.id] || '');
}

function drawEnemies(g: Ctx, sim: Sim, v: View, dt: number, minX: number, maxX: number): void {
  if (v.trail.size > sim.enemies.length + 40) { const live = new Set(sim.enemies.map(e => e.uid)); for (const k of v.trail.keys()) if (!live.has(k)) v.trail.delete(k); }
  for (const d of v.decals) { d.t += dt; g.globalAlpha = 0.5 * Math.max(0, 1 - d.t / d.d); g.fillStyle = d.col; oval(g, d.x, d.y + 2, 5, 2.2); }
  v.decals = v.decals.filter(d => d.t < d.d);
  g.globalAlpha = 1;
  const list = sim.enemies.slice().sort((a, b) => a.y - b.y);
  for (const e of list) {
    const r = e.def.r, kind = e.def.kind, f = Math.floor(v.t * 4 + e.uid) % 2, spr = enemySprite(e.def.id, r, f, e.flash > 0), ph = v.t * 6 + e.uid * 1.7;
    let bob = 0, rot = 0, sx = 1, sy = 1;
    if (e.def.boss) { bob = Math.sin(v.t * 3) * 1.5; sx = 1 + 0.03 * Math.sin(v.t * 6); sy = 2 - sx; }
    else if (kind === 'dust') { rot = Math.sin(ph * 0.5) * 0.25; bob = -Math.abs(Math.sin(ph * 0.7)) * 1.2; }
    else if (kind === 'pm') bob = Math.sin(ph * 2.2) * 1.2;
    else if (kind === 'pollen') rot = ph * 0.2;
    else if (kind === 'smoke') { sx = 1 + 0.08 * Math.sin(ph * 0.5); sy = 2 - sx; bob = Math.sin(ph * 0.4) * 1.5; }
    else if (kind === 'cold' || kind === 'flu') { rot = Math.sin(ph * 0.6) * 0.3; bob = Math.sin(ph) * 0.8; }
    else if (kind === 'bact' || kind === 'resist') { sx = 1 + 0.07 * Math.sin(ph); sy = 2 - sx; }
    else if (kind === 'food') { rot = Math.sin(ph * 0.5) * 0.2; bob = -Math.abs(Math.sin(ph * 0.7)) * 1.2; }
    else if (kind === 'acid') bob = Math.sin(ph * 2.4) * 1.2;
    else if (kind === 'salt') rot = Math.sin(ph * 3) * 0.08;
    else if (kind === 'germ') { sx = 1 + 0.07 * Math.sin(ph); sy = 2 - sx; }
    else if (kind === 'nsaid') { rot = ph * 0.15; sx = 1 + 0.05 * Math.sin(ph * 0.5); sy = 2 - sx; }
    else if (kind === 'hp' || kind === 'hpres') { rot = Math.sin(ph * 1.2) * 0.35; bob = Math.sin(ph * 0.8) * 0.8; }
    else bob = Math.sin(ph) * 0.8;
    let rx = 0, ry = 0;
    const rc = v.recoil.get(e.uid);
    if (rc) { rc[2] -= dt; if (rc[2] <= 0) v.recoil.delete(e.uid); else { rx = rc[0] * (rc[2] / 0.12) * 2.6; ry = rc[1] * (rc[2] / 0.12) * 2.6; } }
    // almost dead: a nervous shiver and a sweat drop say one more hit
    const low = !e.def.boss && e.hp > 0 && e.hp / e.max < 0.3;
    if (low) rx += Math.sin(v.t * 38 + e.uid) * 0.5;
    const sq = e.flash > 0 ? 0.82 : 1, born = Math.min(1, e.age / 0.25);
    g.fillStyle = 'rgba(40,16,36,0.26)'; oval(g, e.x, e.y + r + 1, r * 0.9, 2);
    if (e.def.boss) { g.strokeStyle = 'rgba(255,90,106,' + (0.35 + 0.25 * Math.sin(v.t * 5)).toFixed(3) + ')'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(e.x, e.y + r, r * 1.3, 4, 0, 0, TAU); g.stroke(); }
    g.save();
    g.translate(e.x + rx, e.y + bob + ry);
    if (rot) g.rotate(rot);
    g.scale(born * sx * (2 - sq), born * sy * sq);
    if (kind === 'smoke') g.globalAlpha = 0.86;
    g.drawImage(spr, -spr.width / 2, -spr.height / 2);
    g.restore();
    const ex = Math.round(e.x), ey = Math.round(e.y);
    if (low && Math.sin(v.t * 6 + e.uid) > 0) { g.fillStyle = '#bfe6ff'; g.fillRect(ex + r - 1, ey - r + 1, 1, 2); g.fillStyle = '#ffffff'; g.fillRect(ex + r - 1, ey - r + 1, 1, 1); }
    if (e.slowT > 0) { g.fillStyle = '#bfe06a'; g.fillRect(ex - 2, ey + r + 1, 4, 1); g.fillRect(ex - 1, ey + r + 2, 1, 1); }
    if (e.markT > 0) { g.fillStyle = '#f2c14e'; g.fillRect(ex - 2, ey - r - 8, 1, 1); g.fillRect(ex + 2, ey - r - 8, 1, 1); g.fillRect(ex - 1, ey - r - 7, 3, 1); g.fillRect(ex, ey - r - 6, 1, 2); }
    if (!e.def.boss && e.hp < e.max) {
      // the light chunk lags behind the red bar, so every hit shows how much it took
      const w = r * 2, f = Math.max(0, e.hp / e.max), t0 = v.trail.get(e.uid) ?? 1, tr = t0 < f ? f : Math.max(f, t0 - dt * 1.4);
      v.trail.set(e.uid, tr);
      g.fillStyle = '#22151d'; g.fillRect(ex - r - 1, ey - r - 4, w + 2, 3);
      g.fillStyle = '#fff1d6'; g.fillRect(ex - r, ey - r - 3, Math.max(1, Math.round(w * tr)), 1);
      g.fillStyle = e.def.elite ? '#ffb347' : low ? '#ff3b4f' : '#ff6b6b'; g.fillRect(ex - r, ey - r - 3, Math.max(1, Math.round(w * f)), 1);
    }
    if (e.label) label(g, e.x, e.y - r - 6, '오답 ' + e.label, '#ffd0d0', 5);
  }
  for (const gh of v.ghosts) {
    gh.t += dt;
    const p = Math.min(1, gh.t / 0.12), spr = enemySprite(gh.id, gh.r, 0, true), k = 1 + 0.45 * p;
    g.globalAlpha = Math.max(0, 1 - p);
    g.drawImage(spr, gh.x - (spr.width * k) / 2, gh.y - (spr.height * k) / 2, spr.width * k, spr.height * k);
  }
  g.globalAlpha = 1;
  v.ghosts = v.ghosts.filter(gh => gh.t < 0.12);
  for (const [uid, b] of v.bubbles) {
    b.t -= dt;
    const e = b.t > 0 ? sim.enemies.find(x => x.uid === uid) : undefined;
    if (!e) { v.bubbles.delete(uid); continue; }
    g.globalAlpha = Math.min(1, b.t * 4);
    bubble(g, minX, maxX, e.x, e.y - e.def.r - 7, b.text, 5.5);
    g.globalAlpha = 1;
  }
}

function line(g: Ctx, x0: number, y0: number, x1: number, y1: number): void { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }

/** Jagged lightning path. */
function zig(g: Ctx, x0: number, y0: number, x1: number, y1: number, n: number, amp: number, seed: number): void {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  g.beginPath(); g.moveTo(x0, y0);
  for (let i = 1; i < n; i++) { const o = Math.sin(seed + i * 7.3) * amp; g.lineTo(x0 + (dx * i) / n - (dy / len) * o, y0 + (dy * i) / n + (dx / len) * o); }
  g.lineTo(x1, y1); g.stroke();
}

function hexPath(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * TAU + 0.52, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
}

function drawFx(g: Ctx, v: View, dt: number): void {
  v.heat = Math.max(0, v.heat - dt * 5);
  const mk = v.multi;
  if (mk.n && v.t - mk.last > MULTI_GAP) { if (mk.n >= 3) multiPop(v, mk.x / mk.n, mk.y / mk.n, mk.n); mk.n = 0; }
  for (const f of v.fx) {
    const was = f.t;
    f.t += dt;
    if (f.t < 0) continue;
    if (f.k === 'boom') { if (was < 0) { burst(v, f.x1, f.y1, 14, f.col, 85); burst(v, f.x1, f.y1, 6, '#ffffff', 110, 0, true); ring(v, f.x1, f.y1, 3, 24, 0.3, '#ffffff', 2); v.shake = Math.max(v.shake, 4); } continue; }
    const p = Math.min(1, f.t / f.d), q = 1 - p, dx = f.x1 - f.x0, dy = f.y1 - f.y0, len = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx);
    const x = f.x0 + dx * p, y = f.y0 + dy * p;
    g.lineCap = 'round';
    switch (f.k) {
      case 'slash': {
        const cx = f.x1 - Math.cos(ang) * 5, cy = f.y1 - Math.sin(ang) * 5;
        g.globalAlpha = q;
        g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 7, ang - 1 + p * 1.5, ang - 0.1 + p * 1.5); g.stroke();
        g.strokeStyle = f.col; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 5, ang - 0.7 + p * 1.7, ang + 0.3 + p * 1.7); g.stroke();
        break;
      }
      case 'glob': {
        const gx = Math.round(x), gy = Math.round(y - Math.sin(p * Math.PI) * 9);
        g.fillStyle = '#6f9a2e'; g.fillRect(gx - 2, gy - 1, 5, 3); g.fillStyle = f.col; g.fillRect(gx - 1, gy - 2, 3, 3); g.fillStyle = '#eef9c0'; g.fillRect(gx - 1, gy - 2, 1, 1);
        break;
      }
      case 'sweep':
        g.globalAlpha = q;
        g.strokeStyle = f.col; g.lineWidth = 2.2; g.beginPath(); g.arc(f.x0, f.y0, Math.max(2, len * p), ang - 0.5, ang + 0.5); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 0.8; g.beginPath(); g.arc(f.x0, f.y0, Math.max(1, len * p - 3), ang - 0.4, ang + 0.4); g.stroke();
        break;
      case 'cone':
        g.globalAlpha = q * 0.95; g.strokeStyle = '#ffffff'; g.lineWidth = 1.2;
        for (let i = -2; i <= 2; i++) {
          const a = ang + i * 0.17, r0 = len * p * 0.5, r1 = len * Math.min(1, p * 1.2);
          line(g, f.x0 + Math.cos(a) * r0, f.y0 + Math.sin(a) * r0, f.x0 + Math.cos(a) * r1, f.y0 + Math.sin(a) * r1);
        }
        break;
      case 'chomp':
        g.globalAlpha = Math.min(1, q * 2.2); g.strokeStyle = f.col; g.lineWidth = 2;
        g.beginPath(); g.arc(f.x1, f.y1 - q * 6, 6, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
        g.beginPath(); g.arc(f.x1, f.y1 + q * 6, 6, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
        g.fillStyle = '#ffffff'; g.fillRect(f.x1 - 3, f.y1 - q * 6 - 1, 1, 2); g.fillRect(f.x1 + 2, f.y1 - q * 6 - 1, 1, 2);
        break;
      case 'pellet': {
        const tl = 7 + f.z * 2;
        if (f.z >= 2) glow(g, x, y, 4.5, f.z >= 3 ? TIER_COLOR[f.z] : '#c9a6ff', 0.8);
        g.strokeStyle = f.z >= 2 ? 'rgba(225,205,255,0.9)' : 'rgba(255,255,255,0.55)'; g.lineWidth = f.z >= 2 ? 1.6 : 1;
        line(g, x - (dx / len) * tl, y - (dy / len) * tl, x, y);
        g.fillStyle = '#ffffff'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        break;
      }
      case 'ythrow': {
        glow(g, x, y, 6, '#f2c14e', 0.6);
        g.strokeStyle = f.col; g.lineWidth = 1.8;
        for (let i = 0; i < 3; i++) { const a = f.t * 30 + i * 2.094; line(g, x, y, x + Math.cos(a) * 4.2, y + Math.sin(a) * 4.2); }
        if (dt > 0 && v.parts.length < PART_CAP) v.parts.push({ x, y, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, life: 0.22, max: 0.22, col: Math.random() < 0.5 ? '#fff0b8' : '#f2c14e', size: 1, grav: 0, line: false });
        break;
      }
      case 'capsule': case 'drop': {
        glow(g, x, y, 7, f.col === '#ef6a6a' ? '#ff8a80' : f.col, 0.55);
        if (dt > 0 && v.parts.length < PART_CAP) v.parts.push({ x: x - (dx / len) * 4, y: y - (dy / len) * 4, vx: (Math.random() - 0.5) * 8, vy: -6 - Math.random() * 6, life: 0.3, max: 0.3, col: Math.random() < 0.5 ? '#f1e6ee' : '#c9b8c4', size: Math.random() < 0.5 ? 2 : 1, grav: -10, line: false });
        g.strokeStyle = 'rgba(255,160,150,0.6)'; g.lineWidth = 1.4; line(g, x - (dx / len) * 10, y - (dy / len) * 10, x - (dx / len) * 3, y - (dy / len) * 3);
        g.save(); g.translate(x, y); g.rotate(ang); g.scale(1.2, 1.2);
        g.fillStyle = '#22151d'; g.fillRect(-4, -2, 8, 4); g.fillStyle = f.col; g.fillRect(-3, -1, 3, 2); g.fillStyle = '#fff6ee'; g.fillRect(0, -1, 3, 2);
        g.restore();
        break;
      }
      case 'beam': {
        const ch = 0.32;
        if (p < ch) {
          const c = p / ch;
          glow(g, f.x0, f.y0, 3 + c * 6, f.col, 0.75 * c);
          g.globalAlpha = 0.3 + 0.4 * c; g.strokeStyle = f.col; g.lineWidth = 0.6; g.setLineDash([2, 2]); line(g, f.x0, f.y0, f.x1, f.y1); g.setLineDash([]);
        } else {
          const w = 1 - (p - ch) / (1 - ch);
          glow(g, f.x1, f.y1, 9 * w + 2, f.col, 0.85 * w); glow(g, f.x0, f.y0, 6 * w + 2, '#ffffff', 0.6 * w);
          g.globalAlpha = Math.min(1, w * 1.6);
          g.strokeStyle = f.col; g.lineWidth = 2 + 5 * w; line(g, f.x0, f.y0, f.x1, f.y1);
          g.strokeStyle = '#ffffff'; g.lineWidth = 0.8 + 1.6 * w; line(g, f.x0, f.y0, f.x1, f.y1);
        }
        break;
      }
      case 'bolt': {
        const sd = f.t * 90;
        glow(g, f.x1, f.y1, 4 + 5 * q, f.col, 0.55 * q);
        g.globalAlpha = Math.min(1, q * 1.7); g.lineJoin = 'miter';
        for (let pass = 0; pass < 2; pass++) {
          g.strokeStyle = pass ? '#ffffff' : f.col; g.lineWidth = pass ? 0.9 : 2.4;
          zig(g, f.x0, f.y0, f.x1, f.y1, 6, 4.5, sd);
          g.lineWidth = pass ? 0.6 : 1.6;
          for (const [m, side] of [[0.4, 1], [0.65, -1]]) {
            const bx = f.x0 + dx * m, by = f.y0 + dy * m;
            zig(g, bx, by, bx + dx * 0.25 - (dy / len) * 10 * side, by + dy * 0.25 + (dx / len) * 10 * side, 3, 2.5, sd + m * 50);
          }
        }
        g.lineJoin = 'round';
        break;
      }
      case 'conveyor': {
        const R = 6 + (f.n - 6) * p;
        g.globalAlpha = q * 0.55; g.strokeStyle = f.col; g.lineWidth = 1.6; g.beginPath(); g.arc(f.x0, f.y0, R, 0, TAU); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 0.8; g.beginPath(); g.arc(f.x0, f.y0, Math.max(1, R - 3), 0, TAU); g.stroke();
        g.strokeStyle = f.col; g.lineWidth = 1;
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU + f.t * 2, w = Math.sin(f.t * 30 + i) * 0.25;
          line(g, f.x0 + Math.cos(a) * R, f.y0 + Math.sin(a) * R, f.x0 + Math.cos(a + w) * (R + 3), f.y0 + Math.sin(a + w) * (R + 3));
        }
        break;
      }
      case 'slam': {
        const dp = Math.min(1, p / 0.45), hy = f.y1 - 22 * (1 - dp * dp);
        if (p < 0.45) {
          g.globalAlpha = 0.95; glow(g, f.x1, hy, 9, f.col, 0.6);
          hexPath(g, f.x1, hy, 6); g.fillStyle = 'rgba(143,192,255,0.45)'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; g.stroke();
          g.fillStyle = '#ffffff'; g.fillRect(f.x1 - 0.8, hy - 3.5, 1.6, 7); g.fillRect(f.x1 - 3.5, hy - 0.8, 7, 1.6);
        } else {
          const e = (p - 0.45) / 0.55;
          g.globalAlpha = 1 - e; g.strokeStyle = f.col; g.lineWidth = 3 * (1 - e) + 1; g.beginPath(); g.arc(f.x1, f.y1, 3 + f.n * e, 0, TAU); g.stroke();
          const s = 8 * (1 - e) + 1;
          g.fillStyle = '#ffffff'; g.fillRect(f.x1 - 1, f.y1 - s, 2, s * 2); g.fillRect(f.x1 - s, f.y1 - 1, s * 2, 2);
        }
        break;
      }
      case 'pillar': {
        const wd = 5 + f.z * 2, hgt = 64 + f.z * 14;
        if (f.z >= 3) glow(g, f.x1, f.y1 - 6, 18 * q + 4, f.col, 0.6 * q);
        g.globalAlpha = q * (f.z >= 2 ? 0.75 : 0.45); g.fillStyle = f.col; g.fillRect(f.x1 - wd * q - 1, f.y1 - hgt, wd * 2 * q + 2, hgt);
        g.fillStyle = '#ffffff'; g.fillRect(f.x1 - 1 - (f.z >= 3 ? 1 : 0), f.y1 - hgt, 2 + (f.z >= 3 ? 2 : 0), hgt);
        break;
      }
      case 'rays': rays(g, f.x1, f.y1, 8 + f.z, (14 + f.z * 5) * (0.6 + 0.4 * p), f.t * 1.6, f.z >= 4 ? [hue(v.t * 120), '#ffffff'] : [f.col, '#ffffff'], 0.6 * q); break;
      case 'star': {
        const s = (2.5 + f.z * 1.1) * (0.6 + 0.4 * q);
        g.globalAlpha = q; sparkle(g, f.x1, f.y1, s * 1.35, f.col); sparkle(g, f.x1, f.y1, s, '#ffffff');
        break;
      }
      case 'pulse':
        g.globalAlpha = q * 0.6; g.strokeStyle = f.col; g.lineWidth = 1; g.beginPath(); g.arc(f.x1, f.y1, 4 + f.n * p, 0, TAU); g.stroke();
        break;
      case 'shield':
        g.globalAlpha = q; g.strokeStyle = f.col; g.lineWidth = 1.5; hexPath(g, f.x1, f.y1, 7 + 3 * p); g.stroke();
        break;
      // stage 2: esophagus and stomach
      case 'drip': {
        const gx = Math.round(x), gy = Math.round(y - Math.sin(p * Math.PI) * 7);
        g.fillStyle = '#6fa9c9'; g.fillRect(gx - 1, gy - 1, 3, 3); g.fillStyle = f.col; g.fillRect(gx - 1, gy - 2, 3, 3); g.fillRect(gx, gy - 3, 1, 1);
        g.fillStyle = '#ffffff'; g.fillRect(gx - 1, gy - 2, 1, 1);
        break;
      }
      case 'ripple': {
        const nx = -dy / len, ny = dx / len;
        g.strokeStyle = f.col; g.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          const tp = p - i * 0.18;
          if (tp < 0 || tp > 1) continue;
          const bx = f.x0 + dx * tp, by = f.y0 + dy * tp, w = 3 + 2 * Math.sin(tp * Math.PI);
          g.globalAlpha = 1 - i * 0.3; line(g, bx - nx * w, by - ny * w, bx + nx * w, by + ny * w);
        }
        break;
      }
      case 'coat': {
        const gx = Math.round(x), gy = Math.round(y - Math.sin(p * Math.PI) * 8);
        g.fillStyle = '#b8c6dc'; g.fillRect(gx - 2, gy - 1, 5, 3); g.fillStyle = f.col; g.fillRect(gx - 2, gy - 2, 5, 3); g.fillRect(gx - 1, gy - 3, 3, 1);
        g.fillStyle = '#ffffff'; g.fillRect(gx - 1, gy - 2, 1, 1);
        break;
      }
      case 'acidball': {
        const ax = x, ay = y - Math.sin(p * Math.PI) * 10, rx = Math.round(ax), ry = Math.round(ay);
        glow(g, ax, ay, 5, f.col, 0.5);
        g.fillStyle = '#5f9a2a'; g.fillRect(rx - 2, ry - 1, 5, 4); g.fillStyle = f.col; g.fillRect(rx - 2, ry - 2, 4, 4); g.fillStyle = '#e8ffc0'; g.fillRect(rx - 1, ry - 2, 1, 1);
        if (dt > 0 && v.parts.length < PART_CAP && Math.random() < 0.6) v.parts.push({ x: ax, y: ay + 1, vx: (Math.random() - 0.5) * 6, vy: 8 + Math.random() * 8, life: 0.25, max: 0.25, col: '#b5e36e', size: 1, grav: 60, line: false });
        break;
      }
      case 'dimer': {
        glow(g, x, y, 5, f.col, 0.45);
        g.strokeStyle = f.col; g.lineWidth = 1.3;
        for (const s of [-1, 1]) { const ox = x + s * 2.5, a0 = f.t * 26 * s; for (let i = 0; i < 3; i++) { const a = a0 + i * 2.094; line(g, ox, y, ox + Math.cos(a) * 3, y + Math.sin(a) * 3); } }
        break;
      }
      case 'clamp': {
        const r = 9 * q + 2;
        g.globalAlpha = Math.min(1, q * 2 + 0.3); g.strokeStyle = f.col; g.lineWidth = 2.2; g.beginPath(); g.arc(f.x1, f.y1, r, 0, TAU); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 0.8; g.beginPath(); g.arc(f.x1, f.y1, Math.max(1, r - 2), ang + 2, ang + 4.2); g.stroke();
        break;
      }
      case 'spark': {
        g.strokeStyle = f.col; g.lineWidth = 1.2; g.lineJoin = 'miter';
        zig(g, x - (dx / len) * 8, y - (dy / len) * 8, x, y, 3, 1.6, f.t * 80);
        g.lineJoin = 'round';
        g.fillStyle = '#ffffff'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        break;
      }
      case 'combo': {
        const nx = -dy / len, ny = dx / len;
        glow(g, x, y, 7, '#8ff0b8', 0.5);
        for (const [o, a, b] of [[-3, '#4fbf7a', '#fff6ee'], [3, '#ffd27a', '#fff3c4']] as [number, string, string][]) {
          g.save(); g.translate(x + nx * o, y + ny * o); g.rotate(ang + f.t * 10 * (o > 0 ? 1 : -1));
          g.fillStyle = '#22151d'; g.fillRect(-3.5, -1.5, 7, 3); g.fillStyle = a; g.fillRect(-2.5, -0.5, 2.5, 1.5); g.fillStyle = b; g.fillRect(0, -0.5, 2.5, 1.5);
          g.restore();
        }
        if (dt > 0 && v.parts.length < PART_CAP) v.parts.push({ x: x - (dx / len) * 4, y: y - (dy / len) * 4, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8, life: 0.25, max: 0.25, col: Math.random() < 0.5 ? '#c8f5d8' : '#8fb0ff', size: 1, grav: 0, line: false });
        break;
      }
      case 'lockon':
        glow(g, x, y, 6, f.col, 0.55);
        hexPath(g, x, y, 3.5 + 1.5 * Math.sin(p * Math.PI)); g.fillStyle = 'rgba(143,156,255,0.5)'; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.stroke();
        g.fillStyle = '#ffe27a'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
        break;
      case 'scope': {
        const ext = Math.min(1, p * 1.25), hx = f.x0 + dx * ext, hy = f.y0 + dy * ext, nx = -dy / len, ny = dx / len;
        g.strokeStyle = '#3e4460'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(f.x0, f.y0);
        for (let i = 1; i <= 6; i++) { const tp = (i / 6) * ext, w = Math.sin(i * 1.7 + f.t * 20) * 2 * (1 - i / 7); g.lineTo(f.x0 + dx * tp + nx * w, f.y0 + dy * tp + ny * w); }
        g.stroke();
        glow(g, hx, hy, 6, f.col, 0.8); g.fillStyle = '#ffffff'; g.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2);
        break;
      }
      case 'tide': {
        const R = 6 + (f.n - 6) * p;
        g.globalAlpha = q * 0.6; g.strokeStyle = f.col; g.lineWidth = 2; g.beginPath(); g.arc(f.x0, f.y0, R, 0, TAU); g.stroke();
        g.strokeStyle = '#bfe6ff'; g.lineWidth = 1;
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU - f.t * 3; g.beginPath(); g.arc(f.x0, f.y0, Math.max(1, R - 2), a, a + 0.3); g.stroke(); }
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + f.t * 2; g.fillRect(Math.round(f.x0 + Math.cos(a) * (R + 1)), Math.round(f.y0 + Math.sin(a) * (R + 1)), 1, 1); }
        break;
      }
      case 'wall': {
        const dp = Math.min(1, p / 0.5), hy = f.y1 - 16 * (1 - dp * dp);
        if (p < 0.5) {
          glow(g, f.x1, hy, 8, '#dfe8ff', 0.6);
          g.fillStyle = 'rgba(238,243,251,0.92)'; g.fillRect(f.x1 - 5, hy - 4, 10, 8);
          g.fillStyle = '#c9d6ea'; g.fillRect(f.x1 - 5, hy - 1, 10, 1); g.fillRect(f.x1 - 5, hy + 2, 10, 1);
        } else {
          const e = (p - 0.5) / 0.5;
          g.globalAlpha = 1 - e; g.strokeStyle = '#ffffff'; g.lineWidth = 2 * (1 - e) + 0.6; g.strokeRect(f.x1 - 5 - e * 6, f.y1 - 4 - e * 4, 10 + e * 12, 8 + e * 8);
        }
        break;
      }
      case 'seal': {
        const dp = Math.min(1, p / 0.45), hy = f.y1 - 22 * (1 - dp * dp);
        if (p < 0.45) {
          glow(g, f.x1, hy, 9, f.col, 0.6);
          g.fillStyle = f.col; g.beginPath(); g.arc(f.x1, hy, 5, 0, TAU); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.2; g.stroke();
          g.strokeStyle = '#e0475a'; g.lineWidth = 1.4; line(g, f.x1 - 3, hy - 3, f.x1 + 3, hy + 3);
        } else {
          const e = (p - 0.45) / 0.55, s = 7 * (1 - e) + 1;
          g.globalAlpha = 1 - e; g.strokeStyle = f.col; g.lineWidth = 3 * (1 - e) + 1; g.beginPath(); g.arc(f.x1, f.y1, 3 + f.n * e, 0, TAU); g.stroke();
          g.strokeStyle = '#ffffff'; g.lineWidth = 2 * (1 - e) + 0.5; line(g, f.x1 - s, f.y1 - s, f.x1 + s, f.y1 + s); line(g, f.x1 - s, f.y1 + s, f.x1 + s, f.y1 - s);
        }
        break;
      }
      // land: draws nothing, it waits for the falling unit and then lands (see impact)
    }
    g.globalAlpha = 1;
    if (f.t >= f.d) impact(v, f);
  }
  v.fx = v.fx.filter(f => f.t < f.d);
  for (const r of v.rings) {
    r.life -= dt;
    const t = 1 - Math.max(0, r.life) / r.max, e = 1 - (1 - t) * (1 - t);
    g.globalAlpha = Math.max(0, 1 - t); g.strokeStyle = r.col; g.lineWidth = r.w;
    g.beginPath(); g.arc(r.x, r.y, Math.max(0.5, r.r0 + (r.r1 - r.r0) * e), 0, TAU); g.stroke();
  }
  v.rings = v.rings.filter(r => r.life > 0);
  for (const s of v.shards) {
    s.life -= dt; s.vy += 300 * dt; s.vx *= 1 - Math.min(1, dt * 1.5); s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
    const k = Math.max(0, s.life / s.max), sc = 0.6 + 0.4 * k;
    g.globalAlpha = Math.min(1, k * 2.5);
    g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.scale(sc, sc);
    g.drawImage(s.spr, s.sx, s.sy, s.sw, s.sh, -s.sw / 2, -s.sh / 2, s.sw, s.sh);
    g.restore();
  }
  g.globalAlpha = 1;
  v.shards = v.shards.filter(s => s.life > 0);
  for (const p of v.parts) {
    p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    g.globalAlpha = Math.max(0, Math.min(1, (p.life / p.max) * 2));
    if (p.line) { g.strokeStyle = p.col; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); g.stroke(); }
    else { g.fillStyle = p.col; g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size); }
  }
  v.parts = v.parts.filter(p => p.life > 0);
  drawLoot(g, v, dt);
  for (const f of v.floats) {
    f.life -= dt; f.y += f.vy * dt; f.vy *= 0.94;
    g.globalAlpha = Math.max(0, Math.min(1, f.life / (f.max * 0.4)));
    // strong hits start big and snap down to size
    const age = f.max - f.life, pk = f.pop > 0 && age < 0.1 ? 1 + f.pop * (1 - age / 0.1) : 1, size = f.size * pk;
    if (f.kr) label(g, f.x, f.y, f.txt, f.col, size);
    else {
      const x = Math.round(f.x - (textWidth(f.txt) * size) / 2), y = Math.round(f.y - (pk - 1) * 3);
      pixelText(g, f.txt, x + 1, y + 1, '#22151d', size); pixelText(g, f.txt, x, y, f.col, size);
    }
  }
  v.floats = v.floats.filter(f => f.life > 0);
  g.globalAlpha = 1;
}
/** Coins: a short hop, then a quickening flight into the counter. Each landing ticks and bumps the counter. */
function drawLoot(g: Ctx, v: View, dt: number): void {
  for (const c of v.loot) {
    c.t += dt;
    if (c.t < 0) continue;
    const tgt = c.gem ? v.coinAt : v.goldAt;
    if (c.t < 0.3 || !tgt) {
      c.vy += 320 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      if (!tgt && c.t > 0.7) c.done = true;
    } else {
      const k = Math.min(1, (c.t - 0.3) / 0.35), a = Math.min(1, dt * (4 + 26 * (1 - Math.pow(1 - k, 3))));
      c.x += (tgt.x - c.x) * a; c.y += (tgt.y - c.y) * a;
      if (Math.hypot(tgt.x - c.x, tgt.y - c.y) < 4 || c.t > 1.6) {
        c.done = true;
        if (c.gem) v.coinBump = 0.25; else v.goldBump = 0.25;
        sfx('coin', c.gem ? 1 : 0);
      }
    }
    const x = Math.round(c.x), y = Math.round(c.y);
    if (c.gem) {
      g.fillStyle = '#2f7a6c'; g.fillRect(x - 1, y - 2, 3, 5); g.fillRect(x - 2, y - 1, 5, 3);
      g.fillStyle = '#7fdcca'; g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = '#ffffff'; g.fillRect(x, y - 1, 1, 1);
    } else {
      const wd = [3, 2, 1, 2][Math.floor(c.t * 18) % 4];
      g.fillStyle = '#9a6a24'; g.fillRect(x - Math.floor(wd / 2) - 1, y - 2, wd + 2, 4);
      g.fillStyle = '#f1cf8b'; g.fillRect(x - Math.floor(wd / 2), y - 1, wd, 2); g.fillStyle = '#fff3c4'; g.fillRect(x - Math.floor(wd / 2), y - 1, 1, 1);
    }
  }
  v.loot = v.loot.filter(c => !c.done);
}

function drawBoss(g: Ctx, sim: Sim, v: View, dt: number): void {
  if (v.comboPop > 0) v.comboPop -= dt;
  if (sim.combo >= 5) {
    // the streak climbs the tier colours, and a bar under it shows how long it lasts without another kill
    const col = comboCol(sim.combo), bw = 26;
    label(g, 152, 35, sim.combo + ' 콤보', col, 6 + (v.comboPop > 0 ? 3 * Math.min(1, v.comboPop / 0.18) : 0), 'right');
    g.fillStyle = 'rgba(34,21,29,0.75)'; g.fillRect(152 - bw, 38, bw, 2);
    g.fillStyle = col; g.fillRect(152 - bw, 38, Math.round(bw * Math.max(0, Math.min(1, sim.comboT / 1.4))), 2);
  }
  const b = sim.enemies.find(e => e.def.boss);
  if (!b) return;
  const x = 36, w = 116, y = 6, f = Math.max(0, b.hp / b.max), fill = Math.round(w * f);
  v.bossTrail = v.bossTrail < f ? f : Math.max(f, v.bossTrail - dt * 0.5);
  g.fillStyle = f < 0.2 && Math.sin(v.t * 10) > 0 ? '#ffe066' : '#22151d'; g.fillRect(x - 1, y - 1, w + 2, 7);
  g.fillStyle = '#5a1626'; g.fillRect(x, y, w, 5);
  g.fillStyle = '#ffe0a8'; g.fillRect(x, y, Math.round(w * v.bossTrail), 5);
  g.fillStyle = '#ff5a6a'; g.fillRect(x, y, fill, 5);
  g.fillStyle = '#ffb0b8'; g.fillRect(x, y, fill, 1);
  label(g, x + w / 2, y + 15, b.def.name, '#ffffff', 7);
  if (b.def.triggers.length && sim.enemies.some(e => b.def.triggers.includes(e.def.kind))) label(g, x + w / 2, y + 23, b.def.trigText, '#ffd0a0', 5);
}

/** Anatomy map: where the board sits in the airway. */
function drawMap(g: Ctx, v: View, L: Layout): void {
  const z = v.zone, mx = L.mx, my = L.my, M = mapOf(v.stage);
  g.drawImage(mapSprite(z, v.stage), mx, my);
  M.labels.forEach((lab, i) => label(g, mx + lab.x, my + lab.y, lab.t, i === z ? '#f1cf8b' : 'rgba(255,255,255,0.6)', 5, lab.a));
  const a = M.anchor[z], ph = (v.t * 1.4) % 1;
  g.globalAlpha = 1 - ph; g.strokeStyle = '#7fdcca'; g.lineWidth = 1; g.beginPath(); g.arc(mx + a[0], my + a[1], 2 + ph * 6, 0, TAU); g.stroke();
  g.globalAlpha = 1; g.fillStyle = '#7fdcca'; g.fillRect(mx + a[0] - 1, my + a[1] - 1, 3, 3); g.fillStyle = '#ffffff'; g.fillRect(mx + a[0], my + a[1], 1, 1);
  const x0 = mx + a[0], y0 = my + a[1], x1 = L.ox + PX0, y1 = L.oy + 15, n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
  g.fillStyle = 'rgba(127,220,202,0.75)';
  for (let k = 0; k < n; k++) { const t = (k + ((v.t * 1.2) % 1)) / n; if (t < 0.08) continue; g.fillRect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), 1, 1); }
}

function grow(t: number): number { return t <= 0 ? 0 : t < 0.14 ? (t / 0.14) * 1.25 : t < 0.26 ? 1.25 - ((t - 0.14) / 0.12) * 0.25 : 1; }
function big(g: Ctx, spr: HTMLCanvasElement, x: number, y: number, k: number): void { if (k > 0) g.drawImage(spr, x - (spr.width * k) / 2, y - (spr.height * k) / 2, spr.width * k, spr.height * k); }
function along(pts: number[][], p: number): number[] {
  let total = 0;
  const seg: number[] = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
  let want = Math.max(0, Math.min(1, p)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i]) { const t = seg[i] ? want / seg[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, i]; }
    want -= seg[i];
  }
  const last = pts[pts.length - 1];
  return [last[0], last[1], seg.length - 1];
}

/** Short cut-ins: run start (the route, then the enemies and a defender speak), zone change, boss entrance. */
function drawIntro(g: Ctx, v: View, L: Layout, real: number): void {
  const it = v.intro;
  if (!it) return;
  if (it.kind === 'mythic') { mythicCut(g, v, L, it, real); return; }
  it.t += real;
  const t = it.t, cx = L.vw / 2, f = Math.floor(v.t * 4) % 2, S = stageOf(v.stage), M = mapOf(v.stage);
  const k = L.vw >= MAP_W * 2 + 20 && L.vh >= MAP_H * 2 + 150 ? 2 : 1, mw = MAP_W * k, mh = MAP_H * k, mx = Math.round(cx - mw / 2);
  if (it.kind === 'run') {
    const dim = t < 1.5 ? 0.88 : t < 2.7 ? 0.88 - ((t - 1.5) / 1.2) * 0.5 : Math.max(0, 0.38 * (1 - (t - 2.7) / 0.7));
    g.fillStyle = 'rgba(16,12,26,' + dim.toFixed(3) + ')'; g.fillRect(0, 0, L.vw, L.vh);
    if (t < 1.65) {
      const my = Math.round(L.vh * 0.4 - mh / 2), prog = Math.min(1, t / 1.15), pos = along(M.path, prog);
      g.globalAlpha = t > 1.4 ? Math.max(0, 1 - (t - 1.4) / 0.25) : Math.min(1, t * 6);
      label(g, cx, my - 12 * k, S.intro.title, '#f1cf8b', 9 * (k > 1 ? 1.4 : 1));
      g.drawImage(mapSprite(4, v.stage), mx, my, mw, mh);
      g.strokeStyle = '#7fdcca'; g.lineWidth = k; g.lineJoin = 'round'; g.beginPath(); g.moveTo(mx + M.path[0][0] * k, my + M.path[0][1] * k);
      for (let i = 1; i <= pos[2]; i++) g.lineTo(mx + M.path[i][0] * k, my + M.path[i][1] * k);
      g.lineTo(mx + pos[0] * k, my + pos[1] * k); g.stroke();
      g.fillStyle = '#ffffff'; g.fillRect(Math.round(mx + pos[0] * k) - k, Math.round(my + pos[1] * k) - k, 2 * k + 1, 2 * k + 1);
      g.strokeStyle = '#ffffff'; g.lineWidth = 1; g.beginPath(); g.arc(mx + pos[0] * k, my + pos[1] * k, 3 * k + ((t * 5) % 1) * 4, 0, TAU); g.stroke();
      const th = M.th;
      M.labels.forEach((lab, i) => { if (prog >= th[i]) label(g, mx + lab.x * k, my + lab.y * k, lab.t, '#ffffff', 5 * k + Math.max(0, 3 - (prog - th[i]) * 30), lab.a); });
      label(g, cx, my + mh + 12 * k, S.intro.sub, '#ffffff', 6 * (k > 1 ? 1.4 : 1));
      g.globalAlpha = 1;
    } else {
      const bx = L.ox + 90, by = L.oy + 104, e1 = t - 1.7, e2 = t - 2.1, e3 = t - 2.6;
      g.globalAlpha = t > it.d - 0.25 ? Math.max(0, (it.d - t) / 0.25) : 1;
      const [c1, c2, c3] = S.intro.cast, [l1, l2, l3] = S.intro.lines;
      big(g, enemySprite(c1, ENEMY[c1].r, f), bx - 40, by - 26, 3 * grow(e1));
      big(g, enemySprite(c2, ENEMY[c2].r, f), bx + 40, by - 34, 3 * grow(e2));
      big(g, unitSprite(c3, f), bx, by + 34, 3 * grow(e3));
      if (e1 > 0.14) bubble(g, 2, L.vw - 2, bx - 40, by - 52, l1, 6.5);
      if (e2 > 0.14) bubble(g, 2, L.vw - 2, bx + 40, by - 60, l2, 6.5);
      if (e3 > 0.14) bubble(g, 2, L.vw - 2, bx, by + 2, l3, 6.5);
      g.globalAlpha = 1;
    }
    if (t < it.d - 0.4) label(g, cx, L.vh - L.bottom - 6, '눌러서 건너뛰기', 'rgba(255,255,255,0.65)', 5);
  } else if (it.kind === 'zone') {
    const a = Math.min(1, t * 5) * (t > it.d - 0.3 ? Math.max(0, (it.d - t) / 0.3) : 1), my = Math.round(L.vh * 0.36 - mh / 2), zn = S.zones[it.z], an = M.anchor[it.z];
    g.fillStyle = 'rgba(16,12,26,' + (0.8 * a).toFixed(3) + ')'; g.fillRect(0, 0, L.vw, L.vh);
    g.globalAlpha = a;
    label(g, cx, my - 10 * k, zn.name, '#f1cf8b', 13 * (k > 1 ? 1.3 : 1));
    g.drawImage(mapSprite(it.z, v.stage), mx, my, mw, mh);
    g.strokeStyle = '#7fdcca'; g.lineWidth = 1.5; g.beginPath(); g.arc(mx + an[0] * k, my + an[1] * k, 4 * k + ((t * 3) % 1) * 8, 0, TAU); g.stroke();
    label(g, cx, my + mh + 12 * k, zn.line, '#ffffff', 6.5 * (k > 1 ? 1.3 : 1));
    if (it.id) {
      const e = ENEMY[it.id], ey = my + mh + 12 * k + 44;
      big(g, enemySprite(it.id, e.r, f), cx, ey, 3 * grow(t - 0.45));
      if (t > 0.6) bubble(g, 2, L.vw - 2, cx, ey - 22, QUIPS[it.id] || '', 6.5);
    }
    g.globalAlpha = 1;
  } else {
    const def = ENEMY[it.id], h = 78, y0 = Math.round(L.oy + 110 - h / 2), inn = Math.min(1, t / 0.18), a = inn * (t > it.d - 0.2 ? Math.max(0, (it.d - t) / 0.2) : 1);
    g.fillStyle = 'rgba(18,8,16,' + (0.82 * a).toFixed(3) + ')'; g.fillRect(0, y0, L.vw, h);
    g.fillStyle = 'rgba(255,90,106,' + a.toFixed(3) + ')';
    for (let x = -12 + ((t * 40) % 12); x < L.vw; x += 12) { g.fillRect(x, y0, 6, 2); g.fillRect(x + 3, y0 + h - 2, 6, 2); }
    const sx = cx - 44 + (1 - inn) * 140;
    g.globalAlpha = a;
    big(g, enemySprite(it.id, def.r, f), sx, y0 + h / 2 + 6, 2 * (1 + 0.04 * Math.sin(t * 22)));
    label(g, cx + 34, y0 + 36, def.name, '#ff8f84', 12);
    label(g, cx + 34, y0 + 50, '제한 시간 안에 잡아라', '#ffffff', 5.5);
    if (t > 0.3) bubble(g, 2, L.vw - 2, sx, y0 + 12, QUIPS[it.id] || '', 6);
    g.globalAlpha = 1;
  }
  if (it.t >= it.d) v.intro = null;
}

/** Mythic summon: the three ingredients fly together, flash, and the mythic unit is revealed with the relation it stands for. */
function mythicCut(g: Ctx, v: View, L: Layout, it: Intro, real: number): void {
  it.t += real;
  const t = it.t, d = it.d, u = UNIT[it.id], r = ALL_RECIPES.find(x => x.id === it.id), cx = L.vw / 2, cy = Math.round(L.vh * 0.44), f = Math.floor(t * 4) % 2;
  const a = Math.min(1, t / 0.15) * (t > d - 0.3 ? Math.max(0, (d - t) / 0.3) : 1), big = Math.max(L.vw, L.vh);
  g.fillStyle = 'rgba(14,6,22,' + (0.86 * a).toFixed(3) + ')'; g.fillRect(0, 0, L.vw, L.vh);
  g.save();
  g.globalAlpha = a;
  rays(g, cx, cy - 10, 16, big * 0.7, t * 0.5, [hue(t * 90), '#fff3c4', hue(t * 90 + 120)], 0.3);
  const needs = r ? r.needs : [], from = it.from || [];
  if (t < 0.62) {
    const k = Math.min(1, t / 0.55), e = k * k * (3 - 2 * k);
    needs.forEach((id, i) => {
      const s = from[i] ? [L.ox + from[i][0], L.oy + from[i][1] + 9] : [cx + Math.cos(i * 2.09) * 80, cy + Math.sin(i * 2.09) * 80];
      const an = (i / Math.max(1, needs.length)) * TAU + e * 4, rad = (1 - e) * 46, tx = cx + Math.cos(an) * rad, ty = cy + 8 + Math.sin(an) * rad;
      const x = s[0] + (tx - s[0]) * e, y = s[1] + (ty - s[1]) * e;
      glow(g, x, y - 10, 14, TIER_COLOR[UNIT[id].tier], 0.7);
      drawUnit(g, id, f, x, y, 2, 2, e * 0.7, -1, v.skins[id] || '');
    });
  } else {
    const k = t - 0.62, fl = Math.max(0, 1 - k / 0.3);
    glow(g, cx, cy - 14, 70, hue(t * 90), 0.55);
    for (let i = 0; i < 2; i++) {
      const rk = (k - i * 0.12) / 0.6;
      if (rk > 0 && rk < 1) { g.globalAlpha = a * (1 - rk); g.strokeStyle = i ? '#ffffff' : hue(t * 90); g.lineWidth = 3 * (1 - rk) + 1; g.beginPath(); g.arc(cx, cy - 14, 8 + rk * big * 0.4, 0, TAU); g.stroke(); }
    }
    g.globalAlpha = a;
    for (let i = 0; i < 10; i++) { const an = t * 1.8 + (i / 10) * TAU, rr = 34 + Math.sin(t * 3 + i) * 4; sparkle(g, cx + Math.cos(an) * rr * 1.3, cy - 16 + Math.sin(an) * rr * 0.6, 1.5 + (i % 3), i % 2 ? '#ffffff' : hue(t * 90 + i * 36)); }
    const S = 3.4 * grow(k * 1.1) + Math.sin(t * 3) * 0.06;
    drawUnit(g, it.id, f, cx, cy + 20, S, S, fl, -1, v.skins[it.id] || '');
    label(g, cx, cy - 58, '신화 소환', hue(t * 90 + 30), 8);
    label(g, cx, cy + 36, u.name, '#ffffff', u.name.length > 8 ? 11 : 14);
    if (r) label(g, cx, cy + 50, r.link, '#ffd6e4', 6);
    if (fl > 0) { g.globalAlpha = fl * 0.9; g.fillStyle = '#ffffff'; g.fillRect(0, 0, L.vw, L.vh); }
  }
  g.restore();
  if (t > 0.9 && t < d - 0.3) label(g, cx, L.vh - L.bottom - 6, '눌러서 계속', 'rgba(255,255,255,0.6)', 5);
  if (t >= d) { v.intro = null; v.flash = 0.35; v.flashCol = '#ffb8cf'; v.shake = 7; }
}

/** dt is game time (0 while frozen), real is wall time, used for intros. */
export function draw(g: Ctx, sim: Sim | null, v: View, dt: number, real: number, L: Layout): void {
  v.t += dt > 0 ? dt : real * 0.35;
  if (v.goldBump > 0) v.goldBump -= dt;
  if (v.coinBump > 0) v.coinBump -= dt;
  const key = v.stage + ':' + v.zone + ':' + L.vw + 'x' + L.vh + ':' + L.ox + ',' + L.oy;
  if (!v.scene || v.sceneKey !== key) { v.scene = buildScene(v.stage, v.zone, L); v.sceneKey = key; }
  g.setTransform(L.s, 0, 0, L.s, 0, 0);
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#1d1a2c'; g.fillRect(0, 0, L.vw, L.vh);
  g.save();
  if (v.shake > 0.05) {
    g.translate(Math.round((Math.random() - 0.5) * 2 * v.shake), Math.round((Math.random() - 0.5) * 2 * v.shake));
    v.shake = Math.max(0, v.shake - dt * 22 - (dt > 0 ? 0 : real * 22));
  }
  g.drawImage(v.scene, 0, 0);
  if (!v.motes.length) for (let i = 0; i < 26; i++) v.motes.push({ x: Math.random() * L.vw, y: Math.random() * L.vh, v: 4 + Math.random() * 9 });
  g.fillStyle = 'rgba(255,255,255,0.3)';
  for (const m of v.motes) { m.y += m.v * dt; if (m.y > L.vh) { m.y = -2; m.x = Math.random() * L.vw; } g.fillRect(Math.round(m.x + Math.sin(m.y * 0.05) * 3), Math.round(m.y), 1, 1); }
  drawMap(g, v, L);
  g.translate(L.ox, L.oy);
  lumenAnim(g, v);
  if (sim) { drawCells(g, sim, v, dt); drawEnemies(g, sim, v, dt, 2 - L.ox, L.vw - L.ox - 2); }
  drawFx(g, v, dt);
  if (sim) { drawBoss(g, sim, v, dt); drawDrag(g, sim, v); }
  g.restore();
  if (sim && !sim.over) {
    const ratio = sim.enemies.length / capOf(sim);
    if (ratio > 0.6) {
      const a = Math.min(1, (ratio - 0.6) / 0.4) * (0.34 + 0.16 * Math.sin(v.t * 7)), d = 14;
      const edge = (x0: number, y0: number, x1: number, y1: number, x: number, y: number, w: number, h: number): void => {
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, 'rgba(255,40,60,' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,40,60,0)');
        g.fillStyle = gr; g.fillRect(x, y, w, h);
      };
      edge(0, 0, 0, d, 0, 0, L.vw, d); edge(0, L.vh, 0, L.vh - d, 0, L.vh - d, L.vw, d);
      edge(0, 0, d, 0, 0, 0, d, L.vh); edge(L.vw, 0, L.vw - d, 0, L.vw - d, 0, d, L.vh);
    }
  }
  if (v.flash > 0) { g.globalAlpha = Math.min(0.55, v.flash * 2); g.fillStyle = v.flashCol; g.fillRect(0, 0, L.vw, L.vh); g.globalAlpha = 1; v.flash -= dt > 0 ? dt : real; }
  drawIntro(g, v, L, real);
}
