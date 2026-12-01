// Modal panels: title, desk call, boss briefing, upgrades, recipe card, notebook, deadline.
import { ALL_LINKS, ALL_RECIPES, ENEMY, ENEMY_STAGE, FAM_NAME, FLOW, KIND_NAME, TIER_NAME, UNIT, UNIT_STAGE, stageOf, type Kind, type Recipe, type UnitDef } from '../data/defs';
import { CARDS, CARD_TYPE_ASK, CARD_TYPE_NAME, FACTS, HEADSETS, type Brief, type Card } from '../data/desk';
import { canCraft, count, upCost, upgrade, type Sim, type UpFam } from '../core/sim';
import { STAGE, STAGES } from '../data/meta';
import { equippedAcc, moneyFor, openChest, scoreOf, unlocked } from '../core/meta';
import { sfx } from '../view/audio';
import { enemyIcon, uiIcon, unitIcon } from '../view/sprites';
import { revealChest } from './chest';
import { $, closeModal, esc, on, openModal, shuffle } from './dom';
import { rankOf, store, type Save } from './store';

const NL = String.fromCharCode(10);
function multOf(u: UnitDef, k: Kind): number { const m = u.mult[k]; return m === undefined ? u.def : m; }


export function unitInfo(u: UnitDef, n: number): string {
  const strong: string[] = [], none: string[] = [];
  if (u.dmg > 0) for (const k of stageOf(UNIT_STAGE[u.id]).kinds) { const m = multOf(u, k); if (m >= 1.3) strong.push(KIND_NAME[k]); else if (m <= 0) none.push(KIND_NAME[k]); }
  const chips = (strong.length ? `<span class='chip good'>강함 · ${strong.join(', ')}</span>` : '') + (none.length ? `<span class='chip none'>안 듣는다(대부분 회피) · ${none.join(', ')}</span>` : '');
  return `<div class='ihead'><img class='pix' src='${unitIcon(u.id)}' alt=''><div><b><span class='tier t${u.tier}'>${TIER_NAME[u.tier]}</span> ${u.name}${n > 1 ? ' ×' + n : ''}</b><small>${FAM_NAME[u.fam]} · ${u.plain}</small></div></div>
    <p class='fact'>${u.fact}</p>${u.passive ? `<p class='passive'>효과 · ${u.passive}</p>` : ''}${chips ? `<div class='chips'>${chips}</div>` : ''}<p class='pit'>기사 주의 · ${u.pitfall}</p>`;
}
/** Enemy card. stage: the stage being played, so wrong-answer monsters list the units at hand. */
export function enemyInfo(id: string, stage = ''): string {
  const e = ENEMY[id], st = stageOf(stage || ENEMY_STAGE[id]), good: string[] = [], bad: string[] = [];
  for (const u of st.units) { if (u.dmg <= 0) continue; const m = multOf(u, e.kind); if (m >= 1.3) good.push(u.name); else if (m <= 0) bad.push(u.name); }
  good.push(...(st.kindHelp[e.kind] || []));
  const chips = (good.length ? `<span class='chip good'>잘 듣는다 · ${good.join(', ')}</span>` : '') + (bad.length ? `<span class='chip none'>안 듣는다(대부분 회피) · ${bad.join(', ')}</span>` : '');
  return `<div class='ihead'><img class='pix' src='${enemyIcon(id, e.r)}' alt=''><div><b><span class='tier foe'>${e.boss ? '보스' : e.elite ? '정예' : '적'}</span> ${e.name}</b><small>${e.plain}</small></div></div>
    <p class='fact'>${e.fact}</p>${chips ? `<div class='chips'>${chips}</div>` : ''}${e.pitfall ? `<p class='pit'>기사 주의 · ${e.pitfall}</p>` : ''}`;
}

export function showOpening(done: () => void): void {
  const lines = ['제보를 받고 달려간 연구실. 실험 장치가 번쩍였다.', '눈을 떠 보니 몸이 먼지만큼 작아져 있다.', '누군가의 들숨에 휩쓸려 콧구멍 속으로! 살아서 나가려면 이 몸의 방어를 도와야 한다. 온 김에 취재도 하자.'];
  let i = 0;
  const m = openModal(`<div class='tag'>프롤로그</div><p class='story'></p>
    <ul class='how'><li><b>소환</b> 골드로 무작위 유닛을 뽑는다</li><li><b>합성</b> 같은 유닛 3개가 모이면 윗등급으로</li><li><b>상성</b> 모든 유닛이 공격하지만 안 듣는 상대에겐 자주 빗나간다(회피). 유닛과 적을 누르면 나온다</li><li><b>증상 한도</b> 적이 한도까지 쌓이면 실패</li></ul>
    <button class='go primary'>다음</button>`, 'opening');
  const show = (): void => { $('.story', m).textContent = lines[i]; $('.go', m).textContent = i === lines.length - 1 ? '콧구멍으로!' : '다음'; };
  show();
  on(m, '.go', () => { i++; if (i >= lines.length) { closeModal(); done(); } else show(); });
}

export function showDesk(card: Card, done: (ok: boolean) => void): void {
  const opts = shuffle(card.a.map((t, i) => ({ t, ok: i === 0 })));
  const m = openModal(`<div class='tag'>데스크 콜 · ${CARD_TYPE_NAME[card.type]}</div><h3>${CARD_TYPE_ASK[card.type]}</h3><p class='q'>${card.q}</p>
    <div class='opts'>${opts.map(o => `<button class='opt'>${o.t}</button>`).join('')}</div>
    <div class='after hidden'><p class='why'></p><p class='rw'></p><button class='go primary'>전투로 돌아가기</button></div>`, 'desk');
  let picked = false, ok = false;
  on(m, '.opt', (_b, i) => {
    if (picked) return;
    picked = true; ok = opts[i].ok;
    m.querySelectorAll('.opt').forEach((x, j) => x.classList.add(opts[j].ok ? 'right' : j === i ? 'wrong' : 'dim'));
    $('.why', m).textContent = card.why;
    $('.rw', m).textContent = ok ? '정답 · 취재 코인 +1, 골드 보너스' : '오답 · 이 문제가 오답 몬스터로 돌아온다';
    $('.rw', m).classList.add(ok ? 'good' : 'bad');
    $('.after', m).classList.remove('hidden');
    sfx(ok ? 'ok' : 'bad');
  });
  on(m, '.go', () => { closeModal(); done(ok); });
}

export function showBrief(b: Brief, done: (grade: number) => void): void {
  const boss = ENEMY[b.boss], qs = shuffle(b.qs);
  const m = openModal(`<div class='tag warn'>보스 브리핑 · ${boss.name}</div>
    <div class='ihead'><img class='pix big' src='${enemyIcon(b.boss, boss.r)}' alt=''><div><b>${b.intro}</b><small>좋은 질문은 핵심 유닛과 보스 약점을 준다</small></div></div>
    <h3>${b.expert}에게 무엇을 물을까?</h3>
    <div class='opts'>${qs.map(q => `<button class='opt'>${q.text}</button>`).join('')}</div>
    <div class='after hidden'><p class='reply'></p><p class='why'></p><p class='rw'></p><button class='go primary'>보스전 시작</button></div>`, 'brief');
  let picked = false, grade = 0;
  on(m, '.opt', (_b, i) => {
    if (picked) return;
    picked = true; grade = qs[i].grade;
    m.querySelectorAll('.opt').forEach((x, j) => x.classList.add(qs[j].grade === 2 ? 'right' : j === i ? (grade === 1 ? 'mid' : 'wrong') : 'dim'));
    $('.reply', m).textContent = b.expert + ' 「' + qs[i].reply + '」';
    $('.why', m).textContent = '데스크 평 · ' + qs[i].why;
    $('.rw', m).textContent = grade === 2 ? '핵심 답변 확보 · ' + UNIT[b.reward].name + ' 획득, 보스에게 주는 피해 +25%' : grade === 1 ? '쓸 만한 답변 · 골드 +80, 보스에게 주는 피해 +10%' : '기사에 쓸 내용이 없다 · 보상 없음';
    $('.rw', m).classList.add(grade === 2 ? 'good' : grade === 1 ? 'mid' : 'bad');
    $('.after', m).classList.remove('hidden');
    sfx(grade === 2 ? 'ok' : grade === 1 ? 'click' : 'bad');
  });
  on(m, '.go', () => { closeModal(); done(grade); });
}

export function showUpgrade(sim: Sim): void {
  const fams: UpFam[] = ['struct', 'immune', 'med'];
  const render = (): void => {
    const m = openModal(`<div class='tag'>강화 · 골드 ${sim.gold}</div><h3>계열 전체의 피해를 올린다</h3>
      ${fams.map(f => { const lv = sim.up[f], cost = upCost(lv); return `<div class='uprow'><div><b>${FAM_NAME[f]}</b><small>Lv.${lv} · 피해 +${lv * 20}%</small></div><button class='up primary' ${lv >= 9 || sim.gold < cost ? 'disabled' : ''}>${lv >= 9 ? '최대' : cost + ' G'}</button></div>`; }).join('')}
      <p class='hint'>예방 계열(${sim.st.units.filter(u => u.fam === 'prevent').map(u => u.name).join(', ')})은 강화 대상이 아니다. 보드에 두기만 해도 효과가 난다.</p><button class='go'>닫기</button>`, 'upgrade');
    on(m, '.up', (_b, i) => { if (upgrade(sim, fams[i])) render(); });
    on(m, '.go', closeModal);
  };
  render();
}

/** Card for a mythic in the left bar: what it needs, what you already have, and the relation it stands for. */
export function recipeInfo(r: Recipe, sim: Sim): string {
  const u = UNIT[r.id], ready = canCraft(sim, r), seen: Record<string, number> = {};
  const need = r.needs.map(id => `<span class='ing ${count(sim, id) >= (seen[id] = (seen[id] || 0) + 1) ? 'have' : ''}'><img class='pix sm' src='${unitIcon(id)}' alt=''>${UNIT[id].name}<i class='tier t${UNIT[id].tier}'>${TIER_NAME[UNIT[id].tier]}</i></span>`).join('');
  return `<div class='ihead'><img class='pix' src='${unitIcon(r.id)}' alt=''><div><b><span class='tier t4'>신화</span> ${u.name}</b><small>${u.plain}</small></div></div>
    <div class='ings'>${need}</div><p class='fact'>${r.link}</p><p class='passive'>${ready ? '재료가 다 모였다. 아이콘을 누르면 바로 소환!' : '재료가 모두 모이면 왼쪽 아이콘이 빛난다. 그때 누르면 소환. 같은 유닛 2개가 필요한 재료도 있다.'}</p>`;
}
function notebookBody(save: Save, tab: number): string {
  if (tab === 0) {
    return STAGES.filter(sd => sd.open).map(sd => {
      const st = stageOf(sd.id), nu = st.units.filter(u => save.seenUnits.includes(u.id)).length, ne = st.enemies.filter(e => save.seenEnemies.includes(e.id)).length;
      return `<h4>${sd.n}단계 ${sd.name} · 유닛 ${nu}/${st.units.length}</h4>` + st.units.map(u => (save.seenUnits.includes(u.id) ? `<div class='entry'>${unitInfo(u, 1)}</div>` : `<div class='entry lock'>??? · ${TIER_NAME[u.tier]}</div>`)).join('')
        + `<h4>${sd.n}단계 ${sd.name} · 적 ${ne}/${st.enemies.length}</h4>` + st.enemies.map(e => (save.seenEnemies.includes(e.id) ? `<div class='entry'>${enemyInfo(e.id)}</div>` : `<div class='entry lock'>???</div>`)).join('');
    }).join('');
  }
  if (tab === 1) {
    const rs = ALL_RECIPES.filter(r => save.recipes.includes(r.id)).map(r => `<li>${r.link}<small>${r.expl}</small></li>`), ls = ALL_LINKS.filter(l => save.links.includes(l.id)).map(l => `<li>${l.text}</li>`);
    const all = rs.concat(ls);
    return `<p class='hint'>발견한 관계는 기획의 재료다. 두 개 이상을 이으면 기획 기사가 된다.</p><ul class='links'>${all.join('') || `<li class='lock'>아직 발견한 관계가 없다</li>`}</ul><p class='hint'>아직 못 찾은 관계 ${ALL_RECIPES.length + ALL_LINKS.length - all.length}개</p>`;
  }
  if (tab === 2) {
    const ws = CARDS.filter(c => (save.wrong[c.id] || 0) > 0);
    return ws.length ? ws.map(c => `<div class='entry'><b>${c.q}</b><p class='fact'>정답 · ${c.a[0]}</p><p class='pit'>${c.why}</p></div>`).join('') : `<p class='hint'>${FLOW.desk ? '오답이 없다. 틀린 문제는 오답 몬스터로 돌아오고, 잡으면 여기서 지워진다.' : '오답이 없다. 데스크 콜은 지금 쉬는 중이다.'}</p>`;
  }
  return save.articles.length ? save.articles.slice().reverse().map(a => `<div class='entry'><small>${a.date} · ${a.win ? '완주' : a.wave + '웨이브'} · 데스크 평가 ${a.score}/5</small><b>${esc(a.headline)}</b>${a.lead ? `<p class='fact'>${esc(a.lead)}</p>` : ''}${a.plan ? `<p class='pit'>기획 · ${esc(a.plan)}</p>` : ''}</div>`).join('') : `<p class='hint'>${FLOW.deadline ? '아직 쓴 기사가 없다. 한 판이 끝나면 마감에서 기사를 쓴다.' : '아직 쓴 기사가 없다. 마감은 지금 쉬는 중이다.'}</p>`;
}

/** Notebook with its four tabs, drawn into any element (a modal in battle, a tab on the home screen). */
export function notebookInto(host: HTMLElement, save: Save): void {
  let tab = 0;
  const tabs = ['도감', '관계도', '오답 노트', '내 기사'];
  const render = (): void => {
    host.innerHTML = `<div class='tabs'>${tabs.map((t, i) => `<button class='tab ${i === tab ? 'on' : ''}'>${t}</button>`).join('')}</div><div class='scroll'>${notebookBody(save, tab)}</div>`;
    on(host, '.tab', (_b, i) => { tab = i; render(); });
  };
  render();
}

export function showNotebook(save: Save, onClose: () => void): void {
  const m = openModal(`<div class='tag'>취재수첩</div><div class='nb'></div><button class='go'>닫기</button>`, 'notebook');
  notebookInto($('.nb', m), save);
  on(m, '.go', () => { closeModal(); onClose(); });
}

const fmt = (n: number): string => Math.round(n).toLocaleString('ko-KR');

/** Counts a number up so the score lands with a little drama. */
function countUp(el: HTMLElement, to: number): void {
  const t0 = performance.now(), d = 900;
  const step = (now: number): void => {
    const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(to * e);
    if (k < 1) { if (Math.random() < 0.3) sfx('click'); requestAnimationFrame(step); } else sfx('ok');
  };
  requestAnimationFrame(step);
}
/** Counts a finished run in the save and pays XP. bonus: the deadline grade × 40, or its average while the deadline is off. */
function recordRun(sim: Sim, save: Save, stage: string, bonus: number): { xp: number; before: string; after: string } {
  const win = sim.over === 2, xp = sim.wave * 10 + (win ? 200 : 0) + sim.deskOk * 10 + bonus, before = rankOf(save.xp).name;
  save.runs++; if (win) save.wins++; save.xp += xp;
  if (stage === 'airway') save.best = Math.max(save.best, sim.wave); // legacy stage-1 record from before bestWave per stage
  return { xp, before, after: rankOf(save.xp).name };
}
/** Result screen, then (when the deadline is on) a short article built from what the player saw. */
export function showDeadline(sim: Sim, save: Save, done: (again: boolean) => void): void {
  const win = sim.over === 2, wave = sim.wave;
  const stage = STAGE[sim.stage] ? sim.stage : 'airway', st = STAGE[stage], mine = (x: { st?: string }): boolean => (x.st || 'airway') === stage;
  const pool = FACTS.filter(f => mine(f) && f.minWave <= wave);
  const facts = shuffle(shuffle(pool.filter(f => f.ok)).slice(0, 4).concat(shuffle(pool.filter(f => !f.ok)).slice(0, 2)));
  const need = Math.min(3, facts.filter(f => f.ok).length);
  const sets = HEADSETS.filter(mine), set = sets.filter(h => h.minWave <= wave).pop() || sets[0], heads = shuffle(set.opts);
  const links = ALL_RECIPES.filter(r => save.recipes.includes(r.id)).map(r => r.link).concat(ALL_LINKS.filter(l => save.links.includes(l.id)).map(l => l.text));
  let picked: number[] = [], head = -1;

  // Rewards are paid once, here: money for every run, a stage chest for a clear. The first clear opens the next stage.
  const next = STAGES[STAGES.indexOf(st) + 1], opens = !!next && next.open && win && !unlocked(next.id, save.clears);
  const sc = scoreOf({ wave, win, kills: sim.kills, deskOk: sim.deskOk, bestCombo: sim.bestCombo, dmgTotal: sim.dmgTotal, mythics: sim.mythics });
  const money = moneyFor(sc.total), best0 = save.bestScore[stage] || 0, newBest = sc.total > best0;
  save.money += money;
  if (newBest) save.bestScore[stage] = sc.total;
  save.bestWave[stage] = Math.max(save.bestWave[stage] || 0, wave);
  if (win) { save.chests[stage] = (save.chests[stage] || 0) + 1; save.clears[stage] = (save.clears[stage] || 0) + 1; }
  // with the deadline off, the run is counted right here (XP gets the average deadline grade)
  const quick = FLOW.deadline ? null : recordRun(sim, save, stage, 100);
  store(save);
  const accs = equippedAcc(save), total = Math.max(1, sim.dmgTotal);
  const dmg = Object.entries(sim.dmgBy).filter(([id]) => UNIT[id]).sort((a, b) => b[1] - a[1]).slice(0, 8), top = dmg.length ? dmg[0][1] : 1;
  const stepResult = (): void => {
    const rows = dmg.map(([id, d]) => `<li><img class='pix sm' src='${unitIcon(id, accs[id] || '')}' alt=''><span>${UNIT[id].name}<i class='tier t${UNIT[id].tier}'>${TIER_NAME[UNIT[id].tier]}</i></span><b><em style='width:${((d / top) * 100).toFixed(1)}%'></em></b><small>${fmt(d)} · ${Math.round((d / total) * 100)}%</small></li>`).join('');
    const m = openModal(`<div class='tag ${win ? '' : 'warn'}'>${win ? st.n + '단계 돌파' : '취재 중단'}</div>
      <h3>${win ? st.name + ', 살아서 통과했다' : wave + '웨이브에서 ' + (sim.overWhy === 'boss' ? '보스를 제때 잡지 못했다' : '증상이 한도를 넘었다')}</h3>
      <div class='score'><small>점수</small><b class='cnt'>0</b>${newBest ? `<span class='best'>최고 기록!</span>` : `<span class='prev'>최고 ${fmt(best0)}</span>`}</div>
      <details class='parts'><summary>점수 내역</summary><ul>${sc.parts.map(p => `<li><span>${p[0]}</span><b>${fmt(p[1])}</b></li>`).join('')}</ul></details>
      <h4 class='dmgh'>누적 피해 <b>${fmt(sim.dmgTotal)}</b></h4><ul class='dmg'>${rows || `<li class='lock'>기록된 피해가 없다</li>`}</ul>
      <div class='rwd'><span class='pill'><img src='${uiIcon('money')}' alt=''>원고료 <b>+${fmt(money)}</b></span>${win ? `<span class='pill gold'><img src='${uiIcon('chest')}' alt=''>${st.name} 상자 <b>+1</b></span>` : ''}${opens && next ? `<span class='pill gold'><img src='${uiIcon('swords')}' alt=''>${next.n}단계 ${next.name} <b>열림!</b></span>` : ''}${quick ? `<span class='pill'>XP <b>+${quick.xp}</b>${quick.before !== quick.after ? ' · 승진! ' + quick.after : ''}</span>` : ''}</div>
      ${win ? `<div class='chestbox'><img class='bigchest' src='${uiIcon('chest')}' alt=''><button class='openc primary'>상자 열기</button></div><div class='rvhost'></div>` : `<p class='hint'>클리어하면 ${st.name} 상자를 얻는다. 원고료를 모아 홈의 상자 버튼에서 살 수도 있다.</p>`}
      <ul class='stats'><li>처치 <b>${sim.kills}</b></li><li>최고 콤보 <b>${sim.bestCombo}</b></li>${FLOW.desk ? `<li>데스크 콜 <b>${sim.deskOk}/${sim.deskAll}</b></li>` : ''}<li>신화 <b>${sim.mythics}</b></li><li>오남용 <b>${sim.misuseTotal}</b></li></ul>
      ${FLOW.deadline ? `<p class='hint'>판은 끝났지만 기사는 남는다. 본 것으로 마감하자.</p><button class='go primary'>마감하러 가기</button>` : `<div class='rowbtn'><button class='again primary'>다시 취재</button><button class='go'>홈으로</button></div>`}`, 'deadline');
    countUp($('.cnt', m), sc.total);
    if (newBest) window.setTimeout(() => sfx('gWin', 2), 950);
    on(m, '.openc', b => {
      const res = openChest(save, stage, Math.random);
      if (!res) return;
      store(save);
      (b.closest('.chestbox') as HTMLElement).classList.add('hidden');
      revealChest($('.rvhost', m), res, () => undefined);
    });
    if (FLOW.deadline) on(m, '.go', stepFacts);
    else { on(m, '.again', () => { closeModal(); done(true); }); on(m, '.go', () => { closeModal(); done(false); }); }
  };  const stepFacts = (): void => {
    const m = openModal(`<div class='tag'>마감 1/3 · 팩트 고르기</div><h3>기사에 넣을 사실 ${need}개를 고르자</h3><p class='hint'>틀리거나 부풀린 문장이 섞여 있다.</p>
      <div class='opts'>${facts.map(f => `<button class='opt'>${f.text}</button>`).join('')}</div><button class='go primary' disabled>다음</button>`, 'deadline');
    on(m, '.opt', (b, i) => {
      if (picked.includes(i)) picked = picked.filter(x => x !== i); else if (picked.length < need) picked.push(i); else return;
      b.classList.toggle('on');
      ($('.go', m) as HTMLButtonElement).disabled = picked.length !== need;
    });
    on(m, '.go', stepHead);
  };
  const stepHead = (): void => {
    const m = openModal(`<div class='tag'>마감 2/3 · 제목 고르기</div><h3>「${set.topic}」 기사의 제목은?</h3>
      <div class='opts'>${heads.map(h => `<button class='opt'>${h.text}</button>`).join('')}</div><button class='go primary' disabled>다음</button>`, 'deadline');
    on(m, '.opt', (b, i) => { head = i; m.querySelectorAll('.opt').forEach(x => x.classList.remove('on')); b.classList.add('on'); ($('.go', m) as HTMLButtonElement).disabled = false; });
    on(m, '.go', stepLead);
  };
  const stepLead = (): void => {
    const m = openModal(`<div class='tag'>마감 3/3 · 리드 쓰기</div><h3>고른 사실로 리드를 한두 문장 써 보자</h3>
      <ul class='picked'>${picked.map(i => `<li>${facts[i].text}</li>`).join('')}</ul>
      <textarea class='lead' rows='3' placeholder='무엇이, 왜 그런지, 독자가 알아야 할 한 가지'></textarea>
      <h3>기획 한 줄 (선택)</h3><p class='hint'>${links.length ? '발견한 관계 · ' + links.join(' / ') : '관계를 발견하면 여기에 기획 재료로 뜬다.'}</p>
      <textarea class='plan' rows='2' placeholder='예) 독감 유행 뒤 폐렴이 느는 이유를 잇는 기획'></textarea>
      <button class='go primary'>데스크에 넘기기</button>`, 'deadline');
    on(m, '.go', () => stepReview(($('.lead', m) as unknown as HTMLTextAreaElement).value.trim(), ($('.plan', m) as unknown as HTMLTextAreaElement).value.trim()));
  };
  const stepReview = (lead: string, plan: string): void => {
    const mine = picked.map(i => facts[i]), okN = mine.filter(f => f.ok).length, badN = mine.length - okN, h = heads[head];
    const score = Math.max(0, Math.min(3, Math.round(((okN - badN) / Math.max(1, need)) * 3))) + (h.ok ? 1 : 0) + (lead.length >= 20 ? 1 : 0);
    const { xp, before, after } = recordRun(sim, save, stage, score * 40);
    save.articles.push({ date: new Date().toISOString().slice(0, 10), wave, win, headline: h.text, facts: mine.map(f => f.text), lead, plan, score });
    if (save.articles.length > 30) save.articles.shift();
    store(save);
    const factNotes = facts.map((f, i) => (f.ok ? '' : `<li class='${picked.includes(i) ? 'bad' : 'good'}'>${picked.includes(i) ? '넣으면 안 됐다' : '잘 걸렀다'} · ${f.text}<small>${f.why}</small></li>`)).join('');
    const right = heads.find(x => x.ok) || h;
    const prompt = ['건강기자 수습이 쓴 리드를 첨삭해 주세요. 정확한지, 과장이 없는지, 독자가 이해하기 쉬운지 봐 주세요.', '', '[확인한 사실]'].concat(mine.filter(f => f.ok).map(f => '- ' + f.text), ['', '[제목]', h.text, '', '[리드]', lead, plan ? NL + '[기획 한 줄]' + NL + plan : '']).join(NL);
    const m = openModal(`<div class='tag'>데스크 평가 ${score}/5</div><h3>${score >= 4 ? '바로 출고해도 되겠다' : score >= 2 ? '고칠 곳이 보인다' : '다시 취재하자'}</h3>
      <ul class='review'>${factNotes}<li class='${h.ok ? 'good' : 'bad'}'>제목 · ${h.text}<small>${h.why}${h.ok ? '' : ' 더 나은 제목 · ' + right.text}</small></li>
      <li class='${lead.length >= 20 ? 'good' : 'mid'}'>${lead.length >= 20 ? '리드를 썼다. 아래를 스스로 점검하자' : '리드를 쓰지 않았다. 쓰는 만큼 는다'}<small>무엇이·왜가 한 문장에 있는가 / 단정 표현에 근거가 있는가 / 독자가 할 일이 있는가</small></li></ul>
      <p class='rw good'>XP +${xp}${before !== after ? ' · 승진! ' + after : ''}</p>
      ${lead ? `<button class='copy ghost'>AI 첨삭용 프롬프트 복사</button>` : ''}
      <div class='rowbtn'><button class='again primary'>다시 취재</button><button class='go'>홈으로</button></div>`, 'deadline');
    on(m, '.copy', b => { void navigator.clipboard.writeText(prompt).then(() => { b.textContent = '복사했다. AI에 붙여넣자'; }, () => { b.textContent = '복사하지 못했다'; }); });
    on(m, '.again', () => { closeModal(); done(true); });
    on(m, '.go', () => { closeModal(); done(false); });
  };
  stepResult();
}
