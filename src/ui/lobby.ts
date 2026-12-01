// Home screen in the style of random-defense lobbies: one screen with the stage road, the reporter and a big start button.
// Everything else (attendance, chests, skins, notebook) is a small side button that opens a panel.
// New content later = one SIDES entry and one panel function.
import { ENEMY, TIER_NAME, UNIT, stageOf } from '../data/defs';
import { ACCS, ATTEND, CHEST_PRICE, RARITY, RARITY_COLOR, RARITY_W, SKIN_MAX_LV, STAGE, STAGES, STAT_NAME, type SkinDef, type StageDef } from '../data/meta';
import { attend, buyChest, canAttend, dayKey, equip, equippedAcc, latestUnlocked, openChest, simMods, skinValue, stageSkins, unlocked } from '../core/meta';
import { setMuted, sfx, unlockAudio } from '../view/audio';
import { enemyIcon, uiIcon, unitIcon } from '../view/sprites';
import { pct, revealChest } from './chest';
import { $, on } from './dom';
import { notebookInto } from './panels';
import { RANKS, rankOf, store, type Save } from './store';

interface Side { id: string; name: string; icon: string; side: 'left' | 'right'; col: string; }
const SIDES: Side[] = [
  { id: 'attend', name: '출석', icon: 'cal', side: 'left', col: '#7fdcca' },
  { id: 'shop', name: '상자', icon: 'chest', side: 'left', col: '#f6c453' },
  { id: 'skins', name: '꾸미기', icon: 'ribbon', side: 'right', col: '#ff9fc2' },
  { id: 'note', name: '수첩', icon: 'book', side: 'right', col: '#8fb0ff' },
];
const TITLES: Record<string, [string, string]> = {
  attend: ['출석 체크', 'cal'], shop: ['상자', 'chest'], skins: ['꾸미기', 'ribbon'], note: ['취재수첩', 'book'], stage: ['단계 선택', 'swords'], menu: ['설정', 'book'],
};

let root: HTMLElement, save: Save, onStart: () => void;
let panel = '', unitSel = '', busy = false, attendMsg = '';
const fmt = (n: number): string => Math.round(n).toLocaleString('ko-KR');

export function initLobby(host: HTMLElement, s: Save, start: () => void): void {
  root = host; save = s; onStart = start;
  root.innerHTML = `<div class='home'></div><div class='lb-panel hidden'></div><div class='lb-reveal hidden'></div>`;
  root.addEventListener('pointerdown', () => unlockAudio());
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && panel && !busy && !root.classList.contains('hidden')) closePanel(); });
}

export function showLobby(): void {
  root.classList.remove('hidden');
  panel = '';
  render();
  if (canAttend(save, dayKey(new Date()))) openPanel('attend'); // like a lobby login popup
  else renderPanel(true);
}
export function hideLobby(): void { root.classList.add('hidden'); panel = ''; renderPanel(true); }

function curStage(): StageDef { const st = STAGE[save.stage]; return st && unlocked(st.id, save.clears) ? st : STAGES[0]; }
function isOpen(s: StageDef): boolean { return unlocked(s.id, save.clears); }
/** Why a stage cannot be played yet. */
function lockNote(s: StageDef): string { return s.open ? (s.n - 1) + '단계를 클리어하면 열린다' : '준비 중'; }
function bestWave(id: string): number { return Math.max(save.bestWave[id] || 0, id === 'airway' ? save.best : 0); }
/** Chests the player can open now (stages the player has unlocked). */
function chestCount(): number { return STAGES.filter(isOpen).reduce((a, s) => a + (save.chests[s.id] || 0), 0); }
function dots(): Record<string, boolean> { return { attend: canAttend(save, dayKey(new Date())), shop: chestCount() > 0, skins: save.newSkins.length > 0 }; }

/** Up to two units walk behind the reporter: the highest-tier ones wearing a skin, or a default pair. */
function followers(st: StageDef): string[] {
  const worn = Object.keys(equippedAcc(save)).filter(id => st.units.includes(id)).sort((a, b) => UNIT[b].tier - UNIT[a].tier);
  return worn.concat(stageOf(st.id).followers.filter(id => st.units.includes(id) && !worn.includes(id))).slice(0, 2);
}

function render(): void {
  const st = curStage(), acc = equippedAcc(save), bw = bestWave(st.id), clears = save.clears[st.id] || 0, d = dots();
  const r = rankOf(save.xp), prev = (RANKS.filter(x => save.xp >= x[0]).pop() || RANKS[0])[0], k = r.next ? (save.xp - prev) / (r.next - prev) : 1;
  const pos = (w: number): number => 4 + (Math.max(0, Math.min(20, w)) / 20) * 82; // % from the bottom of the track
  const heroW = Math.min(window.innerHeight < 560 ? 13 : 15, clears ? 20 : bw), next = STAGES[STAGES.indexOf(st) + 1];
  const bosses = stageOf(st.id).waves.map((w, i) => ({ w: i + 1, id: w.boss })).filter(x => !!x.id);
  const side = (where: 'left' | 'right'): string => SIDES.filter(s => s.side === where).map(s => `<button class='sbtn' data-p='${s.id}' style='--bc:${s.col}'><img src='${uiIcon(s.icon)}' alt=''><span>${s.name}</span>${d[s.id] ? `<i class='dotr'></i>` : ''}${s.id === 'shop' && chestCount() ? `<em class='cnt'>${chestCount()}</em>` : ''}</button>`).join('');
  $('.home', root).innerHTML = `
    <div class='road' style='--sc:${st.color}'></div>
    <div class='hm-top'>
      <div class='hm-prof'><img class='pix' src='${unitIcon('reporter')}' alt=''><div><b>${r.name}</b><i class='xp'><em style='width:${Math.round(k * 100)}%'></em></i><small>XP ${fmt(save.xp)}${r.next ? ' / ' + fmt(r.next) : ''}</small></div></div>
      <div class='hm-cur'><span class='pill'><img src='${uiIcon('money')}' alt=''><b>${fmt(save.money)}</b></span><span class='pill'><img src='${uiIcon('chest')}' alt=''><b>${chestCount()}</b></span><button class='hm-menu' aria-label='설정'>≡</button></div>
    </div>
    <div class='track'>
      ${[5, 10, 15, 20].map(w => `<span class='mk' style='bottom:${pos(w)}%'>${w}</span>`).join('')}
      ${bosses.map(b => `<img class='hm-boss ${bw >= b.w || clears ? 'beat' : ''}' style='bottom:${pos(b.w)}%' src='${enemyIcon(b.id, ENEMY[b.id].r)}' alt='${ENEMY[b.id].name}'>`).join('')}
      <div class='clear' style='bottom:${pos(20)}%'><small>클리어 보상</small><img src='${uiIcon('chest')}' alt=''><b>${st.name} 상자</b>${clears ? `<i class='ok'><img src='${uiIcon('check')}' alt=''>${clears}회</i>` : `<i class='lk'><img src='${uiIcon('lock')}' alt=''></i>`}</div>
      ${next ? `<div class='gate'><img src='${uiIcon(isOpen(next) ? 'check' : 'lock')}' alt=''>STAGE ${next.n} · ${next.name}<em>${isOpen(next) ? '열림' : next.open ? st.n + '단계 클리어' : '준비 중'}</em></div>` : ''}
      <div class='hero' style='bottom:${pos(heroW)}%'>${followers(st).map((id, i) => `<img class='pix fl f${i}' src='${unitIcon(id, acc[id] || '')}' alt=''>`).join('')}<img class='pix rep' src='${unitIcon('reporter')}' alt=''></div>
    </div>
    <div class='side left'>${side('left')}</div>
    <div class='side right'>${side('right')}</div>
    <div class='best'><small>${st.name} 최고 웨이브</small><b>${clears ? 20 : bw}</b><em>${save.bestScore[st.id] ? '최고 ' + fmt(save.bestScore[st.id]) + '점' : '도전해 보자'}</em></div>
    <button class='pick'>${st.n}단계 · 단계 선택</button>
    <button class='hm-start primary'><b>취재 시작</b><small>${st.n}단계 ${st.name}</small></button>`;
  const home = $('.home', root);
  on(home, '.sbtn', b => openPanel(b.dataset.p || ''));
  on(home, '.pick', () => openPanel('stage'));
  on(home, '.hm-menu', () => openPanel('menu'));
  on(home, '.hm-start', () => { if (!curStage().open) return; save.stage = curStage().id; store(save); sfx('ok'); hideLobby(); onStart(); });
}

function openPanel(id: string): void {
  if (!TITLES[id]) return;
  panel = id;
  if (id === 'skins' && save.newSkins.length) { save.newSkins = []; store(save); render(); }
  renderPanel(true);
  sfx('click');
}
function closePanel(): void { panel = ''; renderPanel(true); render(); }
/** Re-draws the home screen and the open panel after something changed inside it. */
function refresh(): void { render(); renderPanel(false); }

function renderPanel(fresh: boolean): void {
  const host = $('.lb-panel', root);
  if (!panel) { host.classList.add('hidden'); host.innerHTML = ''; return; }
  const old = host.querySelector<HTMLElement>('.lp-body'), keep = !fresh && old ? old.scrollTop : 0, [title, icon] = TITLES[panel];
  host.innerHTML = `<div class='lp-sheet'><header><img src='${uiIcon(icon)}' alt=''><b>${title}</b><button class='lp-x' aria-label='닫기'>×</button></header><div class='lp-body'></div></div>`;
  host.classList.remove('hidden');
  const b = $('.lp-body', host);
  if (panel === 'shop') shop(b);
  else if (panel === 'skins') skins(b);
  else if (panel === 'note') notebookInto(b, save);
  else if (panel === 'attend') attendTab(b);
  else if (panel === 'stage') stagePick(b);
  else menu(b);
  b.scrollTop = keep;
  $('.lp-x', host).addEventListener('click', closePanel);
  host.onclick = e => { if (e.target === host) closePanel(); };
}

function stagePick(b: HTMLElement): void {
  const cur = curStage().id;
  b.innerHTML = `<div class='sp-list'>${STAGES.map(s => {
    const ok = isOpen(s);
    return `<button class='sp ${s.id === cur ? 'on' : ''} ${ok ? '' : 'lock'}' data-s='${s.id}' style='--sc:${s.color}' ${ok ? '' : 'disabled'}>
    <b>${s.n}</b><div><strong>${s.name}</strong><small>${ok ? '최고 웨이브 ' + bestWave(s.id) + (save.clears[s.id] ? ' · 클리어 ' + save.clears[s.id] + '회' : '') : s.sub + ' · ' + lockNote(s)}</small></div>${ok ? '' : `<img src='${uiIcon('lock')}' alt=''>`}</button>`;
  }).join('')}</div>`;
  on(b, '.sp', x => { const s = STAGE[x.dataset.s || '']; if (!s || !isOpen(s)) return; save.stage = s.id; store(save); closePanel(); });
}

function menu(b: HTMLElement): void {
  b.innerHTML = `<div class='mn'><button class='mn-snd'>${save.muted ? '소리 켜기' : '소리 끄기'}</button>
    <p class='hint'>몸속 디펜스 · 제작 진우주</p><p class='hint'>의학 내용은 전문가 검수 전의 학습용 초안입니다. 진행 기록은 이 브라우저에 저장됩니다.</p></div>`;
  on(b, '.mn-snd', () => { save.muted = !save.muted; setMuted(save.muted); store(save); refresh(); });
}

function skinRow(s: SkinDef): string {
  const lv = save.skins[s.id] || 0, worn = save.equip[s.unit] === s.id;
  return `<li class='${lv ? '' : 'lock'} ${worn ? 'worn' : ''}' style='--rc:${RARITY_COLOR[s.r]}'>
    <img class='pix' src='${unitIcon(s.unit, s.acc)}' alt=''>
    <div><b>${ACCS[s.acc].name} <span class='rar'>${RARITY[s.r]}</span></b><small>${STAT_NAME[s.stat]} +${pct(skinValue(s, Math.max(1, lv)))}${lv ? ' · Lv.' + lv + '/' + SKIN_MAX_LV : ''}</small></div>
    ${lv ? `<button class='sk-eq ${worn ? 'on' : ''}' data-s='${s.id}'>${worn ? '해제' : '장착'}</button>` : `<span class='lockt'>미획득</span>`}</li>`;
}

function skins(main: HTMLElement): void {
  const st = curStage(), pool = stageSkins(st.id), acc = equippedAcc(save), mods = simMods(save);
  if (!st.units.includes(unitSel)) unitSel = st.units[0];
  const u = UNIT[unitSel], mine = pool.filter(s => s.unit === unitSel), owned = pool.filter(s => save.skins[s.id]).length;
  main.innerHTML = `<div class='lb-card'>
    <div class='sk-head'><h3>${st.name} 스킨</h3><small>수집 ${owned}/${pool.length}</small></div>
    <div class='sk-sel'><div class='sk-preview'><img class='pix' src='${unitIcon(unitSel, acc[unitSel] || '')}' alt=''></div>
      <div><b><span class='tier t${u.tier}'>${TIER_NAME[u.tier]}</span> ${u.name}</b><small>${u.plain}</small></div></div>
    <ul class='sk-list'>${mine.map(skinRow).join('')}</ul>
    <div class='sk-grid'>${st.units.map(id => {
      const all = pool.filter(s => s.unit === id), have = all.filter(s => save.skins[s.id]).length;
      return `<button class='sk-u ${id === unitSel ? 'on' : ''}' data-u='${id}'><img class='pix' src='${unitIcon(id, acc[id] || '')}' alt=''><small>${UNIT[id].name}</small><i>${have}/${all.length}</i></button>`;
    }).join('')}</div>
    <p class='sk-bonus'>장착 효과 · 유닛 ${Object.keys(mods.mods).length}종 강화${mods.allDmg ? ' · 모든 유닛 피해 +' + pct(mods.allDmg) : ''}</p>
    <p class='hint'>${st.name} 스킨은 ${st.name} 상자에서만 나온다. 같은 스킨이 또 나오면 레벨이 오르고(최대 Lv.${SKIN_MAX_LV}), 그 뒤로는 원고료가 된다.</p>
  </div>`;
  on(main, '.sk-u', b => { unitSel = b.dataset.u || unitSel; sfx('click'); refresh(); });
  on(main, '.sk-eq', b => { if (equip(save, b.dataset.s || '')) { store(save); sfx('ok'); refresh(); } });
}

function shop(main: HTMLElement): void {
  main.innerHTML = STAGES.filter(isOpen).map(st => {
    const n = save.chests[st.id] || 0, pool = stageSkins(st.id), owned = pool.filter(s => save.skins[s.id]).length;
    return `<div class='lb-card chest-card' style='--sc:${st.color}'>
      <div class='cc-top'><img class='bigchest ${n ? 'wiggle' : ''}' src='${uiIcon('chest')}' alt=''>
        <div><b>${st.name} 상자</b><small>${st.name} 유닛의 스킨만 나온다 · 수집 ${owned}/${pool.length}</small><span class='own'>보유 <b>${n}</b>개</span></div></div>
      <div class='cc-odds'>${RARITY.map((r, i) => `<span style='color:${RARITY_COLOR[i]}'>${r} ${RARITY_W[i]}%</span>`).join('')}</div>
      <div class='rowbtn'><button class='cc-open primary' data-s='${st.id}' ${n ? '' : 'disabled'}>열기</button>
        <button class='cc-buy' data-s='${st.id}' ${save.money >= CHEST_PRICE ? '' : 'disabled'}><img src='${uiIcon('money')}' alt=''>${CHEST_PRICE}에 사기</button></div>
    </div>`;
  }).join('') + `<div class='lb-card soon'>${STAGES.filter(s => !isOpen(s)).map(s => `<span><img src='${uiIcon('chest')}' alt=''>${s.name} 상자 · ${s.open ? (s.n - 1) + '단계 클리어 시' : '준비 중'}</span>`).join('')}</div>
    <p class='hint'>상자는 단계를 클리어하면 1개, 출석으로도 얻는다. 판마다 점수만큼 원고료를 받아 상자를 살 수 있다.</p>`;
  on(main, '.cc-open', b => openOne(b.dataset.s || ''));
  on(main, '.cc-buy', b => { if (buyChest(save, b.dataset.s || '')) { store(save); sfx('ok'); refresh(); } });
}

function openOne(stage: string): void {
  if (busy) return;
  const res = openChest(save, stage, Math.random);
  if (!res) return;
  store(save);
  busy = true;
  const host = $('.lb-reveal', root);
  host.classList.remove('hidden');
  revealChest(host, res, () => { host.classList.add('hidden'); busy = false; refresh(); });
}

function untilMidnight(): string {
  const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), m = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60000));
  return (m >= 60 ? Math.floor(m / 60) + '시간 ' : '') + (m % 60) + '분 뒤';
}

function attendTab(main: HTMLElement): void {
  const today = dayKey(new Date()), can = canAttend(save, today), c = save.attendCount, L = ATTEND.length;
  const checked = can ? c % L : ((c - 1) % L) + 1;
  main.innerHTML = `<div class='lb-card att'>
    <p class='hint'>하루 한 번, 들어오기만 하면 보상. 빠진 날이 있어도 이어서 센다 · 누적 ${c}일</p>
    <div class='att-grid'>${ATTEND.map((r, i) => {
      const done = i < checked, now = can && i === c % L;
      return `<div class='att-d ${done ? 'done' : ''} ${now ? 'now' : ''} ${i === L - 1 ? 'big' : ''}'><small>${i + 1}일</small><img src='${uiIcon(r.chest ? 'chest' : 'money')}' alt=''><b>${r.chest ? '상자 ×' + r.chest : fmt(r.money || 0)}</b>${done ? `<i class='chk'><img src='${uiIcon('check')}' alt=''></i>` : ''}</div>`;
    }).join('')}</div>
    ${attendMsg ? `<p class='rw good'>${attendMsg}</p>` : ''}
    <button class='att-go primary' ${can ? '' : 'disabled'}>${can ? '오늘 보상 받기' : '내일 다시 오세요 · ' + untilMidnight()}</button>
  </div>`;
  on(main, '.att-go', () => {
    const r = attend(save, today, latestUnlocked(save.clears));
    if (!r) return;
    store(save);
    attendMsg = (r.day + 1) + '일째 보상 · ' + (r.reward.chest ? '상자 ' + r.reward.chest + '개' : '원고료 +' + fmt(r.reward.money || 0));
    sfx('gWin', 2);
    refresh();
  });
}
