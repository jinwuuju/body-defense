// Chaos test: random actions at random moments, with the state checked every tick. Finds crashes and broken states.
import { describe, expect, it } from 'vitest';
import { ENEMY_STAGE, GACHA, UNIT, UNIT_STAGE } from '../src/data/defs';
import { BRIEFS } from '../src/data/desk';
import { capOf, craft, gamble, merge, move, newSim, resolveBrief, resolveDesk, rng, sell, summon, startWave, tick, upgrade, useAbx, type Sim, type UpFam } from '../src/core/sim';

function check(sim: Sim, where: string): string[] {
  const bad: string[] = [];
  const fin = (x: number): boolean => Number.isFinite(x);
  if (!fin(sim.gold) || sim.gold < 0 || sim.gold !== Math.round(sim.gold)) bad.push('gold ' + sim.gold);
  if (!fin(sim.coins) || sim.coins < 0) bad.push('coins ' + sim.coins);
  if (sim.wave < 0 || sim.wave > sim.st.waves.length) bad.push('wave ' + sim.wave);
  sim.cells.forEach((c, i) => {
    if (!c) return;
    if (!UNIT[c.id] || UNIT_STAGE[c.id] !== sim.stage) bad.push('cell ' + i + ' id ' + c.id + ' in ' + sim.stage);
    if (c.n < 1 || c.n > 3 || c.n !== Math.round(c.n)) bad.push('cell ' + i + ' n ' + c.n);
    if (c.cds.length !== 3 || c.cds.some(x => !fin(x))) bad.push('cell ' + i + ' cds');
  });
  for (const e of sim.enemies) {
    if (!fin(e.x) || !fin(e.y) || !fin(e.s) || !fin(e.hp)) bad.push('enemy nan ' + e.def.id);
    if (e.hp > e.max) bad.push('enemy hp>max ' + e.def.id);
    if (e.hp <= 0 && !sim.over) bad.push('dead enemy left ' + e.def.id);
    if (e.def.id !== 'wrong' && ENEMY_STAGE[e.def.id] !== sim.stage) bad.push('enemy of another stage ' + e.def.id);
  }
  if (!sim.over && sim.enemies.length >= capOf(sim)) bad.push('over cap but running');
  if (!fin(sim.dmgTotal) || Object.values(sim.dmgBy).some(x => !fin(x) || x < 0)) bad.push('damage record');
  if (Math.abs(Object.values(sim.dmgBy).reduce((a, b) => a + b, 0) - sim.dmgTotal) > 1e-6 * Math.max(1, sim.dmgTotal)) bad.push('damage sum');
  if (sim.need && sim.over) bad.push('need while over');
  return bad.map(b => where + ': ' + b);
}

describe('chaos', () => {
  it('survives random play without crashes or broken states', () => {
    const fams: UpFam[] = ['struct', 'immune', 'med'];
    const errors: string[] = [];
    let wins = 0, waves = 0;
    for (let run = 0; run < 160; run++) {
      const stage = run % 2 ? 'stomach' : 'airway', skin = stage === 'stomach' ? 'lympho' : 'neutro';
      const r = rng(31337 + run * 101), sim = newSim(9000 + run, run % 3 ? { stage } : { stage, mods: { [skin]: { dmg: 0.04, spd: 0.03 } }, allDmg: 0.02 });
      startWave(sim);
      const busy = r() * 0.9 + 0.05; // some runs spam actions, some barely act
      for (let step = 0; step < 60000 && !sim.over; step++) {
        if (sim.need === 'desk') resolveDesk(sim, r() < 0.6, 'c' + step, 'k');
        else if (sim.need === 'brief') resolveBrief(sim, Math.floor(r() * 3), BRIEFS.find(b => b.boss === sim.needBoss)!.reward);
        if (r() < busy * 0.2) {
          const a = Math.floor(r() * 10), i = Math.floor(r() * sim.cells.length), j = Math.floor(r() * sim.cells.length);
          if (a === 0 || a === 1) summon(sim);
          else if (a === 2) merge(sim, i);
          else if (a === 3) sell(sim, i);
          else if (a === 4) move(sim, i, j);
          else if (a === 5) craft(sim, sim.st.recipes[Math.floor(r() * sim.st.recipes.length)].id);
          else if (a === 6) gamble(sim, GACHA[Math.floor(r() * GACHA.length)].tier);
          else if (a === 7) upgrade(sim, fams[Math.floor(r() * 3)]);
          else if (a === 8) useAbx(sim);
          else { sim.gold += 50; sim.coins += r() < 0.1 ? 1 : 0; }
        }
        sim.events.length = 0;
        tick(sim, 0.05 * (r() < 0.05 ? 0 : 1)); // zero-length frames too
        if (step % 25 === 0) { const b = check(sim, 'run ' + run + ' w' + sim.wave); if (b.length) { errors.push(...b); break; } }
      }
      const b = check(sim, 'end ' + run);
      errors.push(...b);
      if (sim.over === 2) wins++;
      waves += sim.wave;
      // nothing works after the end
      const g = sim.gold;
      tick(sim, 1); summon(sim);
      if (sim.gold !== g) errors.push('run ' + run + ' acted after the end');
    }
    console.log('chaos runs 160 · wins ' + wins + ' · avg wave ' + (waves / 160).toFixed(1) + ' · problems ' + errors.length);
    expect(errors.slice(0, 10)).toEqual([]);
  }, 300000);
});
