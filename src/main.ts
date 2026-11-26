import './ui/style.css';
import { ENEMY, TIER_SELL, UNIT, WAVES, ZONES } from './data/defs';
import { BRIEFS, CARDS } from './data/desk';
import { H, W, abxReady, capOf, cellAt, count, merge, move, newSim, resolveBrief, resolveDesk, sell, startWave, summon, summonCost, tick, useAbx, type Ev, type Sim } from './core/sim';
import { setMuted, unlockAudio } from './view/audio';
import { draw, feed, newView, type View } from './view/render';
import { enemyIcon, unitIcon } from './view/sprites';
import { $, el, initModal, modalOpen } from './ui/dom';
import { enemyInfo, showBrief, showDeadline, showDesk, showGamble, showNotebook, showOpening, showRecipes, showTitle, showUpgrade, unitInfo } from './ui/panels';
import { addOnce, loadSave, pickCard, store } from './ui/store';

const app = $('#app');
app.innerHTML = `
  <div id='top'>
    <div class='row'>
      <div class='wave'><span id='wv'>준비</span><small id='zn'></small></div>
      <div class='res'><span id='gdw'><i class='dot g'></i><b id='gd'>0</b></span><span><i class='dot c'></i><b id='cn'>0</b></span></div>
      <div class='btns'><button id='spd'>×1</button><button id='snd'>♪</button><button id='pau'>Ⅱ</button></div>
    </div>
    <div class='bar time'><i id='tm'></i></div>
    <div class='bar gauge'><i id='gg'></i><span id='ggt'>증상 0/50</span></div>
  </div>
  <div id='stage'><canvas id='cv'></canvas><div id='banner'></div><div id='toasts'></div><button id='abx' class='hidden'>항생제 투여</button></div>
  <div id='info'></div>
  <div id='bar'>
    <button id='b-sum' class='primary'><b>소환</b><small id='sumc'>20 G</small></button>
    <button id='b-gam'><b>뽑기</b><small id='gamc'>코인 0</small></button>
    <button id='b-up'><b>강화</b><small>계열 피해</small></button>
    <button id='b-rec'><b>조합</b><small>신화</small></button>
    <button id='b-note'><b>수첩</b><small>도감</small></button>
  </div>
  <div id='modal'></div>`;
initModal($('#modal'));

const canvas = $<HTMLCanvasElement>('#cv');
const g = canvas.getContext('2d')!;
const save = loadSave();
let sim: Sim | null = null;
let view: View = newView();
let speed = save.speed === 2 ? 2 : 1, userPaused = false, deskTurn = 0, scale = 2, infoMode = 'tip', infoKey = '', overAt = 0, lastWarn = 0, bannerTimer = 0;
setMuted(save.muted);

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const availW = app.clientWidth, availH = app.clientHeight - $('#top').offsetHeight - $('#bar').offsetHeight - 128;
  const s = Math.max(1, Math.floor(Math.min((availW * dpr) / W, (availH * dpr) / H)));
  scale = s; canvas.width = W * s; canvas.height = H * s;
  canvas.style.width = (W * s) / dpr + 'px'; canvas.style.height = (H * s) / dpr + 'px';
  $('#stage').style.height = (H * s) / dpr + 'px';
}
window.addEventListener('resize', resize);

const textCache: Record<string, string> = {};
function setText(id: string, text: string): void { if (textCache[id] !== text) { textCache[id] = text; $('#' + id).textContent = text; } }
function toast(html: string, cls = ''): void {
  const box = $('#toasts'), t = el(`<div class='toast ${cls}'>${html}</div>`);
  box.appendChild(t);
  while (box.children.length > 3 && box.firstElementChild) box.firstElementChild.remove();
  window.setTimeout(() => t.remove(), 3600);
}
function banner(title: string, sub = '', cls = ''): void {
  const b = $('#banner');
  b.className = 'show ' + cls;
  b.innerHTML = `<b>${title}</b>${sub ? `<small>${sub}</small>` : ''}`;
  window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => { b.className = cls; }, 1700);
}

function mergeAll(): void {
  if (!sim) return;
  for (let i = 0; i < sim.cells.length; i++) { const c = sim.cells[i]; if (c && c.n === 3 && UNIT[c.id].tier < 3) merge(sim, i); }
}
function tipHtml(): string {
  if (!sim) return '';
  if (sim.summons === 0) return `<p class='tip'><b>소환</b>을 눌러 유닛을 뽑자. 적이 증상 한도까지 쌓이면 끝난다.</p>`;
  if (sim.cells.some(c => !!c && c.n === 3 && UNIT[c.id].tier < 3)) return `<p class='tip'>같은 유닛 3개가 모였다. 화살표가 뜬 칸을 눌러 <b>합성</b>하자.</p><div class='acts'><button id='i-all' class='primary'>모두 합성</button></div>`;
  if (sim.wave <= 2) return `<p class='tip'>유닛이나 적을 <b>누르면</b> 설명과 상성이 나온다. 무효인 상대는 때리지 못한다.</p>`;
  if (sim.wave <= 4) return `<p class='tip'>2웨이브마다 <b>데스크 콜</b>. 맞히면 취재 코인을 얻어 <b>뽑기</b>를 할 수 있다.</p>`;
  const z = ZONES[Math.floor((sim.wave - 1) / 5)];
  return `<p class='tip'><b>${z.name}</b> ${z.line}.${count(sim, 'abx') > 0 ? ' 항생제는 세균이 보일 때만 투여하자.' : ''}</p>`;
}
function refreshInfo(): void {
  const box = $('#info');
  if (sim && view.sel >= 0 && sim.cells[view.sel]) {
    const c = sim.cells[view.sel]!, u = UNIT[c.id], can = c.n === 3 && u.tier < 3, key = 'u' + view.sel + c.id + c.n;
    if (key === infoKey) return;
    infoKey = key; infoMode = 'unit';
    box.innerHTML = unitInfo(u, c.n) + `<div class='acts'>${can ? `<button id='i-merge' class='primary'>합성</button>` : ''}<button id='i-sell'>판매 +${TIER_SELL[u.tier]} G</button><small>다른 칸을 누르면 옮긴다</small></div>`;
    box.scrollTop = 0;
    const mg = box.querySelector('#i-merge');
    if (mg) mg.addEventListener('click', () => { if (sim && merge(sim, view.sel)) { infoKey = ''; refreshInfo(); } });
    $('#i-sell', box).addEventListener('click', () => { if (!sim) return; sell(sim, view.sel); if (!sim.cells[view.sel]) view.sel = -1; infoKey = ''; refreshInfo(); });
    return;
  }
  if (infoMode === 'enemy') return;
  const html = tipHtml();
  if (html === infoKey) return;
  infoKey = html; infoMode = 'tip';
  box.innerHTML = html;
  const all = box.querySelector('#i-all');
  if (all) all.addEventListener('click', mergeAll);
}
function tap(x: number, y: number): void {
  if (!sim || sim.over) return;
  const ci = cellAt(x, y);
  if (ci < 0) {
    let hit = '', bd = 1e9;
    for (const e of sim.enemies) { const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y), rr = (e.def.r + 5) * (e.def.r + 5); if (d < rr && d < bd) { bd = d; hit = e.def.id; } }
    view.sel = -1; infoKey = '';
    if (hit) { infoMode = 'enemy'; $('#info').innerHTML = enemyInfo(hit); $('#info').scrollTop = 0; } else { infoMode = 'tip'; refreshInfo(); }
    return;
  }
  infoMode = 'tip';
  if (view.sel >= 0 && view.sel !== ci && sim.cells[view.sel]) { move(sim, view.sel, ci); view.sel = sim.cells[ci] ? ci : -1; }
  else view.sel = view.sel === ci || !sim.cells[ci] ? -1 : ci;
  infoKey = ''; refreshInfo();
}
canvas.addEventListener('pointerdown', ev => {
  unlockAudio();
  const r = canvas.getBoundingClientRect();
  tap(((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H);
});

function doSummon(): void {
  if (!sim || sim.over) return;
  const r = summon(sim);
  if (r < 0 && performance.now() - lastWarn > 1500) { lastWarn = performance.now(); toast(r === -1 ? '골드가 부족하다' : '자리가 없다. 합성하거나 판매하자', 'bad'); }
}
function doAbx(): void { if (sim && abxReady(sim)) useAbx(sim); }
function bind(id: string, fn: () => void): void { $('#' + id).addEventListener('click', () => { unlockAudio(); fn(); }); }
bind('b-sum', doSummon);
bind('b-gam', () => { if (sim && !sim.over) showGamble(sim); });
bind('b-up', () => { if (sim && !sim.over) showUpgrade(sim); });
bind('b-rec', () => { if (sim && !sim.over) showRecipes(sim, save); });
bind('b-note', () => showNotebook(save, () => undefined));
bind('abx', doAbx);
bind('spd', () => { speed = speed === 1 ? 2 : 1; save.speed = speed; store(save); });
bind('snd', () => { save.muted = !save.muted; setMuted(save.muted); store(save); });
bind('pau', () => { userPaused = !userPaused; });
window.addEventListener('keydown', e => {
  if (!sim || modalOpen()) return;
  if (e.code === 'Space' || e.key === 's') { e.preventDefault(); unlockAudio(); doSummon(); }
  else if (e.key === 'm') mergeAll();
  else if (e.key === 'a') doAbx();
});

function onEvent(ev: Ev): void {
  switch (ev.t) {
    case 'spawn':
      if (addOnce(save.seenEnemies, ev.id)) {
        const e = ENEMY[ev.id];
        toast(`<b>속보</b>${e.name} 등장 · ${e.plain}`, 'news');
        if (ev.id === 'pm') addOnce(save.links, 'pm');
        if (ev.id === 'smoke') addOnce(save.links, 'smoke');
        if (ev.id === 'resist') addOnce(save.links, 'abx-resist');
        store(save);
      }
      if (ev.boss) banner(ENEMY[ev.id].name, '제한 시간 안에 잡아라', 'boss');
      break;
    case 'summon': case 'merge': case 'mythic':
      if (addOnce(save.seenUnits, ev.id)) { store(save); toast(`<b>새 유닛</b>${UNIT[ev.id].name} · ${UNIT[ev.id].plain}`); }
      else if (ev.gift) toast(`<b>획득</b>${UNIT[ev.id].name}`);
      infoKey = '';
      break;
    case 'sell': case 'move': infoKey = ''; break;
    case 'wave':
      if (!ev.boss) banner('WAVE ' + ev.n);
      if (ev.n >= 15 && addOnce(save.links, 'trigger')) store(save);
      if (ev.n >= 16 && addOnce(save.links, 'flu-pneu')) store(save);
      break;
    case 'zone': banner(ZONES[ev.z].name, ZONES[ev.z].line); break;
    case 'banner': toast(ev.text, ev.bad ? 'bad' : ''); break;
    case 'kill':
      if (ev.cardId) {
        const c = CARDS.find(x => x.id === ev.cardId);
        if (c) { toast(`<b>오답 처치</b>${c.q} → ${c.a[0]}`); delete save.wrong[c.id]; store(save); }
      }
      break;
    case 'resist': banner('내성균 등장', '필요 없이 쓴 항생제가 내성균을 키웠다', 'boss'); break;
    case 'abx':
      if (ev.ok) toast(`<b>투여</b>세균 ${ev.n}마리에 적중`);
      else toast(`<b>오남용 ${ev.misuse}/3</b>세균이 없는데 항생제를 썼다. 바이러스에는 듣지 않는다.`, 'bad');
      break;
    case 'over': overAt = performance.now(); break;
  }
}

function openNeed(s: Sim): void {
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

function hud(s: Sim): void {
  const w = WAVES[Math.max(0, s.wave - 1)], bossOn = !!w.boss && s.bossAlive;
  setText('wv', 'W ' + s.wave + '/' + WAVES.length);
  setText('zn', bossOn ? '남은 시간 ' + Math.max(0, Math.ceil(s.waveDur - s.waveT)) + '초' : ZONES[Math.floor(Math.max(0, s.wave - 1) / 5)].name);
  setText('gd', String(s.gold)); setText('cn', String(s.coins));
  const tm = $('#tm');
  tm.style.width = Math.min(100, (s.waveT / Math.max(1, s.waveDur)) * 100).toFixed(1) + '%';
  tm.className = bossOn ? 'boss' : '';
  const cap = capOf(s), n = s.enemies.length, ratio = n / cap, gg = $('#gg');
  gg.style.width = Math.min(100, ratio * 100).toFixed(1) + '%';
  gg.className = ratio > 0.75 ? 'hot' : ratio > 0.5 ? 'warm' : '';
  const hasAbx = count(s, 'abx') > 0;
  setText('ggt', '증상 ' + n + '/' + cap + (hasAbx || s.misuse > 0 ? ' · 오남용 ' + '●'.repeat(s.misuse) + '○'.repeat(3 - s.misuse) : ''));
  setText('sumc', summonCost(s) + ' G'); setText('gamc', '코인 ' + s.coins);
  $('#b-sum').classList.toggle('poor', s.gold < summonCost(s));
  $('#b-gam').classList.toggle('glow', s.coins > 0);
  $('#gdw').classList.toggle('bump', view.goldBump > 0);
  const ab = $('#abx');
  ab.classList.toggle('hidden', !hasAbx);
  if (hasAbx) { setText('abx', s.abxCd > 0 ? '항생제 ' + Math.ceil(s.abxCd) + '초' : '항생제 투여'); ab.classList.toggle('wait', s.abxCd > 0); }
  setText('spd', '×' + speed);
  $('#snd').classList.toggle('on', !save.muted);
  $('#pau').classList.toggle('on', userPaused);
}

function startRun(): void {
  sim = newSim((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
  view = newView(); deskTurn = 0; userPaused = false; overAt = 0; infoMode = 'tip'; infoKey = '';
  startWave(sim);
  refreshInfo();
}
function title(): void {
  showTitle(save, () => { if (save.runs === 0) showOpening(startRun); else startRun(); }, () => showNotebook(save, title));
}

let last = performance.now(), infoT = 0;
function frame(now: number): void {
  const real = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const frozen = modalOpen() || userPaused;
  if (sim) {
    const s = sim;
    if (!frozen) {
      if (view.stop > 0) view.stop -= real;
      else {
        let dt = real;
        if (view.slow > 0) { view.slow -= real; dt *= 0.35; }
        for (let i = 0; i < speed; i++) tick(s, dt);
      }
      if (s.need) openNeed(s);
      else if (s.over && overAt && now - overAt > 1500) {
        overAt = 0;
        showDeadline(s, save, again => { sim = null; view = newView(); $('#info').innerHTML = ''; infoKey = ''; if (again) startRun(); else title(); });
      }
    }
    for (const ev of s.events) { feed(view, ev); onEvent(ev); }
    s.events.length = 0;
    hud(s);
    infoT += real;
    if (infoT > 0.3) { infoT = 0; refreshInfo(); }
  }
  draw(g, sim, view, frozen ? 0 : real, scale);
  requestAnimationFrame(frame);
}

resize();
title();
requestAnimationFrame(frame);
// Debug hook for smoke tests.
(window as unknown as Record<string, unknown>).__bd = { sim: () => sim, view: () => view, save, tick, summon: doSummon, mergeAll, abx: doAbx, unitIcon, enemyIcon };
