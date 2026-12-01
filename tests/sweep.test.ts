// Balance sweep: CFG='{"tune":{...},"recipes":{...},"boss":{...}}' N=80 STAGE=stomach npx vitest run tests/sweep.test.ts
import { it } from 'vitest';
declare const process: { env: Record<string, string | undefined> };
import { ENEMY, STAGE_DATA, TUNE } from '../src/data/defs';
import { SKINS } from '../src/data/meta';
import { simMods, type Meta } from '../src/core/meta';
import { runBot, type BotResult, type Profile } from './bot';

it.skipIf(!process.env.CFG && !process.env.SWEEP)('sweep', () => {
  const cfg = JSON.parse(process.env.CFG || '{}'), N = Number(process.env.N || 80), stage = process.env.STAGE || 'airway', S = STAGE_DATA[stage];
  Object.assign(TUNE, cfg.tune || {});
  for (const [id, needs] of Object.entries(cfg.recipes || {})) { const r = S.recipes.find(x => x.id === id); if (r) r.needs = needs as string[]; }
  for (const [id, hp] of Object.entries(cfg.boss || {})) ENEMY[id].hp = hp as number;
  for (const [w, spawns] of Object.entries(cfg.waves || {})) S.waves[Number(w) - 1].spawns = spawns as [string, number][];
  const out: string[] = [];
  // skinLv: every skin owned at this level, best rarity worn on each unit (late collection)
  let opts: { stage: string; mods?: Record<string, { dmg: number; spd: number }>; allDmg?: number } = { stage };
  if (cfg.skinLv) {
    const m: Meta = { money: 0, chests: {}, skins: {}, equip: {}, attendLast: '', attendCount: 0, newSkins: [] };
    for (const s of SKINS.filter(x => x.stage === stage)) { m.skins[s.id] = cfg.skinLv; const cur = m.equip[s.unit]; if (!cur || SKINS.find(x => x.id === cur)!.r < s.r) m.equip[s.unit] = s.id; }
    opts = { ...simMods(m), stage };
  }
  for (const p of ['smart', 'human', 'dumb'] as Profile[]) {
    const rs: BotResult[] = Array.from({ length: N }, (_, i) => runBot(5000 + i * 31, p, opts));
    const wins = rs.filter(x => x.win).length, fails: Record<string, number> = {};
    for (const x of rs) if (!x.win) { const k = x.wave + x.why; fails[k] = (fails[k] || 0) + 1; }
    const my = rs.filter(x => x.mythW > 0), avgW = my.length ? (my.reduce((a, b) => a + b.mythW, 0) / my.length).toFixed(1) : '-';
    const top = Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => k + ':' + v).join(' ');
    const sc = rs.map(x => x.score).sort((a, b) => a - b);
    out.push(p.padEnd(5) + ' score med ' + sc[Math.floor(N / 2)] + ' max ' + sc[N - 1]);
    out.push(p.padEnd(5) + ' win ' + String(Math.round((100 * wins) / N)).padStart(3) + '%  avgW ' + (rs.reduce((a, b) => a + b.wave, 0) / N).toFixed(1) + '  myth/run ' + (rs.reduce((a, b) => a + b.myth, 0) / N).toFixed(1) + ' firstMythW ' + avgW + '  fails ' + top);
  }
  console.log('STAGE ' + stage + ' CFG ' + JSON.stringify(cfg) + String.fromCharCode(10) + out.join(String.fromCharCode(10)));
}, 600000);
