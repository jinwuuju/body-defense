// Pure meta logic (no DOM): chests, skins, bonuses, attendance, score. Tested in tests/meta.test.ts.
import { ATTEND, CHEST_PRICE, DUP_MONEY, RARITY_W, SKIN, SKINS, SKIN_MAX_LV, SKIN_STAT, STAGES, type AttendReward, type SkinDef } from '../data/meta';

export interface Meta {
  money: number; chests: Record<string, number>; skins: Record<string, number>; equip: Record<string, string>;
  attendLast: string; attendCount: number; newSkins: string[];
}
export interface ChestResult { skin: SkinDef; lv: number; isNew: boolean; money: number; }

export function stageSkins(stage: string): SkinDef[] { return SKINS.filter(s => s.stage === stage); }
export function latestStage(): string { return STAGES.filter(s => s.open).pop()!.id; }
/** A stage can be played once it has content and the stage before it was cleared at least once: the journey goes in order. */
export function unlocked(id: string, clears: Record<string, number>): boolean {
  const i = STAGES.findIndex(s => s.id === id);
  if (i < 0 || !STAGES[i].open) return false;
  return i === 0 || (clears[STAGES[i - 1].id] || 0) > 0;
}
/** Latest stage this player can play. Attendance chests come from it. */
export function latestUnlocked(clears: Record<string, number>): string { return STAGES.filter(s => unlocked(s.id, clears)).pop()!.id; }

/** Opens one chest of a stage. New skins are equipped if the unit wears nothing; duplicates level up, then turn into money. */
export function openChest(m: Meta, stage: string, rnd: () => number): ChestResult | null {
  const pool = stageSkins(stage);
  if ((m.chests[stage] || 0) <= 0 || !pool.length) return null;
  m.chests[stage]--;
  const present = [0, 1, 2, 3].filter(r => pool.some(s => s.r === r)), tot = present.reduce((a, r) => a + RARITY_W[r], 0);
  let x = rnd() * tot, r = present[present.length - 1];
  for (const k of present) { if (x < RARITY_W[k]) { r = k; break; } x -= RARITY_W[k]; }
  const cand = pool.filter(s => s.r === r), skin = cand[Math.min(cand.length - 1, Math.floor(rnd() * cand.length))];
  const lv = m.skins[skin.id] || 0;
  if (lv === 0) {
    m.skins[skin.id] = 1;
    if (!m.equip[skin.unit]) m.equip[skin.unit] = skin.id;
    if (!m.newSkins.includes(skin.id)) m.newSkins.push(skin.id);
    return { skin, lv: 1, isNew: true, money: 0 };
  }
  if (lv < SKIN_MAX_LV) { m.skins[skin.id] = lv + 1; return { skin, lv: lv + 1, isNew: false, money: 0 }; }
  m.money += DUP_MONEY[skin.r];
  return { skin, lv, isNew: false, money: DUP_MONEY[skin.r] };
}

export function buyChest(m: Meta, stage: string): boolean {
  if (m.money < CHEST_PRICE || !stageSkins(stage).length) return false;
  m.money -= CHEST_PRICE; m.chests[stage] = (m.chests[stage] || 0) + 1;
  return true;
}

/** Bonus of a skin at a level, in whole percent steps (support skins give half, at least 1%). */
export function skinValue(s: SkinDef, lv: number): number {
  const v = SKIN_STAT[s.r] + 0.01 * (Math.max(1, Math.min(SKIN_MAX_LV, lv)) - 1);
  return s.stat === 'all' ? Math.max(0.01, Math.round(v * 50) / 100) : Math.round(v * 100) / 100;
}

export function equip(m: Meta, skinId: string): boolean {
  const s = SKIN[skinId];
  if (!s || !m.skins[skinId]) return false;
  if (m.equip[s.unit] === skinId) delete m.equip[s.unit]; else m.equip[s.unit] = skinId;
  return true;
}

/** Bonuses the equipped skins give to a run. */
export function simMods(m: Meta): { mods: Record<string, { dmg: number; spd: number }>; allDmg: number } {
  const mods: Record<string, { dmg: number; spd: number }> = {};
  let allDmg = 0;
  for (const sid of Object.values(m.equip)) {
    const s = SKIN[sid], lv = m.skins[sid] || 0;
    if (!s || !lv) continue;
    const v = skinValue(s, lv);
    if (s.stat === 'all') { allDmg += v; continue; }
    const o = mods[s.unit] || (mods[s.unit] = { dmg: 0, spd: 0 });
    if (s.stat === 'dmg') o.dmg += v; else o.spd += v;
  }
  return { mods, allDmg };
}

/** Accessory worn by each unit, for drawing. */
export function equippedAcc(m: Meta): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [unit, sid] of Object.entries(m.equip)) if (SKIN[sid] && m.skins[sid]) out[unit] = SKIN[sid].acc;
  return out;
}

export function dayKey(d: Date): string { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
export function canAttend(m: Meta, today: string): boolean { return m.attendLast !== today; }
/** Claims today's attendance. Returns the cycle day (0-6) and its reward, or null if already claimed today. Chests go to `stage`. */
export function attend(m: Meta, today: string, stage = latestStage()): { day: number; reward: AttendReward } | null {
  if (!canAttend(m, today)) return null;
  const day = m.attendCount % ATTEND.length, reward = ATTEND[day];
  m.attendLast = today; m.attendCount++;
  if (reward.money) m.money += reward.money;
  if (reward.chest) m.chests[stage] = (m.chests[stage] || 0) + reward.chest;
  return { day, reward };
}

export interface RunStats { wave: number; win: boolean; kills: number; deskOk: number; bestCombo: number; dmgTotal: number; mythics?: number; }
export interface Score { total: number; parts: [string, number][]; }
export function scoreOf(r: RunStats): Score {
  const my = r.mythics || 0, parts: [string, number][] = [['웨이브 ' + r.wave + ' × 500', r.wave * 500], ['처치 ' + r.kills + ' × 10', r.kills * 10]];
  if (r.deskOk > 0) parts.push(['데스크 콜 정답 ' + r.deskOk + ' × 200', r.deskOk * 200]);
  if (my > 0) parts.push(['신화 ' + my + ' × 300', my * 300]);
  parts.push(['최고 콤보 ' + r.bestCombo + ' × 15', r.bestCombo * 15], ['누적 피해 ÷ 200', Math.floor(r.dmgTotal / 200)]);
  if (r.win) parts.push(['완주 보너스', 10000]);
  return { total: parts.reduce((a, p) => a + p[1], 0), parts };
}
/** Money (원고료) paid for a run, win or lose. */
export function moneyFor(score: number): number { return Math.floor(score / 100); }
