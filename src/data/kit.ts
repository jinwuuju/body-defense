// Shared shapes and builders for stage data. Each stage (airway in defs.ts, stomach.ts, ...) is built with these,
// and the simulation reads the rules of the stage it runs from StageData instead of hard-coded ids.
export type Kind = 'dust' | 'pm' | 'pollen' | 'smoke' | 'cold' | 'flu' | 'bact' | 'resist' | 'asthma' | 'wrong'
  | 'food' | 'salt' | 'acid' | 'germ' | 'nsaid' | 'hp' | 'hpres' | 'ulcer';
export type Fam = 'struct' | 'immune' | 'prevent' | 'med';

export interface UnitDef {
  id: string; name: string; plain: string; tier: number; fam: Fam;
  dmg: number; cd: number; range: number; aoe: number; all: boolean;
  def: number; mult: Partial<Record<Kind, number>>;
  slow: number; knock: number; mark: boolean; execute: number;
  /** attack speed halves while an enemy of this kind is on the field (smoke dulls cilia, painkillers thin the mucus) */
  weak: Kind | '';
  passive: string; fact: string; pitfall: string;
  /** seconds on the board to reach full strength for a unit that works by steady use (an inhaled controller): its boss damage runs 0.5x → 1x, selling starts over. 0 = none */
  steady: number;
}

const BASE = { dmg: 0, cd: 1, range: 60, aoe: 0, all: false, def: 1, mult: {}, slow: 0, knock: 0, mark: false, execute: 0, weak: '' as Kind | '', passive: '', steady: 0 };
type Need = 'id' | 'name' | 'plain' | 'tier' | 'fam' | 'fact' | 'pitfall';
export function unit(d: Partial<UnitDef> & Pick<UnitDef, Need>): UnitDef { return { ...BASE, ...d } as UnitDef; }

/** Boss skill: every `every` seconds it spawns enemies around itself (offsets along the loop) and may shrink the symptom cap. */
export interface BossSkill { every: number; text: string; spawn: [string, number][]; cap: number; }
export interface EnemyDef {
  id: string; kind: Kind; name: string; plain: string; hp: number; spd: number; gold: number; r: number; boss: boolean; elite: boolean; fact: string; pitfall: string;
  /** seconds until it fades by itself (0 = never) */ fade: number;
  /** a boss takes half damage while any enemy of these kinds is on the field; trigText says why on the boss bar */
  triggers: Kind[]; trigText: string;
  /** unit whose presence deals steady damage to this boss and stops its regeneration; without one the boss heals ('' = neither) */
  ctrl: string;
  skill: BossSkill | null;
  /** relation unlocked in the notebook the first time it appears ('' = none) */ link: string;
}
export interface EnemyExtra { fade?: number; triggers?: Kind[]; trigText?: string; ctrl?: string; skill?: BossSkill; link?: string; }
export function enemy(id: string, kind: Kind, name: string, hp: number, spd: number, gold: number, r: number, plain: string, fact: string, pitfall: string, rank = 0, x: EnemyExtra = {}): EnemyDef {
  return {
    id, kind, name, plain, hp, spd, gold, r, boss: rank === 2, elite: rank === 1, fact, pitfall,
    fade: x.fade || 0, triggers: x.triggers || [], trigText: x.trigText || '', ctrl: x.ctrl || '', skill: x.skill || null, link: x.link || '',
  };
}

export interface WaveDef { spawns: [string, number][]; boss: string; time: number; }
export function wave(spawns: [string, number][], boss = '', time = 22): WaveDef { return { spawns, boss, time }; }

export interface ZoneDef { name: string; line: string; wall: string; lumen: string; edge: string; floor: string; tile: string; }
/** needs may repeat an id: each entry is one unit consumed. */
export interface Recipe { id: string; needs: string[]; q: string; expl: string; link: string; }
export interface LinkDef { id: string; text: string; }

/** Prevention at the entrance: each `unit` on the board stops `per` of the matching enemies, up to `max`. Bosses and elites always get in. */
export interface BlockRule { unit: string; per: number; max: number; only: Kind[]; skip: Kind[]; }
/** Passive damage buff while `unit` is on the board: by attacker family, by target kind, or against bosses and elites (rank). */
// by: only these attacker units (a mul below 1 weakens them: an acid reducer dulls stomach acid against germs).
// delay: seconds `unit` must sit on the board before the buff starts (a vaccine needs time to build immunity); ready: the pop line when it does.
export interface BuffRule { unit: string; fam?: Fam; kind?: Kind; rank?: boolean; by?: string[]; delay?: number; ready?: string; mul: number; }
/** Complication: if `boss` lives longer than `limit` seconds, enemy `id` comes `mul` times as often from wave `from`. */
export interface CompRule { boss: string; limit: number; from: number; id: string; mul: number; bad: string; good: string; }
/** Manual skill of a legendary unit: it hits every enemy of `kinds`. Used with none on the field it is misuse; 3 misuses bring two `resist`. */
export interface SkillRule { unit: string; name: string; kinds: Kind[]; resist: string; target: string; miss: string; banner: string; bannerSub: string; tip: string;
  /** misuse line used instead of `miss` when enemies of these kinds are on the field (a cold is a virus, heartburn is not an infection) */ wrong?: { kinds: Kind[]; text: string }; }
/** One-time bubble shown next to the first `enemy` of its kind on the field. */
export interface StageTip { key: string; enemy: string; html: string; /** show next to the first cell of this unit instead (enemy '') */ unit?: string; }

/** Everything one stage (organ) needs. Ids of units, enemies and links are unique across stages. */
export interface StageData {
  id: string;
  units: UnitDef[]; enemies: EnemyDef[]; waves: WaveDef[]; zones: ZoneDef[]; recipes: Recipe[]; links: LinkDef[];
  quips: Record<string, string>;
  /** enemy kinds met in this stage, for unit cards */ kinds: Kind[];
  block: BlockRule | null; buffs: BuffRule[];
  /** support unit that raises the symptom cap by 5 each, up to 3 ('' = none) */ capUnit: string;
  comp: CompRule | null; skill: SkillRule | null; tips: StageTip[];
  /** zone intro speaker per zone (index 0 unused: the run intro covers it) */ zoneFoe: string[];
  /** relations unlocked by reaching a wave */ waveLinks: [number, string][];
  /** relations unlocked the first time a unit is on the board */ unitLinks?: [string, string][];
  /** helpers listed on enemy cards besides the units that hit hard */ kindHelp: Partial<Record<Kind, string[]>>;
  /** run intro cut-in: two enemies and a unit say one line each */ intro: { title: string; sub: string; cast: [string, string, string]; lines: [string, string, string] };
  /** units that walk behind the reporter on the home screen when none wears a skin */ followers: string[];
}
