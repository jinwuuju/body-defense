import { describe, expect, it } from 'vitest';
import { ENEMIES, ENEMY, GACHA, POOL, RECIPES, UNIT, UNITS, WAVES } from '../src/data/defs';
import { BRIEFS, CARDS, FACTS, HEADSETS } from '../src/data/desk';
import { LOOP, PX0, PY0, capOf, cellAt, cellCenter, count, craft, gamble, merge, mul, newSim, odds, pathPos, place, resolveDesk, spawn, startWave, tick, useAbx } from '../src/core/sim';
import { TIER_LOOK } from '../src/view/tiers';
import { runBot } from './bot';

describe('data', () => {
  it('has valid references', () => {
    expect(WAVES.length).toBe(20);
    for (const w of WAVES) { for (const [id] of w.spawns) expect(ENEMY[id], id).toBeTruthy(); if (w.boss) expect(ENEMY[w.boss].boss).toBe(true); }
    for (const r of RECIPES) { expect(UNIT[r.id].tier).toBe(4); for (const n of r.needs) expect(UNIT[n], n).toBeTruthy(); }
    for (const b of BRIEFS) { expect(ENEMY[b.boss].boss).toBe(true); expect(UNIT[b.reward]).toBeTruthy(); expect(b.qs.map(q => q.grade).sort().join()).toBe('0,1,2'); }
    expect(new Set(CARDS.map(c => c.id)).size).toBe(CARDS.length);
    expect(CARDS.length).toBeGreaterThanOrEqual(30);
    expect(FACTS.filter(f => !f.ok).every(f => f.why.length > 0)).toBe(true);
    for (const h of HEADSETS) expect(h.opts.filter(o => o.ok).length).toBe(1);
    expect(POOL.every(p => p.length === 3)).toBe(true);
    expect(UNITS.length).toBe(15);
    expect(ENEMIES.filter(e => e.boss).length).toBe(3);
  });
});

describe('rules that encode medical facts', () => {
  const sim = newSim(1);
  const en = (id: string) => { const e = spawn(sim, id, '', '', 5)!; return e; };
  it('antibiotics hit bacteria only', () => {
    expect(mul(UNIT.abx, en('bact'))).toBeGreaterThan(1);
    expect(mul(UNIT.abx, en('flu'))).toBe(0);
    expect(mul(UNIT.abx, en('cold'))).toBe(0);
    expect(mul(UNIT.abx, en('resist'))).toBe(0);
  });
  it('nose hair cannot stop fine dust, macrophages can', () => {
    expect(mul(UNIT.hair, en('pm'))).toBe(0);
    expect(mul(UNIT.hair, en('dust'))).toBeGreaterThan(1);
    expect(mul(UNIT.macro, en('pm'))).toBeGreaterThan(1);
  });
  it('antivirals are for influenza, not the common cold', () => {
    expect(mul(UNIT.avx, en('flu'))).toBeGreaterThan(1);
    expect(mul(UNIT.avx, en('cold'))).toBe(0);
  });
  it('immune cells still work on resistant bacteria but not on asthma', () => {
    expect(mul(UNIT.neutro, en('resist'))).toBeGreaterThan(1);
    expect(mul(UNIT.neutro, en('bossAsthma'))).toBe(0);
    expect(mul(UNIT.abx, en('bossAsthma'))).toBe(0);
  });
});

describe('board', () => {
  it('maps the loop and cells', () => {
    expect(pathPos(0)).toEqual({ x: PX0, y: PY0 });
    expect(pathPos(LOOP)).toEqual({ x: PX0, y: PY0 });
    const c = cellCenter(7);
    expect(cellAt(c.x, c.y)).toBe(7);
    expect(cellAt(0, 0)).toBe(-1);
    expect(odds(10).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('stacks, merges and crafts', () => {
    const sim = newSim(3);
    const a = place(sim, 'hair'); place(sim, 'hair'); place(sim, 'hair');
    expect(sim.cells[a]!.n).toBe(3);
    expect(merge(sim, a)).toBe(true);
    expect(UNIT[sim.cells[a]!.id].tier).toBe(1);
    place(sim, 'mucus'); place(sim, 'cilia'); place(sim, 'cough');
    expect(craft(sim, 'esc')).toBe(-1); // mythics need two of each now
    place(sim, 'mucus'); place(sim, 'cilia'); place(sim, 'cough');
    sim.events.length = 0;
    expect(craft(sim, 'esc')).toBeGreaterThanOrEqual(0);
    const ev = sim.events.find(e => e.t === 'mythic')!;
    expect(ev.from.length).toBe(6);
    expect(sim.mythics).toBe(1);
    expect(count(sim, 'esc')).toBe(1);
    expect(count(sim, 'mucus')).toBe(0);
  });
  it('turns antibiotic misuse into resistant bacteria', () => {
    const sim = newSim(5);
    startWave(sim); sim.queue = [];
    place(sim, 'abx');
    for (let i = 0; i < 3; i++) { sim.abxCd = 0; expect(useAbx(sim)).toBe(0); }
    expect(sim.enemies.filter(e => e.def.id === 'resist').length).toBe(2);
    expect(sim.misuseTotal).toBe(3);
  });
  it('wrong desk answers come back as monsters', () => {
    const sim = newSim(7);
    startWave(sim);
    sim.need = 'desk';
    resolveDesk(sim, false, 't4', '항생제');
    expect(sim.queue.some(q => q.id === 'wrong' && q.cardId === 't4')).toBe(true);
  });
  it('inhaled controller raises the symptom cap', () => {
    const sim = newSim(9);
    const base = capOf(sim);
    place(sim, 'ics');
    expect(capOf(sim)).toBe(base + 5);
  });
  it('runs without a board until the gauge overflows', () => {
    const sim = newSim(11);
    startWave(sim);
    for (let i = 0; i < 20000 && !sim.over; i++) { if (sim.need) { sim.need = ''; startWave(sim); } tick(sim, 0.05); }
    expect(sim.over).toBe(1);
  });
});

describe('gacha', () => {
  it('shows sane odds and costs', () => {
    expect(GACHA.map(o => o.tier)).toEqual([1, 2, 3]);
    for (const o of GACHA) { expect(o.p).toBeGreaterThan(0); expect(o.p).toBeLessThan(1); expect(o.cost).toBeGreaterThanOrEqual(1); }
  });
  it('pays coins and lands near the shown odds', () => {
    for (const o of GACHA) {
      let ok = 0;
      const N = 3000;
      for (let i = 0; i < N; i++) {
        const sim = newSim(900 + i * 13);
        sim.coins = o.cost;
        const r = gamble(sim, o.tier);
        expect(sim.coins).toBe(0);
        if (r.ok) { ok++; expect(UNIT[r.id].tier).toBe(o.tier); expect(r.placed).toBe(true); }
      }
      expect(Math.abs(ok / N - o.p)).toBeLessThan(0.03);
    }
  });
  it('does nothing without enough coins', () => {
    const sim = newSim(4);
    sim.coins = 1;
    expect(gamble(sim, 3).ok).toBe(false);
    expect(sim.coins).toBe(1);
  });
  it('pays gold when the board has no room', () => {
    const sim = newSim(8);
    for (let i = 0; i < sim.cells.length; i++) sim.cells[i] = { id: 'cough', n: 3, cds: [0, 0, 0], nx: 0 };
    let r = { ok: false, id: '', placed: false };
    for (let k = 0; k < 40 && !r.ok; k++) { sim.coins = 1; r = gamble(sim, 1); }
    expect(r.ok).toBe(true);
    expect(r.placed).toBe(false);
  });
});

describe('tier look', () => {
  it('grows with every tier', () => {
    for (let z = 1; z < TIER_LOOK.length; z++) {
      expect(TIER_LOOK[z].scale).toBeGreaterThan(TIER_LOOK[z - 1].scale);
      expect(TIER_LOOK[z].plate).toBeGreaterThan(TIER_LOOK[z - 1].plate);
      expect(TIER_LOOK[z].ambient).toBeGreaterThanOrEqual(TIER_LOOK[z - 1].ambient);
    }
    expect(TIER_LOOK.length).toBe(5);
  });
});
describe('damage record', () => {
  it('counts damage per unit without overkill', () => {
    const sim = newSim(21);
    startWave(sim); sim.queue = [];
    place(sim, 'neutro', 0);
    const e = spawn(sim, 'bact', '', '', 5)!;
    for (let i = 0; i < 400 && e.hp > 0; i++) tick(sim, 0.05);
    expect(e.hp).toBeLessThanOrEqual(0);
    expect(sim.dmgBy.neutro).toBe(e.max);
    expect(sim.dmgTotal).toBe(e.max);
  });
  it('applies skin bonuses', () => {
    const a = newSim(3), b = newSim(3, { mods: { neutro: { dmg: 0.5, spd: 0 } } });
    for (const s of [a, b]) { startWave(s); s.queue = []; place(s, 'neutro', 0); const e = spawn(s, 'resist', '', '', 5)!; e.hp = e.max = 1e6; e.def = { ...e.def, spd: 0 }; for (let i = 0; i < 60; i++) tick(s, 0.05); }
    expect(b.dmgTotal).toBeGreaterThan(a.dmgTotal * 1.3);
  });
});

describe('balance', () => {
  it('lands in the target band: careful bot wins sometimes, careless never', () => {
    const N = 40;
    const run = (p: 'smart' | 'human' | 'dumb') => Array.from({ length: N }, (_, i) => runBot(7000 + i * 13, p));
    const s = run('smart'), h = run('human'), d = run('dumb');
    const wins = (a: { win: boolean }[]) => a.filter(x => x.win).length / a.length;
    const avg = (a: { wave: number }[]) => a.reduce((x, y) => x + y.wave, 0) / a.length;
    console.log('win smart ' + wins(s).toFixed(2) + ' human ' + wins(h).toFixed(2) + ' dumb ' + wins(d).toFixed(2) + ' · avg wave ' + avg(s).toFixed(1) + '/' + avg(h).toFixed(1) + '/' + avg(d).toFixed(1));
    expect(wins(s)).toBeGreaterThan(0.1);
    expect(wins(s)).toBeLessThan(0.5);
    expect(wins(h)).toBeLessThan(0.3);
    expect(wins(d)).toBe(0);
    expect(avg(s)).toBeGreaterThan(avg(d));
    const myth = s.filter(x => x.mythW > 0);
    expect(myth.reduce((a, b) => a + b.mythW, 0) / Math.max(1, myth.length)).toBeGreaterThan(5); // mythics are no longer an early-game freebie
  }, 120000);
});