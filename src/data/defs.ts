// Shared constants, world 1 (nose to alveoli) and the stage registry. Medical lines are basic-level and unreviewed drafts.
// Stage shapes and builders live in kit.ts; stage 2 (esophagus and stomach) in stomach.ts.
import { enemy, unit, wave, type EnemyDef, type Fam, type Kind, type LinkDef, type Recipe, type StageData, type UnitDef, type WaveDef, type ZoneDef } from './kit';
import { STOMACH } from './stomach';
export type { BossSkill, EnemyDef, Fam, Kind, LinkDef, Recipe, StageData, UnitDef, WaveDef, ZoneDef } from './kit';

export const KIND_NAME: Record<Kind, string> = {
  dust: '큰 먼지', pm: '미세먼지', pollen: '꽃가루', smoke: '담배 연기', cold: '감기 바이러스',
  flu: '독감 바이러스', bact: '세균', resist: '내성균', asthma: '천식 염증', wrong: '오답',
  food: '음식 덩어리', salt: '짠 음식', acid: '역류 위산', germ: '식중독균', nsaid: '소염진통제', hp: '헬리코박터', hpres: '내성 헬리코박터', ulcer: '위궤양',
};
// Balance knobs (tuned with tests/sweep and tests/diag.test.ts). hp/grow/cnt: enemy hp, growth per wave and count;
// boss: boss hp multiplier; gold: kill gold multiplier; sumStep/sumMax: summon cost growth and cap; odds: hero/legend summon odds.
// 2026-12-01 target: human-like bot about 13-15%, careless bot 0% (luck decides the close runs). With the quizzes off (FLOW)
// the careful bot only differs by faster hands, so it lands near the human-like one (docs/GUIDE.md §7, §14).
// waveCoin/waveGold: what an even-wave clear pays while the desk call is off (the coin and gold a right answer used to pay);
// supply: 1 = the boss's key unit arrives as support while the briefing is off.
// late: waves up to this one keep the numbers above; after it lateGrow (extra hp growth per wave), lateCnt (enemy count) and lateBoss (boss hp) make the second half harder.
// offHit/offDmg: every unit attacks everything; against an enemy it does not work on (mult 0) a shot lands offHit of the time (bosses half that) and deals offDmg (docs/GUIDE.md §15).
export const TUNE = { hp: 1.3, grow: 1.26, cnt: 1.7, boss: 1.0, gold: 1, sumStep: 2, sumMax: 60, odds: 1, waveCoin: 1, waveGold: 25, supply: 1, late: 10, lateGrow: 1.04, lateCnt: 1.1, lateBoss: 1.15, offHit: 0.25, offDmg: 0.25 };
/** Learning layers that stop the game: the desk-call quiz after even waves, the boss briefing quiz, the deadline steps after a run.
 *  Temporarily off (2026-12-01 play feedback: quizzes break the flow of the game). Set true to bring one back; its rewards return with it. */
export const FLOW = { desk: false, brief: false, deadline: false };
export const TIER_NAME = ['일반', '희귀', '영웅', '전설', '신화'];
export const TIER_COLOR = ['#b9c0cc', '#6fb3f2', '#b98cf5', '#f6c453', '#ff7a8a'];
export const TIER_SELL = [8, 20, 50, 120, 300];

// Probability gacha in the style of random-defense games: pay coins, roll once at the shown odds. Balance knobs.
export interface GachaOpt { tier: number; p: number; cost: number; }
export const GACHA: GachaOpt[] = [{ tier: 1, p: 0.6, cost: 1 }, { tier: 2, p: 0.2, cost: 1 }, { tier: 3, p: 0.1, cost: 2 }];
export const FAM_NAME: Record<Fam, string> = { struct: '구조·생리', immune: '면역', prevent: '예방', med: '의료' };


export const UNITS: UnitDef[] = [
  unit({ id: 'hair', name: '코털', plain: '입구에서 큰 먼지를 거르는 털', tier: 0, fam: 'struct', dmg: 6, cd: 0.45, range: 56, def: 0, mult: { dust: 1.6, pollen: 1.3, wrong: 1 },
    fact: '콧구멍 안쪽의 털이 큰 먼지를 먼저 거른다. 미세먼지처럼 아주 작은 입자와 바이러스는 그대로 통과한다.', pitfall: '「코로 숨 쉬면 미세먼지가 걸러진다」고 쓰면 틀린다.' }),
  unit({ id: 'mucus', name: '점액', plain: '먼지와 병원체를 붙잡는 끈끈한 액체', tier: 0, fam: 'struct', dmg: 4, cd: 0.8, range: 60, slow: 0.35, mult: { smoke: 0, asthma: 0.7 },
    fact: '술잔세포가 만드는 끈끈한 점액이 먼지와 병원체를 붙잡는다. 콧물과 가래의 정체다.', pitfall: '가래는 「나쁜 것」이 아니라 방어 장치다. 색만으로 세균 감염을 단정하지 않는다.' }),
  unit({ id: 'cilia', name: '섬모', plain: '점액을 목 쪽으로 쓸어 올리는 가는 털', tier: 0, fam: 'struct', dmg: 6, cd: 0.6, range: 58, knock: 5, weak: 'smoke', mult: { smoke: 0.5, asthma: 0.7 },
    fact: '기도 세포 위의 가는 털이 물결치며 점액을 목 쪽으로 쓸어 올린다. 담배 연기가 있으면 둔해진다.', pitfall: '섬모(기도 세포의 털)와 코털(콧구멍의 털)은 다른 구조다.' }),
  unit({ id: 'cough', name: '기침', plain: '이물질을 세게 밀어내는 반사', tier: 1, fam: 'struct', dmg: 60, cd: 2.2, range: 70, aoe: 26, knock: 14, mult: { asthma: 0.7 },
    fact: '기도에 이물질이 닿으면 공기를 세게 내뿜어 밀어낸다. 몸을 지키는 반사다.', pitfall: '기침은 병이 아니라 증상이다. 「기침을 멈추는 것」과 「원인을 치료하는 것」을 구분한다.' }),
  unit({ id: 'macro', name: '대식세포', plain: '먼지와 세균을 삼키는 면역세포', tier: 1, fam: 'immune', dmg: 45, cd: 1.0, range: 54, execute: 0.15, mult: { bact: 1.5, resist: 1.5, dust: 1.2, pm: 1.5, cold: 0.7, flu: 0.7, smoke: 0, asthma: 0 },
    fact: '폐포를 돌아다니며 먼지와 세균을 삼킨다. 코털을 통과한 미세먼지도 여기서 걸린다.', pitfall: '「면역력」을 하나의 수치처럼 쓰지 않는다. 세포마다 하는 일이 다르다.' }),
  unit({ id: 'mask', name: '마스크·손씻기', plain: '덜 들어오게 막는 예방', tier: 1, fam: 'prevent', passive: '입구에서 적의 7%를 차단한다(최대 35%). 담배 연기는 막지 못한다.',
    fact: '병원체와 먼지가 들어오는 길 자체를 줄인다. 싸우기 전에 덜 들어오게 하는 것이 예방이다.', pitfall: '「100% 차단」은 없다. 예방 효과는 「줄인다」로 쓴다.' }),
  unit({ id: 'neutro', name: '호중구', plain: '감염 부위에 가장 먼저 몰려오는 백혈구', tier: 2, fam: 'immune', dmg: 50, cd: 0.35, range: 60, def: 0.5, mult: { bact: 2, resist: 2, cold: 0.6, flu: 0.6, pollen: 0.3, smoke: 0, asthma: 0, wrong: 1 },
    fact: '감염이 생기면 가장 먼저 몰려와 세균을 잡는다. 싸우고 죽은 호중구가 쌓인 것이 고름이다.', pitfall: '내성균은 약이 안 듣는 것이지 면역세포를 피하는 것이 아니다.' }),
  unit({ id: 'anti', name: '항체', plain: '특정 병원체에만 들어맞는 표식', tier: 2, fam: 'immune', dmg: 110, cd: 0.9, range: 72, mark: true, def: 0, mult: { cold: 1.3, flu: 1.3, bact: 1.3, resist: 1.3, wrong: 1 },
    fact: 'B세포가 만드는 Y자 단백질. 특정 병원체에만 들어맞아 표식을 남기고, 다른 면역세포가 그 표식을 보고 공격한다.', pitfall: '「항체가 있다」와 「안 걸린다」는 같은 말이 아니다.' }),
  unit({ id: 'vax', name: '독감 백신', plain: '독감 바이러스를 미리 보여 주는 훈련', tier: 2, fam: 'prevent', passive: '놓고 12초 뒤부터 면역 계열이 독감 바이러스에 주는 피해 +60%(항체가 생길 시간이 필요하다). 감기 바이러스에는 효과가 없다.',
    fact: '독감 바이러스를 미리 보여 줘 면역을 훈련시킨다. 맞고 2주쯤 지나야 효과가 나므로 유행 전에 맞는다. 감기에는 효과가 없고, 유행하는 바이러스가 바뀌어 해마다 맞는다.', pitfall: '「맞아도 걸린다」와 「소용없다」는 다르다. 걸릴 위험과 중증 위험을 줄인다.' }),
  unit({ id: 'abx', name: '항생제', plain: '세균만 잡는 약', tier: 3, fam: 'med', dmg: 300, cd: 1.2, range: 80, def: 0, mult: { bact: 2.5 }, passive: '「투여」 스킬 사용 가능. 세균이 없을 때 쓰면 오남용이 쌓여 내성균이 나타난다.',
    fact: '세균을 죽이거나 못 자라게 한다. 바이러스가 원인인 감기와 독감에는 듣지 않는다. 필요 없을 때 쓰면 내성균이 늘어난다.', pitfall: '소염제, 해열제와 섞어 쓰지 않는다. 항생제는 세균에만 작용한다.' }),
  unit({ id: 'avx', name: '항바이러스제', plain: '독감 바이러스가 불어나는 것을 막는 약', tier: 3, fam: 'med', dmg: 320, cd: 1.0, range: 80, def: 0, mult: { flu: 2.5 },
    fact: '독감 바이러스가 몸속에서 불어나는 것을 막는다. 증상 초기에 쓸수록 효과가 크다. 감기 바이러스에 쓰는 약이 아니다.', pitfall: '항바이러스제는 바이러스마다 다르다. 「바이러스 약」으로 뭉뚱그리지 않는다.' }),
  unit({ id: 'ics', name: '흡입 조절제', plain: '기도 염증을 가라앉히는 흡입약', tier: 3, fam: 'med', steady: 30, passive: '증상 한도 +5(최대 3개). 천식 염증에 지속 피해를 주고 재생을 막는다. 꾸준히 둬야 제 힘이 난다(놓을 때 절반 → 30초 뒤 100%). 팔면 처음부터.',
    fact: '기도의 염증을 가라앉히는 흡입 스테로이드. 증상이 없을 때도 꾸준히 써서 발작을 줄이는 조절제다. 숨찰 때 잠깐 쓰는 완화제와 다르다.', pitfall: '「스테로이드」라는 말만으로 위험을 강조하지 않는다. 흡입약은 먹는 약과 다르다.' }),
  unit({ id: 'esc', name: '점액섬모 에스컬레이터', plain: '기도의 자체 청소 장치', tier: 4, fam: 'struct', dmg: 45, cd: 0.5, range: 90, all: true, knock: 3, slow: 0.3, weak: 'smoke', mult: { smoke: 0.5, asthma: 0.7 },
    fact: '점액이 붙잡고, 섬모가 목 쪽으로 올리고, 기침이 밖으로 내보낸다. 기도는 이렇게 스스로 청소한다.', pitfall: '흡연과 건조한 공기는 이 청소를 느리게 한다.' }),
  unit({ id: 'memory', name: '면역 기억', plain: '한 번 본 병원체를 기억하는 면역', tier: 4, fam: 'immune', dmg: 600, cd: 0.7, range: 90, mark: true, def: 0, mult: { cold: 1.5, flu: 2, bact: 1.5, resist: 1.5, wrong: 1 },
    fact: '백신이나 감염으로 병원체를 한 번 겪으면 기억세포가 남아, 다음에는 항체를 훨씬 빨리 만든다.', pitfall: '기억의 지속 기간은 병원체마다 다르다. 「평생 면역」을 함부로 쓰지 않는다.' }),
  unit({ id: 'guard', name: '폐렴 방어선', plain: '예방·면역·치료의 삼중 방어', tier: 4, fam: 'med', dmg: 800, cd: 0.8, range: 95, aoe: 20, def: 0.4, mult: { bact: 2.5, resist: 1.5, asthma: 0, smoke: 0 },
    fact: '덜 들어오게 막고(예방), 호중구가 싸우고(면역), 항생제가 세균을 잡는다(치료). 세균성 폐렴의 세 방어선이다.', pitfall: '폐렴구균 백신은 폐렴 전체가 아니라 폐렴구균 감염을 겨냥한다.' }),
];
/** Every unit of every stage, by id. */
export const UNIT: Record<string, UnitDef> = Object.fromEntries(UNITS.concat(STOMACH.units).map(u => [u.id, u]));
export const POOL: string[][] = [0, 1, 2, 3].map(t => UNITS.filter(u => u.tier === t).map(u => u.id));


export const ENEMIES: EnemyDef[] = [
  enemy('dust', 'dust', '큰 먼지', 40, 16, 2, 5, '코털과 점액에 걸리는 큰 입자', '눈에 보일 만큼 큰 먼지는 대부분 코에서 걸러진다.', '「먼지」와 「미세먼지」를 구분 없이 쓰면 대책도 뒤섞인다.'),
  enemy('pm', 'pm', '미세먼지', 24, 26, 2, 3, '코털을 통과하는 아주 작은 입자', '지름 2.5마이크로미터 이하(PM2.5)는 코와 기관지를 지나 폐포까지 닿을 수 있다. 폐포에서는 대식세포가 삼킨다.', '「코로 숨 쉬면 걸러진다」는 큰 먼지에만 맞는 말이다.', 0, { link: 'pm' }),
  enemy('pollen', 'pollen', '꽃가루', 55, 15, 3, 5, '알레르기와 천식 발작을 부르는 입자', '꽃가루 자체는 해롭지 않다. 면역이 과하게 반응하는 사람에게 비염과 천식 발작의 유발 요인이 된다.', '알레르기를 「면역력이 약해서」라고 쓰면 틀린다. 면역이 과하게 반응하는 것이다.'),
  enemy('smoke', 'smoke', '담배 연기', 80, 12, 3, 6, '섬모를 둔하게 만드는 위험인자', '담배 연기는 섬모의 움직임을 둔하게 하고 기도에 염증을 일으킨다. 청소가 느려지면 감염에 취약해진다.', '흡연의 해를 폐암만으로 좁히지 않는다. 감염과 천식 악화로도 이어진다.', 0, { fade: 14, link: 'smoke' }),
  enemy('cold', 'cold', '감기 바이러스', 45, 20, 3, 5, '200종이 넘는 감기의 원인', '감기를 일으키는 바이러스는 200종이 넘어 백신도 전용 치료제도 없다. 대부분 몸의 면역이 일주일 안팎에 해결한다.', '「감기약」은 증상을 덜어 줄 뿐 바이러스를 없애지 않는다.'),
  enemy('flu', 'flu', '독감 바이러스', 85, 22, 4, 5, '감기와는 다른 인플루엔자 바이러스', '독감은 인플루엔자 바이러스 감염이다. 갑작스러운 고열과 몸살이 특징이고, 백신과 항바이러스제가 있다.', '「독한 감기」라고 쓰면 틀린다. 원인 바이러스가 다른 별개의 병이다.'),
  enemy('bact', 'bact', '세균', 120, 13, 5, 6, '항생제가 듣는 단세포 생물', '폐렴구균 같은 세균은 스스로 불어나는 생물이다. 바이러스와 달리 항생제로 잡을 수 있다.', '세균과 바이러스를 뭉뚱그려 「균」이라고 쓰면 항생제 오해를 키운다.'),
  enemy('resist', 'resist', '내성균', 260, 12, 12, 6, '항생제가 듣지 않는 세균', '항생제를 견디는 세균이다. 내성은 사람이 아니라 세균에게 생기고, 불필요한 항생제 사용이 내성균을 늘린다. 면역세포는 여전히 잡을 수 있다.', '「내 몸에 내성이 생긴다」는 표현은 틀리다.', 1, { link: 'abx-resist' }),
  enemy('wrong', 'wrong', '오답', 220, 12, 10, 6, '틀린 문제가 돌아왔다', '잡으면 취재 코인을 얻고 정답을 다시 확인한다.', '', 1),
  enemy('pmstorm', 'pm', '미세먼지 폭풍', 900, 11, 40, 9, '코털로는 못 막는다', '미세먼지가 짙은 날은 코의 거름 장치만으로는 부족하다. 점액과 섬모, 폐포의 대식세포가 뒤를 받친다.', '농도 「나쁨」 기준은 기관마다 다르다. 어느 기준인지 밝힌다.', 1),
  enemy('bossFlu', 'flu', '독감 대유행', 18000, 9, 150, 12, '빠르게 불어나는 인플루엔자', '인플루엔자는 빠르게 불어나며 퍼진다. 백신으로 훈련된 면역과 항바이러스제가 듣고, 항생제는 듣지 않는다.', '독감 유행 기사에 감기 대처법을 섞지 않는다.', 2,
    { skill: { every: 5, text: '증식', spawn: [['flu', 4], ['flu', -6]], cap: 0 } }),
  enemy('bossAsthma', 'asthma', '천식 발작', 12300, 7, 200, 13, '기도가 붓고 좁아진다', '천식은 기도의 만성 염증이다. 꽃가루와 연기 같은 유발 요인이 있으면 기도가 붓고 좁아진다. 면역의 과민 반응이라 면역세포와 항생제로는 잡지 못하고, 흡입 조절제가 염증을 가라앉힌다.', '조절제(꾸준히)와 완화제(숨찰 때)를 구분해 쓴다.', 2,
    { skill: { every: 7, text: '유발 요인', spawn: [['pollen', 4], ['pollen', -6], ['smoke', -12]], cap: 0 }, ctrl: 'ics', triggers: ['pollen', 'smoke'], trigText: '유발 요인이 있어 피해 절반' }),
  enemy('bossPneu', 'bact', '세균성 폐렴', 340000, 7, 300, 13, '폐포에 진물이 찬다', '세균이 폐포에서 불어나면 진물이 차서 산소를 맞바꿀 자리가 준다. 세균성 폐렴에는 항생제가 듣는다.', '폐렴의 원인은 세균만이 아니다. 바이러스성도 있어 항생제가 늘 답은 아니다.', 2,
    { skill: { every: 6, text: '진물', spawn: [['bact', 4], ['bact', -6]], cap: 2 } }),
];
/** Every enemy of every stage, by id. */
export const ENEMY: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.concat(STOMACH.enemies).map(e => [e.id, e]));


export const WAVES: WaveDef[] = [
  wave([['dust', 10]]),
  wave([['dust', 10], ['pollen', 4]]),
  wave([['pollen', 8], ['dust', 8]]),
  wave([['pm', 10], ['dust', 5]]),
  wave([['pm', 12], ['pmstorm', 1]]),
  wave([['cold', 12], ['dust', 6]]),
  wave([['cold', 10], ['smoke', 3]]),
  wave([['bact', 6], ['cold', 8]]),
  wave([['flu', 8], ['cold', 8]]),
  wave([['flu', 6]], 'bossFlu', 60),
  wave([['pollen', 12], ['cold', 6]]),
  wave([['smoke', 5], ['pollen', 10]]),
  wave([['bact', 8], ['pm', 10]]),
  wave([['pollen', 10], ['smoke', 4], ['cold', 8]]),
  wave([['pollen', 4]], 'bossAsthma', 70),
  wave([['bact', 10], ['pm', 8]]),
  wave([['flu', 12], ['bact', 6]]),
  wave([['bact', 14]]),
  wave([['bact', 12], ['flu', 8], ['resist', 2]]),
  wave([['bact', 8]], 'bossPneu', 80),
];


export const ZONES: ZoneDef[] = [
  { name: '코안', line: '공기를 데우고, 적시고, 거른다', wall: '#e9a493', lumen: '#fde3d6', edge: '#b96f62', floor: '#f2b9a8', tile: '#f8cdbd' },
  { name: '인두·후두', line: '공기 길과 음식 길이 갈린다', wall: '#dd8f92', lumen: '#fbd5cf', edge: '#a85a66', floor: '#eaa7a6', tile: '#f3bcb9' },
  { name: '기관·기관지', line: '점액과 섬모가 쉬지 않고 청소한다', wall: '#e3a98a', lumen: '#fbe2cd', edge: '#ad7355', floor: '#edbd9f', tile: '#f5cfb6' },
  { name: '폐포', line: '산소와 이산화탄소를 맞바꾼다', wall: '#e79a9c', lumen: '#ffe8e4', edge: '#b0606c', floor: '#f1b3b1', tile: '#f9c9c6' },
];


export const RECIPES: Recipe[] = [
  { id: 'esc', needs: ['mucus', 'mucus', 'cilia', 'cilia', 'cough', 'cough'], q: '기도가 스스로 먼지를 내보내는 세 단계는?', expl: '점액이 붙잡고, 섬모가 목 쪽으로 올리고, 기침이 밖으로 내보낸다.', link: '점액 → 섬모 → 기침: 기도의 자체 청소' },
  { id: 'memory', needs: ['vax', 'macro', 'macro', 'anti', 'anti'], q: '백신이 다음 감염에 대비시키는 과정을 이루는 셋은?', expl: '백신이 병원체의 모양을 미리 보여 주면, 대식세포 같은 세포가 그 정보를 전달하고, B세포가 항체와 기억세포를 만들어 둔다.', link: '백신 → 정보 전달 → 항체·기억세포: 면역 기억' },
  { id: 'guard', needs: ['mask', 'neutro', 'neutro', 'abx'], q: '세균성 폐렴에 맞서는 예방·면역·치료를 하나씩 고르면?', expl: '손씻기와 마스크로 덜 들어오게 하고, 호중구가 세균과 싸우며, 항생제가 세균을 직접 잡는다.', link: '예방 + 면역 + 항생제: 세균성 폐렴의 세 방어선' },
];


export const LINKS: LinkDef[] = [
  { id: 'pm', text: '미세먼지 → 코털 통과 → 폐포의 대식세포가 처리' },
  { id: 'smoke', text: '담배 연기 → 섬모 둔화 → 감염에 취약' },
  { id: 'trigger', text: '꽃가루·연기(유발 요인) → 천식 발작' },
  { id: 'flu-pneu', text: '독감 → 기도 방어 약화 → 2차 세균성 폐렴' },
  { id: 'abx-resist', text: '항생제 오남용 → 내성균 증가' },
  { id: 'vax-wait', text: '백신 접종 → 약 2주 뒤 면역 → 유행 전에 맞는다' },
  { id: 'ics-steady', text: '천식 조절제 → 증상이 없어도 꾸준히 → 발작이 준다' },
];

// One-liners enemies say the first time they appear (and in intros). Each carries one fact.
export const QUIPS: Record<string, string> = {
  dust: '여긴 우리가 접수한다!', pm: '코털? 난 그냥 통과!', pollen: '에취! 간질간질~', smoke: '섬모야, 좀 쉬어…',
  cold: '우린 200종이 넘어!', flu: '감기랑 헷갈리지 마!', bact: '항생제만 없으면…', resist: '항생제? 안 통해!',
  wrong: '틀렸지? 다시 왔다!', pmstorm: '오늘 미세먼지 나쁨!', bossFlu: '고열과 몸살을 주마!', bossAsthma: '기도를 좁혀 주지!', bossPneu: '폐포에 물을 채워 주마!',
};
const AIRWAY_QUIPS: Record<string, string> = { ...QUIPS };
Object.assign(QUIPS, STOMACH.quips); // QUIPS holds every stage's lines (ids are unique)

const AIRWAY: StageData = {
  id: 'airway', units: UNITS, enemies: ENEMIES, waves: WAVES, zones: ZONES, recipes: RECIPES, links: LINKS, quips: AIRWAY_QUIPS,
  kinds: ['dust', 'pm', 'pollen', 'smoke', 'cold', 'flu', 'bact', 'resist', 'asthma'],
  block: { unit: 'mask', per: 0.07, max: 0.35, only: [], skip: ['smoke'] },
  buffs: [{ unit: 'vax', fam: 'immune', kind: 'flu', mul: 1.6, delay: 12, ready: '면역 완성!' }],
  capUnit: 'ics',
  comp: { boss: 'bossFlu', limit: 35, from: 16, id: 'bact', mul: 1.3, bad: '합병증 위험 ↑ 독감을 오래 끌어 세균이 늘었다', good: '독감을 빨리 잡아 2차 세균 감염 위험을 낮췄다' },
  skill: { unit: 'abx', name: '투여', kinds: ['bact'], resist: 'resist', target: '세균', miss: '세균이 없는데 항생제를 썼다. 바이러스에는 듣지 않는다', banner: '내성균 등장', bannerSub: '필요 없이 쓴 항생제가 내성균을 키웠다', tip: '세균이 있을 때 누르자. 세균 없이 쓰면 오남용이 쌓여 내성균이 나온다',
    wrong: { kinds: ['cold', 'flu'], text: '감기·독감은 바이러스다. 항생제는 바이러스에 듣지 않는다' } },
  tips: [
    { key: 'vaxWait', enemy: '', unit: 'vax', html: '<b>독감 백신</b>은 놓고 <b>12초 뒤</b>부터 듣는다. 항체가 생길 시간이 필요하다. 유행 전에 미리!' },
    { key: 'icsSteady', enemy: '', unit: 'ics', html: '<b>흡입 조절제</b>는 <b>꾸준히 둬야</b> 제 힘이 난다(아래 막대가 차면 100%). 증상이 없다고 팔면 처음부터' },
  ],
  zoneFoe: ['', 'cold', 'pollen', 'bact'],
  waveLinks: [[15, 'trigger'], [16, 'flu-pneu']],
  unitLinks: [['vax', 'vax-wait'], ['ics', 'ics-steady']],
  kindHelp: { asthma: ['흡입 조절제'], flu: ['독감 백신(면역 강화)'] },
  intro: { title: '1단계 · 코에서 폐포까지', sub: '작아진 기자가 들숨에 휩쓸려 들어간다', cast: ['dust', 'cold', 'cilia'], lines: [AIRWAY_QUIPS.dust, '증상 한도까지 쌓아 주지!', '소환해서 우리를 불러 줘!'] },
  followers: ['cilia', 'macro'],
};

/** Every stage with content, by id. Unknown ids fall back to the first stage. */
export const STAGE_DATA: Record<string, StageData> = { airway: AIRWAY, stomach: STOMACH };
export function stageOf(id: string): StageData { return STAGE_DATA[id] || AIRWAY; }
const pools = new Map<string, string[][]>();
/** Summon pool per tier (0-3) of a stage. */
export function poolOf(st: StageData): string[][] {
  let p = pools.get(st.id);
  if (!p) { p = [0, 1, 2, 3].map(t => st.units.filter(u => u.tier === t).map(u => u.id)); pools.set(st.id, p); }
  return p;
}
/** Stage each unit and enemy belongs to. Wrong-answer monsters come from the desk and appear in every stage. */
export const UNIT_STAGE: Record<string, string> = Object.fromEntries(Object.values(STAGE_DATA).flatMap(s => s.units.map(u => [u.id, s.id])));
export const ENEMY_STAGE: Record<string, string> = Object.fromEntries(Object.values(STAGE_DATA).flatMap(s => s.enemies.map(e => [e.id, s.id])));
export const ALL_RECIPES: Recipe[] = Object.values(STAGE_DATA).flatMap(s => s.recipes);
export const ALL_LINKS: LinkDef[] = Object.values(STAGE_DATA).flatMap(s => s.links);
