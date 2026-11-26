import { describe, expect, it } from 'vitest';
import { ENEMIES, ENEMY, POOL, RECIPES, UNIT, UNITS, WAVES } from '../src/data/defs';
import { BRIEFS, CARDS, FACTS, HEADSETS } from '../src/data/desk';
import { makeOffers } from '../src/core/gamble';
import { LOOP, PX0, PY0, capOf, cellAt, cellCenter, count, craft, merge, mul, newSim, odds, pathPos, place, resolveDesk, rng, spawn, startWave, tick, useAbx } from '../src/core/sim';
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
    expect(craft(sim, 'esc')).toBeGreaterThanOrEqual(0);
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

describe('gamble offers', () => {
  it('always has one better offer and sane probabilities', () => {
    const r = rng(42);
    for (let i = 0; i < 300; i++) {
      const o = makeOffers(r);
      expect(o.a.p).not.toBe(o.b.p);
      for (const x of [o.a, o.b]) { expect(x.p).toBeGreaterThan(0.03); expect(x.p).toBeLessThan(0.4); }
      expect(Math.abs(o.a.p - o.b.p)).toBeGreaterThan(0.04);
    }
  });
});

describe('balance', () => {
  it('a careful bot gets further than a careless one', () => {
    const N = 24;
    const run = (smart: boolean) => Array.from({ length: N }, (_, i) => runBot(1000 + i * 7, smart));
    const s = run(true), d = run(false);
    const avg = (a: { wave: number }[]) => a.reduce((x, y) => x + y.wave, 0) / a.length;
    const hist = (a: { wave: number; win: boolean }[]) => a.map(x => (x.win ? 'W' : String(x.wave))).join(' ');
    console.log('smart avg ' + avg(s).toFixed(1) + ' wins ' + s.filter(x => x.win).length + '/' + N + ' :: ' + hist(s));
    console.log('dumb  avg ' + avg(d).toFixed(1) + ' wins ' + d.filter(x => x.win).length + '/' + N + ' :: ' + hist(d));
    expect(avg(s)).toBeGreaterThan(avg(d));
  }, 120000);
});
