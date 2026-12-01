// Persistent notebook (localStorage). Everything the player learned survives between runs.
import { CARDS, type Card, type CardType } from '../data/desk';
import type { Meta } from '../core/meta';
import { SKIN, STAGE } from '../data/meta';

export interface Article { date: string; wave: number; win: boolean; headline: string; facts: string[]; lead: string; plan: string; score: number; }
export interface Save extends Meta {
  v: number; runs: number; best: number; wins: number; xp: number;
  seenUnits: string[]; seenEnemies: string[]; recipes: string[]; links: string[];
  wrong: Record<string, number>; card: Record<string, { ok: number; no: number }>;
  articles: Article[]; muted: boolean; speed: number;
  /** one-time on-screen explanations already shown */ tips: string[];
  /** gacha record per tier across runs: tries and hits */ gacha: Record<string, { n: number; ok: number }>;
  /** selected stage on the home screen, best score and clears per stage */ stage: string; bestScore: Record<string, number>; bestWave: Record<string, number>; clears: Record<string, number>;
}
const KEY = 'body-defense.v1';

export function loadSave(): Save {
  const base: Save = { v: 1, runs: 0, best: 0, wins: 0, xp: 0, seenUnits: [], seenEnemies: [], recipes: [], links: [], wrong: {}, card: {}, articles: [], muted: false, speed: 1, tips: [], gacha: {},
    stage: 'airway', bestScore: {}, bestWave: {}, clears: {}, money: 0, chests: {}, skins: {}, equip: {}, attendLast: '', attendCount: 0, newSkins: [] };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      // keep only fields whose type matches the defaults, so an old or damaged save never breaks the game
      const p = JSON.parse(raw) as Record<string, unknown>, b = base as unknown as Record<string, unknown>, out: Record<string, unknown> = { ...b };
      for (const k of Object.keys(b)) { const v = p[k]; if (v !== undefined && v !== null && typeof v === typeof b[k] && Array.isArray(v) === Array.isArray(b[k])) out[k] = v; }
      // counters must be non-negative numbers, and number tables must hold numbers only
      for (const k of ['runs', 'best', 'wins', 'xp', 'money', 'attendCount', 'speed']) { const v = out[k] as number; if (!Number.isFinite(v) || v < 0) out[k] = b[k]; }
      for (const k of ['chests', 'skins', 'bestScore', 'bestWave', 'clears', 'wrong']) {
        const t = out[k] as Record<string, unknown>, clean: Record<string, number> = {};
        for (const [id, v] of Object.entries(t)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) clean[id] = Math.floor(v);
        out[k] = clean;
      }
      for (const k of ['seenUnits', 'seenEnemies', 'recipes', 'links', 'tips', 'newSkins']) out[k] = (out[k] as unknown[]).filter(x => typeof x === 'string');
      // only stages and skins that exist, so a removed skin or a typo never reaches the game
      for (const k of ['chests', 'bestScore', 'bestWave', 'clears']) out[k] = Object.fromEntries(Object.entries(out[k] as Record<string, number>).filter(([id]) => STAGE[id]));
      out.skins = Object.fromEntries(Object.entries(out.skins as Record<string, number>).filter(([id, lv]) => SKIN[id] && lv > 0));
      const owned = out.skins as Record<string, number>;
      out.equip = Object.fromEntries(Object.entries(out.equip as Record<string, unknown>).filter(([unit, v]) => typeof v === 'string' && SKIN[v] && SKIN[v].unit === unit && owned[v]));
      out.newSkins = (out.newSkins as string[]).filter(id => SKIN[id]);
      if (!STAGE[out.stage as string]) out.stage = base.stage;
      return out as unknown as Save;
    }
  } catch { /* storage unavailable */ }
  return base;
}
export function store(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }
export function addOnce(list: string[], id: string): boolean { if (list.includes(id)) return false; list.push(id); return true; }

export const RANKS: [number, string][] = [[0, '수습기자'], [300, '1년차 기자'], [800, '건강팀 기자'], [1600, '선임기자'], [3000, '데스크']];
export function rankOf(xp: number): { name: string; next: number } {
  let name = RANKS[0][1], next = RANKS[1][0];
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i][0]) { name = RANKS[i][1]; next = i + 1 < RANKS.length ? RANKS[i + 1][0] : 0; }
  return { name, next };
}

/** Spaced repetition: cards answered wrong (any stage) come back first, then the least-seen card of the type in rotation from this stage. */
export function pickCard(save: Save, turn: number, stage = 'airway'): Card {
  const wrong = CARDS.filter(c => (save.wrong[c.id] || 0) > 0);
  if (wrong.length && Math.random() < 0.5) return wrong[Math.floor(Math.random() * wrong.length)];
  const types: CardType[] = ['term', 'judge', 'title', 'number'];
  const type = types[turn % 4], here = CARDS.filter(c => c.type === type && (!c.st || c.st === stage));
  const pool = here.length ? here : CARDS.filter(c => c.type === type);
  const seen = (c: Card): number => { const s = save.card[c.id]; return s ? s.ok + s.no : 0; };
  const min = Math.min(...pool.map(seen)), least = pool.filter(c => seen(c) === min);
  return least[Math.floor(Math.random() * least.length)];
}
