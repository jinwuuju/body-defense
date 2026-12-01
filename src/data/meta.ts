// Meta progression: stages on the home screen, skins (cute accessories with small bonuses), stage chests, attendance.
// A stage chest only ever holds skins for that stage's units. A new stage adds a STAGES entry and its SKIN_PAIRS.
import { STAGE_DATA, UNIT, UNITS } from './defs';

/** open: the stage has content. A player unlocks it by clearing the stage before it once (unlocked() in core/meta.ts). */
export interface StageDef { id: string; n: number; name: string; sub: string; open: boolean; units: string[]; color: string; }
export const STAGES: StageDef[] = [
  { id: 'airway', n: 1, name: '코·기도', sub: '코에서 폐포까지', open: true, units: UNITS.map(u => u.id), color: '#f29bb0' },
  { id: 'stomach', n: 2, name: '식도·위', sub: '삼킨 뒤 위산 속으로', open: true, units: STAGE_DATA.stomach.units.map(u => u.id), color: '#f2b36f' },
  { id: 'gut', n: 3, name: '소장·췌장', sub: '흡수가 일어나는 길', open: false, units: [], color: '#e8d06a' },
  { id: 'liver', n: 4, name: '간', sub: '몸의 화학 공장', open: false, units: [], color: '#c98a62' },
  { id: 'heart', n: 5, name: '심장·혈관', sub: '온몸을 도는 길', open: false, units: [], color: '#e0607f' },
  { id: 'body', n: 6, name: '전신 순환', sub: '뇌·콩팥·뼈·피부', open: false, units: [], color: '#8fb0ff' },
  { id: 'colon', n: 7, name: '대장·배출', sub: '마지막 관문', open: false, units: [], color: '#a8998a' },
];
export const STAGE: Record<string, StageDef> = Object.fromEntries(STAGES.map(s => [s.id, s]));

export const RARITY = ['보통', '희귀', '영웅', '전설'];
export const RARITY_COLOR = ['#d6dce6', '#6fb3f2', '#b98cf5', '#f6c453'];
/** chest odds per rarity, in percent */
export const RARITY_W = [50, 30, 15, 5];
/** bonus per rarity at level 1 (fraction); each duplicate adds +1%p up to SKIN_MAX_LV. Support units give half, team-wide. */
export const SKIN_STAT = [0.01, 0.02, 0.03, 0.04];
export const SKIN_MAX_LV = 3;
/** money returned for a duplicate once the skin is at max level */
export const DUP_MONEY = [30, 60, 120, 300];
export const CHEST_PRICE = 300;

export interface AccDef { name: string; r: number; }
export const ACCS: Record<string, AccDef> = {
  sprout: { name: '새싹 핀', r: 0 }, star: { name: '별 머리핀', r: 0 }, bow: { name: '리본', r: 0 },
  nurse: { name: '간호사 모자', r: 1 }, cat: { name: '고양이 귀', r: 1 }, party: { name: '파티 모자', r: 1 }, bear: { name: '곰돌이 귀', r: 1 }, chef: { name: '요리사 모자', r: 1 },
  bunny: { name: '토끼 머리띠', r: 2 }, flower: { name: '꽃 화관', r: 2 }, chick: { name: '병아리 친구', r: 2 }, heart: { name: '하트 더듬이', r: 2 },
  wizard: { name: '마법사 모자', r: 3 }, devil: { name: '꼬마 악마 뿔', r: 3 },
};

/** Two accessories per unit for each stage. The first gives damage, the second attack speed; support units give a small team-wide damage bonus. */
const SKIN_PAIRS: Record<string, [string, string, string][]> = {
  airway: [
    ['hair', 'sprout', 'cat'], ['mucus', 'bow', 'chick'], ['cilia', 'star', 'bunny'],
    ['cough', 'party', 'heart'], ['macro', 'bear', 'wizard'], ['mask', 'nurse', 'flower'],
    ['neutro', 'bow', 'cat'], ['anti', 'star', 'devil'], ['vax', 'nurse', 'bunny'],
    ['abx', 'party', 'chick'], ['avx', 'bear', 'wizard'], ['ics', 'sprout', 'flower'],
    ['esc', 'flower', 'devil'], ['memory', 'cat', 'wizard'], ['guard', 'nurse', 'heart'],
  ],
  stomach: [
    ['saliva', 'sprout', 'chick'], ['peri', 'bow', 'bunny'], ['gmucus', 'star', 'heart'],
    ['gacid', 'chef', 'flower'], ['iga', 'bear', 'wizard'], ['habit', 'nurse', 'bunny'],
    ['les', 'bow', 'cat'], ['lympho', 'star', 'devil'], ['screen', 'chef', 'flower'],
    ['erad', 'party', 'chick'], ['ppi', 'sprout', 'party'], ['endo', 'bear', 'wizard'],
    ['antireflux', 'flower', 'devil'], ['mucwall', 'cat', 'wizard'], ['hpguard', 'nurse', 'heart'],
  ],
};

export type SkinStat = 'dmg' | 'spd' | 'all';
export interface SkinDef { id: string; stage: string; unit: string; acc: string; r: number; stat: SkinStat; }
export const SKINS: SkinDef[] = Object.entries(SKIN_PAIRS).flatMap(([stage, pairs]) => pairs.flatMap(([unit, a, b]) => [a, b].map((acc, k): SkinDef => ({
  id: unit + '.' + acc, stage, unit, acc, r: ACCS[acc].r, stat: UNIT[unit].dmg <= 0 ? 'all' : k === 0 ? 'dmg' : 'spd',
}))));
export const SKIN: Record<string, SkinDef> = Object.fromEntries(SKINS.map(s => [s.id, s]));
export const STAT_NAME: Record<SkinStat, string> = { dmg: '피해', spd: '공격 속도', all: '모든 유닛 피해' };

/** Daily attendance, a 7-day cycle that keeps counting (missing a day does not reset it). */
export interface AttendReward { money?: number; chest?: number; }
export const ATTEND: AttendReward[] = [{ money: 100 }, { chest: 1 }, { money: 150 }, { chest: 1 }, { money: 200 }, { money: 250 }, { chest: 2 }];
