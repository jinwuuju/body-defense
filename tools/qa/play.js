// Page-side QA player: taps real buttons and the canvas like a (random) player and records errors and broken states.
new Promise(res => {
  const T = __T__, FF = 3, HELP = __HELP__; // HELP: extra gold, coins and boss damage so runs reach the end screens
  const Q = window.__qa = { errs: [], viol: [], runs: [], acts: {}, frames: 0, maxFrame: 0, modals: {}, slow: 0, peak: { parts: 0, shards: 0, loot: 0, floats: 0 } };
  window.addEventListener('error', e => Q.errs.push('err ' + e.message + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  window.addEventListener('unhandledrejection', e => Q.errs.push('rej ' + String(e.reason)));
  const oe = console.error; console.error = (...a) => { Q.errs.push('console ' + a.join(' ').slice(0, 200)); oe.apply(console, a); };
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const vis = el => !!el && !el.classList.contains('hidden') && el.offsetParent !== null;
  const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  const act = (name, fn) => { try { fn(); Q.acts[name] = (Q.acts[name] || 0) + 1; } catch (e) { Q.errs.push('act ' + name + ': ' + e.message); } };
  const cv = $('#cv');
  const ptr = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, button: 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true }));
  const boardXY = (bx, by) => { const L = __bd.layout(), r = cv.getBoundingClientRect(); return [r.left + (L.ox + bx) * L.u, r.top + (L.oy + by) * L.u]; };
  const cellXY = i => boardXY(30 + (i % 5) * 24 + 12, 62 + Math.floor(i / 5) * 24 + 12);
  let t0 = performance.now(), last = t0, runStart = t0, fstep = 0;
  const check = () => {
    const s = __bd.sim(), v = __bd.view(), lob = $('#lobby');
    const veils = $$('.veil').length; if (veils > 1) Q.viol.push('two modals');
    if (s && !lob.classList.contains('hidden')) Q.viol.push('lobby visible during run');
    if (!s && lob.classList.contains('hidden') && !$('.veil')) Q.viol.push('no lobby and no run');
    if (s) {
      if (v.parts.length > 420 || v.fx.length > 220 || v.rings.length > 90 || v.ghosts.length > 40 || v.shards.length > 90 || v.loot.length > 60 || v.decals.length > 40) Q.viol.push('fx over cap');
      if (v.bubbles.size > 60 || v.recoil.size > 300 || v.trail.size > s.enemies.length + 60) Q.viol.push('maps grow');
      if (s.enemies.length && v.goldAt === null && v.t > 2) Q.viol.push('no coin target');
      for (const k of ['parts', 'shards', 'loot', 'floats']) Q.peak[k] = Math.max(Q.peak[k], v[k].length);
      if (v.floats.length > 300) Q.viol.push('floats ' + v.floats.length);
      if (s.wave > 0 && !s.over && $('#myth').classList.contains('hidden')) Q.viol.push('myth bar hidden in run');
      if (!$('#gacha').classList.contains('hidden') && s.over) Q.viol.push('gacha open after end');
    } else {
      if (!$('#myth').classList.contains('hidden')) Q.viol.push('myth bar in lobby');
      if (!$('#cellact').classList.contains('hidden')) Q.viol.push('cell buttons in lobby');
    }
    if (!cv.width || !cv.height) Q.viol.push('canvas size 0');
  };
  const handleModal = m => {
    const cls = m.className.replace('veil', '').trim(); Q.modals[cls] = (Q.modals[cls] || 0) + 1;
    if (cls === 'desk' || cls === 'brief') { const go = m.querySelector('.after:not(.hidden) .go'); if (go) act('modal-go', () => go.click()); else act('answer', () => pick([...m.querySelectorAll('.opt')]).click()); return; }
    if (cls === 'quitask') { if (rnd() < 0.08) act('quit', () => m.querySelector('.quit').click()); else act('stay', () => m.querySelector('.stay').click()); return; }
    if (cls === 'upgrade') { const up = [...m.querySelectorAll('.up:not(:disabled)')]; if (up.length && rnd() < 0.6) act('upgrade', () => pick(up).click()); else act('upgrade-close', () => m.querySelector('.go').click()); return; }
    if (cls === 'notebook') { if (rnd() < 0.5) act('nb-tab', () => pick([...m.querySelectorAll('.tab')]).click()); else act('nb-close', () => m.querySelector('.go').click()); return; }
    if (cls === 'deadline') {
      const rv = m.querySelector('.rv');
      if (rv) { if (rv.classList.contains('open')) act('result-chest-ok', () => m.querySelector('.rv-ok').click()); return; }
      const openc = m.querySelector('.openc'); if (openc && openc.offsetParent) { act('result-chest', () => openc.click()); return; }
      const lead = m.querySelector('.lead'); if (lead) { lead.value = '미세먼지는 코털을 지나 폐포까지 닿고 대식세포가 삼킨다.'; act('lead', () => m.querySelector('.go').click()); return; }
      const again = m.querySelector('.again');
      if (again) { const s = __bd.sim(); Q.runs.push({ wave: s.wave, win: s.over === 2, secs: Math.round((performance.now() - runStart) / 1000), myth: s.mythics, dmg: Math.round(s.dmgTotal) }); if (Q.runs.length % 2) act('again', () => again.click()); else act('home', () => m.querySelector('.go').click()); runStart = performance.now(); return; }
      const opts = [...m.querySelectorAll('.opt')];
      if (opts.length) {
        const nm = m.querySelector('h3').textContent.match(/([0-9])개/);
        if (nm) { const need = Number(nm[1]), on = m.querySelectorAll('.opt.on').length; if (on < need) act('fact', () => pick(opts.filter(o => !o.classList.contains('on'))).click()); else act('facts-next', () => m.querySelector('.go').click()); }
        else if (!m.querySelector('.opt.on')) act('headline', () => pick(opts).click()); else act('head-next', () => m.querySelector('.go').click());
        return;
      }
      act('result-next', () => m.querySelector('.go').click());
      return;
    }
    Q.viol.push('unknown modal ' + cls);
    const go = m.querySelector('.go'); if (go) go.click();
  };
  const handleLobby = () => {
    const panel = $('.lb-panel'), rev = $('.lb-reveal');
    if (!rev.classList.contains('hidden')) { const ok = $('.rv.open .rv-ok'); if (ok) act('lobby-chest-ok', () => ok.click()); return; }
    if (!panel.classList.contains('hidden')) {
      const att = $('.att-go:not(:disabled)'); if (att) { act('attend', () => att.click()); return; }
      const open = $('.cc-open:not(:disabled)'); if (open && rnd() < 0.7) { act('chest-open', () => open.click()); return; }
      const buy = $('.cc-buy:not(:disabled)'); if (buy && rnd() < 0.4) { act('chest-buy', () => buy.click()); return; }
      const eq = $$('.sk-eq'); if (eq.length && rnd() < 0.5) { act('equip', () => pick(eq).click()); return; }
      const u = $$('.sk-u'); if (u.length && rnd() < 0.4) { act('skin-unit', () => pick(u).click()); return; }
      const sp = $$('.sp:not(:disabled)'); if (sp.length && rnd() < 0.5) { act('stage', () => pick(sp).click()); return; }
      const tabs = $$('.lb-panel .tab'); if (tabs.length && rnd() < 0.3) { act('lobby-nb-tab', () => pick(tabs).click()); return; }
      const snd = $('.mn-snd'); if (snd && rnd() < 0.3) { act('sound', () => snd.click()); return; }
      if (rnd() < 0.5) act('panel-x', () => $('.lp-x').click()); else act('panel-backdrop', () => panel.click());
      return;
    }
    const r = rnd();
    if (r < 0.25) act('side-button', () => pick($$('.sbtn')).click());
    else if (r < 0.32) act('stage-pick', () => $('.pick').click());
    else if (r < 0.36) act('menu', () => $('.hm-menu').click());
    else { runStart = performance.now(); act('start', () => $('.hm-start').click()); }
  };
  const handleRun = () => {
    const s = __bd.sim(), v = __bd.view();
    if (v.intro) { if (rnd() < 0.3) act('skip-intro', () => { const [x, y] = cellXY(7); ptr('pointerdown', x, y); ptr('pointerup', x, y); }); return; }
    if (s.over) return;
    if ($('#spd').textContent === '×1') act('speed', () => $('#spd').click());
    if ($('#pau').classList.contains('on')) { if (rnd() < 0.4) act('unpause', () => $('#pau').click()); return; }
    const full = s.cells.map((c, i) => (c ? i : -1)).filter(i => i >= 0), r = rnd();
    if (r < 0.3) { const b = $('#b-sum'); if (!b.classList.contains('poor')) act('summon', () => b.click()); }
    else if (r < 0.36) { const b = $('#b-mrg'); if (b.classList.contains('hot')) act('merge-all', () => b.click()); }
    else if (r < 0.42) { const m = $('.mx.ready'); if (m) act('mythic', () => m.click()); else if (rnd() < 0.2) act('mythic-info', () => pick($$('.mx')).click()); }
    else if (r < 0.48) {
      if ($('#gacha').classList.contains('hidden')) { if (s.coins > 0) act('gacha-open', () => $('#b-gam').click()); }
      else { const ok = $$('.gx:not(:disabled)'); if (ok.length && rnd() < 0.7) act('gacha-roll', () => pick(ok).click()); else act('gacha-close', () => $('#gx-x').click()); }
    }
    else if (r < 0.52) { const a = $('#abx'); if (!a.classList.contains('hidden') && !a.classList.contains('wait')) act('abx', () => a.click()); }
    else if (r < 0.58) { if (full.length) { const [x0, y0] = cellXY(pick(full)), [x1, y1] = cellXY(Math.floor(rnd() * 20)); act('drag', () => { ptr('pointerdown', x0, y0); ptr('pointermove', (x0 + x1) / 2, (y0 + y1) / 2); ptr('pointermove', x1, y1); ptr('pointerup', x1, y1); }); } }
    else if (r < 0.63) {
      if (full.length) {
        const [x, y] = cellXY(pick(full)); act('tap-unit', () => { ptr('pointerdown', x, y); ptr('pointerup', x, y); });
        const mb = $('#ca-merge'), sb = $('#ca-sell');
        if (vis(mb) && rnd() < 0.7) act('cell-merge', () => mb.click()); else if (vis(sb) && rnd() < 0.3) act('cell-sell', () => sb.click());
      }
    }
    else if (r < 0.66) { if (s.enemies.length) { const e = pick(s.enemies), [x, y] = boardXY(e.x, e.y); act('tap-enemy', () => { ptr('pointerdown', x, y); ptr('pointerup', x, y); }); } }
    else if (r < 0.67) act('upgrade-open', () => $('#b-up').click());
    else if (r < 0.675) act('note-open', () => $('#b-note').click());
    else if (r < 0.68) act('pause', () => $('#pau').click());
    else if (r < 0.684) act('home-ask', () => $('#home').click());
    else if (r < 0.69) act('key-space', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space' })));
    else if (r < 0.695) act('key-g', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g' })));
    else if (r < 0.70) act('key-m', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })));
    else if (r < 0.71) { const x = $('#card .x'); if (x && vis($('#card'))) act('card-close', () => x.click()); }
    else if (r < 0.712) act('tip-tap', () => $('#tip').click());
  };
  const loop = now => {
    Q.frames++; const dt = now - last; last = now;
    if (Q.frames > 30) { Q.maxFrame = Math.max(Q.maxFrame, dt); if (dt > 100) Q.slow++; }
    fstep++;
    try {
      if (fstep % 5 === 0) { const m = $('.veil'); if (m) handleModal(m); else if (!__bd.sim()) handleLobby(); else handleRun(); }
      const s = __bd.sim();
      if (s && !$('.veil') && !__bd.view().intro && !s.over && !$('#pau').classList.contains('on')) { if (HELP && fstep % 40 === 0) { s.gold += 120; s.coins += 1; } if (HELP && s.bossAlive) s.bossBuff = 12; for (let k = 0; k < FF; k++) __bd.tick(s, 0.05); }
      if (fstep % 30 === 0) check();
    } catch (e) { Q.errs.push('loop ' + e.message); }
    if (now - t0 < T) requestAnimationFrame(loop);
    else res(JSON.stringify({ errs: [...new Set(Q.errs)].slice(0, 20), viol: [...new Set(Q.viol)].slice(0, 20), runs: Q.runs, frames: Q.frames, maxFrame: Math.round(Q.maxFrame), slowFrames: Q.slow, peak: Q.peak, acts: Q.acts, modals: Q.modals, save: { money: __bd.save.money, chests: __bd.save.chests, skins: Object.keys(__bd.save.skins).length, equip: Object.keys(__bd.save.equip).length, xp: __bd.save.xp, bestWave: __bd.save.bestWave, clears: __bd.save.clears, attend: __bd.save.attendCount, tips: __bd.save.tips } }));
  };
  requestAnimationFrame(loop);
})
