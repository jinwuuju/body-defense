// Headless bots used to keep the stage beatable but not trivial.
// smart: fast and careful (upper bound of a good human), human: slower hands and imperfect answers, dumb: careless.
import { UNIT } from '../src/data/defs';
import { BRIEFS } from '../src/data/desk';
import { scoreOf } from '../src/core/meta';
import { abxReady, canCraft, capOf, craft, gamble, merge, newSim, resolveBrief, resolveDesk, rng, sell, startWave, summon, summonCost, tick, upCost, upgrade, useAbx, type SimOpts, type UpFam } from '../src/core/sim';

export type Profile = 'smart' | 'human' | 'dumb';
export interface BotResult { wave: number; win: boolean; why: string; kills: number; peaks: number[]; bossT: number[]; myth: number; mythW: number; score: number; }

interface Plan { every: number; card: number; brief: number[]; craftEvery: number; gacha: (coins: number) => number; sell: boolean; abx: number; }
const PLANS: Record<Profile, Plan> = {
  smart: { every: 10, card: 0.8, brief: [1, 0, 0], craftEvery: 10, gacha: c => (c >= 2 ? 3 : 2), sell: true, abx: 2 },
  human: { every: 24, card: 0.7, brief: [0.55, 0.35, 0.1], craftEvery: 48, gacha: () => 2, sell: true, abx: 2 },
  dumb: { every: 10, card: 0.4, brief: [0, 0.5, 0.5], craftEvery: 0, gacha: () => 1, sell: false, abx: 0 },
};

export function runBot(seed: number, who: Profile | boolean, opts: SimOpts = {}): BotResult {
  const prof: Profile = who === true ? 'smart' : who === false ? 'dumb' : who, P = PLANS[prof];
  const sim = newSim(seed, opts), r = rng(seed ^ 0x9e3779b9);
  startWave(sim);
  let step = 0;
  const peaks: number[] = new Array(21).fill(0), bossT: number[] = [];
  let wasBoss = false;
  while (!sim.over && step++ < 400000) {
    if (sim.need === 'desk') { resolveDesk(sim, r() < P.card, 'c', 'k'); continue; }
    if (sim.need === 'brief') {
      const b = BRIEFS.find(x => x.boss === sim.needBoss)!, x = r();
      resolveBrief(sim, x < P.brief[0] ? 2 : x < P.brief[0] + P.brief[1] ? 1 : 0, b.reward);
      continue;
    }
    if (step % P.every === 0) {
      for (let i = 0; i < sim.cells.length; i++) { const c = sim.cells[i]; if (c && c.n === 3 && UNIT[c.id].tier < 3) merge(sim, i); }
      let tries = 0;
      while (sim.gold >= summonCost(sim) && tries++ < 6) {
        const res = summon(sim);
        if (res === -2) {
          const i = sim.cells.findIndex(c => !!c && c.n === 1 && UNIT[c.id].tier === 0);
          if (i >= 0 && P.sell) sell(sim, i); else break;
        } else if (res < 0) break;
      }
      if (sim.coins > 0) gamble(sim, P.gacha(sim.coins));
      const full = sim.cells.every(c => !!c);
      const fams: UpFam[] = ['struct', 'immune', 'med'];
      const f = fams[Math.floor(r() * 3)];
      if (sim.gold >= upCost(sim.up[f]) + (full ? 0 : 160)) upgrade(sim, f);
      const k = sim.st.skill;
      if (k && abxReady(sim)) { const n = sim.enemies.filter(e => k.kinds.includes(e.def.kind)).length; if (n >= P.abx) useAbx(sim); }
    }
    if (P.craftEvery && step % P.craftEvery === 0) for (const rc of sim.st.recipes) if (canCraft(sim, rc)) craft(sim, rc.id);
    sim.events.length = 0;
    tick(sim, 0.05);
    const ratio = sim.enemies.length / capOf(sim);
    if (ratio > peaks[sim.wave]) peaks[sim.wave] = ratio;
    if (wasBoss && !sim.bossAlive) bossT.push(Math.round(sim.waveT));
    wasBoss = sim.bossAlive;
  }
  const score = scoreOf({ wave: sim.wave, win: sim.over === 2, kills: sim.kills, deskOk: sim.deskOk, bestCombo: sim.bestCombo, dmgTotal: sim.dmgTotal, mythics: sim.mythics }).total;
  return { wave: sim.wave, win: sim.over === 2, why: sim.overWhy, kills: sim.kills, peaks, bossT, myth: sim.mythics, mythW: sim.firstMythic, score };
}
