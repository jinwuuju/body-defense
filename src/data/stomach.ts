// Stage 2: esophagus to pylorus. Medical lines are basic-level and unreviewed drafts. Rules: docs/DESIGN.md §8.
// The swallowed reporter rides peristalsis down the esophagus, past the sphincter, through the stomach to the pylorus.
import { enemy, unit, wave, type EnemyDef, type LinkDef, type Recipe, type StageData, type UnitDef, type WaveDef, type ZoneDef } from './kit';

const UNITS: UnitDef[] = [
  unit({ id: 'saliva', name: '침', plain: '음식을 적시고 위산을 묽히는 액체', tier: 0, fam: 'struct', dmg: 6, cd: 0.5, range: 56, mult: { acid: 1.6, food: 1.3, hp: 0, hpres: 0, nsaid: 0, ulcer: 0, wrong: 1 },
    fact: '침은 음식을 적셔 삼키기 쉽게 하고 녹말 분해를 시작한다. 삼킨 침은 식도로 올라온 위산을 묽히고 중화하는 데 힘을 보탠다.', pitfall: '침이 위산 역류를 「막는다」고 쓰지 않는다. 올라온 위산을 씻어 내리는 일을 돕는다.' }),
  unit({ id: 'peri', name: '연동 운동', plain: '근육이 차례로 조이며 음식을 밀어 내리는 움직임', tier: 0, fam: 'struct', dmg: 6, cd: 0.6, range: 58, knock: 5, mult: { food: 1.6, acid: 1.3, salt: 1.2, hp: 0.3, hpres: 0.3, ulcer: 0.5 },
    fact: '식도 근육이 위에서 아래로 차례로 조였다 풀리며 음식을 위로 밀어 내린다. 그래서 누워서도 삼킬 수 있다. 역류한 위산도 다시 위로 쓸어 내린다.', pitfall: '음식은 중력만으로 내려가는 것이 아니다.' }),
  unit({ id: 'gmucus', name: '위 점액', plain: '위벽을 덮어 위산을 막는 끈끈한 층', tier: 0, fam: 'struct', dmg: 4, cd: 0.8, range: 60, slow: 0.35, weak: 'nsaid', mult: { acid: 1.4, salt: 1.3, nsaid: 0, hp: 0.3, hpres: 0.3, ulcer: 0.7 },
    fact: '위벽 세포가 끈끈한 점액과 위산을 중화하는 중탄산염을 내어 위벽을 덮는다. 위가 자기 위산에 녹지 않는 이유 중 하나다.', pitfall: '소염진통제는 이 방어층을 약하게 할 수 있다. 「위벽이 튼튼해서」만으로 설명하지 않는다.' }),
  unit({ id: 'gacid', name: '위산', plain: '음식과 함께 들어온 세균을 죽이는 강한 산', tier: 1, fam: 'struct', dmg: 60, cd: 2.2, range: 70, aoe: 26, mult: { germ: 1.8, food: 1.3, acid: 0, hp: 0, hpres: 0, nsaid: 0, ulcer: 0, wrong: 1 },
    fact: '위벽 세포가 내는 강한 산이다. 음식과 함께 들어온 세균 대부분을 죽이고, 단백질 소화효소(펩신)가 일하게 한다.', pitfall: '위산은 원래 몸을 지키는 방어다. 제자리를 벗어나 식도로 올라올 때 문제가 된다.' }),
  unit({ id: 'iga', name: '점막 항체', plain: '침과 점막에서 세균에 들러붙는 항체(IgA)', tier: 1, fam: 'immune', dmg: 45, cd: 1.0, range: 62, slow: 0.2, def: 0, mult: { germ: 1.6, hp: 0.4, hpres: 0.4, wrong: 1 },
    fact: '침과 소화관 점막으로 나오는 항체(분비형 IgA)다. 세균과 독소에 달라붙어 뭉치게 하고, 점막에 들러붙지 못하게 한다.', pitfall: '특정 음식이 항체를 늘린다는 식으로 쓰지 않는다.' }),
  unit({ id: 'habit', name: '식후 눕지 않기', plain: '먹고 바로 눕지 않는 생활 습관', tier: 1, fam: 'prevent', passive: '위 입구에서 역류 위산의 8%를 막는다(최대 40%). 다른 적은 막지 못한다.',
    fact: '배가 부른 채 누우면 위산이 식도로 거꾸로 올라오기 쉽다. 식사 뒤 바로 눕지 않고 늦은 밤 과식을 줄이면 역류를 덜 겪는다.', pitfall: '생활 습관은 역류를 「줄인다」. 약을 대신하거나 완전히 막는다고 쓰지 않는다.' }),
  unit({ id: 'les', name: '하부식도 조임근', plain: '식도와 위 사이를 닫아 두는 근육 고리', tier: 2, fam: 'struct', dmg: 110, cd: 0.9, range: 64, def: 0, mult: { acid: 2.2, wrong: 1 },
    fact: '식도 끝을 조이고 있는 근육 고리다. 음식이 지나갈 때만 열리고 평소에는 닫혀 위산이 식도로 올라오지 못하게 한다.', pitfall: '역류의 원인을 조임근 하나로 좁히지 않는다. 과식, 늦은 식사, 흡연도 함께 본다.' }),
  unit({ id: 'lympho', name: '림프구', plain: 'T세포와 B세포를 아우르는 면역세포', tier: 2, fam: 'immune', dmg: 50, cd: 0.35, range: 60, def: 0, mult: { germ: 2, hp: 0.4, hpres: 0.4, wrong: 1 },
    fact: '헬리코박터가 자리 잡으면 위 점막에 림프구가 몰려와 오래 머문다. 면역이 반응해도 세균을 다 없애지 못해 염증이 만성으로 이어진다.', pitfall: '「면역력이 약해서 헬리코박터에 걸린다」고 쓰지 않는다. 면역이 반응해도 스스로 없애기 어려운 세균이다.' }),
  unit({ id: 'screen', name: '정기 검진', plain: '증상이 없을 때 미리 받는 위내시경 검진', tier: 2, fam: 'prevent', passive: '보스와 정예에게 주는 모든 피해 +30%. 일찍 찾으면 손쓰기 쉽다.',
    fact: '우리나라 국가암검진은 만 40세 이상에게 2년마다 위암 검진(위내시경 등)을 권한다. 증상이 없을 때 일찍 찾으면 치료가 쉬워진다.', pitfall: '검진은 병을 막는 것이 아니라 일찍 찾는 것이다. 「검진만 받으면 위암 걱정 없다」고 쓰지 않는다.' }),
  unit({ id: 'erad', name: '제균 치료', plain: '헬리코박터를 없애는 약 조합', tier: 3, fam: 'med', dmg: 300, cd: 1.2, range: 80, def: 0, mult: { hp: 2.5 }, passive: '「제균」 스킬 사용 가능. 헬리코박터가 없을 때 쓰면 오남용이 쌓여 내성 헬리코박터가 나타난다.',
    fact: '두 가지 이상의 항생제와 위산 억제제를 함께 써서 헬리코박터를 없앤다. 감염을 확인한 뒤에 하고, 끝나면 다시 검사해 성공했는지 확인한다.', pitfall: '「제균하면 위암이 안 생긴다」고 쓰지 않는다. 위험을 줄일 뿐이다.' }),
  unit({ id: 'ppi', name: '위산 억제제', plain: '위산이 만들어지는 것을 줄이는 약(PPI)', tier: 3, fam: 'med', dmg: 280, cd: 1.0, range: 80, def: 0, mult: { acid: 2.5, ulcer: 1.5 }, passive: '위궤양 보스에 지속 피해를 주고 재생을 막는다. 위산이 줄어야 궤양이 아문다. 대신 있는 동안 위산 유닛이 식중독균을 덜 잡는다(피해 절반).',
    fact: '위벽 세포의 양성자 펌프를 막아 위산 분비를 크게 줄인다. 역류성 식도염과 궤양 치료에 쓰고, 헬리코박터 제균 치료에도 함께 들어간다. 위산이 줄면 음식과 함께 들어온 세균을 죽이는 힘도 약해진다.', pitfall: '위산 억제제만으로는 헬리코박터가 없어지지 않는다. 제균에는 항생제가 함께 필요하다.' }),
  unit({ id: 'endo', name: '내시경', plain: '위 속을 직접 보고 치료하는 관', tier: 3, fam: 'med', dmg: 300, cd: 1.0, range: 85, mark: true, def: 0, mult: { ulcer: 2.5, food: 1.5 },
    fact: '입으로 넣은 가는 관 끝의 카메라로 위 속을 직접 본다. 조직을 떼어 헬리코박터와 암을 확인하고, 피 나는 궤양을 멈추거나 걸린 음식을 꺼내기도 한다.', pitfall: '내시경으로 「보는 검사」와 「치료하는 시술」을 구분해 쓴다.' }),
  unit({ id: 'antireflux', name: '역류 방어선', plain: '식도를 위산에서 지키는 세 장치', tier: 4, fam: 'struct', dmg: 45, cd: 0.5, range: 90, all: true, knock: 3, slow: 0.3, mult: { acid: 2, food: 1.5, nsaid: 0.5, hp: 0.3, hpres: 0.3, ulcer: 0.7 },
    fact: '침이 올라온 위산을 묽히고, 연동 운동이 위로 쓸어 내리며, 조임근이 다시 닫는다. 식도는 이렇게 위산을 치운다.', pitfall: '세 장치 중 하나가 약해져도 역류 증상이 잦아질 수 있다. 원인을 하나로 단정하지 않는다.' }),
  unit({ id: 'mucwall', name: '점막 방어벽', plain: '세균은 잡고 위벽은 지키는 세 겹 방어', tier: 4, fam: 'immune', dmg: 600, cd: 0.7, range: 90, weak: 'nsaid', mult: { germ: 2, acid: 1.5, salt: 1.5, nsaid: 0, hp: 0.3, hpres: 0.3, ulcer: 1.2, wrong: 1 },
    fact: '위산이 들어온 세균을 죽이고, 점액이 위벽을 덮어 위산을 막으며, 점막 항체가 세균이 들러붙지 못하게 한다.', pitfall: '방어가 있다고 위가 늘 안전한 것은 아니다. 헬리코박터는 점액층 속에 숨어 산다.' }),
  unit({ id: 'hpguard', name: '헬리코박터 방어선', plain: '검사·면역·제균의 삼중 대응', tier: 4, fam: 'med', dmg: 800, cd: 0.8, range: 95, aoe: 20, def: 0.4, mult: { hp: 2.5, hpres: 1.5, germ: 1.5, acid: 0, nsaid: 0, ulcer: 0 },
    fact: '검진과 검사로 감염을 찾고, 면역세포가 버티는 동안 제균 치료가 세균을 없앤다. 치료가 끝나면 다시 검사해 확인한다.', pitfall: '헬리코박터 감염자 대부분은 위암에 걸리지 않는다. 위험을 키우는 요인으로 쓴다.' }),
];

const ENEMIES: EnemyDef[] = [
  enemy('chunk', 'food', '음식 덩어리', 40, 16, 2, 5, '덜 씹고 삼킨 큰 덩어리', '꼭꼭 씹을수록 음식이 잘게 부서지고 침과 섞여 삼키기 쉬워진다. 식도는 연동 운동으로 덩어리를 위까지 밀어 내린다.', '「씹지 않으면 소화가 안 된다」처럼 단정하지 않는다. 소화는 위와 장에서도 이어진다.'),
  enemy('salty', 'salt', '짠 음식', 45, 15, 3, 5, '위 점막을 자극하는 소금기', '짜게 먹는 습관은 위 점막을 자극한다. 헬리코박터 감염과 함께 위암 위험을 높이는 요인으로 꼽힌다.', '「짠 음식이 위암을 일으킨다」로 단정하지 않는다. 위험을 높이는 요인이다.'),
  enemy('acid', 'acid', '역류 위산', 24, 26, 2, 3, '식도로 거꾸로 올라온 위산', '위산은 위에서는 방어지만 식도로 올라오면 식도 벽을 다치게 한다. 식도에는 위처럼 두꺼운 점액 방패가 없다.', '「위산 = 나쁜 것」으로 쓰지 않는다. 있어야 할 자리를 벗어난 것이 문제다.'),
  enemy('germ', 'germ', '식중독균', 38, 18, 3, 6, '상한 음식과 함께 들어온 세균', '음식과 함께 들어온 세균 대부분은 위산에 죽는다. 그래도 일부가 살아남아 장에서 식중독을 일으킬 수 있다.', '식중독균과 헬리코박터를 뭉뚱그려 「위 세균」이라고 쓰지 않는다.', 0, { link: 'acid-germ' }),
  enemy('nsaid', 'nsaid', '소염진통제', 80, 12, 3, 6, '위 점막 방어를 약하게 하는 위험인자', '아스피린 같은 소염진통제는 위 점막을 지키는 물질을 줄여 점액 방어를 약하게 한다. 오래 쓰면 궤양 위험이 커진다.', '필요해서 먹는 약을 「나쁜 약」으로 쓰지 않는다. 위장 부담은 의사·약사와 상의하라고 쓴다.', 0, { fade: 14, link: 'nsaid' }),
  enemy('hp', 'hp', '헬리코박터', 110, 14, 5, 6, '위산 속에서도 사는 나선 모양 세균', '위 점액층 속에 살며 요소를 분해해 주변 위산을 중화한다. 대부분 어릴 때 감염되고 증상 없이 수십 년 머물며 만성 위염을 만든다.', '「헬리코박터가 있으면 위암」이 아니다. 감염자 대부분은 위암에 걸리지 않는다.'),
  enemy('hpres', 'hpres', '내성 헬리코박터', 260, 12, 12, 6, '제균 항생제가 듣지 않는 헬리코박터', '일부 항생제를 견디는 헬리코박터다. 제균에 실패하면 내성을 확인해 다른 약 조합으로 다시 치료한다. 면역세포는 여전히 공격할 수 있다.', '내성은 사람이 아니라 세균에게 생긴다.', 1, { link: 'erad-resist' }),
  enemy('feast', 'food', '야식 폭식', 900, 11, 40, 9, '밤늦게 몰아 먹은 많은 음식', '늦은 밤 많이 먹고 바로 누우면 위가 늘어나 위산이 식도로 역류하기 쉽다.', '야식 한 번을 질병의 원인으로 단정하지 않는다. 반복되는 습관이 위험을 키운다.', 1, { link: 'reflux' }),
  enemy('bossReflux', 'acid', '역류성 식도염', 20500, 9, 150, 12, '위산이 식도를 태운다', '위산이 자꾸 식도로 올라와 식도 벽에 염증이 생긴 병이다. 가슴 쓰림과 신물이 대표 증상이고, 위산 억제제와 생활 습관 교정으로 다스린다.', '가슴 통증을 모두 역류 탓으로 쓰지 않는다. 심장 질환과 구분해야 할 때가 있다.', 2,
    { skill: { every: 5, text: '역류', spawn: [['acid', 4], ['acid', -6]], cap: 0 } }),
  enemy('bossHp', 'hp', '헬리코박터 위염', 64000, 7, 200, 13, '수십 년 이어지는 만성 감염', '헬리코박터가 위 점막에 자리 잡아 만성 염증을 일으킨 상태다. 면역만으로는 없어지지 않고, 제균 치료로 없앨 수 있다.', '위염의 원인은 여럿이다. 헬리코박터 위염과 다른 위염을 구분해 쓴다.', 2,
    { skill: { every: 7, text: '증식', spawn: [['hp', 4], ['hp', -6]], cap: 0 }, ctrl: 'erad' }),
  enemy('bossUlcer', 'ulcer', '위궤양 출혈', 210000, 7, 300, 13, '깊게 팬 상처에서 피가 난다', '위 점막이 깊게 팬 궤양에서 피가 나는 합병증이다. 헬리코박터와 소염진통제가 두 큰 원인이며, 내시경으로 피를 멈추고 위산 억제제로 아물게 한다. 원인을 없애야 재발이 준다.', '궤양의 주된 원인을 「스트레스와 매운 음식」으로 쓰면 틀린다.', 2,
    { skill: { every: 6, text: '출혈', spawn: [['acid', 4], ['acid', -6]], cap: 2 }, ctrl: 'ppi', triggers: ['hp', 'hpres', 'nsaid'], trigText: '원인이 남아 있어 피해 절반' }),
];

const WAVES: WaveDef[] = [
  wave([['chunk', 10]]),
  wave([['chunk', 10], ['germ', 4]]),
  wave([['germ', 7], ['chunk', 7]]),
  wave([['acid', 6], ['chunk', 6]]),
  wave([['acid', 10], ['feast', 1]]),
  wave([['salty', 8], ['chunk', 6]]),
  wave([['salty', 7], ['nsaid', 3]]),
  wave([['hp', 6], ['germ', 8]]),
  wave([['acid', 8], ['salty', 6]]),
  wave([['acid', 6]], 'bossReflux', 60),
  wave([['germ', 12], ['salty', 6]]),
  wave([['nsaid', 5], ['acid', 10]]),
  wave([['hp', 8], ['chunk', 10]]),
  wave([['acid', 10], ['nsaid', 4], ['salty', 8]]),
  wave([['hp', 4]], 'bossHp', 70),
  wave([['hp', 10], ['acid', 8]]),
  wave([['germ', 12], ['hp', 6]]),
  wave([['hp', 14]]),
  wave([['hp', 11], ['salty', 5], ['hpres', 2]]),
  wave([['hp', 6]], 'bossUlcer', 80),
];

const ZONES: ZoneDef[] = [
  { name: '식도', line: '근육이 차례로 조이며 음식을 내려보낸다', wall: '#e7a99a', lumen: '#fbe4da', edge: '#b9776a', floor: '#efbcad', tile: '#f6cfc2' },
  { name: '위 입구', line: '조임근이 닫혀 위산이 거꾸로 못 오게 막는다', wall: '#df9590', lumen: '#fbd8d2', edge: '#aa5e62', floor: '#eaa9a6', tile: '#f3c0bc' },
  { name: '위 몸통', line: '위산과 소화효소, 그리고 점액 방패', wall: '#d9827e', lumen: '#fbd2c8', edge: '#9e4c54', floor: '#e59a94', tile: '#efb3ad' },
  { name: '유문', line: '잘게 부순 음식을 조금씩 십이지장으로', wall: '#cf7a6e', lumen: '#f9d6c4', edge: '#94504a', floor: '#e0a088', tile: '#ecb8a2' },
];

const RECIPES: Recipe[] = [
  { id: 'antireflux', needs: ['saliva', 'saliva', 'peri', 'peri', 'les'], q: '식도가 역류한 위산을 치우는 세 장치는?', expl: '침이 위산을 묽히고 중화하며, 연동 운동이 위로 쓸어 내리고, 조임근이 다시 닫혀 막는다.', link: '침 + 연동 운동 + 조임근: 식도의 위산 방어' },
  { id: 'mucwall', needs: ['gmucus', 'gmucus', 'gacid', 'gacid', 'iga', 'iga'], q: '위가 세균은 잡고 자기 벽은 지키는 세 겹 방어는?', expl: '위산이 들어온 세균을 죽이고, 점액이 위벽을 덮어 위산을 막으며, 점막 항체가 세균이 들러붙지 못하게 한다.', link: '위산 + 점액 + 점막 항체: 위의 세 겹 방어' },
  { id: 'hpguard', needs: ['screen', 'lympho', 'lympho', 'erad'], q: '헬리코박터에 맞서는 검사·면역·치료를 하나씩 고르면?', expl: '검진과 검사로 감염을 찾고, 면역세포가 버티는 동안 제균 치료가 세균을 없앤다. 끝나면 다시 검사해 확인한다.', link: '검사 + 면역 + 제균: 헬리코박터 삼중 대응' },
];

const LINKS: LinkDef[] = [
  { id: 'acid-germ', text: '위산 → 음식과 함께 들어온 세균 대부분 처리' },
  { id: 'reflux', text: '야식·과식 후 눕기 → 위산 역류 → 식도 염증' },
  { id: 'nsaid', text: '소염진통제 → 점막 방어 약화 → 궤양 위험' },
  { id: 'hp-ulcer', text: '헬리코박터 → 만성 위염 → 위·십이지장 궤양' },
  { id: 'hp-cancer', text: '헬리코박터 오랜 감염 → 위암 위험 증가' },
  { id: 'erad-resist', text: '불필요한 제균 → 내성 헬리코박터' },
  { id: 'ppi-germ', text: '위산 억제제 → 위산 감소 → 세균 방어 약화' },
];

const QUIPS: Record<string, string> = {
  chunk: '꼭꼭 안 씹었지?', salty: '짭짤하게 자극해 주마!', acid: '거꾸로 올라간다!', germ: '위산만 피하면 돼…', nsaid: '점막아, 방패 내려놔~',
  hp: '위산? 중화하면 그만!', hpres: '그 항생제, 안 통해!', feast: '먹고 바로 눕자~',
  bossReflux: '가슴을 태워 주마!', bossHp: '수십 년 눌러살 거야!', bossUlcer: '위벽을 파고들어 주지!',
};

export const STOMACH: StageData = {
  id: 'stomach', units: UNITS, enemies: ENEMIES, waves: WAVES, zones: ZONES, recipes: RECIPES, links: LINKS, quips: QUIPS,
  kinds: ['food', 'salt', 'acid', 'germ', 'nsaid', 'hp', 'hpres', 'ulcer'],
  block: { unit: 'habit', per: 0.08, max: 0.4, only: ['acid'], skip: [] },
  buffs: [{ unit: 'screen', rank: true, mul: 1.3 }, { unit: 'ppi', by: ['gacid'], kind: 'germ', mul: 0.5 }],
  capUnit: '',
  comp: { boss: 'bossHp', limit: 35, from: 16, id: 'hp', mul: 1.3, bad: '합병증 위험 ↑ 헬리코박터를 오래 두어 궤양 위험이 커졌다', good: '헬리코박터를 빨리 잡아 궤양 위험을 낮췄다' },
  skill: { unit: 'erad', name: '제균', kinds: ['hp'], resist: 'hpres', target: '헬리코박터', miss: '헬리코박터가 없는데 제균 치료를 했다. 감염을 확인한 뒤에 쓴다', banner: '내성 헬리코박터 등장', bannerSub: '필요 없이 쓴 항생제가 내성균을 키웠다', tip: '헬리코박터가 있을 때 누르자. 없을 때 쓰면 오남용이 쌓여 내성균이 나온다',
    wrong: { kinds: ['acid'], text: '속쓰림(역류 위산)만으로 제균하지 않는다. 헬리코박터 감염 확인이 먼저다' } },
  tips: [
    { key: 'reflux', enemy: 'acid', html: '<b>역류 위산</b>에는 위산 유닛이 <b>무효</b>. 침·연동 운동·조임근이 씻어 내린다' },
    { key: 'nsaid', enemy: 'nsaid', html: '<b>소염진통제</b>가 있는 동안 점액 유닛의 공격이 느려진다' },
    { key: 'hpAcid', enemy: 'hp', html: '<b>헬리코박터</b>는 위산을 중화해 버틴다. 면역은 약하고 <b>제균 치료</b>가 듣는다' },
    { key: 'ppiGerm', enemy: '', unit: 'ppi', html: '<b>위산 억제제</b>가 있으면 <b>위산</b>이 식중독균을 덜 잡는다. 위산도 몸의 방어다' },
  ],
  zoneFoe: ['', 'salty', 'nsaid', 'hp'],
  waveLinks: [[16, 'hp-ulcer'], [20, 'hp-cancer']],
  unitLinks: [['ppi', 'ppi-germ']],
  kindHelp: { ulcer: ['원인 제거(헬리코박터·소염진통제가 남으면 피해 절반)'] },
  intro: { title: '2단계 · 식도에서 유문까지', sub: '삼켜진 기자가 식도를 타고 위로 내려간다', cast: ['chunk', 'acid', 'peri'], lines: [QUIPS.chunk, '증상 한도까지 쌓아 주지!', '소환해서 우리를 불러 줘!'] },
  followers: ['peri', 'lympho'],
};
