import './ui/style.css';
import { ENEMY, FLOW, GACHA, QUIPS, TIER_NAME, TIER_SELL, UNIT, stageOf, type Recipe } from './data/defs';
import { BRIEFS, CARDS } from './data/desk';
import { abxReady, canCraft, capOf, cellAt, cellCenter, count, craft, gamble, merge, move, newSim, resolveBrief, resolveDesk, sell, startWave, summon, summonCost, tick, useAbx, type Ev, type Sim } from './core/sim';
import { setMuted, sfx, unlockAudio } from './view/audio';
import { MAP_H, computeLayout, type Layout } from './view/layout';
import { draw, feed, newView, type View } from './view/render';
import { enemyIcon, mapSprite, uiIcon, unitIcon } from './view/sprites';
import { equippedAcc, simMods } from './core/meta';
import { $, closeModal, initModal, modalOpen, on, openModal } from './ui/dom';
import { hideLobby, initLobby, showLobby } from './ui/lobby';
import { enemyInfo, recipeInfo, showBrief, showDeadline, showDesk, showNotebook, showUpgrade, unitInfo } from './ui/panels';
import { addOnce, loadSave, pickCard, store } from './ui/store';

const app = $('#app');
app.innerHTML = `
  <canvas id='cv'></canvas>
  <div id='hud'>
    <div id='top'>
      <div class='pill wave'><b id='wv'>진입</b><span id='zn'>코안</span></div>
      <div class='gauge'><i id='gg'></i><b id='ggt'>0/50</b><em id='tm'></em></div>
      <div class='tools'><button id='spd' title='속도'>×1</button><button id='pau' title='일시정지'>Ⅱ</button><button id='snd' title='소리'>♪</button><button id='home' title='홈으로'>⌂</button></div>
    </div>
    <div id='ticker'></div>
    <div id='myth' class='hidden'></div>
    <div id='card' class='hidden'></div>
    <div id='cellact' class='hidden'><button id='ca-merge' class='primary'>합성</button><button id='ca-sell'>판매</button></div>
    <div id='banner'></div>
    <div id='tip'></div>
    <div id='bottom'>
      <button id='coach'></button>
      <div id='gacha' class='hidden'>
        <div class='ghead'><b>확률 뽑기</b><span class='pill'><i class='dot c'></i><b id='gcn'>0</b></span><button id='gx-x' aria-label='닫기'>×</button></div>
        <div class='gopts'>${GACHA.map((o, i) => `<button class='gx t${o.tier}' data-i='${i}' title='${i + 1}'><span class='gem'></span><b>${TIER_NAME[o.tier]}</b><em>${Math.round(o.p * 100)}%</em><span class='cost'><i class='dot c'></i>${o.cost}</span><small class='rec'></small><span class='stamp'></span></button>`).join('')}</div>
        <p class='gnote'>표시 확률과 내 기록을 견줘 보자. 시도가 쌓일수록 가까워진다.</p>
      </div>
      <div class='wallet'><span id='gdw' class='pill'><i class='dot g'></i><b id='gd'>0</b></span><span id='cnw' class='pill'><i class='dot c'></i><b id='cn'>0</b></span><span id='mis' class='pill hidden'></span></div>
      <div class='row'>
        <button id='b-up' class='sq' title='강화'><img alt=''><small>강화</small></button>
        <button id='b-gam' class='sq' title='확률 뽑기 (G)'><img alt=''><small>뽑기</small></button>
        <button id='b-sum' class='summon' title='소환 (스페이스)'><b>소환</b><span><i class='dot g'></i><em id='sumc'>20</em></span></button>
        <button id='b-mrg' class='sq' title='모두 합성 (M)'><img alt=''><small>합성</small><i id='mrgn' class='badge hidden'></i></button>
        <button id='b-note' class='sq' title='취재수첩'><img alt=''><small>수첩</small></button>
        <button id='abx' class='hidden' title='항생제 투여 (A)'><img alt=''><span id='abxt'>투여</span></button>
      </div>
    </div>
  </div>
  <div id='lobby' class='hidden'></div>
  <div id='modal'></div>`;
initModal($('#modal'));
const setIcon = (sel: string, url: string): void => { ($(sel) as unknown as HTMLImageElement).src = url; };
setIcon('#b-up img', uiIcon('up')); setIcon('#b-gam img', uiIcon('dice')); setIcon('#b-mrg img', uiIcon('merge')); setIcon('#b-note img', uiIcon('book')); setIcon('#abx img', unitIcon('abx'));

const canvas = $<HTMLCanvasElement>('#cv');
const g = canvas.getContext('2d')!;
const save = loadSave();

let sim: Sim | null = null;
let view: View = newView();
let L: Layout = computeLayout(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, 48, 100);
let speed = save.speed === 2 ? 2 : 1, userPaused = false, pendingStart = false, deskTurn = 0, overAt = 0, lastWarn = 0, bannerTimer = 0, tickUntil = 0;
let cardKey = '', cardMode = '', coachKey = '', mythDirty = true, lastCoins = 0, coinBumpUntil = 0;
let runSeen = new Set<string>();
/** A press on a unit becomes a tap on release, or a drag once the pointer travels DRAG_PX css pixels. */
interface Press { id: number; from: number; cx: number; cy: number; x: number; y: number; drag: boolean }
const DRAG_PX = 6;
let press: Press | null = null;
const tickQ: { html: string; cls: string }[] = [];
setMuted(save.muted);

// Mythic bar: one icon per recipe of the stage on the left. It lights up when every ingredient is on the board; a tap summons.
const myth = $('#myth');
let mythRecipes: Recipe[] = [], mythBtns: HTMLButtonElement[] = [], mythReady: boolean[] = [];
function buildMyth(recipes: Recipe[]): void {
  mythRecipes = recipes;
  myth.innerHTML = recipes.map(r => `<button class='mx' title='${UNIT[r.id].name}'><img alt='' src='${unitIcon(r.id)}'><span class='pips'>${r.needs.map(() => '<i></i>').join('')}</span><em>소환!</em></button>`).join('');
  mythBtns = Array.from(myth.querySelectorAll<HTMLButtonElement>('.mx'));
  mythReady = recipes.map(() => false);
  mythBtns.forEach((b, i) => b.addEventListener('click', () => onMyth(i)));
}
const gxBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.gx'));

function placeMyth(): void {
  const h = myth.offsetHeight;
  let left: number, top: number;
  if (L.wide) { left = Math.max(6, Math.round(L.mx * L.u)); top = Math.round((L.my + MAP_H + 8) * L.u); }
  else { left = 6; top = Math.max(Math.round(L.top * L.u) + 30, Math.round((L.oy + 36) * L.u - h)); }
  myth.style.left = left + 'px'; myth.style.top = top + 'px';
}

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const topCss = $('#top').getBoundingClientRect().bottom + 4, bottomCss = $('#bottom').offsetHeight + 2;
  L = computeLayout(app.clientWidth, app.clientHeight, dpr, topCss, bottomCss);
  canvas.width = L.vw * L.s; canvas.height = L.vh * L.s;
  canvas.style.width = (L.vw * L.s) / dpr + 'px'; canvas.style.height = (L.vh * L.s) / dpr + 'px';
  app.classList.toggle('wide', L.wide);
  view.motes = [];
  placeCellAct();
  placeMyth();
}
window.addEventListener('resize', resize);

const textCache: Record<string, string> = {};
function setText(id: string, text: string): void { if (textCache[id] !== text) { textCache[id] = text; $('#' + id).textContent = text; } }
function ticker(html: string, cls = ''): void { tickQ.push({ html, cls }); if (tickQ.length > 4) tickQ.shift(); }
function banner(title: string, sub = '', cls = ''): void {
  const b = $('#banner');
  b.className = 'show ' + cls;
  b.innerHTML = `<b>${title}</b>${sub ? `<small>${sub}</small>` : ''}`;
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => { b.className = cls; }, 1100);
}

function mergeAll(): void {
  if (!sim) return;
  for (let i = 0; i < sim.cells.length; i++) { const c = sim.cells[i]; if (c && c.n === 3 && UNIT[c.id].tier < 3) merge(sim, i); }
}

/** Merge and sell buttons float next to the selected cell. */
function placeCellAct(): void {
  const box = $('#cellact'), c = sim && view.sel >= 0 ? sim.cells[view.sel] : null;
  if (!sim || !c || sim.over) { box.classList.add('hidden'); return; }
  // always just under the unit's plate, so it never covers the unit itself
  const u = UNIT[c.id], p = cellCenter(view.sel);
  box.classList.remove('hidden');
  box.style.left = (L.ox + p.x) * L.u + 'px';
  box.style.top = (L.oy + p.y + 13) * L.u + 'px';
  $('#ca-merge').classList.toggle('hidden', !(c.n === 3 && u.tier < 3));
  setText('ca-sell', '판매 +' + TIER_SELL[u.tier]);
}

function showCard(html: string): void {
  const c = $('#card');
  c.innerHTML = html + `<button class='x' aria-label='닫기'>×</button>`;
  c.classList.remove('hidden'); c.scrollTop = 0;
  $('.x', c).addEventListener('click', clearSel);
}
function hideSel(): void { view.sel = -1; cardKey = ''; cardMode = ''; $('#card').classList.add('hidden'); placeCellAct(); }
function clearSel(): void { press = null; view.drag = null; canvas.classList.remove('dragging'); hideSel(); }
function refreshSel(): void {
  if (!sim) return;
  const c = view.sel >= 0 ? sim.cells[view.sel] : null;
  if (!c) { if (cardMode === 'unit') clearSel(); else placeCellAct(); return; }
  const key = 'u' + view.sel + c.id + c.n;
  if (key !== cardKey) { cardKey = key; cardMode = 'unit'; showCard(unitInfo(UNIT[c.id], c.n)); }
  placeCellAct();
}

// One-time explanations: a small bubble next to the thing it explains, once per save, never pausing the game.
let tipTimer = 0, tipOn = '', missAt: { x: number; y: number } | null = null;
function hideTip(): void { $('#tip').className = ''; tipOn = ''; window.clearTimeout(tipTimer); }
function tip(key: string, html: string, at: HTMLElement | { x: number; y: number }, side: 'right' | 'up'): boolean {
  if (tipOn || save.tips.includes(key) || modalOpen() || view.intro) return false;
  save.tips.push(key); store(save);
  const el = $('#tip');
  el.innerHTML = html; el.className = 'show ' + side; tipOn = key;
  const r = at instanceof HTMLElement ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, width: 0, height: 0 };
  const w = el.offsetWidth, h = el.offsetHeight, vw = app.clientWidth;
  if (side === 'right') { el.style.left = Math.round(r.right + 10) + 'px'; el.style.top = Math.round(r.top + r.height / 2 - h / 2) + 'px'; }
  else {
    const cx = r.left + r.width / 2, left = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
    el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(r.top - h - 10) + 'px'; el.style.setProperty('--ax', Math.round(cx - left) + 'px');
  }
  sfx('ready');
  tipTimer = window.setTimeout(hideTip, 5600);
  return true;
}
$('#tip').addEventListener('click', hideTip);

function tips(s: Sim): void {
  if (tipOn || view.intro || s.over || s.wave === 0) return;
  const mi = s.cells.findIndex(c => !!c && c.n === 3 && UNIT[c.id].tier < 3);
  if (mi >= 0) {
    const p = cellCenter(mi);
    if (tip('merge', '같은 유닛 3개 → <b>합성</b>하면 윗등급이 무작위로 나온다. 아래 <b>합성</b> 버튼은 한 번에 모두', { x: (L.ox + p.x) * L.u, y: (L.oy + p.y - 12) * L.u }, 'up')) return;
  }
  if (s.st.recipes.some(r => r.needs.some(id => count(s, id) > 0)) && tip('mythic', '<b>신화 조합</b> · 재료 유닛이 모두 모이면 아이콘이 빛난다. 그때 누르면 소환! 아이콘을 눌러 재료를 확인', myth, 'right')) return;
  if (s.coins > 0 && s.wave >= 2 && tip('gacha', '<b>뽑기</b> · 취재 코인으로 희귀·영웅·전설을 확률로 뽑는다', $('#b-gam'), 'up')) return;
  const k = s.st.skill;
  if (k && count(s, k.unit) > 0 && tip('skill.' + k.unit, `<b>${k.name}</b> · ${k.tip}`, $('#abx'), 'up')) return;
  // the first dodge on an enemy the unit does not work on explains 「회피」 once
  if (missAt) { const m = missAt; missAt = null; if (tip('miss', '<b>회피</b> · 모든 유닛이 공격하지만 안 듣는 상대에겐 <b>자주 빗나간다</b>. 유닛을 누르면 강한 상대와 안 듣는 상대가 나온다', { x: (L.ox + m.x) * L.u, y: (L.oy + m.y - 10) * L.u }, 'up')) return; }
  // stage rules: one bubble next to the first enemy (or unit cell) that shows each rule
  for (const st of s.st.tips) {
    if (save.tips.includes(st.key)) continue;
    if (st.unit) {
      const ci = s.cells.findIndex(c => !!c && c.id === st.unit);
      if (ci >= 0) { const p = cellCenter(ci); if (tip(st.key, st.html, { x: (L.ox + p.x) * L.u, y: (L.oy + p.y - 12) * L.u }, 'up')) return; }
      continue;
    }
    const e = s.enemies.find(x => x.def.id === st.enemy && x.age > 0.4);
    if (e && tip(st.key, st.html, { x: (L.ox + e.x) * L.u, y: (L.oy + e.y - e.def.r - 4) * L.u }, 'up')) return;
  }
}

function updateMyth(s: Sim): void {
  mythRecipes.forEach((r, i) => {
    const b = mythBtns[i], pips = b.querySelectorAll('.pips i'), ready = !s.over && canCraft(s, r), seen: Record<string, number> = {};
    let have = 0;
    // one pip per ingredient: the second pip of a pair lights only when two of that unit are on the board
    r.needs.forEach((id, k) => { seen[id] = (seen[id] || 0) + 1; const on = count(s, id) >= seen[id]; if (on) have++; pips[k].classList.toggle('on', on); });
    b.classList.toggle('some', have > 0);
    b.classList.toggle('ready', ready);
    if (ready && !mythReady[i]) {
      sfx('ready');
      ticker(`<b>신화 조합 가능</b>${UNIT[r.id].name} · 왼쪽 아이콘을 누르자`);
      tip('mythReady', '재료가 다 모였다! <b>눌러서 신화 소환</b>', b, 'right');
    }
    mythReady[i] = ready;
  });
}
function onMyth(i: number): void {
  unlockAudio();
  const s = sim, r = mythRecipes[i];
  if (!s || s.over || !r) return;
  hideTip();
  if (canCraft(s, r)) { clearSel(); closeGacha(); craft(s, r.id); return; }
  clearSel(); cardMode = 'recipe'; cardKey = 'r' + r.id; showCard(recipeInfo(r, s)); sfx('click');
}

// Probability gacha: three buttons at fixed odds, one tap rolls, the game keeps running underneath.
let rolling = false;
function gachaOpen(): boolean { return !$('#gacha').classList.contains('hidden'); }
function renderGacha(): void {
  const s = sim;
  if (!s) return;
  setText('gcn', String(s.coins));
  GACHA.forEach((o, i) => {
    const b = gxBtns[i], st = save.gacha[o.tier] || { n: 0, ok: 0 }, rec = b.querySelector('.rec')!, txt = st.n ? `내 기록 ${st.ok}/${st.n}` : '첫 도전';
    b.disabled = s.coins < o.cost || s.over > 0;
    if (rec.textContent !== txt) rec.textContent = txt;
  });
}
function openGacha(): void {
  if (!sim || sim.over) return;
  clearSel(); hideTip();
  $('#gacha').classList.remove('hidden'); $('#bottom').classList.add('gopen');
  renderGacha(); sfx('click');
}
function closeGacha(): void { $('#gacha').classList.add('hidden'); $('#bottom').classList.remove('gopen'); }
function roll(i: number): void {
  const s = sim, o = GACHA[i], b = gxBtns[i];
  if (!s || s.over || rolling || !o) return;
  if (s.coins < o.cost) { sfx('bad'); ticker(FLOW.desk ? '취재 코인이 부족하다. 데스크 콜·정예·보스로 얻는다' : '취재 코인이 부족하다. 짝수 웨이브·정예·보스로 얻는다', 'bad'); return; }
  rolling = true;
  gxBtns.forEach(x => x.classList.add('busy'));
  b.classList.remove('win', 'lose'); b.classList.add('rolling');
  sfx('gRoll', o.tier);
  window.setTimeout(() => {
    b.classList.remove('rolling'); gxBtns.forEach(x => x.classList.remove('busy')); rolling = false;
    if (sim !== s) return;
    const r = gamble(s, o.tier);
    const st = save.gacha[o.tier] || { n: 0, ok: 0 };
    st.n++; if (r.ok) st.ok++;
    save.gacha[o.tier] = st; store(save);
    b.querySelector('.stamp')!.innerHTML = r.ok ? `<b>성공!</b><small>${r.placed ? UNIT[r.id].name : '자리가 없어 골드로'}</small>` : '<b>꽝</b>';
    b.classList.add(r.ok ? 'win' : 'lose');
    window.setTimeout(() => b.classList.remove('win', 'lose'), 900);
    sfx(r.ok ? 'gWin' : 'gLose', o.tier);
    if (r.ok && o.tier >= 3) banner(TIER_NAME[o.tier] + ' 획득!', UNIT[r.id].name, 'legend');
    renderGacha();
  }, 560);
}
gxBtns.forEach((b, i) => b.addEventListener('click', () => { unlockAudio(); roll(i); }));

function skipIntro(): void { const it = view.intro; if (!it || (it.kind === 'mythic' && it.t < 0.5)) return; it.t = it.d; }

function tap(x: number, y: number): void {
  if (!sim || sim.over) return;
  const ci = cellAt(x, y);
  if (ci < 0) {
    let hit = '', bd = 1e9;
    for (const e of sim.enemies) { const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y), rr = (e.def.r + 6) * (e.def.r + 6); if (d < rr && d < bd) { bd = d; hit = e.def.id; } }
    clearSel();
    if (hit) { cardMode = 'enemy'; showCard(enemyInfo(hit, sim.stage)); }
    return;
  }
  // Any action on the selected unit ends the selection, so the next tap starts fresh.
  if (view.sel >= 0 && view.sel !== ci && sim.cells[view.sel]) { move(sim, view.sel, ci); clearSel(); return; }
  view.sel = view.sel === ci || !sim.cells[ci] ? -1 : ci;
  cardKey = '';
  if (view.sel < 0) clearSel(); else refreshSel();
}

function boardAt(ev: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) / r.width) * L.vw - L.ox, y: ((ev.clientY - r.top) / r.height) * L.vh - L.oy };
}

canvas.addEventListener('pointerdown', ev => {
  unlockAudio();
  if (view.intro) { skipIntro(); return; }
  if (ev.button !== 0 || press) return;
  hideTip();
  const p = boardAt(ev), ci = cellAt(p.x, p.y);
  // Pressing a unit waits for release (tap) or movement (drag). Everything else is a tap right away.
  if (sim && !sim.over && ci >= 0 && sim.cells[ci]) {
    press = { id: ev.pointerId, from: ci, cx: ev.clientX, cy: ev.clientY, x: p.x, y: p.y, drag: false };
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* capture is only a nicety */ }
    return;
  }
  tap(p.x, p.y);
});
canvas.addEventListener('pointermove', ev => {
  if (!press || ev.pointerId !== press.id) return;
  if (!press.drag) {
    if (Math.hypot(ev.clientX - press.cx, ev.clientY - press.cy) < DRAG_PX) return;
    press.drag = true;
    hideSel();
    canvas.classList.add('dragging');
  }
  const p = boardAt(ev);
  view.drag = { from: press.from, x: p.x, y: p.y, to: cellAt(p.x, p.y) };
});
function release(ev: PointerEvent, cancel: boolean): void {
  if (!press || ev.pointerId !== press.id) return;
  const pr = press;
  press = null; view.drag = null; canvas.classList.remove('dragging');
  if (cancel || !sim || sim.over || modalOpen()) return;
  if (!pr.drag) { tap(pr.x, pr.y); return; }
  const p = boardAt(ev), to = cellAt(p.x, p.y);
  if (to >= 0 && to !== pr.from && sim.cells[pr.from]) move(sim, pr.from, to);
  clearSel();
}
canvas.addEventListener('pointerup', ev => release(ev, false));
canvas.addEventListener('pointercancel', ev => release(ev, true));

function doSummon(): void {
  if (!sim || sim.over) return;
  const r = summon(sim);
  if (r < 0 && performance.now() - lastWarn > 1500) { lastWarn = performance.now(); ticker(r === -1 ? '골드가 부족하다' : '자리가 없다. 합성하거나 판매하자', 'bad'); }
}
function doAbx(): void { if (sim && abxReady(sim)) useAbx(sim); }
function bind(id: string, fn: () => void): void { $('#' + id).addEventListener('click', () => { unlockAudio(); fn(); }); }
bind('b-sum', doSummon);
bind('b-gam', () => { if (gachaOpen()) closeGacha(); else openGacha(); });
bind('gx-x', closeGacha);
bind('b-up', () => { if (sim && !sim.over) { closeGacha(); showUpgrade(sim); } });
bind('b-mrg', () => { if (sim && !sim.over) mergeAll(); });
bind('b-note', () => { closeGacha(); showNotebook(save, () => undefined); });
bind('abx', doAbx);
bind('ca-merge', () => { if (sim && view.sel >= 0 && merge(sim, view.sel)) clearSel(); });
bind('ca-sell', () => { if (sim && view.sel >= 0 && sell(sim, view.sel)) clearSel(); });
bind('spd', () => { speed = speed === 1 ? 2 : 1; save.speed = speed; store(save); });
bind('snd', () => { save.muted = !save.muted; setMuted(save.muted); store(save); });
bind('pau', () => { userPaused = !userPaused; });
bind('home', () => {
  if (!sim || sim.over) return;
  closeGacha(); clearSel();
  const m = openModal(`<div class='tag warn'>홈으로</div><h3>취재를 그만두고 홈으로 갈까?</h3><p class='hint'>그만두면 이번 판의 점수와 보상은 없다.</p><div class='rowbtn'><button class='quit'>그만두기</button><button class='stay primary'>계속하기</button></div>`, 'quitask');
  on(m, '.stay', closeModal);
  on(m, '.quit', () => { closeModal(); sim = null; view = newView(); coachKey = ''; $('#coach').innerHTML = ''; title(); });
});
window.addEventListener('keydown', e => {
  if (!sim || modalOpen()) return;
  if (view.intro) { skipIntro(); return; }
  if (e.code === 'Space' || e.key === 's') { e.preventDefault(); unlockAudio(); doSummon(); }
  else if (e.key === 'm') mergeAll();
  else if (e.key === 'a') doAbx();
  else if (e.key === 'g') { unlockAudio(); if (gachaOpen()) closeGacha(); else openGacha(); }
  else if (gachaOpen() && e.key >= '1' && e.key <= String(GACHA.length)) { unlockAudio(); roll(Number(e.key) - 1); }
  else if (e.key === 'Escape') { if (gachaOpen()) closeGacha(); else clearSel(); }
});

function onEvent(ev: Ev): void {
  switch (ev.t) {
    case 'spawn': {
      const first = addOnce(save.seenEnemies, ev.id), e = ENEMY[ev.id];
      if (first) { if (e.link) addOnce(save.links, e.link); store(save); }
      if (ev.boss) { view.intro = { kind: 'boss', t: 0, d: 1.5, z: view.zone, id: ev.id }; break; }
      if (!runSeen.has(ev.id) || ev.id === 'wrong') {
        runSeen.add(ev.id);
        if (QUIPS[ev.id]) view.bubbles.set(ev.uid, { text: QUIPS[ev.id], t: 2.6 });
        if (ev.id !== 'wrong') ticker(`<b>${first ? '속보' : '등장'}</b>${e.name} · ${e.plain}`);
      }
      break;
    }
    case 'summon': case 'merge': case 'mythic':
      if (addOnce(save.seenUnits, ev.id)) { store(save); ticker(`<b>새 유닛</b>${UNIT[ev.id].name} · ${UNIT[ev.id].plain}`); }
      else if (ev.gift) ticker(`<b>획득</b>${UNIT[ev.id].name}`);
      if (ev.supply) banner('지원 도착', UNIT[ev.id].name + ' · 이번 보스에 잘 듣는다', 'legend');
      if (sim && sim.st.unitLinks) for (const [u, id] of sim.st.unitLinks) if (u === ev.id && addOnce(save.links, id)) store(save);
      if (ev.t === 'mythic') { const r = mythRecipes.find(x => x.id === ev.id); if (r && addOnce(save.recipes, r.id)) { store(save); ticker(`<b>관계 발견</b>${r.link}`); } }
      mythDirty = true;
      refreshSel();
      break;
    case 'sell': case 'move': mythDirty = true; refreshSel(); break;
    case 'ready': ticker(`<b>${UNIT[ev.id].name}</b>${ev.text}`); break;
    case 'miss': if (ev.off && !missAt && !save.tips.includes('miss')) missAt = { x: ev.x, y: ev.y }; break;
    case 'wave':
      if (!ev.boss && (ev.n - 1) % 5 !== 0) banner('WAVE ' + ev.n);
      if (sim) for (const [n, id] of sim.st.waveLinks) if (ev.n >= n && addOnce(save.links, id)) store(save);
      break;
    case 'zone': if (ev.z > 0) view.intro = { kind: 'zone', t: 0, d: 2, z: ev.z, id: sim ? sim.st.zoneFoe[ev.z] || '' : '' }; break;
    case 'banner': ticker(ev.text, ev.bad ? 'bad' : ''); break;
    case 'kill':
      if (ev.cardId) {
        const c = CARDS.find(x => x.id === ev.cardId);
        if (c) { ticker(`<b>오답 처치</b>${c.q} → ${c.a[0]}`); delete save.wrong[c.id]; store(save); }
      }
      break;
    case 'resist': { const k = sim && sim.st.skill; if (k) banner(k.banner, k.bannerSub, 'boss'); break; }
    case 'abx': {
      const k = sim && sim.st.skill;
      if (!k) break;
      if (ev.ok) ticker(`<b>${k.name}</b>${k.target} ${ev.n}마리에 적중`);
      else ticker(`<b>오남용 ${ev.misuse}/3</b>${ev.wrong && k.wrong ? k.wrong.text : k.miss}`, 'bad');
      break;
    }
    case 'over': overAt = performance.now(); clearSel(); closeGacha(); hideTip(); mythDirty = true; break;
  }
}

function openNeed(s: Sim): void {
  clearSel();
  if (s.need === 'desk') {
    const card = pickCard(save, deskTurn++, s.stage);
    showDesk(card, ok => {
      const st = save.card[card.id] || { ok: 0, no: 0 };
      if (ok) { st.ok++; delete save.wrong[card.id]; } else { st.no++; save.wrong[card.id] = (save.wrong[card.id] || 0) + 1; }
      save.card[card.id] = st; store(save);
      resolveDesk(s, ok, card.id, card.key);
    });
  } else if (s.need === 'brief') {
    const b = BRIEFS.find(x => x.boss === s.needBoss);
    if (b) showBrief(b, grade => { resolveBrief(s, grade, b.reward); });
  }
}

function coach(s: Sim): void {
  let html = '';
  if (!view.intro && cardMode === '' && !gachaOpen() && !tipOn) {
    if (s.summons === 0) html = '아래 <b>소환</b>을 눌러 유닛을 뽑자';
    else if (s.wave <= 2) html = '유닛이나 적을 <b>누르면</b> 상성이 보인다';
  }
  if (html !== coachKey) { coachKey = html; $('#coach').innerHTML = html; }
}

function hud(s: Sim, now: number): void {
  const w = s.st.waves[Math.max(0, s.wave - 1)], bossOn = !!w.boss && s.bossAlive && s.wave > 0;
  setText('wv', s.wave ? 'W' + s.wave : '진입');
  setText('zn', bossOn ? '보스 ' + Math.max(0, Math.ceil(s.waveDur - s.waveT)) + '초' : s.st.zones[Math.floor(Math.max(0, s.wave - 1) / 5)].name);
  setText('gd', String(s.gold)); setText('cn', String(s.coins));
  const tm = $('#tm');
  tm.style.width = Math.min(100, (s.waveT / Math.max(1, s.waveDur)) * 100).toFixed(1) + '%';
  tm.className = bossOn ? 'boss' : '';
  const cap = capOf(s), n = s.enemies.length, ratio = n / cap, gg = $('#gg');
  gg.style.width = Math.min(100, ratio * 100).toFixed(1) + '%';
  gg.className = ratio > 0.75 ? 'hot' : ratio > 0.5 ? 'warm' : '';
  setText('ggt', '증상 ' + n + '/' + cap);
  setText('sumc', String(summonCost(s)));
  const sb = $('#b-sum');
  sb.classList.toggle('poor', s.gold < summonCost(s));
  sb.classList.toggle('pulse', s.summons === 0);
  $('#b-gam').classList.toggle('glow', s.coins > 0);
  $('#gdw').classList.toggle('bump', view.goldBump > 0);
  if (s.coins > lastCoins) coinBumpUntil = now + 320;
  lastCoins = s.coins;
  $('#cnw').classList.toggle('bump', now < coinBumpUntil || view.coinBump > 0);
  const nm = s.cells.filter(c => !!c && c.n === 3 && UNIT[c.id].tier < 3).length;
  $('#b-mrg').classList.toggle('hot', nm > 0);
  $('#mrgn').classList.toggle('hidden', nm === 0);
  setText('mrgn', String(nm));
  if (gachaOpen()) renderGacha();
  const k = s.st.skill, hasAbx = !!k && count(s, k.unit) > 0, mis = $('#mis');
  mis.classList.toggle('hidden', !hasAbx && s.misuse === 0);
  setText('mis', '오남용 ' + '●'.repeat(s.misuse) + '○'.repeat(3 - s.misuse));
  const ab = $('#abx');
  ab.classList.toggle('hidden', !hasAbx);
  if (hasAbx) { setText('abxt', s.abxCd > 0 ? Math.ceil(s.abxCd) + '초' : k ? k.name : ''); ab.classList.toggle('wait', s.abxCd > 0); }
  setText('spd', '×' + speed);
  $('#snd').classList.toggle('on', !save.muted);
  $('#pau').classList.toggle('on', userPaused);
}

/** Where the gold and coin counters sit, in board space: coins from kills fly there. */
function hudTargets(): void {
  const c = canvas.getBoundingClientRect();
  const at = (sel: string): { x: number; y: number } | null => {
    const el = document.querySelector(sel), r = el ? el.getBoundingClientRect() : null;
    if (!r || !r.width || !c.width) return null;
    return { x: ((r.left + r.width / 2 - c.left) / c.width) * L.vw - L.ox, y: ((r.top + r.height / 2 - c.top) / c.height) * L.vh - L.oy };
  };
  view.goldAt = at('#gdw .dot'); view.coinAt = at('#cnw .dot');
}

function startRun(): void {
  const st = stageOf(save.stage);
  sim = newSim((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0, { ...simMods(save), stage: st.id });
  view = newView(st.id); view.skins = equippedAcc(save); deskTurn = 0; userPaused = false; overAt = 0; runSeen = new Set(); tickQ.length = 0; lastCoins = sim.coins;
  clearSel(); closeGacha(); hideTip();
  buildMyth(st.recipes);
  if (st.skill) { setIcon('#abx img', unitIcon(st.skill.unit)); $('#abx').title = st.skill.name + ' (A)'; }
  myth.classList.remove('hidden'); placeMyth(); updateMyth(sim);
  pendingStart = true;
  view.intro = { kind: 'run', t: 0, d: 3.4, z: 0, id: '' };
}

/** Home screen (lobby). The battlefield keeps drawing behind it. */
function title(): void { myth.classList.add('hidden'); closeGacha(); hideTip(); showLobby(); }
initLobby($('#lobby'), save, () => { hideLobby(); startRun(); });

let last = performance.now(), slowT = 0;
function frame(now: number): void {
  const real = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const frozen = modalOpen() || userPaused || !!view.intro;
  if (sim) {
    const s = sim;
    if (pendingStart && !view.intro && !modalOpen()) { pendingStart = false; startWave(s); }
    if (!frozen && !pendingStart) {
      if (view.stop > 0) view.stop -= real;
      else {
        let dt = real;
        if (view.slow > 0) { view.slow -= real; dt *= 0.35; }
        for (let i = 0; i < speed; i++) tick(s, dt);
      }
      if (s.need) openNeed(s);
      else if (s.over && overAt && now - overAt > 1500) {
        overAt = 0;
        showDeadline(s, save, again => { sim = null; view = newView(); clearSel(); coachKey = ''; $('#coach').innerHTML = ''; if (again) startRun(); else title(); });
      }
    }
    for (const ev of s.events) { feed(view, ev); onEvent(ev); }
    s.events.length = 0;
    if (mythDirty) { mythDirty = false; updateMyth(s); }
    hud(s, now);
    slowT += real;
    if (slowT > 0.25) { slowT = 0; coach(s); tips(s); updateMyth(s); hudTargets(); if (view.sel >= 0) refreshSel(); }
  }
  if (now > tickUntil) {
    const el = $('#ticker'), n = tickQ.shift();
    if (n) { el.innerHTML = n.html; el.className = 'show ' + n.cls; tickUntil = now + 2300; } else if (el.className) el.className = '';
  }
  draw(g, sim, view, frozen ? 0 : real * (view.stop > 0 ? 0 : 1), real, L);
  requestAnimationFrame(frame);
}

resize();
title();
requestAnimationFrame(frame);

// Debug hook for smoke tests.
(window as unknown as Record<string, unknown>).__bd = {
  sim: () => sim, view: () => view, layout: () => L, save, tick, summon: doSummon, mergeAll, abx: doAbx, unitIcon, enemyIcon, mapSprite,
  roll, openGacha, craft: (id: string) => (sim ? craft(sim, id) : -1), gamble: (tier: number) => (sim ? gamble(sim, tier) : null),
};
