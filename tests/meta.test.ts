import { describe, expect, it } from 'vitest';
import { UNIT } from '../src/data/defs';
import { ACCS, ATTEND, CHEST_PRICE, RARITY_W, SKINS, SKIN_MAX_LV, STAGE, STAGES } from '../src/data/meta';
import { attend, buyChest, canAttend, dayKey, equip, equippedAcc, openChest, scoreOf, simMods, skinValue, stageSkins, type Meta } from '../src/core/meta';
import { rng } from '../src/core/sim';

const fresh = (): Meta => ({ money: 0, chests: {}, skins: {}, equip: {}, attendLast: '', attendCount: 0, newSkins: [] });

describe('skins data', () => {
  it('belong to their stage and use known accessories', () => {
    for (const s of SKINS) {
      expect(STAGE[s.stage], s.id).toBeTruthy();
      expect(STAGE[s.stage].units).toContain(s.unit);
      expect(ACCS[s.acc], s.acc).toBeTruthy();
      expect(UNIT[s.unit]).toBeTruthy();
    }
    expect(new Set(SKINS.map(s => s.id)).size).toBe(SKINS.length);
    for (const st of STAGES.filter(x => x.open)) for (const u of st.units) expect(stageSkins(st.id).filter(s => s.unit === u).length).toBe(2);
  });
  it('gives only small bonuses', () => {
    for (const s of SKINS) { expect(skinValue(s, SKIN_MAX_LV)).toBeLessThanOrEqual(0.06); expect(skinValue(s, 1)).toBeGreaterThan(0); }
  });
});

describe('chests', () => {
  it('drop only skins of their stage, level up duplicates, then pay money', () => {
    const m = fresh(), r = rng(9);
    m.chests.airway = 400;
    const seen: Record<number, number> = {};
    for (let i = 0; i < 400; i++) {
      const res = openChest(m, 'airway', r)!;
      expect(res.skin.stage).toBe('airway');
      seen[res.skin.r] = (seen[res.skin.r] || 0) + 1;
      expect(m.skins[res.skin.id]).toBeLessThanOrEqual(SKIN_MAX_LV);
    }
    expect(m.chests.airway).toBe(0);
    expect(openChest(m, 'airway', r)).toBeNull();
    expect(Math.abs(seen[0] / 400 - RARITY_W[0] / 100)).toBeLessThan(0.08);
    expect(seen[3]).toBeGreaterThan(5);
    expect(m.money).toBeGreaterThan(0);
    // every unit got a skin equipped automatically
    expect(Object.keys(m.equip).length).toBeGreaterThan(10);
  });
  it('cannot open a stage that has no skins yet', () => {
    const m = fresh();
    m.chests.stomach = 1;
    expect(openChest(m, 'stomach', rng(1))).toBeNull();
    expect(m.chests.stomach).toBe(1);
  });
  it('buys with money', () => {
    const m = fresh();
    expect(buyChest(m, 'airway')).toBe(false);
    m.money = CHEST_PRICE;
    expect(buyChest(m, 'airway')).toBe(true);
    expect(m.money).toBe(0);
    expect(m.chests.airway).toBe(1);
  });
  it('equips, unequips and feeds the run', () => {
    const m = fresh();
    const dmgSkin = SKINS.find(s => s.unit === 'neutro' && s.stat === 'dmg')!, spdSkin = SKINS.find(s => s.unit === 'neutro' && s.stat === 'spd')!;
    expect(equip(m, dmgSkin.id)).toBe(false);
    m.skins[dmgSkin.id] = 1; m.skins[spdSkin.id] = 2;
    expect(equip(m, dmgSkin.id)).toBe(true);
    expect(simMods(m).mods.neutro.dmg).toBe(skinValue(dmgSkin, 1));
    expect(equippedAcc(m).neutro).toBe(dmgSkin.acc);
    expect(equip(m, spdSkin.id)).toBe(true);
    expect(simMods(m).mods.neutro).toEqual({ dmg: 0, spd: skinValue(spdSkin, 2) });
    expect(equip(m, spdSkin.id)).toBe(true);
    expect(m.equip.neutro).toBeUndefined();
    const sup = SKINS.find(s => s.stat === 'all')!;
    m.skins[sup.id] = 1; equip(m, sup.id);
    expect(simMods(m).allDmg).toBeGreaterThan(0);
  });
});

describe('attendance', () => {
  it('pays once a day and keeps counting the 7-day cycle', () => {
    const m = fresh(), d0 = new Date(2026, 11, 1);
    let money = 0, chests = 0;
    for (let i = 0; i < 9; i++) {
      const day = dayKey(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i));
      expect(canAttend(m, day)).toBe(true);
      const r = attend(m, day)!;
      expect(r.day).toBe(i % ATTEND.length);
      expect(attend(m, day)).toBeNull();
      money += r.reward.money || 0; chests += r.reward.chest || 0;
    }
    expect(m.attendCount).toBe(9);
    expect(m.money).toBe(money);
    expect(m.chests.airway).toBe(chests);
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('score', () => {
  it('rewards going further', () => {
    const base = { wave: 10, win: false, kills: 200, deskOk: 3, bestCombo: 20, dmgTotal: 500000 };
    const a = scoreOf(base).total, b = scoreOf({ ...base, wave: 15 }).total, c = scoreOf({ ...base, wave: 20, win: true }).total;
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b + 10000);
  });
});
