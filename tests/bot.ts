// Headless bot used to keep the stage beatable but not trivial.
import { RECIPES, UNIT } from '../src/data/defs';
import { BRIEFS } from '../src/data/desk';
import { abxReady, capOf, canCraft, craft, gamble, merge, newSim, resolveBrief, resolveDesk, rng, sell, startWave, summon, summonCost, tick, upCost, upgrade, useAbx, type UpFam } from '../src/core/sim';

export interface BotResult { wave: number; win: boolean; why: string; kills: number; peaks: number[]; bossT: number[]; }

export function runBot(seed: number, smart: boolean): BotResult {
  const sim = newSim(seed), r = rng(seed ^ 0x9e3779b9);
  startWave(sim);
  let step = 0;
  const peaks: number[] = new Array(21).fill(0), bossT: number[] = [];
  let wasBoss = false;
  while (!sim.over && step++ < 400000) {
    if (sim.need === 'desk') { resolveDesk(sim, r() < (smart ? 0.8 : 0.4), 'c', 'k'); continue; }
    if (sim.need === 'brief') {
      const b = BRIEFS.find(x => x.boss === sim.needBoss)!;
      resolveBrief(sim, smart ? 2 : r() < 0.5 ? 1 : 0, b.reward);
      continue;
    }
    if (step % 10 === 0) {
      for (let i = 0; i < sim.cells.length; i++) { const c = sim.cells[i]; if (c && c.n === 3 && UNIT[c.id].tier < 3) merge(sim, i); }
      if (smart) for (const rc of RECIPES) if (canCraft(sim, rc)) craft(sim, rc.id);
      let tries = 0;
      while (sim.gold >= summonCost(sim) && tries++ < 6) {
        const res = summon(sim);
        if (res === -2) {
          const i = sim.cells.findIndex(c => !!c && c.n === 1 && UNIT[c.id].tier === 0);
          if (i >= 0 && smart) sell(sim, i); else break;
        } else if (res < 0) break;
      }
      if (sim.coins > 0) gamble(sim, smart ? (sim.coins >= 2 ? 3 : 2) : 1); // careful: legend when affordable
      const full = sim.cells.every(c => !!c);
      const fams: UpFam[] = ['struct', 'immune', 'med'];
      const f = fams[Math.floor(r() * 3)];
      if (sim.gold >= upCost(sim.up[f]) + (full ? 0 : 160)) upgrade(sim, f);
      if (abxReady(sim)) { const n = sim.enemies.filter(e => e.def.kind === 'bact').length; if (!smart || n >= 2) useAbx(sim); }
    }
    tick(sim, 0.05);
    const ratio = sim.enemies.length / capOf(sim);
    if (ratio > peaks[sim.wave]) peaks[sim.wave] = ratio;
    if (wasBoss && !sim.bossAlive) bossT.push(Math.round(sim.waveT));
    wasBoss = sim.bossAlive;
  }
  return { wave: sim.wave, win: sim.over === 2, why: sim.overWhy, kills: sim.kills, peaks, bossT };
}
