// Modal panels: title, desk call, boss briefing, gamble, upgrades, recipes, notebook, deadline.
import { ENEMIES, ENEMY, FAM_NAME, KIND_NAME, LINKS, RECIPES, TIER_NAME, UNIT, UNITS, type Kind, type UnitDef } from '../data/defs';
import { CARDS, CARD_TYPE_ASK, CARD_TYPE_NAME, FACTS, HEADSETS, type Brief, type Card } from '../data/desk';
import { makeOffers } from '../core/gamble';
import { canCraft, count, craft, gamble, upCost, upgrade, type Sim, type UpFam } from '../core/sim';
import { sfx } from '../view/audio';
import { enemyIcon, unitIcon } from '../view/sprites';
import { $, closeModal, esc, on, openModal, shuffle } from './dom';
import { rankOf, store, type Save } from './store';

const KINDS: Kind[] = ['dust', 'pm', 'pollen', 'smoke', 'cold', 'flu', 'bact', 'resist', 'asthma'];
const NL = String.fromCharCode(10);
function multOf(u: UnitDef, k: Kind): number { const m = u.mult[k]; return m === undefined ? u.def : m; }
function pct(p: number): string { return Math.round(p * 100) + '%'; }

export function unitInfo(u: UnitDef, n: number): string {
  const strong: string[] = [], none: string[] = [];
  if (u.dmg > 0) for (const k of KINDS) { const m = multOf(u, k); if (m >= 1.3) strong.push(KIND_NAME[k]); else if (m <= 0) none.push(KIND_NAME[k]); }
  const chips = (strong.length ? `<span class='chip good'>강함 · ${strong.join(', ')}</span>` : '') + (none.length ? `<span class='chip none'>무효 · ${none.join(', ')}</span>` : '');
  return `<div class='ihead'><img class='pix' src='${unitIcon(u.id)}' alt=''><div><b><span class='tier t${u.tier}'>${TIER_NAME[u.tier]}</span> ${u.name}${n > 1 ? ' ×' + n : ''}</b><small>${FAM_NAME[u.fam]} · ${u.plain}</small></div></div>
    <p class='fact'>${u.fact}</p>${u.passive ? `<p class='passive'>효과 · ${u.passive}</p>` : ''}${chips ? `<div class='chips'>${chips}</div>` : ''}<p class='pit'>기사 주의 · ${u.pitfall}</p>`;
}
export function enemyInfo(id: string): string {
  const e = ENEMY[id], good: string[] = [], bad: string[] = [];
  for (const u of UNITS) { if (u.dmg <= 0) continue; const m = multOf(u, e.kind); if (m >= 1.3) good.push(u.name); else if (m <= 0) bad.push(u.name); }
  if (e.kind === 'asthma') good.push('흡입 조절제');
  if (e.kind === 'flu') good.push('독감 백신(면역 강화)');
  const chips = (good.length ? `<span class='chip good'>잘 듣는다 · ${good.join(', ')}</span>` : '') + (bad.length ? `<span class='chip none'>안 듣는다 · ${bad.join(', ')}</span>` : '');
  return `<div class='ihead'><img class='pix' src='${enemyIcon(id, e.r)}' alt=''><div><b><span class='tier foe'>${e.boss ? '보스' : e.elite ? '정예' : '적'}</span> ${e.name}</b><small>${e.plain}</small></div></div>
    <p class='fact'>${e.fact}</p>${chips ? `<div class='chips'>${chips}</div>` : ''}${e.pitfall ? `<p class='pit'>기사 주의 · ${e.pitfall}</p>` : ''}`;
}

export function showTitle(save: Save, onStart: () => void, onNote: () => void): void {
  const r = rankOf(save.xp), route = ['코·기도', '식도·위', '소장·췌장', '간', '심장·혈관', '전신 순환', '대장·배출'];
  const m = openModal(`
    <div class='logo'><small>코로 들어간 건강기자</small><h1>몸속 <span>디펜스</span></h1></div>
    <div class='hero'>${['cilia', 'macro', 'anti', 'abx', 'esc'].map(id => `<img class='pix' src='${unitIcon(id)}' alt=''>`).join('')}</div>
    <p class='sub'>몸의 방어를 도우며 취재하고, 마감까지 살아남아라.</p>
    <ol class='route'>${route.map((n, i) => `<li class='${i === 0 ? 'open' : 'lock'}'><b>${i + 1}</b>${n}${i === 0 ? '' : '<i>준비 중</i>'}</li>`).join('')}</ol>
    <p class='rank'>${r.name} · XP ${save.xp}${r.next ? ' / ' + r.next : ''} · 최고 ${save.best ? save.best + '웨이브' : '기록 없음'}${save.wins ? ' · 완주 ' + save.wins + '회' : ''}</p>
    <div class='rowbtn'><button class='start primary'>취재 시작</button><button class='note'>취재수첩</button></div>
    <p class='credit'>제작 진우주 · 의학 내용은 전문가 검수 전의 학습용 초안입니다</p>`, 'title');
  on(m, '.start', () => { closeModal(); onStart(); });
  on(m, '.note', onNote);
}

export function showOpening(done: () => void): void {
  const lines = ['제보를 받고 달려간 연구실. 실험 장치가 번쩍였다.', '눈을 떠 보니 몸이 먼지만큼 작아져 있다.', '누군가의 들숨에 휩쓸려 콧구멍 속으로! 살아서 나가려면 이 몸의 방어를 도와야 한다. 온 김에 취재도 하자.'];
  let i = 0;
  const m = openModal(`<div class='tag'>프롤로그</div><p class='story'></p>
    <ul class='how'><li><b>소환</b> 골드로 무작위 유닛을 뽑는다</li><li><b>합성</b> 같은 유닛 3개가 모이면 윗등급으로</li><li><b>상성</b> 유닛과 적을 누르면 무엇이 듣고 안 듣는지 나온다</li><li><b>증상 한도</b> 적이 한도까지 쌓이면 실패</li></ul>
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

export function showGamble(sim: Sim): void {
  const render = (): void => {
    if (sim.coins < 1) {
      const e = openModal(`<div class='tag'>확률 뽑기</div><p class='q'>취재 코인이 없다. 데스크 콜을 맞히거나 보스와 오답 몬스터를 잡으면 얻는다.</p><button class='go'>닫기</button>`, 'gamble');
      on(e, '.go', closeModal);
      return;
    }
    const o = makeOffers(Math.random), both = [o.a, o.b];
    const m = openModal(`<div class='tag'>확률 뽑기 · 취재 코인 ${sim.coins}</div><h3>영웅 이상 유닛이 나올 확률, 어느 쪽이 높을까?</h3>
      <div class='offers'>${both.map(x => `<div class='offer'><b>${x.head}</b><small class='fine hidden'>${x.fine}</small><button class='peek ghost'>근거 보기</button><button class='pickoffer primary'>이쪽 (코인 1)</button></div>`).join('')}</div>
      <div class='after hidden'><p class='why'></p><p class='rw'></p><div class='rowbtn'><button class='again primary'>한 번 더</button><button class='go'>닫기</button></div></div>
      <button class='quit ghost'>그만두기</button>`, 'gamble');
    on(m, '.peek', (b, i) => { m.querySelectorAll('.fine')[i].classList.remove('hidden'); b.classList.add('hidden'); });
    let done = false;
    on(m, '.pickoffer', (_b, i) => {
      if (done) return;
      done = true;
      const mine = both[i], other = both[1 - i], smart = mine.p > other.p;
      const res = gamble(sim, mine.p + (smart ? 0.05 : 0));
      m.querySelectorAll('.fine').forEach(x => x.classList.remove('hidden'));
      m.querySelectorAll('.peek, .pickoffer, .quit').forEach(x => x.classList.add('hidden'));
      m.querySelectorAll('.offer').forEach((x, j) => x.classList.add(both[j].p > both[1 - j].p ? 'right' : 'dim'));
      $('.why', m).textContent = (smart ? '수치 읽기 성공(확률 +5%p). ' : '반대쪽이 더 높았다. ') + o.lesson + ' 실제 확률은 ' + pct(o.a.p) + ' 대 ' + pct(o.b.p) + '.';
      const rw = $('.rw', m);
      rw.textContent = !res.ok ? '뽑기 실패 · 위로금 15 G' : res.placed ? '뽑기 성공 · ' + TIER_NAME[UNIT[res.id].tier] + ' 「' + UNIT[res.id].name + '」 획득' : '뽑기 성공 · 자리가 없어 100 G로 받았다';
      rw.classList.add(res.ok ? 'good' : 'bad');
      $('.after', m).classList.remove('hidden');
      if (sim.coins < 1) $('.again', m).classList.add('hidden');
      sfx(res.ok ? 'ok' : 'bad');
    });
    on(m, '.again', render);
    on(m, '.go', closeModal);
    on(m, '.quit', closeModal);
  };
  render();
}

export function showUpgrade(sim: Sim): void {
  const fams: UpFam[] = ['struct', 'immune', 'med'];
  const render = (): void => {
    const m = openModal(`<div class='tag'>강화 · 골드 ${sim.gold}</div><h3>계열 전체의 피해를 올린다</h3>
      ${fams.map(f => { const lv = sim.up[f], cost = upCost(lv); return `<div class='uprow'><div><b>${FAM_NAME[f]}</b><small>Lv.${lv} · 피해 +${lv * 20}%</small></div><button class='up primary' ${lv >= 9 || sim.gold < cost ? 'disabled' : ''}>${lv >= 9 ? '최대' : cost + ' G'}</button></div>`; }).join('')}
      <p class='hint'>예방 계열(마스크·백신)은 강화 대상이 아니다. 숫자를 늘려야 효과가 커진다.</p><button class='go'>닫기</button>`, 'upgrade');
    on(m, '.up', (_b, i) => { if (upgrade(sim, fams[i])) render(); });
    on(m, '.go', closeModal);
  };
  render();
}

export function showRecipes(sim: Sim, save: Save): void {
  const base = UNITS.filter(u => u.tier < 4);
  const render = (msg = '', good = false): void => {
    const html = RECIPES.map((r, ri) => {
      const u = UNIT[r.id];
      if (save.recipes.includes(r.id)) {
        const need = r.needs.map(id => `<span class='ing ${count(sim, id) > 0 ? 'have' : ''}'><img class='pix sm' src='${unitIcon(id)}' alt=''>${UNIT[id].name}</span>`).join('');
        return `<div class='recipe'><div class='ihead'><img class='pix' src='${unitIcon(r.id)}' alt=''><div><b><span class='tier t4'>신화</span> ${u.name}</b><small>${r.link}</small></div></div><div class='ings'>${need}</div><p class='why'>${r.expl}</p><button class='craft primary' data-r='${r.id}' ${canCraft(sim, r) ? '' : 'disabled'}>조합하기</button></div>`;
      }
      const others = base.filter(b => !r.needs.includes(b.id));
      const cand = r.needs.concat([0, 1, 2].map(k => others[(ri * 3 + k * 4 + 1) % others.length].id)).sort((a, b) => UNIT[a].name.localeCompare(UNIT[b].name));
      return `<div class='recipe'><div class='ihead'><div class='unknown'>?</div><div><b><span class='tier t4'>신화</span> ???</b><small>관계를 맞히면 조합법이 열린다</small></div></div><p class='q'>${r.q}</p>
        <div class='cands'>${cand.map(id => `<button class='cand' data-id='${id}'><img class='pix sm' src='${unitIcon(id)}' alt=''>${UNIT[id].name}</button>`).join('')}</div><button class='check' data-ri='${ri}' disabled>3개를 골라 관계 확인</button></div>`;
    }).join('');
    const m = openModal(`<div class='tag'>신화 조합 · 관계를 아는 만큼 강해진다</div>${msg ? `<p class='rw ${good ? 'good' : 'bad'}'>${msg}</p>` : ''}${html}<button class='go'>닫기</button>`, 'recipes');
    on(m, '.cand', b => {
      const box = b.closest('.recipe') as HTMLElement;
      if (!b.classList.contains('on') && box.querySelectorAll('.cand.on').length >= 3) return;
      b.classList.toggle('on');
      (box.querySelector('.check') as HTMLButtonElement).disabled = box.querySelectorAll('.cand.on').length !== 3;
    });
    on(m, '.check', b => {
      const r = RECIPES[Number(b.dataset.ri)], box = b.closest('.recipe') as HTMLElement;
      const hit = Array.from(box.querySelectorAll<HTMLElement>('.cand.on')).filter(x => r.needs.includes(x.dataset.id || '')).length;
      if (hit === 3) { save.recipes.push(r.id); store(save); sfx('ok'); render('관계 발견 · ' + r.link, true); }
      else { sfx('bad'); render('관계가 약하다. 고른 것 가운데 ' + hit + '개만 맞다.'); }
    });
    on(m, '.craft', b => { if (craft(sim, b.dataset.r || '') >= 0) closeModal(); });
    on(m, '.go', closeModal);
  };
  render();
}

export function showNotebook(save: Save, onClose: () => void): void {
  let tab = 0;
  const render = (): void => {
    let body = '';
    if (tab === 0) {
      body = `<h4>유닛 ${save.seenUnits.length}/${UNITS.length}</h4>` + UNITS.map(u => (save.seenUnits.includes(u.id) ? `<div class='entry'>${unitInfo(u, 1)}</div>` : `<div class='entry lock'>??? · ${TIER_NAME[u.tier]}</div>`)).join('')
        + `<h4>적 ${save.seenEnemies.length}/${ENEMIES.length}</h4>` + ENEMIES.map(e => (save.seenEnemies.includes(e.id) ? `<div class='entry'>${enemyInfo(e.id)}</div>` : `<div class='entry lock'>???</div>`)).join('');
    } else if (tab === 1) {
      const rs = RECIPES.filter(r => save.recipes.includes(r.id)).map(r => `<li>${r.link}<small>${r.expl}</small></li>`), ls = LINKS.filter(l => save.links.includes(l.id)).map(l => `<li>${l.text}</li>`);
      const all = rs.concat(ls);
      body = `<p class='hint'>발견한 관계는 기획의 재료다. 두 개 이상을 이으면 기획 기사가 된다.</p><ul class='links'>${all.join('') || `<li class='lock'>아직 발견한 관계가 없다</li>`}</ul><p class='hint'>아직 못 찾은 관계 ${RECIPES.length + LINKS.length - all.length}개</p>`;
    } else if (tab === 2) {
      const ws = CARDS.filter(c => (save.wrong[c.id] || 0) > 0);
      body = ws.length ? ws.map(c => `<div class='entry'><b>${c.q}</b><p class='fact'>정답 · ${c.a[0]}</p><p class='pit'>${c.why}</p></div>`).join('') : `<p class='hint'>오답이 없다. 틀린 문제는 오답 몬스터로 돌아오고, 잡으면 여기서 지워진다.</p>`;
    } else {
      body = save.articles.length ? save.articles.slice().reverse().map(a => `<div class='entry'><small>${a.date} · ${a.win ? '완주' : a.wave + '웨이브'} · 데스크 평가 ${a.score}/5</small><b>${esc(a.headline)}</b>${a.lead ? `<p class='fact'>${esc(a.lead)}</p>` : ''}${a.plan ? `<p class='pit'>기획 · ${esc(a.plan)}</p>` : ''}</div>`).join('') : `<p class='hint'>아직 쓴 기사가 없다. 한 판이 끝나면 마감에서 기사를 쓴다.</p>`;
    }
    const tabs = ['도감', '관계도', '오답 노트', '내 기사'];
    const m = openModal(`<div class='tag'>취재수첩</div><div class='tabs'>${tabs.map((t, i) => `<button class='tab ${i === tab ? 'on' : ''}'>${t}</button>`).join('')}</div><div class='scroll'>${body}</div><button class='go'>닫기</button>`, 'notebook');
    on(m, '.tab', (_b, i) => { tab = i; render(); });
    on(m, '.go', () => { closeModal(); onClose(); });
  };
  render();
}

/** Deadline: every run ends with a short article built from what the player saw. */
export function showDeadline(sim: Sim, save: Save, done: (again: boolean) => void): void {
  const win = sim.over === 2, wave = sim.wave;
  const pool = FACTS.filter(f => f.minWave <= wave);
  const facts = shuffle(shuffle(pool.filter(f => f.ok)).slice(0, 4).concat(shuffle(pool.filter(f => !f.ok)).slice(0, 2)));
  const need = Math.min(3, facts.filter(f => f.ok).length);
  const set = HEADSETS.filter(h => h.minWave <= wave).pop() || HEADSETS[0], heads = shuffle(set.opts);
  const links = RECIPES.filter(r => save.recipes.includes(r.id)).map(r => r.link).concat(LINKS.filter(l => save.links.includes(l.id)).map(l => l.text));
  let picked: number[] = [], head = -1;

  const stepResult = (): void => {
    const m = openModal(`<div class='tag ${win ? '' : 'warn'}'>${win ? '1단계 돌파' : '취재 중단'}</div>
      <h3>${win ? '코에서 폐포까지, 살아서 통과했다' : wave + '웨이브에서 ' + (sim.overWhy === 'boss' ? '보스를 제때 잡지 못했다' : '증상이 한도를 넘었다')}</h3>
      <ul class='stats'><li>처치 <b>${sim.kills}</b></li><li>최고 콤보 <b>${sim.bestCombo}</b></li><li>데스크 콜 <b>${sim.deskOk}/${sim.deskAll}</b></li><li>입구 차단 <b>${sim.blocked}</b></li><li>항생제 오남용 <b>${sim.misuseTotal}</b></li></ul>
      <p class='hint'>판은 끝났지만 기사는 남는다. 본 것으로 마감하자.</p><button class='go primary'>마감하러 가기</button>`, 'deadline');
    on(m, '.go', stepFacts);
  };
  const stepFacts = (): void => {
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
    const xp = wave * 10 + (win ? 200 : 0) + sim.deskOk * 10 + score * 40;
    const before = rankOf(save.xp).name;
    save.runs++; save.best = Math.max(save.best, wave); if (win) save.wins++; save.xp += xp;
    save.articles.push({ date: new Date().toISOString().slice(0, 10), wave, win, headline: h.text, facts: mine.map(f => f.text), lead, plan, score });
    if (save.articles.length > 30) save.articles.shift();
    store(save);
    const after = rankOf(save.xp).name;
    const factNotes = facts.map((f, i) => (f.ok ? '' : `<li class='${picked.includes(i) ? 'bad' : 'good'}'>${picked.includes(i) ? '넣으면 안 됐다' : '잘 걸렀다'} · ${f.text}<small>${f.why}</small></li>`)).join('');
    const right = heads.find(x => x.ok) || h;
    const prompt = ['건강기자 수습이 쓴 리드를 첨삭해 주세요. 정확한지, 과장이 없는지, 독자가 이해하기 쉬운지 봐 주세요.', '', '[확인한 사실]'].concat(mine.filter(f => f.ok).map(f => '- ' + f.text), ['', '[제목]', h.text, '', '[리드]', lead, plan ? NL + '[기획 한 줄]' + NL + plan : '']).join(NL);
    const m = openModal(`<div class='tag'>데스크 평가 ${score}/5</div><h3>${score >= 4 ? '바로 출고해도 되겠다' : score >= 2 ? '고칠 곳이 보인다' : '다시 취재하자'}</h3>
      <ul class='review'>${factNotes}<li class='${h.ok ? 'good' : 'bad'}'>제목 · ${h.text}<small>${h.why}${h.ok ? '' : ' 더 나은 제목 · ' + right.text}</small></li>
      <li class='${lead.length >= 20 ? 'good' : 'mid'}'>${lead.length >= 20 ? '리드를 썼다. 아래를 스스로 점검하자' : '리드를 쓰지 않았다. 쓰는 만큼 는다'}<small>무엇이·왜가 한 문장에 있는가 / 단정 표현에 근거가 있는가 / 독자가 할 일이 있는가</small></li></ul>
      <p class='rw good'>XP +${xp}${before !== after ? ' · 승진! ' + after : ''}</p>
      ${lead ? `<button class='copy ghost'>AI 첨삭용 프롬프트 복사</button>` : ''}
      <div class='rowbtn'><button class='again primary'>다시 취재</button><button class='go'>처음으로</button></div>`, 'deadline');
    on(m, '.copy', b => { void navigator.clipboard.writeText(prompt).then(() => { b.textContent = '복사했다. AI에 붙여넣자'; }, () => { b.textContent = '복사하지 못했다'; }); });
    on(m, '.again', () => { closeModal(); done(true); });
    on(m, '.go', () => { closeModal(); done(false); });
  };
  stepResult();
}
