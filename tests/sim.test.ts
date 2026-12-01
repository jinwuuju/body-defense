import { describe, expect, it } from 'vitest';
import { ALL_LINKS, ENEMIES, ENEMY, ENEMY_STAGE, GACHA, KIND_NAME, POOL, STAGE_DATA, UNIT, UNITS, UNIT_STAGE, poolOf } from '../src/data/defs';
import { BRIEFS, CARDS, FACTS, HEADSETS } from '../src/data/desk';
import { TUNE } from '../src/data/defs';
import { hitChance, hpScale, sell, steadyOf } from '../src/core/sim';
import { LOOP, PX0, PY0, capOf, cellAt, cellCenter, count, craft, gamble, merge, mul, newSim, odds, pathPos, place, resolveDesk, spawn, startWave, summon, tick, useAbx } from '../src/core/sim';
import { TIER_LOOK } from '../src/view/tiers';
import { HEAD, painted } from '../src/view/sprites';
import { runBot } from './bot';

describe('data', () => {
  it('has valid references in every stage', () => {
    const links = new Set(ALL_LINKS.map(l => l.id));
    for (const st of Object.values(STAGE_DATA)) {
      const mine = (x: { st?: string }): boolean => (x.st || 'airway') === st.id;
      expect(st.waves.length, st.id).toBe(20);
      for (const w of st.waves) {
        for (const [id] of w.spawns) { expect(ENEMY[id], id).toBeTruthy(); expect(ENEMY_STAGE[id], id).toBe(st.id); }
        if (w.boss) { expect(ENEMY[w.boss].boss).toBe(true); expect(BRIEFS.some(b => b.boss === w.boss), w.boss).toBe(true); }
      }
      expect(st.recipes.length).toBe(3);
      for (const r of st.recipes) {
        expect(UNIT[r.id].tier).toBe(4); expect(UNIT_STAGE[r.id]).toBe(st.id);
        for (const n of r.needs) expect(UNIT_STAGE[n], n).toBe(st.id);
        expect(new Set(r.needs).size).toBe(3); expect(r.needs.length).toBeGreaterThanOrEqual(4);
      }
      expect(poolOf(st).every(p => p.length === 3)).toBe(true);
      expect(st.units.length).toBe(15);
      expect(st.units.filter(u => u.tier === 4).length).toBe(3);
      expect(st.enemies.filter(e => e.boss).length).toBe(3);
      expect(st.zones.length).toBe(4);
      for (const e of st.enemies) {
        if (e.ctrl) expect(UNIT_STAGE[e.ctrl], e.id).toBe(st.id);
        for (const [id] of e.skill ? e.skill.spawn : []) expect(ENEMY_STAGE[id], id).toBe(st.id);
        if (e.triggers.length) expect(e.trigText, e.id).not.toBe('');
        if (e.link) expect(links.has(e.link), e.link).toBe(true);
      }
      if (st.skill) { expect(UNIT_STAGE[st.skill.unit]).toBe(st.id); expect(ENEMY[st.skill.resist].elite).toBe(true); for (const k of st.skill.kinds) expect(st.kinds).toContain(k); }
      if (st.block) expect(UNIT_STAGE[st.block.unit]).toBe(st.id);
      if (st.capUnit) expect(UNIT_STAGE[st.capUnit]).toBe(st.id);
      for (const b of st.buffs) expect(UNIT_STAGE[b.unit]).toBe(st.id);
      if (st.comp) { expect(ENEMY[st.comp.boss].boss).toBe(true); expect(ENEMY_STAGE[st.comp.id]).toBe(st.id); expect(st.waves.slice(0, st.comp.from - 1).some(w => w.boss === st.comp!.boss)).toBe(true); }
      for (const id of st.zoneFoe.slice(1)) expect(ENEMY_STAGE[id], id).toBe(st.id);
      for (const tp of st.tips) { if (tp.unit) expect(UNIT_STAGE[tp.unit], tp.key).toBe(st.id); else expect(ENEMY_STAGE[tp.enemy], tp.key).toBe(st.id); }
      for (const [u, id] of st.unitLinks || []) { expect(UNIT_STAGE[u], u).toBe(st.id); expect(links.has(id), id).toBe(true); }
      for (const b of st.buffs) for (const id of b.by || []) expect(UNIT_STAGE[id], id).toBe(st.id);
      expect(ENEMY[st.intro.cast[0]]).toBeTruthy(); expect(ENEMY[st.intro.cast[1]]).toBeTruthy(); expect(UNIT_STAGE[st.intro.cast[2]]).toBe(st.id);
      for (const id of st.followers) expect(UNIT_STAGE[id]).toBe(st.id);
      for (const [, id] of st.waveLinks) expect(links.has(id), id).toBe(true);
      for (const id of Object.keys(st.quips)) expect(ENEMY[id], id).toBeTruthy();
      for (const e of st.enemies) expect(st.kinds.includes(e.kind) || e.kind === 'wrong', e.id).toBe(true);
      // the deadline and the desk need material from wave 1
      expect(FACTS.filter(f => mine(f) && f.minWave <= 1 && f.ok).length, st.id).toBeGreaterThan(0);
      expect(HEADSETS.filter(h => mine(h) && h.minWave <= 1).length, st.id).toBeGreaterThan(0);
      for (const ty of ['term', 'judge', 'title', 'number']) expect(CARDS.some(c => c.type === ty && (!c.st || c.st === st.id)), st.id + ' ' + ty).toBe(true);
    }
    for (const c of CARDS) if (c.st) expect(STAGE_DATA[c.st], c.id).toBeTruthy();
    for (const b of BRIEFS) { expect(ENEMY[b.boss].boss).toBe(true); expect(UNIT_STAGE[b.reward]).toBe(ENEMY_STAGE[b.boss]); expect(b.qs.map(q => q.grade).sort().join()).toBe('0,1,2'); }
    expect(new Set(CARDS.map(c => c.id)).size).toBe(CARDS.length);
    expect(CARDS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(FACTS.map(f => f.id)).size).toBe(FACTS.length);
    expect(FACTS.filter(f => !f.ok).every(f => f.why.length > 0)).toBe(true);
    for (const h of HEADSETS) expect(h.opts.filter(o => o.ok).length).toBe(1);
    const uids = Object.values(STAGE_DATA).flatMap(s => s.units.map(u => u.id)), eids = Object.values(STAGE_DATA).flatMap(s => s.enemies.map(e => e.id));
    expect(new Set(uids).size).toBe(uids.length);
    expect(new Set(eids).size).toBe(eids.length);
    expect(links.size).toBe(ALL_LINKS.length);
    expect(POOL.every(p => p.length === 3)).toBe(true);
    expect(UNITS.length).toBe(15);
    expect(ENEMIES.filter(e => e.boss).length).toBe(3);
  });
  it('gives every unit and enemy its own art, a head spot for skins and a named kind', () => {
    const art = painted();
    for (const u of Object.values(UNIT)) { expect(art.units, u.id).toContain(u.id); expect(HEAD[u.id], u.id).toBeTruthy(); }
    for (const e of Object.values(ENEMY)) { expect(art.enemies, e.id).toContain(e.id); expect(KIND_NAME[e.kind], e.id).toBeTruthy(); }
  });
});

describe('stage 2 rules that encode medical facts', () => {
  const sim = newSim(1, { stage: 'stomach' });
  const en = (id: string) => spawn(sim, id, '', '', 5)!;
  it('stomach acid kills food-borne germs but not H. pylori, refluxed acid or an ulcer', () => {
    expect(mul(UNIT.gacid, en('germ'))).toBeGreaterThan(1);
    expect(mul(UNIT.gacid, en('hp'))).toBe(0);
    expect(mul(UNIT.gacid, en('acid'))).toBe(0);
    expect(mul(UNIT.gacid, en('bossUlcer'))).toBe(0);
  });
  it('eradication clears H. pylori but not resistant strains; an acid reducer alone does not', () => {
    expect(mul(UNIT.erad, en('hp'))).toBeGreaterThan(1);
    expect(mul(UNIT.erad, en('hpres'))).toBe(0);
    expect(mul(UNIT.ppi, en('hp'))).toBe(0);
    expect(mul(UNIT.ppi, en('acid'))).toBeGreaterThan(1);
  });
  it('immune cells react to H. pylori but cannot clear it well, and do nothing to reflux or an ulcer', () => {
    for (const id of ['lympho', 'iga']) {
      expect(mul(UNIT[id], en('hp'))).toBeGreaterThan(0);
      expect(mul(UNIT[id], en('hp'))).toBeLessThan(1);
      expect(mul(UNIT[id], en('hpres'))).toBeGreaterThan(0);
      expect(mul(UNIT[id], en('acid'))).toBe(0);
      expect(mul(UNIT[id], en('bossUlcer'))).toBe(0);
    }
  });
  it('saliva, peristalsis and the sphincter clear refluxed acid; the endoscope stops a bleeding ulcer', () => {
    for (const id of ['saliva', 'peri', 'les']) expect(mul(UNIT[id], en('acid'))).toBeGreaterThan(1);
    expect(mul(UNIT.endo, en('bossUlcer'))).toBeGreaterThan(1);
  });
});

describe('stage 2 board', () => {
  it('never mixes units or enemies of another stage', () => {
    const s = newSim(31, { stage: 'stomach' });
    for (let i = 0; i < 60; i++) { s.gold = 1000; s.summons = 10; summonAndMerge(s); }
    for (const c of s.cells) if (c) expect(UNIT_STAGE[c.id]).toBe('stomach');
  });
  it('turns needless eradication into resistant H. pylori', () => {
    const s = newSim(5, { stage: 'stomach' });
    startWave(s); s.queue = [];
    place(s, 'erad');
    for (let i = 0; i < 3; i++) { s.abxCd = 0; expect(useAbx(s)).toBe(0); }
    expect(s.enemies.filter(e => e.def.id === 'hpres').length).toBe(2);
    expect(s.misuseTotal).toBe(3);
    s.abxCd = 0; spawn(s, 'hp', '', '', 5);
    expect(useAbx(s)).toBe(1);
  });
  it('blocks only refluxed acid at the entrance when meals are not followed by lying down', () => {
    const s = newSim(6, { stage: 'stomach' });
    for (let i = 0; i < 9; i++) place(s, 'habit');
    let acid = 0, chunk = 0;
    for (let i = 0; i < 400; i++) { if (spawn(s, 'acid')) acid++; if (spawn(s, 'chunk')) chunk++; }
    expect(chunk).toBe(400);
    expect(acid).toBeGreaterThan(180);
    expect(acid).toBeLessThan(300);
    expect(s.blocked).toBe(400 - acid);
  });
  it('painkillers slow the mucus units', () => {
    const run = (withNsaid: boolean): number => {
      const s = newSim(7, { stage: 'stomach' });
      startWave(s); s.queue = [];
      place(s, 'gmucus', 0);
      const e = spawn(s, 'chunk', '', '', 5)!; e.hp = e.max = 1e6; e.def = { ...e.def, spd: 0 };
      if (withNsaid) { const n = spawn(s, 'nsaid', '', '', 60)!; n.hp = n.max = 1e6; n.def = { ...n.def, spd: 0, fade: 0 }; }
      for (let i = 0; i < 100; i++) tick(s, 0.05);
      return s.dmgBy.gmucus || 0;
    };
    expect(run(true)).toBeLessThan(run(false) * 0.7);
  });
  it('the ulcer heals without an acid reducer and takes half damage while its causes remain', () => {
    const a = newSim(8, { stage: 'stomach' });
    startWave(a); a.queue = [];
    const b = spawn(a, 'bossUlcer', '', '', 5)!; b.hp = b.max * 0.5; b.def = { ...b.def, spd: 0, skill: null };
    for (let i = 0; i < 40; i++) tick(a, 0.05);
    expect(b.hp).toBeGreaterThan(b.max * 0.5);
    const run = (cause: boolean): number => {
      const s = newSim(9, { stage: 'stomach' });
      startWave(s); s.queue = [];
      place(s, 'ppi', 19);
      const e = spawn(s, 'bossUlcer', '', '', 5)!; e.def = { ...e.def, spd: 0, skill: null };
      if (cause) { const h = spawn(s, 'hp', '', '', 200)!; h.hp = h.max = 1e9; h.def = { ...h.def, spd: 0 }; }
      for (let i = 0; i < 40; i++) tick(s, 0.05);
      return e.max - e.hp;
    };
    const clean = run(false), dirty = run(true);
    expect(clean).toBeGreaterThan(0);
    expect(dirty).toBeLessThan(clean * 0.7);
  });
  it('screening raises damage to bosses and elites only', () => {
    const run = (screen: boolean, id: string): number => {
      const s = newSim(10, { stage: 'stomach' });
      startWave(s); s.queue = [];
      place(s, 'peri', 0); if (screen) place(s, 'screen', 19);
      const e = spawn(s, id, '', '', 5)!; e.hp = e.max = 1e7; e.def = { ...e.def, spd: 0 };
      for (let i = 0; i < 60; i++) tick(s, 0.05);
      return s.dmgBy.peri || 0;
    };
    expect(run(true, 'feast')).toBeGreaterThan(run(false, 'feast') * 1.15);
    expect(run(true, 'chunk')).toBe(run(false, 'chunk'));
  });
  it('dragging the H. pylori boss brings more H. pylori later', () => {
    const n = (c: number): number => { const s = newSim(12, { stage: 'stomach' }); s.wave = 15; s.complication = c; startWave(s); return s.queue.filter(q => q.id === 'hp').length; };
    expect(n(1)).toBeGreaterThan(n(-1));
  });
});

function summonAndMerge(s: ReturnType<typeof newSim>): void {
  for (let i = 0; i < s.cells.length; i++) { const c = s.cells[i]; if (c && c.n === 3 && UNIT[c.id].tier < 3) merge(s, i); }
  summon(s);
}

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
    for (let i = 0; i < sim.cells.length; i++) sim.cells[i] = { id: 'cough', n: 3, cds: [0, 0, 0], age: 0 };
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

describe('flow without quizzes (FLOW off)', () => {
  it.each(['airway', 'stomach'])('%s never stops for a quiz, pays even waves and sends the boss key unit', stage => {
    const s = newSim(41, { stage }), coins: number[] = [], sup: string[] = [];
    startWave(s);
    for (let i = 0; i < 200000 && !s.over; i++) {
      expect(s.need).toBe('');
      s.queue = []; s.enemies = []; s.bossAlive = false;
      tick(s, 0.05);
      for (const e of s.events) { if (e.t === 'clear' && e.coin) coins.push(e.n); if (e.t === 'summon' && e.supply) sup.push(e.id); }
      s.events.length = 0;
    }
    expect(s.over).toBe(2);
    expect(coins).toEqual([2, 4, 6, 8, 10, 12, 16, 18]);
    expect(sup).toEqual(BRIEFS.filter(b => STAGE_DATA[stage].waves.some(w => w.boss === b.boss)).map(b => b.reward));
  });
});

describe('balance', () => {
  it.each(['airway', 'stomach'])('%s lands in the target band: careful bot wins sometimes, careless never', stage => {
    const N = 80; // 2026-12-01 harder late game: the careful bot sits near 5-9%, so the lower guard is a sanity check (it must still win sometimes)
    const run = (p: 'smart' | 'human' | 'dumb') => Array.from({ length: N }, (_, i) => runBot(7000 + i * 13, p, { stage }));
    const s = run('smart'), h = run('human'), d = run('dumb');
    const wins = (a: { win: boolean }[]) => a.filter(x => x.win).length / a.length;
    const avg = (a: { wave: number }[]) => a.reduce((x, y) => x + y.wave, 0) / a.length;
    console.log(stage + ' win smart ' + wins(s).toFixed(2) + ' human ' + wins(h).toFixed(2) + ' dumb ' + wins(d).toFixed(2) + ' · avg wave ' + avg(s).toFixed(1) + '/' + avg(h).toFixed(1) + '/' + avg(d).toFixed(1));
    expect(wins(s)).toBeGreaterThan(0.01);
    expect(wins(s)).toBeLessThan(0.5);
    expect(wins(h)).toBeLessThan(0.3);
    expect(wins(d)).toBe(0);
    // careful play must pay off. Average wave alone is a near tie now (careless runs die of a full board on 14-18, careful ones at the 15 and 20 bosses), so compare the score
    const score = (a: { score: number }[]) => a.reduce((x, y) => x + y.score, 0) / a.length;
    expect(score(s)).toBeGreaterThan(score(d));
    const myth = s.filter(x => x.mythW > 0);
    expect(myth.reduce((a, b) => a + b.mythW, 0) / Math.max(1, myth.length)).toBeGreaterThan(5); // mythics are no longer an early-game freebie
  }, 120000);
});
describe('every unit attacks, poor matchups miss (2026-12-01)', () => {
  const still = (s: ReturnType<typeof newSim>, id: string, at = 5) => { const e = spawn(s, id, '', '', at)!; e.hp = e.max = 1e9; e.def = { ...e.def, spd: 0, fade: 0, skill: null }; return e; };
  it('antibiotics shoot a cold but mostly miss, and barely scratch it', () => {
    const s = newSim(21);
    startWave(s); s.queue = [];
    place(s, 'abx', 0); still(s, 'cold');
    let shots = 0, miss = 0, noeff = 0;
    for (let i = 0; i < 400; i++) { tick(s, 0.05); for (const e of s.events) { if (e.t === 'shot') shots++; if (e.t === 'miss') miss++; if (e.t === 'noeff') noeff++; } s.events.length = 0; }
    expect(shots).toBeGreaterThan(10);
    expect(noeff).toBe(0);
    expect(miss / shots).toBeGreaterThan(0.6);
    const vsCold = s.dmgBy.abx || 0;
    const b = newSim(21); startWave(b); b.queue = []; place(b, 'abx', 0); still(b, 'bact');
    for (let i = 0; i < 400; i++) { tick(b, 0.05); b.events.length = 0; }
    expect(vsCold).toBeLessThan((b.dmgBy.abx || 0) * 0.05);
  });
  it('good matchups always land, bosses dodge what does not work on them even more', () => {
    const s = newSim(22); startWave(s);
    const cold = spawn(s, 'cold')!, boss = spawn(s, 'bossAsthma')!;
    expect(hitChance(2.5, cold)).toBe(1);
    expect(hitChance(0, boss)).toBeLessThan(hitChance(0, cold));
    expect(hitChance(0.5, cold)).toBeGreaterThan(hitChance(0, cold));
  });
});

describe('learning rules added 2026-12-01', () => {
  it('a flu vaccine works only after it has been on the board for a while', () => {
    const run = (wait: number): number => {
      const s = newSim(23);
      startWave(s); s.queue = [];
      place(s, 'macro', 0); const v = place(s, 'vax', 19); s.cells[v]!.age = wait;
      const e = spawn(s, 'flu', '', '', 5)!; e.hp = e.max = 1e9; e.def = { ...e.def, spd: 0 };
      for (let i = 0; i < 20; i++) tick(s, 0.05);
      return s.dmgBy.macro || 0;
    };
    expect(run(30)).toBeGreaterThan(run(0) * 1.3);
  });
  it('the inhaled controller grows with steady use and starts over when sold', () => {
    const s = newSim(24);
    const i = place(s, 'ics');
    expect(steadyOf(s, 'ics')).toBeCloseTo(0.5);
    s.cells[i]!.age = 30;
    expect(steadyOf(s, 'ics')).toBeCloseTo(1);
    sell(s, i); place(s, 'ics');
    expect(steadyOf(s, 'ics')).toBeCloseTo(0.5);
    expect(steadyOf(s, 'abx')).toBe(1);
  });
  it('an acid reducer dulls stomach acid against food-poisoning germs', () => {
    const run = (ppi: boolean): number => {
      const s = newSim(25, { stage: 'stomach' });
      startWave(s); s.queue = [];
      place(s, 'gacid', 0); if (ppi) place(s, 'ppi', 19);
      const e = spawn(s, 'germ', '', '', 5)!; e.hp = e.max = 1e9; e.def = { ...e.def, spd: 0 };
      for (let i = 0; i < 100; i++) tick(s, 0.05);
      return s.dmgBy.gacid || 0;
    };
    expect(run(true)).toBeLessThan(run(false) * 0.6);
  });
  it('antibiotics on a cold count as misuse with the virus line', () => {
    const s = newSim(26);
    startWave(s); s.queue = [];
    place(s, 'abx'); spawn(s, 'cold', '', '', 5);
    s.events.length = 0;
    expect(useAbx(s)).toBe(0);
    expect(s.events.find(e => e.t === 'abx')!.wrong).toBe(true);
  });
  it('waves up to 10 keep their numbers and later waves get harder', () => {
    const base = (w: number): number => TUNE.hp * Math.pow(TUNE.grow, w - 1);
    for (let w = 1; w <= TUNE.late; w++) expect(hpScale(w)).toBeCloseTo(base(w));
    expect(TUNE.late).toBe(10);
    expect(hpScale(20)).toBeGreaterThan(base(20));
    expect(TUNE.lateBoss).toBeGreaterThan(1);
  });
});
