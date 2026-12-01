// Home screen in the style of random-defense lobbies: a top bar, the tab's content, a bottom tab bar.
// Adding content later means adding an entry to TABS and a render function.
import { TIER_NAME, UNIT } from '../data/defs';
import { ACCS, ATTEND, CHEST_PRICE, RARITY, RARITY_COLOR, RARITY_W, SKIN_MAX_LV, STAGE, STAGES, STAT_NAME, type SkinDef } from '../data/meta';
import { attend, buyChest, canAttend, dayKey, equip, equippedAcc, openChest, simMods, skinValue, stageSkins } from '../core/meta';
import { sfx, unlockAudio } from '../view/audio';
import { uiIcon, unitIcon } from '../view/sprites';
import { pct, revealChest } from './chest';
import { $, on } from './dom';
import { notebookInto } from './panels';
import { RANKS, rankOf, store, type Save } from './store';

interface Tab { id: string; name: string; icon: string; }
const TABS: Tab[] = [
  { id: 'shop', name: '상자', icon: 'chest' }, { id: 'skins', name: '꾸미기', icon: 'ribbon' }, { id: 'battle', name: '전투', icon: 'swords' },
  { id: 'note', name: '수첩', icon: 'book' }, { id: 'attend', name: '출석', icon: 'cal' },
];

let root: HTMLElement, save: Save, onStart: () => void;
let tab = 'battle', unitSel = '', stageIx = 0, busy = false, attendMsg = '';
const fmt = (n: number): string => Math.round(n).toLocaleString('ko-KR');

export function initLobby(host: HTMLElement, s: Save, start: () => void): void {
  root = host; save = s; onStart = start;
  root.innerHTML = `<div class='lb-top'></div><main class='lb-main'></main>
    <nav class='lb-nav'>${TABS.map(t => `<button class='lb-tab ${t.id === 'battle' ? 'mid' : ''}' data-t='${t.id}'><img src='${uiIcon(t.icon)}' alt=''><span>${t.name}</span><i class='dotr hidden'></i></button>`).join('')}</nav>
    <div class='lb-reveal hidden'></div>`;
  root.addEventListener('pointerdown', () => unlockAudio());
  on(root, '.lb-tab', b => { go(b.dataset.t || 'battle'); sfx('click'); });
}

export function showLobby(): void {
  root.classList.remove('hidden');
  stageIx = Math.max(0, STAGES.findIndex(st => st.id === save.stage));
  go(canAttend(save, dayKey(new Date())) ? 'attend' : 'battle');
}
export function hideLobby(): void { root.classList.add('hidden'); }

function go(id: string): void {
  tab = id;
  render();
  if (id === 'skins' && save.newSkins.length) { save.newSkins = []; store(save); badges(); }
}

function chestCount(): number { return Object.values(save.chests).reduce((a, b) => a + b, 0); }

function badges(): void {
  const on2: Record<string, boolean> = { attend: canAttend(save, dayKey(new Date())), shop: chestCount() > 0, skins: save.newSkins.length > 0 };
  root.querySelectorAll<HTMLElement>('.lb-tab').forEach(b => { b.classList.toggle('on', b.dataset.t === tab); b.querySelector('.dotr')!.classList.toggle('hidden', !on2[b.dataset.t || '']); });
}

function topBar(): string {
  const r = rankOf(save.xp), prev = RANKS.filter(x => save.xp >= x[0]).pop()![0], k = r.next ? (save.xp - prev) / (r.next - prev) : 1;
  return `<div class='lb-prof'><img class='pix' src='${unitIcon('cilia', equippedAcc(save).cilia || '')}' alt=''><div><b>${r.name}</b><i class='xp'><em style='width:${Math.round(k * 100)}%'></em></i><small>XP ${fmt(save.xp)}${r.next ? ' / ' + fmt(r.next) : ''}</small></div></div>
    <div class='lb-cur'><span class='pill'><img src='${uiIcon('money')}' alt=''><b>${fmt(save.money)}</b></span><span class='pill'><img src='${uiIcon('chest')}' alt=''><b>${chestCount()}</b></span></div>`;
}

function render(): void {
  $('.lb-top', root).innerHTML = topBar();
  badges();
  const main = $('.lb-main', root);
  main.scrollTop = 0;
  if (tab === 'skins') skins(main);
  else if (tab === 'shop') shop(main);
  else if (tab === 'note') { main.innerHTML = `<div class='lb-card nbcard'><h3>취재수첩</h3><div class='nb'></div></div>`; notebookInto($('.nb', main), save); }
  else if (tab === 'attend') attendTab(main);
  else battle(main);
}

function battle(main: HTMLElement): void {
  const st = STAGES[stageIx], acc = equippedAcc(save), today = canAttend(save, dayKey(new Date())), chests = chestCount();
  const parade = [0, 1, 2, 3, 4].map(z => st.units.find(id => UNIT[id] && UNIT[id].tier === z)).filter((id): id is string => !!id);
  main.innerHTML = `<div class='lb-battle'>
    <div class='logo'><small>코로 들어간 건강기자</small><h1>몸속 <span>디펜스</span></h1></div>
    <div class='stage' style='--sc:${st.color}'>
      <button class='st-nav prev' ${stageIx === 0 ? 'disabled' : ''} aria-label='이전 단계'>‹</button>
      <div class='st-body ${st.open ? '' : 'locked'}'>
        <small>STAGE ${st.n}</small><b>${st.name}</b><span>${st.sub}</span>
        <div class='parade'>${st.open ? parade.map((id, i) => `<img class='pix t${UNIT[id].tier}' style='animation-delay:${i * 0.15}s' src='${unitIcon(id, acc[id] || '')}' alt=''>`).join('') : `<div class='qm'>?</div>`}</div>
        <p class='st-rec'>${st.open ? `최고 ${save.bestScore[st.id] ? fmt(save.bestScore[st.id]) + '점' : '기록 없음'} · 클리어 ${save.clears[st.id] || 0}회` : '준비 중인 단계'}</p>
      </div>
      <button class='st-nav next' ${stageIx === STAGES.length - 1 ? 'disabled' : ''} aria-label='다음 단계'>›</button>
    </div>
    <div class='st-dots'>${STAGES.map((s, i) => `<i class='${i === stageIx ? 'on' : ''} ${s.open ? '' : 'lock'}'></i>`).join('')}</div>
    <button class='go-battle primary' ${st.open ? '' : 'disabled'}>${st.open ? '취재 시작' : '준비 중'}</button>
    <div class='quick'>${today ? `<button class='q-att'><img src='${uiIcon('cal')}' alt=''>오늘 출석 보상</button>` : ''}${chests ? `<button class='q-chest'><img src='${uiIcon('chest')}' alt=''>상자 ${chests}개 열기</button>` : ''}</div>
    <p class='credit'>제작 진우주 · 의학 내용은 전문가 검수 전의 학습용 초안입니다</p>
  </div>`;
  const move = (d: number): void => {
    stageIx = Math.max(0, Math.min(STAGES.length - 1, stageIx + d));
    if (STAGES[stageIx].open) { save.stage = STAGES[stageIx].id; store(save); }
    sfx('click'); render();
  };
  on(main, '.prev', () => move(-1));
  on(main, '.next', () => move(1));
  on(main, '.go-battle', () => { if (!st.open) return; save.stage = st.id; store(save); hideLobby(); onStart(); });
  on(main, '.q-att', () => go('attend'));
  on(main, '.q-chest', () => go('shop'));
}

function skinRow(s: SkinDef): string {
  const lv = save.skins[s.id] || 0, worn = save.equip[s.unit] === s.id;
  return `<li class='${lv ? '' : 'lock'} ${worn ? 'worn' : ''}' style='--rc:${RARITY_COLOR[s.r]}'>
    <img class='pix' src='${unitIcon(s.unit, s.acc)}' alt=''>
    <div><b>${ACCS[s.acc].name} <span class='rar'>${RARITY[s.r]}</span></b><small>${STAT_NAME[s.stat]} +${pct(skinValue(s, Math.max(1, lv)))}${lv ? ' · Lv.' + lv + '/' + SKIN_MAX_LV : ''}</small></div>
    ${lv ? `<button class='sk-eq ${worn ? 'on' : ''}' data-s='${s.id}'>${worn ? '해제' : '장착'}</button>` : `<span class='lockt'>미획득</span>`}</li>`;
}

function skins(main: HTMLElement): void {
  const st = STAGE[save.stage] && STAGE[save.stage].open ? STAGE[save.stage] : STAGES[0], pool = stageSkins(st.id), acc = equippedAcc(save), mods = simMods(save);
  if (!st.units.includes(unitSel)) unitSel = st.units[0];
  const u = UNIT[unitSel], mine = pool.filter(s => s.unit === unitSel), owned = pool.filter(s => save.skins[s.id]).length;
  const fresh = new Set(save.newSkins.map(id => id.split('.')[0]));
  const boosted = Object.keys(mods.mods).length;
  main.innerHTML = `<div class='lb-card'>
    <div class='sk-head'><h3>꾸미기 · ${st.name}</h3><small>수집 ${owned}/${pool.length}</small></div>
    <div class='sk-sel'><div class='sk-preview'><img class='pix' src='${unitIcon(unitSel, acc[unitSel] || '')}' alt=''></div>
      <div><b><span class='tier t${u.tier}'>${TIER_NAME[u.tier]}</span> ${u.name}</b><small>${u.plain}</small></div></div>
    <ul class='sk-list'>${mine.map(skinRow).join('')}</ul>
    <div class='sk-grid'>${st.units.map(id => {
      const all = pool.filter(s => s.unit === id), have = all.filter(s => save.skins[s.id]).length;
      return `<button class='sk-u ${id === unitSel ? 'on' : ''}' data-u='${id}'><img class='pix' src='${unitIcon(id, acc[id] || '')}' alt=''><small>${UNIT[id].name}</small><i>${have}/${all.length}</i>${fresh.has(id) ? `<em>NEW</em>` : ''}</button>`;
    }).join('')}</div>
    <p class='sk-bonus'>장착 효과 · 유닛 ${boosted}종 강화${mods.allDmg ? ' · 모든 유닛 피해 +' + pct(mods.allDmg) : ''}</p>
    <p class='hint'>${st.name} 스킨은 ${st.name} 상자에서만 나온다. 같은 스킨이 또 나오면 레벨이 오르고(최대 Lv.${SKIN_MAX_LV}), 그 뒤로는 원고료가 된다.</p>
  </div>`;
  on(main, '.sk-u', b => { unitSel = b.dataset.u || unitSel; sfx('click'); render(); });
  on(main, '.sk-eq', b => { if (equip(save, b.dataset.s || '')) { store(save); sfx('ok'); render(); } });
}

function shop(main: HTMLElement): void {
  const open = STAGES.filter(s => s.open);
  main.innerHTML = `<div class='lb-shop'>${open.map(st => {
    const n = save.chests[st.id] || 0, pool = stageSkins(st.id), owned = pool.filter(s => save.skins[s.id]).length;
    return `<div class='lb-card chest-card' style='--sc:${st.color}'>
      <div class='cc-top'><img class='bigchest ${n ? 'wiggle' : ''}' src='${uiIcon('chest')}' alt=''>
        <div><b>${st.name} 상자</b><small>${st.name} 유닛의 스킨만 나온다 · 수집 ${owned}/${pool.length}</small><span class='own'>보유 <b>${n}</b>개</span></div></div>
      <div class='cc-odds'>${RARITY.map((r, i) => `<span style='color:${RARITY_COLOR[i]}'>${r} ${RARITY_W[i]}%</span>`).join('')}</div>
      <div class='rowbtn'><button class='cc-open primary' data-s='${st.id}' ${n ? '' : 'disabled'}>열기</button>
        <button class='cc-buy' data-s='${st.id}' ${save.money >= CHEST_PRICE ? '' : 'disabled'}><img src='${uiIcon('money')}' alt=''>${CHEST_PRICE}에 사기</button></div>
    </div>`;
  }).join('')}
    <div class='lb-card soon'>${STAGES.filter(s => !s.open).map(s => `<span><img src='${uiIcon('chest')}' alt=''>${s.name} 상자 · 준비 중</span>`).join('')}</div>
    <p class='hint'>상자는 단계를 클리어하면 1개, 출석으로도 얻는다. 판마다 점수만큼 원고료를 받아 상자를 살 수 있다.</p></div>`;
  on(main, '.cc-open', b => openOne(b.dataset.s || ''));
  on(main, '.cc-buy', b => { if (buyChest(save, b.dataset.s || '')) { store(save); sfx('ok'); render(); } });
}

function openOne(stage: string): void {
  if (busy) return;
  const res = openChest(save, stage, Math.random);
  if (!res) return;
  store(save);
  busy = true;
  const host = $('.lb-reveal', root);
  host.classList.remove('hidden');
  revealChest(host, res, () => { host.classList.add('hidden'); busy = false; render(); });
}

function untilMidnight(): string {
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), m = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60000));
  return (m >= 60 ? Math.floor(m / 60) + '시간 ' : '') + (m % 60) + '분 뒤';
}

function attendTab(main: HTMLElement): void {
  const today = dayKey(new Date()), can = canAttend(save, today), c = save.attendCount, L = ATTEND.length;
  const checked = can ? c % L : ((c - 1) % L) + 1;
  main.innerHTML = `<div class='lb-card att'>
    <h3>출석 체크</h3><p class='hint'>하루 한 번, 들어오기만 하면 보상. 빠진 날이 있어도 이어서 센다 · 누적 ${c}일</p>
    <div class='att-grid'>${ATTEND.map((r, i) => {
      const done = i < checked, now = can && i === c % L;
      return `<div class='att-d ${done ? 'done' : ''} ${now ? 'now' : ''} ${i === L - 1 ? 'big' : ''}'><small>${i + 1}일</small><img src='${uiIcon(r.chest ? 'chest' : 'money')}' alt=''><b>${r.chest ? '상자 ×' + r.chest : fmt(r.money || 0)}</b>${done ? `<i class='chk'>✓</i>` : ''}</div>`;
    }).join('')}</div>
    ${attendMsg ? `<p class='rw good'>${attendMsg}</p>` : ''}
    <button class='att-go primary' ${can ? '' : 'disabled'}>${can ? '오늘 보상 받기' : '내일 다시 오세요 · ' + untilMidnight()}</button>
  </div>`;
  on(main, '.att-go', () => {
    const r = attend(save, today);
    if (!r) return;
    store(save);
    attendMsg = (r.day + 1) + '일째 보상 · ' + (r.reward.chest ? '상자 ' + r.reward.chest + '개' : '원고료 +' + fmt(r.reward.money || 0));
    sfx('gWin', 2);
    render();
  });
}
