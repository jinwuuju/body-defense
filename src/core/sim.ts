// Pure game simulation (no DOM). The view reads state and drains sim.events for effects.
// Stage rules (prevention, buffs, boss skills, complications, the manual skill) come from StageData, so one engine runs every stage.
import { BRIEFS } from '../data/desk';
import { ENEMY, FLOW, GACHA, TIER_SELL, TUNE, UNIT, poolOf, stageOf, type EnemyDef, type Kind, type Recipe, type StageData, type UnitDef } from '../data/defs';
import type { BuffRule } from '../data/kit';

export const W = 180, H = 196;
export const COLS = 5, ROWS = 4, CELL = 24, GX = 30, GY = 62;
export const PX0 = 16, PY0 = 48, PX1 = 164, PY1 = 172;
export const PW = PX1 - PX0, PH = PY1 - PY0, LOOP = 2 * (PW + PH);
export const BASE_CAP = 50;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ev = { t: string; [k: string]: any };
/** age: seconds on the board while the game runs (a vaccine needs time, a controller works by steady use). Moving keeps it; selling or merging starts over. */
export interface Cell { id: string; n: number; cds: number[]; age: number; }
export interface Enemy {
  uid: number; def: EnemyDef; hp: number; max: number; s: number; x: number; y: number;
  slowT: number; slowAmt: number; markT: number; flash: number; skillT: number; skill2T: number;
  label: string; cardId: string; age: number;
}
export type UpFam = 'struct' | 'immune' | 'med';
export interface Sim {
  /** stage being played and its data */ stage: string; st: StageData;
  rnd: () => number; t: number; wave: number; waveT: number; waveDur: number;
  queue: { id: string; at: number; label: string; cardId: string }[];
  cells: (Cell | null)[]; enemies: Enemy[];
  gold: number; coins: number; summons: number; up: Record<UpFam, number>;
  capPenalty: number; over: number; overWhy: string; kills: number; combo: number; comboT: number; bestCombo: number;
  misuse: number; misuseTotal: number; abxCd: number; bossBuff: number; bossAlive: boolean; graceT: number; complication: number;
  events: Ev[]; pendingWrong: { cardId: string; key: string }[]; need: string; needBoss: string; streak: number; uid: number;
  deskOk: number; deskAll: number; blocked: number;
  /** equipped skin bonuses per unit id (fractions) and a team-wide damage bonus */
  mods: Record<string, { dmg: number; spd: number }>; allDmg: number;
  /** damage dealt per unit id (overkill not counted), total, mythics crafted and the wave of the first one */
  dmgBy: Record<string, number>; dmgTotal: number; mythics: number; firstMythic: number;
}
export interface SimOpts { mods?: Record<string, { dmg: number; spd: number }>; allDmg?: number; stage?: string; }
/** Per-tick context: buffs whose unit is on the board and the enemy kinds on the field. */
interface Ctx { buffs: BuffRule[]; kinds: Set<Kind>; }

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newSim(seed: number, opts: SimOpts = {}): Sim {
  const st = stageOf(opts.stage || 'airway');
  return {
    stage: st.id, st, rnd: rng(seed), t: 0, wave: 0, waveT: 0, waveDur: 0, queue: [],
    cells: new Array<Cell | null>(COLS * ROWS).fill(null), enemies: [],
    gold: 120, coins: 2, summons: 0, up: { struct: 0, immune: 0, med: 0 },
    capPenalty: 0, over: 0, overWhy: '', kills: 0, combo: 0, comboT: 0, bestCombo: 0,
    misuse: 0, misuseTotal: 0, abxCd: 0, bossBuff: 1, bossAlive: false, graceT: 0, complication: 0,
    events: [], pendingWrong: [], need: '', needBoss: '', streak: 0, uid: 1,
    deskOk: 0, deskAll: 0, blocked: 0,
    mods: opts.mods || {}, allDmg: opts.allDmg || 0, dmgBy: {}, dmgTotal: 0, mythics: 0, firstMythic: 0,
  };
}

export function pathPos(s: number): { x: number; y: number } {
  let d = ((s % LOOP) + LOOP) % LOOP;
  if (d < PW) return { x: PX0 + d, y: PY0 };
  d -= PW; if (d < PH) return { x: PX1, y: PY0 + d };
  d -= PH; if (d < PW) return { x: PX1 - d, y: PY1 };
  d -= PW; return { x: PX0, y: PY1 - d };
}
export function cellCenter(i: number): { x: number; y: number } {
  return { x: GX + (i % COLS) * CELL + CELL / 2, y: GY + Math.floor(i / COLS) * CELL + CELL / 2 };
}
export function cellAt(x: number, y: number): number {
  const c = Math.floor((x - GX) / CELL), r = Math.floor((y - GY) / CELL);
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c;
}
export function count(sim: Sim, id: string): number { let n = 0; for (const c of sim.cells) if (c && c.id === id) n += c.n; return n; }
export function capOf(sim: Sim): number { return BASE_CAP + (sim.st.capUnit ? 5 * Math.min(3, count(sim, sim.st.capUnit)) : 0) - sim.capPenalty; }
export function summonCost(sim: Sim): number { return Math.min(TUNE.sumMax, 20 + TUNE.sumStep * sim.summons); }
export function upCost(lv: number): number { return 40 + 35 * lv; }
export function odds(wave: number): number[] {
  const l = (0.012 + 0.0015 * wave) * TUNE.odds, e = (0.07 + 0.006 * wave) * TUNE.odds, r = 0.26 + 0.004 * wave;
  return [1 - l - e - r, r, e, l];
}
export function mul(u: UnitDef, e: Enemy): number { const m = u.mult[e.def.kind]; return m === undefined ? u.def : m; }
/** Every unit attacks everything; the matchup decides how often it lands. A good match (1 and up) always lands, a weak one is dodged now and then,
 *  and one that does not work on that enemy (0: antibiotics on a virus) is dodged most of the time, by bosses even more (docs/GUIDE.md §15). */
export function hitChance(m: number, e: Enemy): number { return m >= 1 ? 1 : m > 0 ? 0.5 + 0.5 * m : TUNE.offHit * (e.def.boss ? 0.5 : 1); }
/** Damage multiplier when a shot lands: weak matches keep their old average (m / chance); ones that do not work only graze. */
export function landMul(m: number, h: number): number { return m >= 1 ? m : m > 0 ? m / h : TUNE.offDmg; }
/** Strength of a steady-use unit (inhaled controller): half when placed, full after `steady` seconds on the board. Other units 1. */
export function steadyOf(sim: Sim, id: string): number {
  const s = UNIT[id] ? UNIT[id].steady : 0;
  if (!s) return 1;
  let a = 0;
  for (const c of sim.cells) if (c && c.id === id && c.age > a) a = c.age;
  return 0.5 + 0.5 * Math.min(1, a / s);
}
function upOf(sim: Sim, u: UnitDef): number { return u.fam === 'prevent' ? 0 : sim.up[u.fam]; }
function mk(id: string): Cell { return { id, n: 1, cds: [0.2, 0.45, 0.7], age: 0 }; }
function pick(sim: Sim, tier: number): string { const p = poolOf(sim.st)[tier]; return p[Math.floor(sim.rnd() * p.length)]; }
function rollTier(sim: Sim): number {
  if (sim.summons < 4) return 0; // the first few summons are always basic attackers
  const o = odds(Math.max(1, sim.wave)); let x = sim.rnd();
  for (let i = 3; i > 0; i--) { if (x < o[i]) return i; x -= o[i]; }
  return 0;
}

export function place(sim: Sim, id: string, prefer = -1): number {
  if (prefer >= 0 && !sim.cells[prefer]) { sim.cells[prefer] = mk(id); return prefer; }
  for (let i = 0; i < sim.cells.length; i++) { const c = sim.cells[i]; if (c && c.id === id && c.n < 3) { c.n++; return i; } }
  const empty: number[] = [];
  sim.cells.forEach((c, i) => { if (!c) empty.push(i); });
  if (!empty.length) return -1;
  const i = empty[Math.floor(sim.rnd() * empty.length)];
  sim.cells[i] = mk(id);
  return i;
}
export function summon(sim: Sim): number {
  const cost = summonCost(sim);
  if (sim.over || sim.gold < cost) return -1;
  const tier = rollTier(sim), id = pick(sim, tier), i = place(sim, id);
  if (i < 0) return -2;
  sim.gold -= cost; sim.summons++;
  sim.events.push({ t: 'summon', cell: i, id, tier });
  return i;
}
export function merge(sim: Sim, i: number): boolean {
  const c = sim.cells[i];
  if (!c || c.n < 3 || UNIT[c.id].tier >= 3) return false;
  const tier = UNIT[c.id].tier + 1, id = pick(sim, tier);
  sim.cells[i] = mk(id);
  sim.events.push({ t: 'merge', cell: i, id, tier });
  return true;
}
export function sell(sim: Sim, i: number): boolean {
  const c = sim.cells[i]; if (!c) return false;
  sim.gold += TIER_SELL[UNIT[c.id].tier];
  c.n--; if (c.n <= 0) sim.cells[i] = null;
  sim.events.push({ t: 'sell', cell: i });
  return true;
}
export function move(sim: Sim, a: number, b: number): void {
  const ca = sim.cells[a], cb = sim.cells[b];
  if (!ca || a === b) return;
  if (cb && cb.id === ca.id && cb.n + ca.n <= 3) { cb.n += ca.n; sim.cells[a] = null; }
  else { sim.cells[a] = cb; sim.cells[b] = ca; }
  sim.events.push({ t: 'move', cell: b });
}
/** Cells to take one unit from for each entry of the recipe, or null when something is missing. Singles go first so slots free up. */
function craftPlan(sim: Sim, r: Recipe): number[] | null {
  const ns = sim.cells.map(c => (c ? c.n : 0)), plan: number[] = [];
  for (const id of r.needs) {
    let best = -1;
    sim.cells.forEach((c, i) => { if (c && c.id === id && ns[i] > 0 && (best < 0 || ns[i] < ns[best])) best = i; });
    if (best < 0) return null;
    ns[best]--; plan.push(best);
  }
  const room = ns.some((n, i) => n === 0 || (sim.cells[i]!.id === r.id && n < 3));
  return room ? plan : null;
}

export function canCraft(sim: Sim, r: Recipe): boolean { return craftPlan(sim, r) !== null; }

export function craft(sim: Sim, rid: string): number {
  const r = sim.st.recipes.find(x => x.id === rid), plan = r ? craftPlan(sim, r) : null;
  if (!r || !plan) return -1;
  let slot = -1;
  const from: number[][] = [];
  for (const i of plan) {
    const c = sim.cells[i]!, p = cellCenter(i);
    from.push([p.x, p.y]);
    c.n--; if (c.n <= 0) { sim.cells[i] = null; if (slot < 0) slot = i; }
  }
  const at = place(sim, r.id, slot);
  sim.mythics++; if (!sim.firstMythic) sim.firstMythic = Math.max(1, sim.wave);
  sim.events.push({ t: 'mythic', cell: at, id: r.id, tier: 4, from });
  return at;
}
export function upgrade(sim: Sim, fam: UpFam): boolean {
  const lv = sim.up[fam], cost = upCost(lv);
  if (lv >= 9 || sim.gold < cost) return false;
  sim.gold -= cost; sim.up[fam]++;
  sim.events.push({ t: 'upgrade', fam });
  return true;
}
/** Gacha roll for one tier at the odds in GACHA. Coins are paid either way; a miss gives nothing. */
export function gamble(sim: Sim, tier: number): { ok: boolean; id: string; placed: boolean } {
  const o = GACHA.find(x => x.tier === tier);
  if (!o || sim.over || sim.coins < o.cost) return { ok: false, id: '', placed: false };
  sim.coins -= o.cost;
  if (sim.rnd() >= o.p) { sim.events.push({ t: 'gamble', tier, ok: false }); return { ok: false, id: '', placed: false }; }
  const id = pick(sim, tier), cell = place(sim, id);
  if (cell < 0) sim.gold += TIER_SELL[tier] * 2; else sim.events.push({ t: 'summon', cell, id, tier, gift: true });
  sim.events.push({ t: 'gamble', tier, ok: true, id, placed: cell >= 0 });
  return { ok: true, id, placed: cell >= 0 };
}
/** Enemy health at wave w. After TUNE.late (wave 10) health grows faster by lateGrow per wave, so the first ten waves stay as they were. */
export function hpScale(w: number): number { return TUNE.hp * Math.pow(TUNE.grow, Math.max(0, w - 1)) * Math.pow(TUNE.lateGrow, Math.max(0, w - TUNE.late)); }
export function spawn(sim: Sim, id: string, label = '', cardId = '', s = 0): Enemy | null {
  const def = ENEMY[id];
  const b = sim.st.block;
  if (b && s === 0 && !def.boss && !def.elite && !b.skip.includes(def.kind) && (!b.only.length || b.only.includes(def.kind))) {
    const block = Math.min(b.max, b.per * count(sim, b.unit));
    if (block > 0 && sim.rnd() < block) { sim.blocked++; sim.gold += 1; sim.events.push({ t: 'block', x: PX0, y: PY0 }); return null; }
  }
  const max = Math.round(def.hp * (def.boss ? TUNE.boss * (sim.wave > TUNE.late ? TUNE.lateBoss : 1) : hpScale(sim.wave)));
  const p = pathPos(s);
  const e: Enemy = { uid: sim.uid++, def, hp: max, max, s, x: p.x, y: p.y, slowT: 0, slowAmt: 0, markT: 0, flash: 0, skillT: 0, skill2T: 0, label, cardId, age: 0 };
  sim.enemies.push(e);
  sim.events.push({ t: 'spawn', id, uid: e.uid, x: p.x, y: p.y, boss: def.boss });
  return e;
}

export function startWave(sim: Sim): void {
  sim.need = ''; sim.wave++; sim.waveT = 0; sim.graceT = 0;
  const w = sim.st.waves[sim.wave - 1];
  sim.waveDur = w.time; sim.queue = [];
  const list: string[] = [], c = sim.st.comp;
  for (const [id, n0] of w.spawns) {
    const rank = ENEMY[id].elite || ENEMY[id].boss;
    const n = rank ? n0 : Math.round(n0 * TUNE.cnt * (sim.wave > TUNE.late ? TUNE.lateCnt : 1) * (c && sim.complication > 0 && sim.wave >= c.from && id === c.id ? c.mul : 1));
    for (let i = 0; i < n; i++) list.push(id);
  }
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(sim.rnd() * (i + 1)); const tmp = list[i]; list[i] = list[j]; list[j] = tmp; }
  const span = w.boss ? 30 : w.time - 7;
  list.forEach((id, i) => sim.queue.push({ id, at: 0.6 + (span * i) / Math.max(1, list.length), label: '', cardId: '' }));
  if (w.boss) sim.queue.push({ id: w.boss, at: 1.2, label: '', cardId: '' });
  for (const p of sim.pendingWrong) sim.queue.push({ id: 'wrong', at: 3 + sim.rnd() * 6, label: p.key, cardId: p.cardId });
  sim.pendingWrong = [];
  sim.queue.sort((a, b) => a.at - b.at);
  sim.bossAlive = !!w.boss;
  sim.events.push({ t: 'wave', n: sim.wave, boss: w.boss });
  if ((sim.wave - 1) % 5 === 0) sim.events.push({ t: 'zone', z: Math.floor((sim.wave - 1) / 5) });
  if (c && sim.wave === c.from) sim.events.push({ t: 'banner', bad: sim.complication > 0, text: sim.complication > 0 ? c.bad : c.good });
}
function endWave(sim: Sim): void {
  sim.graceT = 0; sim.bossBuff = 1;
  const next = sim.wave < sim.st.waves.length ? sim.st.waves[sim.wave] : null, deskTurn = !!next && !next.boss && sim.wave % 2 === 0;
  // with the desk call off, the coin a right answer used to pay comes with the wave clear: a steady gacha rhythm without a quiz
  const paid = deskTurn && !FLOW.desk, bonus = 20 + 4 * sim.wave + (paid ? TUNE.waveGold : 0), coin = paid ? TUNE.waveCoin : 0;
  sim.gold += bonus; sim.coins += coin;
  sim.events.push({ t: 'clear', n: sim.wave, bonus, coin });
  if (!next) { sim.over = 2; sim.events.push({ t: 'over', win: true }); return; }
  if (next.boss) {
    if (FLOW.brief) { sim.need = 'brief'; sim.needBoss = next.boss; }
    else { startWave(sim); supply(sim, next.boss); }
  } else if (deskTurn && FLOW.desk) sim.need = 'desk';
  else startWave(sim);
}
/** With the briefing off, the boss's key unit (what a good question used to earn) arrives as support when the boss wave starts. */
function supply(sim: Sim, boss: string): void {
  const b = BRIEFS.find(x => x.boss === boss);
  if (!TUNE.supply || !b) return;
  const i = place(sim, b.reward);
  if (i >= 0) sim.events.push({ t: 'summon', cell: i, id: b.reward, tier: UNIT[b.reward].tier, gift: true, supply: true });
  else sim.gold += 150;
}
function lose(sim: Sim, why: string): void { sim.over = 1; sim.overWhy = why; sim.events.push({ t: 'over', win: false, why }); }

/** big: the killing blow was at least three times the health left (an overkill the view celebrates). */
function die(sim: Sim, e: Enemy, big = false): void {
  sim.gold += Math.max(1, Math.round(e.def.gold * TUNE.gold)); sim.kills++; sim.combo++; sim.comboT = 1.4;
  if (sim.combo > sim.bestCombo) sim.bestCombo = sim.combo;
  if (e.def.boss) {
    sim.coins += 2; sim.bossAlive = false; sim.graceT = 0; sim.capPenalty = 0;
    const c = sim.st.comp;
    if (c && e.def.id === c.boss) sim.complication = sim.waveT > c.limit ? 1 : -1;
  }
  if (e.def.elite) sim.coins += 1; // elites (dust storm, resistant bacteria, wrong-answer monsters) pay a gacha coin
  sim.events.push({ t: 'kill', uid: e.uid, x: e.x, y: e.y, id: e.def.id, kind: e.def.kind, gold: e.def.gold, boss: e.def.boss, elite: e.def.elite, combo: sim.combo, cardId: e.cardId, r: e.def.r, big });
}
function hurt(sim: Sim, e: Enemy, raw: number, u: UnitDef | null, m: number, crit: boolean, ctx: Ctx, src = u ? u.id : ''): void {
  if (e.hp <= 0) return;
  let d = raw * m;
  if (e.markT > 0) d *= 1.4;
  for (const b of ctx.buffs) if ((!b.fam || (!!u && u.fam === b.fam)) && (!b.by || (!!u && b.by.includes(u.id))) && (!b.kind || e.def.kind === b.kind) && (!b.rank || e.def.boss || e.def.elite)) d *= b.mul;
  if (e.def.boss) { d *= sim.bossBuff; if (e.def.triggers.some(k => ctx.kinds.has(k))) d *= 0.5; }
  if (crit) d *= 2;
  d = Math.max(1, Math.round(d));
  let dealt = Math.min(d, e.hp);
  const hp0 = e.hp;
  e.hp -= d; e.flash = 0.09;
  sim.events.push({ t: 'hit', uid: e.uid, x: e.x, y: e.y, d, eff: m >= 1.5 ? 2 : m < 0.5 ? 0 : 1, crit, boss: e.def.boss, z: u ? u.tier : 3 });
  if (u && u.execute > 0 && m >= 0.5 && !e.def.boss && !e.def.elite && e.hp > 0 && e.hp / e.max < u.execute) { dealt += e.hp; e.hp = 0; sim.events.push({ t: 'eat', x: e.x, y: e.y }); }
  if (src) { sim.dmgBy[src] = (sim.dmgBy[src] || 0) + dealt; sim.dmgTotal += dealt; }
  if (e.hp <= 0) die(sim, e, d >= hp0 * 3);
}
/** One shot at one enemy. It may be dodged (hitChance); a graze on an enemy it does not work on deals offDmg and nothing else. */
function strike(sim: Sim, u: UnitDef, e: Enemy, raw: number, ctx: Ctx, x0: number, y0: number): void {
  const m = mul(u, e);
  if (e.hp <= 0) return;
  const h = hitChance(m, e);
  if (h < 1 && sim.rnd() >= h) { sim.events.push({ t: 'miss', uid: e.uid, x: e.x, y: e.y, x0, y0, off: m <= 0 }); return; }
  hurt(sim, e, raw, u, landMul(m, h), sim.rnd() < 0.1, ctx);
  if (m <= 0) return; // a graze: no slow, push or mark
  if (e.hp <= 0) return;
  if (u.slow > 0) { e.slowT = 1.6; e.slowAmt = Math.max(e.slowAmt, e.def.boss ? u.slow * 0.4 : u.slow); }
  if (u.knock > 0 && !e.def.boss) e.s = Math.max(0, e.s - (e.def.elite ? u.knock * 0.4 : u.knock));
  if (u.mark) e.markT = 4;
}
function pickTarget(sim: Sim, u: UnitDef, x: number, y: number): Enemy | null {
  let best: Enemy | null = null, bs = -1;
  const r2 = u.range * u.range;
  for (const e of sim.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - x, dy = e.y - y;
    if (dx * dx + dy * dy > r2) continue;
    const m = mul(u, e);
    // a unit with only poor matchups in range still shoots; good matchups come first
    const sc = (m > 0 ? m : TUNE.offHit * TUNE.offDmg) * 100 + (e.def.boss ? 5 : 0) + (1 - e.hp / e.max) * 10;
    if (sc > bs) { bs = sc; best = e; }
  }
  return best;
}


/** The stage's manual skill (antibiotics in stage 1, eradication in stage 2) is ready when its unit is on the board. */
export function abxReady(sim: Sim): boolean { const k = sim.st.skill; return !!k && count(sim, k.unit) > 0 && sim.abxCd <= 0 && !sim.over && sim.wave > 0 && !sim.need; }
/** Returns -1 when not ready, 0 on misuse (no target on the field), otherwise the number of enemies hit. */
export function useAbx(sim: Sim): number {
  const k = sim.st.skill;
  if (!k || !abxReady(sim)) return -1;
  sim.abxCd = 14;
  const targets = sim.enemies.filter(e => k.kinds.includes(e.def.kind) && e.hp > 0);
  if (!targets.length) {
    sim.misuse++; sim.misuseTotal++;
    sim.events.push({ t: 'abx', ok: false, misuse: sim.misuse, unit: k.unit, wrong: !!k.wrong && sim.enemies.some(e => k.wrong!.kinds.includes(e.def.kind)) });
    if (sim.misuse >= 3) { sim.misuse = 0; spawn(sim, k.resist, '', '', 1); spawn(sim, k.resist, '', '', 14); sim.events.push({ t: 'resist' }); }
    return 0;
  }
  const raw = 300 * count(sim, k.unit) * (1 + 0.2 * sim.up.med);
  sim.events.push({ t: 'abx', ok: true, n: targets.length, pts: targets.map(e => [e.x, e.y]), unit: k.unit });
  for (const e of targets) hurt(sim, e, raw, null, 1, false, { buffs: [], kinds: new Set<Kind>() }, k.unit);
  sim.enemies = sim.enemies.filter(e => e.hp > 0);
  return targets.length;
}

export function resolveDesk(sim: Sim, ok: boolean, cardId: string, key: string): void {
  if (sim.need !== 'desk') return;
  sim.deskAll++;
  if (ok) { sim.deskOk++; sim.streak++; sim.coins++; sim.gold += 20 + 5 * Math.min(5, sim.streak); }
  else { sim.streak = 0; sim.pendingWrong.push({ cardId, key }); }
  startWave(sim);
}
/** grade 2: free key unit + boss damage bonus, 1: gold, 0: nothing. Returns true when the unit was placed. */
export function resolveBrief(sim: Sim, grade: number, reward: string): boolean {
  if (sim.need !== 'brief') return false;
  let got = false;
  if (grade >= 2) {
    sim.bossBuff = 1.25;
    const i = place(sim, reward);
    if (i >= 0) { got = true; sim.events.push({ t: 'summon', cell: i, id: reward, tier: UNIT[reward].tier, gift: true }); } else sim.gold += 150;
  } else if (grade === 1) { sim.bossBuff = 1.1; sim.gold += 80; }
  startWave(sim);
  return got;
}

export function tick(sim: Sim, dt: number): void {
  if (sim.over || sim.need || sim.wave === 0) return;
  sim.t += dt; sim.waveT += dt;
  while (sim.queue.length && sim.queue[0].at <= sim.waveT) { const q = sim.queue.shift()!; spawn(sim, q.id, q.label, q.cardId); }
  const kinds = new Set<Kind>();
  for (const e of sim.enemies) kinds.add(e.def.kind);
  // cells age while the game runs: a vaccine starts working after `delay` seconds, a controller grows with steady use
  for (let i = 0; i < sim.cells.length; i++) {
    const c = sim.cells[i];
    if (!c) continue;
    const a0 = c.age, st = UNIT[c.id].steady;
    c.age += dt;
    for (const b of sim.st.buffs) if (b.unit === c.id && b.delay && a0 < b.delay && c.age >= b.delay) sim.events.push({ t: 'ready', cell: i, id: c.id, text: b.ready || '준비 완료!' });
    if (st && a0 < st && c.age >= st) sim.events.push({ t: 'ready', cell: i, id: c.id, text: '꾸준히 · 최대!' });
  }
  const ctx: Ctx = { buffs: sim.st.buffs.filter(b => sim.cells.some(c => !!c && c.id === b.unit && c.age >= (b.delay || 0))), kinds };
  const born: [string, number][] = [];
  for (const e of sim.enemies) {
    e.age += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.markT > 0) e.markT -= dt;
    let sp = e.def.spd;
    if (e.slowT > 0) { e.slowT -= dt; sp *= 1 - e.slowAmt; } else e.slowAmt = 0;
    e.s += sp * dt;
    const p = pathPos(e.s); e.x = p.x; e.y = p.y;
    if (e.def.fade > 0 && e.age > e.def.fade && e.hp > 0) { e.hp = 0; sim.events.push({ t: 'fade', x: e.x, y: e.y }); continue; }
    if (!e.def.boss) continue;
    e.skillT += dt; e.skill2T += dt;
    const sk = e.def.skill;
    if (sk && e.skillT >= sk.every) {
      e.skillT = 0;
      if (sk.cap && sim.capPenalty < 16) sim.capPenalty += sk.cap;
      for (const [id, o] of sk.spawn) born.push([id, e.s + o]);
      sim.events.push({ t: 'skill', x: e.x, y: e.y, text: sk.text });
    }
    // the controller unit (inhaled controller for asthma, eradication for H. pylori, acid reducer for an ulcer) wears the boss down; without it the boss heals
    if (e.def.ctrl && e.skill2T >= 0.5) {
      e.skill2T = 0;
      const n = count(sim, e.def.ctrl);
      if (n > 0) hurt(sim, e, 160 * n * (1 + 0.2 * sim.up.med) * steadyOf(sim, e.def.ctrl), null, 1, false, ctx, e.def.ctrl);
      else if (e.hp > 0) e.hp = Math.min(e.max, e.hp + e.max * 0.002);
    }
  }
  for (const [id, s] of born) spawn(sim, id, '', '', Math.max(1, s));

  for (let i = 0; i < sim.cells.length; i++) {
    const c = sim.cells[i];
    if (!c) continue;
    const u = UNIT[c.id];
    if (u.dmg <= 0) continue;
    const md = sim.mods[c.id], p = cellCenter(i), rate = (u.weak && kinds.has(u.weak) ? 0.5 : 1) * (1 + (md ? md.spd : 0)), raw = u.dmg * (1 + 0.2 * upOf(sim, u)) * (1 + sim.allDmg + (md ? md.dmg : 0));
    for (let k = 0; k < c.n; k++) {
      c.cds[k] -= dt * rate;
      if (c.cds[k] > 0) continue;
      const tg = pickTarget(sim, u, p.x, p.y);
      if (!tg) { c.cds[k] = 0.15; continue; }
      c.cds[k] = u.cd * (0.92 + sim.rnd() * 0.16);
      sim.events.push({ t: 'shot', cell: i, k, x0: p.x, y0: p.y, x1: tg.x, y1: tg.y, tu: tg.uid, id: u.id, aoe: u.aoe, all: u.all, range: u.range });
      if (u.all) {
        const r2 = u.range * u.range;
        for (const e of sim.enemies) { const dx = e.x - p.x, dy = e.y - p.y; if (dx * dx + dy * dy <= r2) strike(sim, u, e, raw, ctx, p.x, p.y); }
      } else if (u.aoe > 0) {
        const r2 = u.aoe * u.aoe, tx = tg.x, ty = tg.y;
        for (const e of sim.enemies) { const dx = e.x - tx, dy = e.y - ty; if (dx * dx + dy * dy <= r2) strike(sim, u, e, raw, ctx, p.x, p.y); }
      } else strike(sim, u, tg, raw, ctx, p.x, p.y);
    }
  }
  if (sim.enemies.some(e => e.hp <= 0)) sim.enemies = sim.enemies.filter(e => e.hp > 0);
  if (sim.comboT > 0) { sim.comboT -= dt; if (sim.comboT <= 0) sim.combo = 0; }
  if (sim.abxCd > 0) sim.abxCd -= dt;
  if (sim.enemies.length >= capOf(sim)) { lose(sim, 'cap'); return; }
  const w = sim.st.waves[sim.wave - 1];
  if (w.boss) {
    if (!sim.bossAlive) { sim.graceT += dt; if (sim.graceT > 2.5) endWave(sim); }
    else if (sim.waveT >= sim.waveDur) lose(sim, 'boss');
  } else if (sim.waveT >= sim.waveDur) endWave(sim);
}
