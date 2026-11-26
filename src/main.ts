import './ui/style.css';
import { ENEMY, QUIPS, TIER_SELL, UNIT, WAVES, ZONES } from './data/defs';
import { BRIEFS, CARDS } from './data/desk';
import { abxReady, capOf, cellAt, cellCenter, count, merge, move, newSim, resolveBrief, resolveDesk, sell, startWave, summon, summonCost, tick, useAbx, type Ev, type Sim } from './core/sim';
import { setMuted, unlockAudio } from './view/audio';
import { computeLayout, type Layout } from './view/layout';
import { draw, feed, newView, type View } from './view/render';
import { enemyIcon, mapSprite, uiIcon, unitIcon } from './view/sprites';
import { $, initModal, modalOpen } from './ui/dom';
import { enemyInfo, showBrief, showDeadline, showDesk, showGamble, showNotebook, showRecipes, showTitle, showUpgrade, unitInfo } from './ui/panels';
import { addOnce, loadSave, pickCard, store } from './ui/store';

const app = $('#app');
app.innerHTML = `
  <canvas id='cv'></canvas>
  <div id='hud'>
    <div id='top'>
      <div class='pill wave'><b id='wv'>진입</b><span id='zn'>코안</span></div>
      <div class='gauge'><i id='gg'></i><b id='ggt'>0/50</b><em id='tm'></em></div>
      <div class='tools'><button id='spd' title='속도'>×1</button><button id='pau' title='일시정지'>Ⅱ</button><button id='snd' title='소리'>♪</button></div>
    </div>
    <div id='ticker'></div>
    <div id='card' class='hidden'></div>
    <div id='cellact' class='hidden'><button id='ca-merge' class='primary'>합성</button><button id='ca-sell'>판매</button></div>
    <div id='banner'></div>
    <div id='bottom'>
      <button id='coach'></button>
      <div class='wallet'><span id='gdw' class='pill'><i class='dot g'></i><b id='gd'>0</b></span><span class='pill'><i class='dot c'></i><b id='cn'>0</b></span><span id='mis' class='pill hidden'></span></div>
      <div class='row'>
        <button id='b-up' class='sq' title='강화'><img alt=''><small>강화</small></button>
        <button id='b-gam' class='sq' title='확률 뽑기'><img alt=''><small>뽑기</small></button>
        <button id='b-sum' class='summon' title='소환 (스페이스)'><b>소환</b><span><i class='dot g'></i><em id='sumc'>20</em></span></button>
        <button id='b-rec' class='sq' title='신화 조합'><img alt=''><small>조합</small></button>
        <button id='b-note' class='sq' title='취재수첩'><img alt=''><small>수첩</small></button>
        <button id='abx' class='hidden' title='항생제 투여 (A)'><img alt=''><span id='abxt'>투여</span></button>
      </div>
    </div>
  </div>
  <div id='modal'></div>`;
initModal($('#modal'));
const setIcon = (sel: string, url: string): void => { ($(sel) as unknown as HTMLImageElement).src = url; };
setIcon('#b-up img', uiIcon('up')); setIcon('#b-gam img', uiIcon('dice')); setIcon('#b-rec img', uiIcon('star')); setIcon('#b-note img', uiIcon('book')); setIcon('#abx img', unitIcon('abx'));

const canvas = $<HTMLCanvasElement>('#cv');
const g = canvas.getContext('2d')!;
const save = loadSave();
const ZONE_FOE = ['', 'cold', 'pollen', 'bact'];
let sim: Sim | null = null;
let view: View = newView();
let L: Layout = computeLayout(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, 48, 100);
let speed = save.speed === 2 ? 2 : 1, userPaused = false, pendingStart = false, deskTurn = 0, overAt = 0, lastWarn = 0, bannerTimer = 0, tickUntil = 0;
let cardKey = '', cardMode = '', coachKey = '';
let runSeen = new Set<string>();
/** A press on a unit becomes a tap on release, or a drag once the pointer travels DRAG_PX css pixels. */
interface Press { id: number; from: number; cx: number; cy: number; x: number; y: number; drag: boolean }
const DRAG_PX = 6;
let press: Press | null = null;
const tickQ: { html: string; cls: string }[] = [];
setMuted(save.muted);

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const topCss = $('#top').getBoundingClientRect().bottom + 4, bottomCss = $('#bottom').offsetHeight + 2;
  L = computeLayout(app.clientWidth, app.clientHeight, dpr, topCss, bottomCss);
  canvas.width = L.vw * L.s; canvas.height = L.vh * L.s;
  canvas.style.width = (L.vw * L.s) / dpr + 'px'; canvas.style.height = (L.vh * L.s) / dpr + 'px';
  app.classList.toggle('wide', L.wide);
  view.motes = [];
  placeCellAct();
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
  const u = UNIT[c.id], p = cellCenter(view.sel), below = p.y < 90;
  box.classList.remove('hidden');
  box.classList.toggle('below', below);
  box.style.left = (L.ox + p.x) * L.u + 'px';
  box.style.top = (L.oy + p.y + (below ? 14 : -15)) * L.u + 'px';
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
function tap(x: number, y: number): void {
  if (!sim || sim.over) return;
  const ci = cellAt(x, y);
  if (ci < 0) {
    let hit = '', bd = 1e9;
    for (const e of sim.enemies) { const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y), rr = (e.def.r + 6) * (e.def.r + 6); if (d < rr && d < bd) { bd = d; hit = e.def.id; } }
    clearSel();
    if (hit) { cardMode = 'enemy'; showCard(enemyInfo(hit)); }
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
  if (view.intro) { view.intro.t = view.intro.d; return; }
  if (ev.button !== 0 || press) return;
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
bind('b-gam', () => { if (sim && !sim.over) showGamble(sim); });
bind('b-up', () => { if (sim && !sim.over) showUpgrade(sim); });
bind('b-rec', () => { if (sim && !sim.over) showRecipes(sim, save); });
bind('b-note', () => showNotebook(save, () => undefined));
bind('abx', doAbx);
bind('coach', () => { if ($('#coach').classList.contains('act')) mergeAll(); });
bind('ca-merge', () => { if (sim && view.sel >= 0 && merge(sim, view.sel)) clearSel(); });
bind('ca-sell', () => { if (sim && view.sel >= 0 && sell(sim, view.sel)) clearSel(); });
bind('spd', () => { speed = speed === 1 ? 2 : 1; save.speed = speed; store(save); });
bind('snd', () => { save.muted = !save.muted; setMuted(save.muted); store(save); });
bind('pau', () => { userPaused = !userPaused; });
window.addEventListener('keydown', e => {
  if (!sim || modalOpen()) return;
  if (view.intro) { view.intro.t = view.intro.d; return; }
  if (e.code === 'Space' || e.key === 's') { e.preventDefault(); unlockAudio(); doSummon(); }
  else if (e.key === 'm') mergeAll();
  else if (e.key === 'a') doAbx();
  else if (e.key === 'Escape') clearSel();
});

function onEvent(ev: Ev): void {
  switch (ev.t) {
    case 'spawn': {
      const first = addOnce(save.seenEnemies, ev.id), e = ENEMY[ev.id];
      if (first) {
        if (ev.id === 'pm') addOnce(save.links, 'pm');
        if (ev.id === 'smoke') addOnce(save.links, 'smoke');
        if (ev.id === 'resist') addOnce(save.links, 'abx-resist');
        store(save);
      }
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
      refreshSel();
      break;
    case 'sell': case 'move': refreshSel(); break;
    case 'wave':
      if (!ev.boss && (ev.n - 1) % 5 !== 0) banner('WAVE ' + ev.n);
      if (ev.n >= 15 && addOnce(save.links, 'trigger')) store(save);
      if (ev.n >= 16 && addOnce(save.links, 'flu-pneu')) store(save);
      break;
    case 'zone': if (ev.z > 0) view.intro = { kind: 'zone', t: 0, d: 2, z: ev.z, id: ZONE_FOE[ev.z] }; break;
    case 'banner': ticker(ev.text, ev.bad ? 'bad' : ''); break;
    case 'kill':
      if (ev.cardId) {
        const c = CARDS.find(x => x.id === ev.cardId);
        if (c) { ticker(`<b>오답 처치</b>${c.q} → ${c.a[0]}`); delete save.wrong[c.id]; store(save); }
      }
      break;
    case 'resist': banner('내성균 등장', '필요 없이 쓴 항생제가 내성균을 키웠다', 'boss'); break;
    case 'abx':
      if (ev.ok) ticker(`<b>투여</b>세균 ${ev.n}마리에 적중`);
      else ticker(`<b>오남용 ${ev.misuse}/3</b>세균이 없는데 항생제를 썼다. 바이러스에는 듣지 않는다`, 'bad');
      break;
    case 'over': overAt = performance.now(); clearSel(); break;
  }
}

function openNeed(s: Sim): void {
  clearSel();
  if (s.need === 'desk') {
    const card = pickCard(save, deskTurn++);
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
  let html = '', act = false;
  if (!view.intro && cardMode === '') {
    if (s.cells.some(c => !!c && c.n === 3 && UNIT[c.id].tier < 3)) { html = '▲ 모두 합성'; act = true; }
    else if (s.summons === 0) html = '아래 <b>소환</b>을 눌러 유닛을 뽑자';
    else if (s.wave <= 2) html = '유닛이나 적을 <b>누르면</b> 상성이 보인다';
    else if (s.wave <= 4) html = '데스크 콜을 맞히면 코인으로 <b>뽑기</b>';
  }
  if (html !== coachKey) { coachKey = html; const c = $('#coach'); c.innerHTML = html; c.classList.toggle('act', act); }
}
function hud(s: Sim): void {
  const w = WAVES[Math.max(0, s.wave - 1)], bossOn = !!w.boss && s.bossAlive && s.wave > 0;
  setText('wv', s.wave ? 'W' + s.wave : '진입');
  setText('zn', bossOn ? '보스 ' + Math.max(0, Math.ceil(s.waveDur - s.waveT)) + '초' : ZONES[Math.floor(Math.max(0, s.wave - 1) / 5)].name);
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
  const hasAbx = count(s, 'abx') > 0, mis = $('#mis');
  mis.classList.toggle('hidden', !hasAbx && s.misuse === 0);
  setText('mis', '오남용 ' + '●'.repeat(s.misuse) + '○'.repeat(3 - s.misuse));
  const ab = $('#abx');
  ab.classList.toggle('hidden', !hasAbx);
  if (hasAbx) { setText('abxt', s.abxCd > 0 ? Math.ceil(s.abxCd) + '초' : '투여'); ab.classList.toggle('wait', s.abxCd > 0); }
  setText('spd', '×' + speed);
  $('#snd').classList.toggle('on', !save.muted);
  $('#pau').classList.toggle('on', userPaused);
}

function startRun(): void {
  sim = newSim((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
  view = newView(); deskTurn = 0; userPaused = false; overAt = 0; runSeen = new Set(); tickQ.length = 0;
  clearSel();
  pendingStart = true;
  view.intro = { kind: 'run', t: 0, d: 3.4, z: 0, id: '' };
}
function title(): void { showTitle(save, startRun, () => showNotebook(save, title)); }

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
    hud(s);
    slowT += real;
    if (slowT > 0.25) { slowT = 0; coach(s); if (view.sel >= 0) refreshSel(); }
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
(window as unknown as Record<string, unknown>).__bd = { sim: () => sim, view: () => view, layout: () => L, save, tick, summon: doSummon, mergeAll, abx: doAbx, unitIcon, enemyIcon, mapSprite };
